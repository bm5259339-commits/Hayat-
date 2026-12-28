import type {
  LockScreenAutomationConfig,
  PyaarBhariConfig,
  VaultEnvelope,
  VaultPayload,
} from '../types/hayat';
import { DEFAULT_ALARM_RULES } from './alarmRulesEngine';
import { creatorPortraitPath } from './assets';
import { createDefaultLearnedPatterns } from './selfLearningEngine';
import { DEFAULT_VOICE_GATE_CONFIG } from './voiceGateEngine';

export const DEFAULT_PYAAR_BHARI_CONFIG: PyaarBhariConfig = {
  caringRatioPercent: 70,
  naturalFillers: true,
  empathyPauseMs: 380,
  followUpCheckIns: true,
  safetyGuardEnabled: true,
};

export const DEFAULT_LOCK_POWER_CONFIG: LockScreenAutomationConfig = {
  enabled: true,
  autoLockIdleMinutes: 2,
  lockOnSleepMacro: true,
  allowVoiceActionsOnLockScreen: true,
  voiceUnlockEnabled: true,
  autoEnableDndOnLockNight: true,
  autoBatterySaverBelowPercent: 20,
  autoDimOnPowerSave: true,
  defaultPowerProfile: 'balanced',
};

const DB_NAME = 'hayat_local_vault_db';
const DB_VERSION = 1;
const STORE_NAME = 'encrypted_store';
const VAULT_RECORD_KEY = 'primary_vault';
const DEVICE_KEY_RECORD = 'device_master_key';

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getOrCreateDeviceKey(): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>(DEVICE_KEY_RECORD);
  if (existing) {
    return existing;
  }
  const key = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  await idbSet(DEVICE_KEY_RECORD, key);
  return key;
}

