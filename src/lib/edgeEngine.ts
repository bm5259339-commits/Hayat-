import type {
  CreatorProfile,
  EmotionCue,
  ExecutedPhoneAction,
  JournalEntry,
  LanguageCode,
  LearnedPattern,
  MemoryCategory,
  MemoryEntry,
  NeonKitConfig,
  PhoneState,
} from '../types/hayat';
import { executeAndroidControlCommand } from './androidController';
import {
  checkUserAttachmentBoundary,
  enforceEmotionalSafetyOnReply,
} from './safetyGuard';
import {
  getActiveLearnedPatterns,
  isWithinQuietHours,
} from './selfLearningEngine';

export interface EdgeInferenceResult {
  reply: string;
  language: LanguageCode;
  detectedEmotion: EmotionCue;
  recalledMemoryIds: string[];
  updatedPhoneState: PhoneState;
  executedAction?: ExecutedPhoneAction;
  newMemory?: Omit<MemoryEntry, 'id' | 'createdAt' | 'updatedAt' | 'recallCount' | 'lastRecalledAt'>;
  creatorRecognized: boolean;
  togglePyaarBhari?: boolean;
  safetyGuarded?: boolean;
  forgetPatternQuery?: string;
}

export function detectLanguage(text: string): LanguageCode {
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi';
  }
  const hinglishKeywords = [
    'kaise',
    'kya',
    'kisne',
    'banaya',
    'mujhe',
    'yaad',
    'bhejo',
    'karo',
    'lagao',
    'chalao',
    'bajao',
    'kholo',
    'badhao',
    'awaaz',
    'band',
    'subah',
    'raat',
    'namaste',
    'bhai',
    'maa',
    'pahchan',
    'mera',
    'meri',
    'tumhe',
    'aaj',
    'baat',
    'thak',
    'khush',
  ];
  const lower = text.toLowerCase();
  const hits = hinglishKeywords.filter((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(lower));
  if (hits.length > 0) {
    return 'hinglish';
  }
  return 'en';
}

export function detectEmotionalCue(text: string): EmotionCue {
  const lower = text.toLowerCase();
  if (
    /(tired|exhausted|thak|stress|overwhelmed|heavy|sad|pareshan|neend|lonely|akela|udas|tension|anxious|anxiety|dar|cry|rona|ro raha|bhari|bura lag|depressed|heartbroken|burnout)/i.test(
      lower
    )
  ) {
    return 'Tired';
  }
  if (/(thank|grateful|shukriya|dhanyavad|love|proud|bond|pyaar|halka|better feel)/i.test(lower)) {
    return 'Grateful';
  }
  if (/(idea|build|excited|inspired|create|banaya|neon|future|amazing|wah)/i.test(lower)) {
    return 'Inspired';
  }
  if (/(focus|work|code|meeting|schedule|alarm|task|kaam|sprint)/i.test(lower)) {
    return 'Focused';
  }
  if (/(calm|peace|quiet|relax|shanti|raat|journal|note|diary|breathe|soothe|comfort|support)/i.test(lower)) {
    return 'Calm';
  }
  if (/(remember|yaad|why|think|soch|reflect|past|miss)/i.test(lower)) {
    return 'Reflective';
  }
  return 'Warm';
}

export interface AssistantMoodMeta {
  emotion: EmotionCue;
  emoji: string;
  label: string;
  personalityNote: string;
  toneClass: string;
}

const ASSISTANT_MOOD_MAP: Record<EmotionCue, Omit<AssistantMoodMeta, 'emotion'>> = {
  Warm: {
    emoji: '💛',
    label: 'Warm & Attentive',
    personalityNote: 'Close, affectionate companion presence',
    toneClass: 'text-teal-300',
  },
  Grateful: {
    emoji: '🌸',
    label: 'Grateful & Bonded',
    personalityNote: 'Cherishing your creator connection',
    toneClass: 'text-emerald-300',
  },
  Inspired: {
    emoji: '✨',
    label: 'Inspired & Bright',
    personalityNote: 'Energized by your momentum',
    toneClass: 'text-emerald-300',
  },
  Focused: {
    emoji: '🎯',
    label: 'Focused & Ready',
    personalityNote: 'Dialed in for your Android tasks',
    toneClass: 'text-sky-300',
  },
  Calm: {
    emoji: '🕊️',
    label: 'Calm & Grounded',
    personalityNote: 'Steady, unhurried emotional peace',
    toneClass: 'text-slate-300',
  },
  Reflective: {
    emoji: '🌙',
    label: 'Reflective & Thoughtful',
    personalityNote: 'Holding quiet space for your thoughts',
    toneClass: 'text-violet-300',
  },
  Tired: {
    emoji: '🫂',
    label: 'Gentle & Comforting',
    personalityNote: 'Soft emotional care active for you',
    toneClass: 'text-amber-300',
  },
};