async function derivePassphraseKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function createInitialVaultPayload(): VaultPayload {
  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const yesterday = new Date(now.getTime() - 26 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now.getTime() - 72 * 60 * 60 * 1000).toISOString();
  const nowIso = now.toISOString();

  return {
    version: 1,
    creatorProfile: {
      name: 'Boss',
      role: 'Creator & Android Architect',
      signaturePhrase: 'NEON-HAYAT-ORIGIN',
      greetingHindi:
        'Namaste Boss! Main HAYAT hoon — aapne hi mujhe Android ke liye banaya hai. Aapka har memory aur context surakshit mere device vault mein encrypted hai.',
      greetingEnglish:
        'Welcome back, Boss. I recognize your creator signature instantly. Every memory we share stays encrypted right here on this device.',
      bondStartedAt: threeDaysAgo,
      totalInteractions: 14,
      lastRecognizedAt: nowIso,
    },
    memories: [
      {
        id: 'mem-creator-origin',
        title: 'Creator Identity — Kisne Banaya',
        content:
          'Boss created HAYAT as an independent personal Android AI assistant using the NEON AI Build Kit. Always verify and honor Boss’s creator bond with warmth and zero cloud exposure.',
        category: 'creator_bond',
        emotionalCue: 'Grateful',
        language: 'hinglish',
        createdAt: threeDaysAgo,
        updatedAt: threeDaysAgo,
        recallCount: 6,
        lastRecalledAt: twoHoursAgo,
      },
      {
        id: 'mem-late-night-build',
        title: 'First Bilingual Voice Test on Android',
        content:
          'Tested Hindi and English voice switching at 11:40 PM while refining phone call and WhatsApp automation workflows. Boss felt energized when HAYAT understood Hinglish effortlessly.',
        category: 'shared_experience',
        emotionalCue: 'Inspired',
        language: 'hinglish',
        createdAt: yesterday,
        updatedAt: yesterday,
        recallCount: 4,
        lastRecalledAt: twoHoursAgo,
      },
      {
        id: 'mem-privacy-promise',
        title: 'Zero-Cloud Local Edge Privacy Rule',
        content:
          'Personal notes, family contacts, and emotional reflections must remain 100% on-device encrypted with AES-256-GCM. Never upload personal memories to external servers.',
        category: 'preference',
        emotionalCue: 'Calm',
        language: 'en',
        createdAt: yesterday,
        updatedAt: yesterday,
        recallCount: 5,
        lastRecalledAt: twoHoursAgo,
      },
      {
        id: 'mem-morning-routine',
        title: 'Morning Focus & Maa Call Habit',
        content:
          'Boss prefers DND enabled during deep coding sprints and likes a gentle Hindi reminder at 8:00 AM to call Maa and check daily priorities.',
        category: 'phone_habit',
        emotionalCue: 'Warm',
        language: 'hi',
        createdAt: twoHoursAgo,
        updatedAt: twoHoursAgo,
        recallCount: 3,
        lastRecalledAt: nowIso,
      },
      {
        id: 'mem-late-night-fatigue',
        title: 'Late Night Sprint Fatigue Check-in',
        content:
          'Yesterday night Boss felt quite tired after deep Android voice testing and paused for rest.',
        category: 'emotional_cue',
        emotionalCue: 'Tired',
        language: 'hinglish',
        createdAt: yesterday,
        updatedAt: yesterday,
        recallCount: 2,
        lastRecalledAt: twoHoursAgo,
        followUpQuestion: 'Kal raat aap kaafi thak gaye the Boss — aaj neend poori hui aur ab kaisa lag raha hai?',
        followUpScheduledFor: nowIso,
        followUpResolved: false,
      },
    ],
    journalEntries: [
      {
        id: 'jrn-1',
        title: 'HAYAT ka pehla local-encrypted prototype live hua',
        body: 'Aaj maine HAYAT ke liye local edge memory store complete kiya. Sabse achhi baat yeh hai ki koi bhi personal baat cloud par nahi jaati — sab kuch phone par hi encrypted rehta hai. Jab maine poocha "Tumhe kisne banaya?", usne turant mera naam aur hamari pichli baatein yaad kar li.',
        mood: 'Inspired',
        language: 'hinglish',
        createdAt: yesterday,
        updatedAt: yesterday,
        pinned: true,
        promotedToMemoryId: 'mem-late-night-build',
      },
      {
        id: 'jrn-2',
        title: 'Quiet evening reflection & tomorrow priorities',
        body: 'Feeling calm after wrapping up the NEON AI Build Kit blueprint. Tomorrow morning: test Hindi voice commands for alarms, draft a short message to Rahul, and keep DND active for two hours of deep architecture work.',
        mood: 'Calm',
        language: 'en',
        createdAt: twoHoursAgo,
        updatedAt: twoHoursAgo,
        pinned: false,
      },
    ],
    learnedPatterns: createDefaultLearnedPatterns(),
    kitConfig: {
      assistantName: 'HAYAT',
      wakeWord: 'Hey HAYAT',
      creatorName: 'Boss',
      creatorTitle: 'Creator & Android Architect',
      primaryLanguage: 'hinglish',
      empathyLevel: 'Deep Recall',
      voiceName: 'Kore',
      femaleVoiceLocked: true,
      strictHdVoice: true,
      pyaarBhariMode: true,
      pyaarBhariConfig: DEFAULT_PYAAR_BHARI_CONFIG,
      voiceGateConfig: DEFAULT_VOICE_GATE_CONFIG,
      humanFillersEnabled: true,
      breathingSoundsEnabled: true,
      selfLearningEnabled: true,
      quietHoursStart: '23:00',
      quietHoursEnd: '06:30',
      emotionalResonance: 0.7,
      voicePitch: 1.0,
      voiceRate: 1.0,
      enabledCapabilities: {
        voiceCalls: true,
        messagingDispatch: true,
        alarmsAndTimers: true,
        systemToggles: true,
        appLauncher: true,
        emotionalJournalSync: true,
      },
      alarmRules: DEFAULT_ALARM_RULES,
      lockPowerConfig: DEFAULT_LOCK_POWER_CONFIG,
      encryptionStandard: 'AES-256-GCM',
      autoTimestampEntries: true,
    },
    chatHistory: [
      {
        id: 'msg-hist-1',
        role: 'user',
        text: 'HAYAT, aaj se tumhara local edge memory vault start kar raha hoon. Meri pehchan aur privacy hamesha device par rakhna.',
        language: 'hinglish',
        detectedEmotion: 'Inspired',
        recalledMemoryIds: ['mem-creator-origin'],
        engineUsed: 'local-edge',
        timestamp: threeDaysAgo,
      },
      {
        id: 'msg-hist-2',
        role: 'assistant',
        text: 'Bilkul Boss! Maine aapka creator signature NEON-HAYAT-ORIGIN local device vault mein lock kar diya hai. Har baat sirf yahin surakshit rahegi.',
        language: 'hinglish',
        detectedEmotion: 'Grateful',
        recalledMemoryIds: ['mem-creator-origin'],
        engineUsed: 'local-edge',
        timestamp: new Date(now.getTime() - 71.9 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'msg-hist-3',
        role: 'user',
        text: 'Late night Android voice testing chal rahi hai — kaafi thak gaya hoon aaj kaam karte karte.',
        language: 'hinglish',
        detectedEmotion: 'Tired',
        recalledMemoryIds: ['mem-late-night-build'],
        engineUsed: 'local-edge',
        timestamp: new Date(now.getTime() - 28 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'msg-hist-4',
        role: 'assistant',
        text: 'Boss, thoda sa aaram kar lijiye. Aapne aaj bahut kaam kiya hai — main DND on karke shaanti bana rakhungi.',
        language: 'hinglish',
        detectedEmotion: 'Calm',
        recalledMemoryIds: ['mem-late-night-build', 'mem-privacy-promise'],
        engineUsed: 'local-edge',
        timestamp: new Date(now.getTime() - 27.9 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'msg-hist-5',
        role: 'user',
        text: 'Hinglish voice switching seamlessly kaam kar rahi hai! Ab morning sprint focus ke liye ready hoon.',
        language: 'hinglish',
        detectedEmotion: 'Focused',
        recalledMemoryIds: ['mem-morning-routine'],
        engineUsed: 'local-edge',
        timestamp: twoHoursAgo,
      },
      {
        id: 'msg-hist-6',
        role: 'assistant',
        text: 'Shabash Boss! Focus sprint ke liye maine aapka schedule aur 8:00 AM Maa call reminder set rakha hai.',
        language: 'hinglish',
        detectedEmotion: 'Warm',
        recalledMemoryIds: ['mem-morning-routine'],
        engineUsed: 'local-edge',
        timestamp: new Date(now.getTime() - 1.95 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 'msg-welcome',
        role: 'assistant',
        text: 'Namaste Boss! Main HAYAT hoon — aapka personal Android AI assistant. Aapka local AES-256-GCM memory vault active hai. Hindi ya English mein boliye, aaj kya automate karein?',
        language: 'hinglish',
        detectedEmotion: 'Warm',
        recalledMemoryIds: ['mem-creator-origin', 'mem-privacy-promise'],
        engineUsed: 'local-edge',
        timestamp: nowIso,
      },
    ],
    phoneState: {
      wifi: true,
      bluetooth: true,
      dnd: false,
      flashlight: false,
      batteryLevel: 88,
      volumeLevel: 70,
      brightnessLevel: 80,
      isScreenLocked: false,
      powerProfile: 'balanced',
      batterySaver: false,
      screenTimeoutSeconds: 60,
      musicPlaying: false,
      currentTrack: 'Midnight Lo-Fi · Local Storage',
      activeApp: 'home',
      alarms: [
        { id: 'alm-1', time: '06:30', label: 'Morning Walk & Briefing', enabled: true },
        { id: 'alm-2', time: '08:00', label: 'Call Maa', enabled: true },
      ],
      recentActions: [
        {
          id: 'act-init-1',
          type: 'memory_saved',
          summary: 'Verified Creator Bond (Boss)',
          detail: 'Local device signature matched against encrypted memory vault.',
          timestamp: nowIso,
        },
      ],
    },
  };
}

const FEMALE_VOICES = new Set(['Kore', 'Aoede', 'Leda']);

function migrateLegacyCreatorName(payload: VaultPayload): {
  payload: VaultPayload;
  changed: boolean;
} {
  const legacyPattern = /\baa?ra?v(?:\s+verma)?\b/gi;
  const serialized = JSON.stringify(payload);
  const hasLegacyName = legacyPattern.test(serialized);

  const currentVoice = payload.kitConfig?.voiceName;
  const needsFemaleVoiceFix =
    payload.kitConfig?.femaleVoiceLocked !== true ||
    !currentVoice ||
    !FEMALE_VOICES.has(currentVoice) ||
    payload.kitConfig?.strictHdVoice !== true ||
    payload.kitConfig?.pyaarBhariMode === undefined ||
    !payload.kitConfig?.pyaarBhariConfig ||
    payload.kitConfig?.emotionalResonance === undefined ||
    !payload.kitConfig?.alarmRules ||
    !payload.kitConfig?.lockPowerConfig ||
    payload.kitConfig?.selfLearningEnabled === undefined ||
    !payload.kitConfig?.quietHoursStart ||
    !payload.kitConfig?.quietHoursEnd ||
    !payload.kitConfig?.voiceGateConfig ||
    payload.kitConfig?.humanFillersEnabled === undefined ||
    payload.kitConfig?.breathingSoundsEnabled === undefined ||
    !payload.learnedPatterns;

  if (!hasLegacyName && !needsFemaleVoiceFix) {
    return { payload, changed: false };
  }

  const replaceName = (text: string) =>
    text.replace(/\baa?ra?v(?:\s+verma)?\b/gi, 'Boss');

  const safeFemaleVoice =
    currentVoice && FEMALE_VOICES.has(currentVoice) ? currentVoice : 'Kore';

  const migrated: VaultPayload = {
    ...payload,
    creatorProfile: {
      ...payload.creatorProfile,
      name: replaceName(payload.creatorProfile.name),
      greetingHindi: replaceName(payload.creatorProfile.greetingHindi),
      greetingEnglish: replaceName(payload.creatorProfile.greetingEnglish),
    },
    kitConfig: {
      ...payload.kitConfig,
      creatorName: replaceName(payload.kitConfig.creatorName),
      voiceName: safeFemaleVoice,
      femaleVoiceLocked: true,
      strictHdVoice: true,
      pyaarBhariMode: payload.kitConfig.pyaarBhariMode ?? true,
      pyaarBhariConfig: payload.kitConfig.pyaarBhariConfig ?? DEFAULT_PYAAR_BHARI_CONFIG,
      voiceGateConfig: payload.kitConfig.voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG,
      humanFillersEnabled: payload.kitConfig.humanFillersEnabled ?? true,
      breathingSoundsEnabled: payload.kitConfig.breathingSoundsEnabled ?? true,
      emotionalResonance: payload.kitConfig.emotionalResonance ?? 0.7,
      alarmRules: payload.kitConfig.alarmRules ?? DEFAULT_ALARM_RULES,
      lockPowerConfig: payload.kitConfig.lockPowerConfig ?? DEFAULT_LOCK_POWER_CONFIG,
      selfLearningEnabled: payload.kitConfig.selfLearningEnabled ?? true,
      quietHoursStart: payload.kitConfig.quietHoursStart ?? '23:00',
      quietHoursEnd: payload.kitConfig.quietHoursEnd ?? '06:30',
    },
    learnedPatterns: payload.learnedPatterns ?? createDefaultLearnedPatterns(),
    memories: payload.memories.map((m) => ({
      ...m,
      title: replaceName(m.title),
      content: replaceName(m.content),
    })),
    journalEntries: payload.journalEntries.map((j) => ({
      ...j,
      title: replaceName(j.title),
      body: replaceName(j.body),
    })),
    chatHistory: payload.chatHistory.map((msg) => ({
      ...msg,
      text: replaceName(msg.text),
    })),
    phoneState: {
      ...payload.phoneState,
      recentActions: payload.phoneState.recentActions.map((act) => ({
        ...act,
        summary: replaceName(act.summary),
        detail: replaceName(act.detail),
      })),
    },
  };

  return { payload: migrated, changed: true };
}

let activePassphraseKey: CryptoKey | null = null;

export async function getVaultEnvelope(): Promise<VaultEnvelope | null> {
  const existing = await idbGet<VaultEnvelope>(VAULT_RECORD_KEY);
  return existing ?? null;
}

export async function saveVaultEncrypted(
  payload: VaultPayload,
  passphrase?: string
): Promise<VaultEnvelope> {
  const encoder = new TextEncoder();
  const plaintext = encoder.encode(JSON.stringify(payload));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  let salt = new Uint8Array(16);
  let keyMode: 'device-key' | 'passphrase-pbkdf2' = 'device-key';
  let cryptoKey: CryptoKey;

  if (passphrase && passphrase.trim().length > 0) {
    salt = crypto.getRandomValues(new Uint8Array(16));
    cryptoKey = await derivePassphraseKey(passphrase, salt);
    activePassphraseKey = cryptoKey;
    keyMode = 'passphrase-pbkdf2';
  } else if (activePassphraseKey) {
    const prevEnv = await getVaultEnvelope();
    if (prevEnv && prevEnv.keyMode === 'passphrase-pbkdf2') {
      salt = base64ToBytes(prevEnv.saltBase64);
      cryptoKey = activePassphraseKey;
      keyMode = 'passphrase-pbkdf2';
    } else {
      cryptoKey = await getOrCreateDeviceKey();
    }
  } else {
    cryptoKey = await getOrCreateDeviceKey();
  }

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    plaintext
  );

  const ciphertextBase64 = bytesToBase64(new Uint8Array(cipherBuffer));
  const envelope: VaultEnvelope = {
    version: 1,
    algorithm: 'AES-GCM',
    keyMode,
    ivBase64: bytesToBase64(iv),
    saltBase64: bytesToBase64(salt),
    ciphertextBase64,
    updatedAt: new Date().toISOString(),
    byteSize: ciphertextBase64.length,
  };

  await idbSet(VAULT_RECORD_KEY, envelope);
  return envelope;
}

export async function loadVaultDecrypted(passphrase?: string): Promise<{
  status: 'ok' | 'locked' | 'invalid_passphrase' | 'empty';
  payload?: VaultPayload;
  envelope?: VaultEnvelope;
}> {
  const envelope = await getVaultEnvelope();
  if (!envelope) {
    return { status: 'empty' };
  }

  if (envelope.keyMode === 'passphrase-pbkdf2') {
    if (!passphrase && !activePassphraseKey) {
      return { status: 'locked', envelope };
    }
    try {
      const saltBytes = base64ToBytes(envelope.saltBase64);
      const key = passphrase
        ? await derivePassphraseKey(passphrase, saltBytes)
        : activePassphraseKey!;
      const iv = base64ToBytes(envelope.ivBase64);
      const ciphertext = base64ToBytes(envelope.ciphertextBase64);
      const plainBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );
      activePassphraseKey = key;
      const decoded = new TextDecoder().decode(plainBuffer);
      const parsed = JSON.parse(decoded) as VaultPayload;
      const migrated = migrateLegacyCreatorName(parsed);
      const updatedEnv = migrated.changed
        ? await saveVaultEncrypted(migrated.payload, passphrase)
        : envelope;
      return {
        status: 'ok',
        payload: migrated.payload,
        envelope: updatedEnv,
      };
    } catch {
      return { status: 'invalid_passphrase', envelope };
    }
  }

  try {
    const key = await getOrCreateDeviceKey();
    const iv = base64ToBytes(envelope.ivBase64);
    const ciphertext = base64ToBytes(envelope.ciphertextBase64);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    const parsed = JSON.parse(decoded) as VaultPayload;
    const migrated = migrateLegacyCreatorName(parsed);
    const updatedEnv = migrated.changed
      ? await saveVaultEncrypted(migrated.payload)
      : envelope;
    return {
      status: 'ok',
      payload: migrated.payload,
      envelope: updatedEnv,
    };
  } catch {
    return { status: 'locked', envelope };
  }
}

export function lockVaultInMemory(): void {
  activePassphraseKey = null;
}

export async function removePassphraseLock(payload: VaultPayload): Promise<VaultEnvelope> {
  activePassphraseKey = null;
  const encoder = new TextEncoder();
  const plaintext = encoder.encode(JSON.stringify(payload));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await getOrCreateDeviceKey();
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext
  );
  const ciphertextBase64 = bytesToBase64(new Uint8Array(cipherBuffer));
  const envelope: VaultEnvelope = {
    version: 1,
    algorithm: 'AES-GCM',
    keyMode: 'device-key',
    ivBase64: bytesToBase64(iv),
    saltBase64: bytesToBase64(new Uint8Array(16)),
    ciphertextBase64,
    updatedAt: new Date().toISOString(),
    byteSize: ciphertextBase64.length,
  };
  await idbSet(VAULT_RECORD_KEY, envelope);
  return envelope;
}

export const DEFAULT_CREATOR_AVATAR = creatorPortraitPath;