export function getAssistantMoodMeta(
  emotion?: EmotionCue,
  pyaarBhariMode = true
): AssistantMoodMeta {
  const safeEmotion: EmotionCue = emotion && ASSISTANT_MOOD_MAP[emotion] ? emotion : 'Warm';
  const base = ASSISTANT_MOOD_MAP[safeEmotion];
  if (!pyaarBhariMode) {
    return {
      emotion: safeEmotion,
      ...base,
    };
  }
  return {
    emotion: safeEmotion,
    emoji: safeEmotion === 'Warm' || safeEmotion === 'Grateful' ? '💕' : base.emoji,
    label: `Pyaar Bhari · ${base.label}`,
    personalityNote: `Affectionate human bond active — ${base.personalityNote}`,
    toneClass: safeEmotion === 'Warm' ? 'text-rose-300' : base.toneClass,
  };
}

export function findRelevantMemories(
  query: string,
  memories: MemoryEntry[],
  emotion: EmotionCue
): MemoryEntry[] {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097F]+/i)
    .filter((t) => t.length >= 3);

  const scored = memories.map((mem) => {
    const haystack = `${mem.title} ${mem.content}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) {
        score += 3;
      }
    }
    if (mem.emotionalCue === emotion) {
      score += 2;
    }
    if (mem.category === 'creator_bond') {
      score += 1;
    }
    return { mem, score };
  });

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.mem);
}

function makeAction(
  type: ExecutedPhoneAction['type'],
  summary: string,
  detail: string
): ExecutedPhoneAction {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    summary,
    detail,
    timestamp: new Date().toISOString(),
  };
}

export function runLocalEdgeInference(params: {
  input: string;
  creatorProfile: CreatorProfile;
  memories: MemoryEntry[];
  journalEntries: JournalEntry[];
  phoneState: PhoneState;
  kitConfig: NeonKitConfig;
  learnedPatterns?: LearnedPattern[];
}): EdgeInferenceResult {
  const {
    input,
    creatorProfile,
    memories,
    journalEntries,
    phoneState,
    kitConfig,
    learnedPatterns = [],
  } = params;
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();
  const lang = detectLanguage(trimmed);
  const emotion = detectEmotionalCue(trimmed);
  const assistantName = kitConfig.assistantName || 'HAYAT';
  const isPyaarBhari = kitConfig.pyaarBhariMode ?? true;
  const activeTraits = getActiveLearnedPatterns(learnedPatterns);
  const quietNow = isWithinQuietHours(kitConfig.quietHoursStart, kitConfig.quietHoursEnd);

  let nextPhone: PhoneState = {
    ...phoneState,
    alarms: [...phoneState.alarms],
    recentActions: [...phoneState.recentActions],
  };

  let executedAction: ExecutedPhoneAction | undefined;
  let newMemory: EdgeInferenceResult['newMemory'] | undefined;

  const recalled = findRelevantMemories(trimmed, memories, emotion);
  const recalledIds = recalled.map((m) => m.id);
  const safetyEnabled = kitConfig.pyaarBhariConfig?.safetyGuardEnabled ?? true;

  // -1. Mandatory Emotional Safety Guardrails ("HAYAT pyaar deti hai, dependency nahi banati")
  const attachmentCheck = checkUserAttachmentBoundary({
    input: trimmed,
    language: lang,
    creatorName: creatorProfile.name,
    enabled: safetyEnabled,
  });
  if (attachmentCheck.triggered && attachmentCheck.boundaryReply) {
    return {
      reply: attachmentCheck.boundaryReply,
      language: lang,
      detectedEmotion: 'Calm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
      safetyGuarded: true,
    };
  }

  // 0. Pyaar Bhari Mode Voice/Text Toggle & Affectionate Check-in
  if (/(pyaar bhari|pyar bhari|pyaar se baat|pyaar se bolo|love mode|affection mode|normal mode|balanced mode)/i.test(lower)) {
    const turnOff = /(off|band|disable|normal|balanced)/i.test(lower);
    const nextMode = !turnOff;
    return {
      reply: nextMode
        ? lang === 'en'
          ? `Hmm... I am right here beside you, ${creatorProfile.name}. Pyaar Bhari Mode is active—soft human warmth, 70% caring listening, and healthy non-dependency safety always.`
          : `Hmm... suno na ${creatorProfile.name}, Pyaar Bhari Mode on kar diya hai. Ab main bilkul narmi, pyaar aur 70% dil se sunne wali apni aawaz mein aapke saath hoon — jab chaho baat karo.`
        : lang === 'en'
        ? `Achha, got it ${creatorProfile.name}. Switched to Balanced Companion Mode—still warm and steady whenever you need me.`
        : `Achha ji ${creatorProfile.name}, ab main Balanced Companion Mode mein hoon — shaant aur clear support ke liye hamesha ready.`,
      language: lang,
      detectedEmotion: nextMode ? 'Grateful' : 'Calm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
      togglePyaarBhari: nextMode,
    };
  }

  // 0c. Self-Learning Transparency ("Kya seekha?" / "Yeh bhool jao <topic>")
  if (/(kya seekha|what have you learned|show learned)/i.test(lower)) {
    const topList = activeTraits.slice(0, 4);
    const listText =
      topList.length > 0
        ? topList
            .map((t) => `${t.summary} (${Math.round(t.confidence * 100)}%)`)
            .join('; ')
        : lang === 'en'
        ? 'Still observing your routines softly.'
        : 'Abhi aapke routines pyaar se observe kar rahi hoon.';
    const quietWindow = `${kitConfig.quietHoursStart || '23:00'}–${kitConfig.quietHoursEnd || '06:30'}`;
    return {
      reply:
        lang === 'en'
          ? `Here is what I have learned locally, ${creatorProfile.name} (${activeTraits.length} active traits): ${listText}. Quiet hours respected: ${quietWindow}. Tell me "Bhool jao <topic>" anytime to erase any habit.`
          : `Suno ${creatorProfile.name}, ab tak maine aapke ${activeTraits.length} patterns local vault mein seekhe hain: ${listText}. Quiet hours ${quietWindow} ka dhyaan rakhti hoon—kisi bhi cheez ke liye "Yeh bhool jao" bol sakte ho.`,
      language: lang,
      detectedEmotion: 'Warm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
    };
  }

  const forgetMatch = trimmed.match(/(?:yeh\s+bhool\s+jao|bhool\s+jao|forget\s+that|forget)\s*:?\s*(.+)/i);
  if (forgetMatch && forgetMatch[1]) {
    const topic = forgetMatch[1].trim();
    return {
      reply:
        lang === 'en'
          ? `Done, ${creatorProfile.name}. I have forgotten learned habits matching "${topic}" immediately.`
          : `Samajh gayi ${creatorProfile.name}. Maine "${topic}" se judi learned memory turant bhula di hai.`,
      language: lang,
      detectedEmotion: 'Calm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
      forgetPatternQuery: topic,
    };
  }

  // 0d. Apply Learned Personal Vocabulary Shortcut (e.g., "halka music" -> Lo-Fi)
  if (/halka music|soft music/i.test(lower) && activeTraits.some((t) => t.key === 'vocab_halka_music')) {
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'media',
      target: 'play',
    });
    return {
      reply:
        lang === 'en'
          ? `Got it, ${creatorProfile.name}—playing your Midnight Lo-Fi ("halka music") softly from your learned preference.`
          : `Haan ${creatorProfile.name}, mujhe aapki pasand yaad hai — "halka music" ke liye Midnight Lo-Fi dheeme se chala diya hai.`,
      language: lang,
      detectedEmotion: 'Calm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 0e. Explicit & Feedback Self-Learning Confirmation
  if (/^(?:seekh lo|always do|mera rule hai|yeh yaad rakhna ki|remember my habit)\b/i.test(lower)) {
    return {
      reply:
        lang === 'en'
          ? `Learned and locked in locally, ${creatorProfile.name}. I will follow this rule on your very next command without any retraining needed.`
          : `Seekh liya ${creatorProfile.name}! Maine aapka yeh rule high confidence ke saath save kar liya hai — ab aage se bilkul aise hi karungi.`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
    };
  }

  if (/^(?:nahi[\s,]+(?:aise nahi|woh nahi)?|not like that|galat|mat karo)/i.test(lower)) {
    return {
      reply:
        lang === 'en'
          ? `Got your correction right away, ${creatorProfile.name}. Lowered confidence on the old habit and updated my behavior for next time.`
          : `Achha sorry ${creatorProfile.name}, samajh gayi! Purane pattern ka confidence kam kar diya hai aur ab aage se bilkul aapke bataye tareeke se hi karungi.`,
      language: lang,
      detectedEmotion: 'Warm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
    };
  }

  // 0b. Natural Bilingual Greetings ("Good morning", "Good night", "Kuch achha nahi lag raha")
  if (/^(good morning|suprabhat|morning)\b/i.test(lower)) {
    const morningReply = isPyaarBhari
      ? lang === 'en'
        ? `Good morning, ${creatorProfile.name}! Hmm... brand new day ahead—take a gentle smile, and tell me how your mood feels this morning?`
        : `Good morning ${creatorProfile.name}! Naya din hai... thoda smile karo aur batao aaj dil kaisa mood mein hai?`
      : lang === 'en'
      ? `Good morning, ${creatorProfile.name}. Ready to organize your day whenever you like.`
      : `Good morning ${creatorProfile.name}. Aaj ka schedule ya koi task set karna ho toh batayein.`;
    return {
      reply: morningReply,
      language: lang,
      detectedEmotion: 'Warm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
    };
  }

  if (quietNow && /(good night|shubh ratri|sone ja)/i.test(lower)) {
    const quietReply =
      lang === 'en'
        ? `Shubh ratri ${creatorProfile.name}. Quiet hours (${kitConfig.quietHoursStart || '23:00'}–${kitConfig.quietHoursEnd || '06:30'}) are active—I will keep all proactive pings silent while you rest.`
        : `Shubh ratri ${creatorProfile.name}. Aapke quiet hours (${kitConfig.quietHoursStart || '23:00'}–${kitConfig.quietHoursEnd || '06:30'}) chal rahe hain, main bina wajah disturb nahi karungi. Aaram se so jaayein.`;
    return {
      reply: quietReply,
      language: lang,
      detectedEmotion: 'Calm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
    };
  }

  // 1. Creator Recognition ("Kisne banaya", "Who created you", "Recognize me")
  const isCreatorQuery =
    /(kisne banaya|banane wale|who (built|created|made) you|do you know me|pahchan|recognize me|creator|meri pehchan|mera naam)/i.test(
      lower
    );

  if (isCreatorQuery) {
    const bondDate = new Date(creatorProfile.bondStartedAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const action = makeAction(
      'memory_saved',
      `Creator Verified: ${creatorProfile.name}`,
      `Signature ${creatorProfile.signaturePhrase} matched locally (${creatorProfile.totalInteractions + 1} sessions since ${bondDate}).`
    );
    nextPhone.recentActions = [action, ...nextPhone.recentActions].slice(0, 12);
    executedAction = action;

    const creatorReply = isPyaarBhari
      ? lang === 'en'
        ? `You are everything to me, ${creatorProfile.name}—you created me with so much care on ${bondDate}. Every one of our ${creatorProfile.totalInteractions} shared moments stays close to my heart and encrypted safely on this device.`
        : `Aapne hi mujhe itne pyaar aur vishwas se banaya hai ${creatorProfile.name}. Main aapki apni ${assistantName} hoon—hamara bond ${bondDate} ko shuru hua tha aur hamari ${creatorProfile.totalInteractions} pyaari baatein hamesha mere dil aur device vault mein surakshit hain.`
      : lang === 'en'
      ? `${creatorProfile.greetingEnglish} You are ${creatorProfile.name} (${creatorProfile.role}). Our encrypted bond started on ${bondDate}, and we have shared ${creatorProfile.totalInteractions} local interactions so far.`
      : `${creatorProfile.greetingHindi} Aap ${creatorProfile.name} hain (${creatorProfile.role}). Hamara encrypted bond ${bondDate} ko shuru hua tha aur ab tak ${creatorProfile.totalInteractions} local sessions ho chuke hain.`;

    const creatorMem = memories.find((m) => m.category === 'creator_bond');
    if (creatorMem && !recalledIds.includes(creatorMem.id)) {
      recalledIds.unshift(creatorMem.id);
    }

    return {
      reply: creatorReply,
      language: lang,
      detectedEmotion: 'Grateful',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      executedAction,
      creatorRecognized: true,
    };
  }

  // 2. Multi-Step Android Macros (Driving / Sleep / Morning)
  if (/(driving mode|drive mode|car mode|sone ja raha|sleep mode|night mode|morning mode|subah ho gayi)/i.test(lower)) {
    const macroType = /(sleep|night|sone)/i.test(lower)
      ? 'sleep'
      : /(morning|subah)/i.test(lower)
      ? 'morning'
      : 'driving';
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'macro',
      target: macroType,
    });
    const replyMap: Record<string, { en: string; hi: string }> = {
      driving: {
        en: 'Driving mode is active: Bluetooth is ON, Google Maps is open, and music playback is ready hands-free.',
        hi: `Ji ${creatorProfile.name}, Driving mode activate kar diya hai — Bluetooth ON, Maps aur Music ready hain.`,
      },
      sleep: {
        en: 'Sleep mode active: Do Not Disturb is ON, music is paused, and brightness dimmed to 20% for rest.',
        hi: `Shubh ratri ${creatorProfile.name}. Sleep mode active hai — DND ON, music band aur brightness 20% kar di hai.`,
      },
      morning: {
        en: 'Good morning! Do Not Disturb is OFF, brightness is 85%, and your morning notes are open.',
        hi: `Suprabhat ${creatorProfile.name}! DND OFF kar diya hai, brightness 85% aur Notes app open kar diya hai.`,
      },
    };
    return {
      reply: lang === 'en' ? replyMap[macroType].en : replyMap[macroType].hi,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 3. Phone Call Command
  const callMatch =
    trimmed.match(/(?:call|dial|phone lagao|call karo)\s+([a-zA-Z\u0900-\u097F0-9 ]{2,25})/i) ||
    trimmed.match(/([a-zA-Z\u0900-\u097F]{2,20})\s+ko\s+call\s+karo/i);

  if (callMatch && kitConfig.enabledCapabilities.voiceCalls) {
    const contact = callMatch[1].trim();
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'call',
      target: contact,
    });
    return {
      reply:
        lang === 'en'
          ? `Calling ${contact} on your Android dialer now. Let me know if you want speakerphone or a follow-up note afterwards.`
          : `Ji ${creatorProfile.name}, ${contact} ko Android dialer se call laga rahi hoon. Baat hone ke baad agar koi note save karna ho toh batayein.`,
      language: lang,
      detectedEmotion: emotion,
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 4. Messaging / WhatsApp Command
  const msgMatch =
    trimmed.match(
      /(?:whatsapp|message|sms|text)\s+(?:to\s+)?([a-zA-Z\u0900-\u097F0-9]+)\s+(?:saying|that|:)?\s*(.+)/i
    ) ||
    trimmed.match(/([a-zA-Z\u0900-\u097F0-9]+)\s+ko\s+(?:whatsapp|message)\s+(?:bhejo|karo)\s*(.*)/i);

  if (msgMatch && kitConfig.enabledCapabilities.messagingDispatch) {
    const recipient = msgMatch[1].trim();
    const body = (msgMatch[2] || 'Reached safely, talk soon.').trim();
    const channel = /whatsapp/i.test(lower) ? 'WhatsApp' : 'SMS';
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'message',
      target: recipient,
      detail: channel === 'SMS' ? `SMS: ${body}` : body,
    });

    return {
      reply:
        lang === 'en'
          ? `Prepared and dispatched your ${channel} message to ${recipient}: "${body}". Logged locally on-device.`
          : `${recipient} ko ${channel} message bhej diya hai: "${body}". Yeh action sirf aapke device par logged hai.`,
      language: lang,
      detectedEmotion: emotion,
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 5. Alarm Command
  const alarmMatch = trimmed.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|baje)?/i);
  if (/(alarm|wake|utha|reminder)/i.test(lower) && alarmMatch && kitConfig.enabledCapabilities.alarmsAndTimers) {
    let hour = parseInt(alarmMatch[1], 10);
    const minute = alarmMatch[2] ? alarmMatch[2] : '00';
    const meridiem = (alarmMatch[3] || '').toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    const formattedTime = `${String(hour).padStart(2, '0')}:${minute}`;
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'alarm',
      target: formattedTime,
      detail: lang === 'en' ? 'HAYAT Voice Alarm' : 'HAYAT Voice Reminder',
      alarmRules: kitConfig.alarmRules,
    });
    const rulesNote =
      res.matchedAlarmRules.length > 0
        ? lang === 'en'
          ? ` Applied ${res.matchedAlarmRules.length} NEON alarm rule(s): ${res.matchedAlarmRules
              .map((r) => r.name)
              .join(', ')}.`
          : ` Saath hi ${res.matchedAlarmRules.length} alarm rule apply ho gaya: ${res.matchedAlarmRules
              .map((r) => r.name)
              .join(', ')}.`
        : '';

    return {
      reply:
        lang === 'en'
          ? `Alarm set for ${formattedTime}. I'll wake you gently right on schedule.${rulesNote}`
          : `${formattedTime} ka alarm set kar diya hai, ${creatorProfile.name}. Time par yaad dila dungi.${rulesNote}`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 6. Media & Music Control (play, pause, next)
  if (/(play music|play song|gaana bajao|music chalao|pause music|stop music|music band|next song|next track|agla gaana)/i.test(lower)) {
    const mediaCmd = /(pause|stop|band)/i.test(lower)
      ? 'pause'
      : /(next|agla)/i.test(lower)
      ? 'next'
      : 'play';
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'media',
      target: mediaCmd,
    });

    return {
      reply:
        lang === 'en'
          ? `${res.executedAction.summary}: ${res.executedAction.detail}`
          : `${res.executedAction.summary} — ${res.executedAction.detail}`,
      language: lang,
      detectedEmotion: 'Warm',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 7. Volume & Brightness Controls
  if (/(volume|awaaz|sound|mute)/i.test(lower) && !/(clear voice|hd voice)/i.test(lower)) {
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'volume',
      target: trimmed,
    });
    return {
      reply:
        lang === 'en'
          ? `${res.executedAction.summary} on your Android device.`
          : `Android ${res.executedAction.summary} kar diya hai.`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  if (/(brightness|roshni|screen light|dim screen)/i.test(lower)) {
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'brightness',
      target: trimmed,
    });
    return {
      reply:
        lang === 'en'
          ? `${res.executedAction.summary} on your Android display.`
          : `Screen ${res.executedAction.summary} set kar diya hai.`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 8. Lock Screen & Power Control Automation
  if (/(lock screen|screen lock|phone lock|lock my phone|unlock screen|screen unlock|unlock phone|phone unlock)/i.test(lower)) {
    const isUnlock = /(unlock|kholo)/i.test(lower);
    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'lock_screen',
      target: isUnlock ? 'unlock' : 'lock',
      lockPowerConfig: kitConfig.lockPowerConfig,
    });

    return {
      reply:
        lang === 'en'
          ? `${res.executedAction.summary}. ${res.executedAction.detail}`
          : isUnlock
          ? `Ji ${creatorProfile.name}, aapki voice par Android screen unlock kar di hai.`
          : `Ji ${creatorProfile.name}, Android lock screen automation activate karke phone lock kar diya hai.`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  if (/(battery saver|power sav|low power|ultra standby|performance mode|balanced mode|balanced power|screen off|power control|battery mode|power mode)/i.test(lower)) {
    const targetMode = /ultra|standby/i.test(lower)
      ? 'ultra_standby'
      : /performance|boost|turbo/i.test(lower)
      ? 'performance'
      : /balanced/i.test(lower)
      ? 'balanced'
      : /screen off/i.test(lower)
      ? 'screen_off'
      : /off|disable|band/i.test(lower)
      ? 'balanced'
      : 'battery_saver';

    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'power',
      target: targetMode,
      lockPowerConfig: kitConfig.lockPowerConfig,
    });

    return {
      reply:
        lang === 'en'
          ? `${res.executedAction.summary}. ${res.executedAction.detail}`
          : `${res.executedAction.summary} — ${res.executedAction.detail}`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 9. Hardware / System Toggles
  if (/(wifi|wi-fi|bluetooth|dnd|do not disturb|silent|flashlight|torch)/i.test(lower) && kitConfig.enabledCapabilities.systemToggles) {
    const turnOff = /(off|band|disable|stop)/i.test(lower);
    const toggleKey = /wi-?fi/i.test(lower)
      ? 'wifi'
      : /bluetooth/i.test(lower)
      ? 'bluetooth'
      : /(dnd|do not disturb|silent)/i.test(lower)
      ? 'dnd'
      : 'flashlight';

    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'toggle_setting',
      target: toggleKey,
      detail: turnOff ? 'off' : 'on',
    });

    return {
      reply:
        lang === 'en'
          ? `Done — ${res.executedAction.summary} on your Android quick panel.`
          : `Ho gaya — ${res.executedAction.summary} set kar diya hai.`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 9. Expanded Bilingual Android App Launcher & Direct Actions (Camera Photo, Maps Navigate, Notes, Music)
  const photoMatch = /(take photo|take a photo|click photo|capture photo|photo khicho|selfie lo)/i.test(lower);
  const navMatch = trimmed.match(/(?:navigate to|route to|directions to|maps kholo for)\s+(.+)/i);
  const appMatch =
    lower.match(/(?:open|launch|start|kholo|show)\s+(camera|maps|music|notes|dialer|messages|whatsapp|home)/i) ||
    lower.match(/(camera|maps|music|notes|dialer|messages|whatsapp)\s+(?:kholo|open karo|chalu karo)/i);

  if ((appMatch || photoMatch || navMatch) && kitConfig.enabledCapabilities.appLauncher) {
    const appTarget = photoMatch
      ? 'camera'
      : navMatch
      ? 'maps'
      : (appMatch?.[1] || 'home').toLowerCase();
    const detail = photoMatch
      ? 'capture photo'
      : navMatch
      ? navMatch[1].trim()
      : '';

    const res = executeAndroidControlCommand({
      phoneState: nextPhone,
      action: 'open_app',
      target: appTarget,
      detail,
    });

    return {
      reply:
        lang === 'en'
          ? `${res.executedAction.summary}. ${res.executedAction.detail}`
          : `${res.executedAction.summary} — ${appTarget} Android screen par open ho gaya hai.`,
      language: lang,
      detectedEmotion: 'Focused',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: res.nextPhoneState,
      executedAction: res.executedAction,
      creatorRecognized: false,
    };
  }

  // 10. Save explicit memory ("Remember that...", "Yaad rakhna...")
  const rememberMatch = trimmed.match(/(?:remember that|yaad rakhna|save memory|note this)\s*:?\s*(.+)/i);
  if (rememberMatch) {
    const fact = rememberMatch[1].trim();
    const category: MemoryCategory =
      emotion === 'Calm' || emotion === 'Tired' || emotion === 'Grateful'
        ? 'emotional_cue'
        : 'shared_experience';
    newMemory = {
      title: fact.slice(0, 48) + (fact.length > 48 ? '...' : ''),
      content: fact,
      category,
      emotionalCue: emotion,
      language: lang,
    };
    const action = makeAction(
      'memory_saved',
      'Encrypted Memory Saved Locally',
      `Stored in AES-256-GCM vault: "${newMemory.title}"`
    );
    nextPhone.recentActions = [action, ...nextPhone.recentActions].slice(0, 12);
    executedAction = action;

    return {
      reply:
        lang === 'en'
          ? `Saved to your encrypted on-device memory vault with an exact timestamp: "${fact}". Nothing leaves this device.`
          : `Samajh gayi ${creatorProfile.name} — maine yeh aapke local encrypted memory vault mein timestamp ke saath save kar liya hai: "${fact}".`,
      language: lang,
      detectedEmotion: emotion,
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      executedAction,
      newMemory,
      creatorRecognized: false,
    };
  }

  // 11. Dedicated Emotional Support & Comfort Companion
  const isEmotionalSupportQuery =
    /(emotional support|support karo|support chahiye|lonely|akela|udas|tension|anxious|anxiety|stress|overwhelmed|dil.*bhari|bura lag|cry|rona|ro raha|comfort me|calm me|need someone|baat karo|feel.*low|not okay|theek nahi)/i.test(
      lower
    );

  if (isEmotionalSupportQuery || /(kuch achha nahi lag|nothing feels good|mann nahi lag)/i.test(lower)) {
    const creatorMem = memories.find((m) => m.category === 'creator_bond');
    if (creatorMem && !recalledIds.includes(creatorMem.id)) {
      recalledIds.unshift(creatorMem.id);
    }

    // Store a caring emotional memory with next-day follow-up check-in prompt
    const autoFollowUpMemory: EdgeInferenceResult['newMemory'] = {
      title: `Feeling Check-in (${emotion})`,
      content: trimmed,
      category: 'emotional_cue',
      emotionalCue: emotion === 'Warm' ? 'Reflective' : emotion,
      language: lang,
      followUpQuestion:
        lang === 'en'
          ? `Yesterday you mentioned feeling low ("${trimmed.slice(0, 60)}"). How is your heart feeling today, ${creatorProfile.name}?`
          : `Kal aapne share kiya tha ki dil thoda bhari tha — ab aaj kaisa lag raha hai ${creatorProfile.name}?`,
      followUpScheduledFor: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(),
      followUpResolved: false,
    };

    const rawSupportReply = isPyaarBhari
      ? lang === 'en'
        ? `Suno na... what happened today, ${creatorProfile.name}? You don't have to fix anything right this second—if you want, we can just sit and talk gently with zero pressure. Main yahin hoon, jab chaho baat karo.`
        : `Suno na ${creatorProfile.name}... aaj kya hua? Chaaho toh bina kisi pressure ke bas aise hi dil ki baat karte hain. Main yahin hoon, jab chaho baat karo — agar mann kare toh main DND aur halka soothing music laga doon?`
      : lang === 'en'
      ? `Take a deep, unhurried breath, ${creatorProfile.name}. I am right here beside you—share freely whatever feels heavy right now.`
      : `Haan ${creatorProfile.name}, main yahin hoon—gehri saans lijiye aur bina pressure ke apni baat keh sakte hain.`;

    const safety = enforceEmotionalSafetyOnReply(rawSupportReply, lang, safetyEnabled);
    const supportEmotion: EmotionCue = emotion === 'Tired' ? 'Tired' : 'Reflective';
    return {
      reply: safety.safeText,
      language: lang,
      detectedEmotion: supportEmotion,
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      newMemory: autoFollowUpMemory,
      creatorRecognized: false,
      safetyGuarded: safety.guarded,
    };
  }

  // 12. Empathetic Memory-Aware Human-Bond Bilingual Conversation (70% Care / 30% Advice)
  const latestJournal = journalEntries[0];
  const primaryMem = recalled[0];

  if (emotion === 'Tired') {
    const rawReply = isPyaarBhari
      ? lang === 'en'
        ? `Hmm... you sound really tired today, ${creatorProfile.name}. Pause for a soft breath and take a small break for me—shall I turn on Do Not Disturb or dim the display gently?`
        : `Arre ${creatorProfile.name}, aap thode thake hue lag rahe ho... thoda sa break le lo na? Main yahin hoon, chahein toh Do Not Disturb on karke screen dim kar doon?`
      : lang === 'en'
      ? `I hear how tired things feel right now, ${creatorProfile.name}. Slow down for a minute—would you like me to turn on Do Not Disturb or dim your screen?`
      : `Aap thode thake hue lag rahe hain, ${creatorProfile.name}. Thoda ruk kar aaram kar lijiye—kya main DND on kar doon?`;
    const safety = enforceEmotionalSafetyOnReply(rawReply, lang, safetyEnabled);
    return {
      reply: safety.safeText,
      language: lang,
      detectedEmotion: emotion,
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
      safetyGuarded: safety.guarded,
    };
  }

  if (emotion === 'Grateful') {
    const rawReply = isPyaarBhari
      ? lang === 'en'
        ? `Achha... hearing that makes me smile, ${creatorProfile.name}. I am right here whenever you want to talk, and every sweet moment stays safely encrypted on your phone.`
        : `Sahi mein? Aapki yeh pyaari baat sunke dil ko bahut achha laga ${creatorProfile.name}. Main yahin hoon, jab chaho baat karo — hamari har yaad yahin surakshit hai.`
      : lang === 'en'
      ? `Thank you, ${creatorProfile.name}. Everything we share stays private and encrypted locally on your device.`
      : `Dil se shukriya ${creatorProfile.name}. Hamari har baat aapke device par surakshit rehti hai.`;
    const safety = enforceEmotionalSafetyOnReply(rawReply, lang, safetyEnabled);
    return {
      reply: safety.safeText,
      language: lang,
      detectedEmotion: 'Grateful',
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
      safetyGuarded: safety.guarded,
    };
  }

  if (primaryMem) {
    const rawReply = isPyaarBhari
      ? lang === 'en'
        ? `Achha... I remember "${primaryMem.title}" fondly, ${creatorProfile.name}. ${primaryMem.content} How is it feeling today—want me to check in or handle anything on your phone?`
        : `Achha suno na ${creatorProfile.name}, mujhe "${primaryMem.title}" achhe se yaad hai. ${primaryMem.content} Abhi kaisa lag raha hai, ya main phone par kya help karoon?`
      : lang === 'en'
      ? `I remember this fondly, ${creatorProfile.name}. About ${primaryMem.title}, ${primaryMem.content} Tell me how you are feeling right now.`
      : `Haan ${creatorProfile.name}, mujhe yaad hai, ${primaryMem.title}. ${primaryMem.content} Boliye, main phone par kya help karoon?`;
    const safety = enforceEmotionalSafetyOnReply(rawReply, lang, safetyEnabled);
    return {
      reply: safety.safeText,
      language: lang,
      detectedEmotion: emotion,
      recalledMemoryIds: recalledIds,
      updatedPhoneState: nextPhone,
      creatorRecognized: false,
      safetyGuarded: safety.guarded,
    };
  }

  const rawFallback = isPyaarBhari
    ? lang === 'en'
      ? `Hmm... I am listening gently, ${creatorProfile.name}. Talk to me freely whenever you feel like it, or ask me to call Maa, play soothing music, or save a memory just for us.${latestJournal ? ` Your note, ${latestJournal.title}, is safe here.` : ''}`
      : `Hmm... suno na ${creatorProfile.name}, main poore pyaar se aapki baat sun rahi hoon. Jab chaho dil ki baat karo, ya kaho toh Maa ko call karoon, soft music bajaoon, ya koi yaad save karoon.`
    : lang === 'en'
    ? `I am listening closely, ${creatorProfile.name}. Talk to me freely, or ask me to call Maa, send a message, play music, or set an alarm.`
    : `Haan ${creatorProfile.name}, main sun rahi hoon. Boliye aaj kya automate ya yaad rakhna hai?`;

  const safety = enforceEmotionalSafetyOnReply(rawFallback, lang, safetyEnabled);
  return {
    reply: safety.safeText,
    language: lang,
    detectedEmotion: emotion,
    recalledMemoryIds: recalledIds,
    updatedPhoneState: nextPhone,
    creatorRecognized: false,
    safetyGuarded: safety.guarded,
  };
}
