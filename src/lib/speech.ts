import type { EmotionCue, LanguageCode, VoicePersona } from '../types/hayat';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const FEMALE_VOICE_PERSONAS: VoicePersona[] = ['Kore', 'Aoede', 'Leda'];

export function ensureFemaleVoice(voice?: VoicePersona | string): VoicePersona {
  if (voice === 'Kore' || voice === 'Aoede' || voice === 'Leda') {
    return voice;
  }
  return 'Kore';
}

export interface ResonanceProsody {
  emotion: EmotionCue;
  resonance: number;
  effectivePitch: number;
  effectiveRate: number;
  detuneCents: number;
  toneHint: string;
}

const EMOTION_PROSODY_PROFILE: Record<
  EmotionCue,
  { rateDelta: number; pitchDelta: number; detuneCents: number; toneHint: string }
> = {
  Inspired: {
    rateDelta: 0.06,
    pitchDelta: 0.04,
    detuneCents: 35,
    toneHint: 'bright, uplifting, and energized',
  },
  Grateful: {
    rateDelta: -0.02,
    pitchDelta: 0.03,
    detuneCents: 22,
    toneHint: 'heartfelt, affectionate, and deeply appreciative',
  },
  Warm: {
    rateDelta: 0.0,
    pitchDelta: 0.015,
    detuneCents: 12,
    toneHint: 'warm, natural, and reassuringly close',
  },
  Focused: {
    rateDelta: 0.03,
    pitchDelta: 0.0,
    detuneCents: 0,
    toneHint: 'clear, poised, and steady',
  },
  Calm: {
    rateDelta: -0.05,
    pitchDelta: -0.02,
    detuneCents: -18,
    toneHint: 'unhurried, soft, and soothing',
  },
  Reflective: {
    rateDelta: -0.06,
    pitchDelta: -0.025,
    detuneCents: -24,
    toneHint: 'thoughtful, gentle, and intimate',
  },
  Tired: {
    rateDelta: -0.08,
    pitchDelta: -0.035,
    detuneCents: -35,
    toneHint: 'tender, slow-paced, and extra comforting',
  },
};

export function computeResonanceProsody(options: {
  emotion?: EmotionCue;
  emotionalResonance?: number;
  basePitch?: number;
  baseRate?: number;
}): ResonanceProsody {
  const emotion: EmotionCue =
    options.emotion && EMOTION_PROSODY_PROFILE[options.emotion] ? options.emotion : 'Warm';
  const resonance = Math.min(1, Math.max(0, options.emotionalResonance ?? 0.7));
  const basePitch = options.basePitch ?? 1.0;
  const baseRate = options.baseRate ?? 1.0;
  const profile = EMOTION_PROSODY_PROFILE[emotion];

  const effectiveRate = Math.min(
    1.22,
    Math.max(0.84, Number((baseRate + profile.rateDelta * resonance).toFixed(3)))
  );
  const effectivePitch = Math.min(
    1.15,
    Math.max(0.9, Number((basePitch + profile.pitchDelta * resonance).toFixed(3)))
  );
  const detuneCents = Math.round(profile.detuneCents * resonance);

  return {
    emotion,
    resonance,
    effectivePitch,
    effectiveRate,
    detuneCents,
    toneHint: profile.toneHint,
  };
}

let sharedTtsAudioCtx: AudioContext | null = null;
let sharedTtsSmoothOutput: AudioNode | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeGainNode: GainNode | null = null;
let activeAudioElement: HTMLAudioElement | null = null;

function getOrCreateTtsAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedTtsAudioCtx || sharedTtsAudioCtx.state === 'closed') {
    sharedTtsAudioCtx = new AudioContext({ sampleRate: 24000 });
    sharedTtsSmoothOutput = null;
  }
  return sharedTtsAudioCtx;
}

function getOrCreateTtsSmoothOutput(ctx: AudioContext): AudioNode {
  if (sharedTtsSmoothOutput) return sharedTtsSmoothOutput;

  // Natural human female chest warmth + gentle de-hiss + subtle vocal leveling
  const warmthEq = ctx.createBiquadFilter();
  warmthEq.type = 'peaking';
  warmthEq.frequency.value = 210;
  warmthEq.Q.value = 0.85;
  warmthEq.gain.value = 2.0;

  const smoothLowpass = ctx.createBiquadFilter();
  smoothLowpass.type = 'lowpass';
  smoothLowpass.frequency.value = 11400;
  smoothLowpass.Q.value = 0.65;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -19;
  compressor.knee.value = 22;
  compressor.ratio.value = 2.4;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.2;

  warmthEq.connect(smoothLowpass);
  smoothLowpass.connect(compressor);
  compressor.connect(ctx.destination);
  sharedTtsSmoothOutput = warmthEq;
  return warmthEq;
}

/**
 * Must be called synchronously inside user gesture handlers (click/submit)
 * so async Gemini 24kHz WAV responses never get blocked by browser autoplay policies.
 */
export function unlockAudioPlayback(): void {
  const ctx = getOrCreateTtsAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume();
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as Record<string, unknown>;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

export function startVoiceRecognition(options: {
  lang: 'hi-IN' | 'en-IN';
  onResult: (transcript: string) => void;
  onError: (reason: string) => void;
  onEnd: () => void;
}): () => void {
  const win = window as unknown as Record<string, new () => SpeechRecognitionLike>;
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Ctor) {
    options.onError('Speech recognition is not supported in this browser.');
    options.onEnd();
    return () => {};
  }

  const recognition = new Ctor();
  recognition.lang = options.lang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const result = event.results[0];
    if (result && result[0]?.transcript) {
      options.onResult(result[0].transcript);
    }
  };

  recognition.onerror = (event) => {
    options.onError(event.error || 'Voice capture failed');
  };

  recognition.onend = () => {
    options.onEnd();
  };

  recognition.start();
  return () => {
    try {
      recognition.stop();
    } catch {
      // Ignore already-stopped recognition
    }
  };
}

export function stopSpeaking(): void {
  if (activeGainNode && sharedTtsAudioCtx) {
    try {
      const now = sharedTtsAudioCtx.currentTime;
      activeGainNode.gain.cancelScheduledValues(now);
      activeGainNode.gain.setValueAtTime(activeGainNode.gain.value, now);
      activeGainNode.gain.linearRampToValueAtTime(0, now + 0.015);
    } catch {
      // Ignore fade-out failure
    }
    activeGainNode = null;
  }
  if (activeBufferSource) {
    try {
      activeBufferSource.stop();
      activeBufferSource.disconnect();
    } catch {
      // Ignore already stopped
    }
    activeBufferSource = null;
  }
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore
    }
    activeAudioElement = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

function pickBestFemaleDeviceVoice(language: LanguageCode): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const targetPrefix = language === 'en' ? 'en' : 'hi';
  const femalePreferredHints = [
    'Swara',
    'Neerja',
    'Google हिन्दी',
    'Heera',
    'Kalpana',
    'Aria',
    'Samantha',
    'Victoria',
    'Zira',
    'Google UK English Female',
    'Natural',
  ];

  for (const nameHint of femalePreferredHints) {
    const found = voices.find(
      (v) => v.name.includes(nameHint) && v.lang.toLowerCase().startsWith(targetPrefix)
    );
    if (found) return found;
  }

  for (const nameHint of femalePreferredHints) {
    const foundAny = voices.find((v) => v.name.includes(nameHint));
    if (foundAny) return foundAny;
  }

  return (
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix) && !v.localService) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix)) ||
    null
  );
}

export function speakLocalNaturalVoice(
  text: string,
  language: LanguageCode,
  pitch = 1.04,
  rate = 1.0
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    stopSpeaking();
    const cleanText = text.replace(/[*_`#>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanText) return;
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const bestVoice = pickBestFemaleDeviceVoice(language);
    if (bestVoice) {
      utterance.voice = bestVoice;
      utterance.lang = bestVoice.lang;
    } else {
      utterance.lang = language === 'en' ? 'en-IN' : 'hi-IN';
    }
    utterance.pitch = Math.min(1.12, Math.max(0.95, pitch));
    utterance.rate = Math.min(1.06, Math.max(0.92, rate));
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore synthesis failures
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function playSoftHumanBreath(ctx: AudioContext, destination: AudioNode, delaySec = 0): void {
  try {
    const durationSec = 0.22;
    const frameCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered pink-like vocal inhalation noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < frameCount; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const env = Math.sin((Math.PI * i) / frameCount);
      data[i] = (b0 + b1 + b2) * env * 0.18;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const vocalTrackBand = ctx.createBiquadFilter();
    vocalTrackBand.type = 'bandpass';
    vocalTrackBand.frequency.value = 920;
    vocalTrackBand.Q.value = 0.95;

    const gain = ctx.createGain();
    gain.gain.value = 0.16;

    src.connect(vocalTrackBand);
    vocalTrackBand.connect(gain);
    gain.connect(destination);

    src.start(ctx.currentTime + delaySec);
  } catch {
    // Ignore optional breath synthesis error
  }
}

function formatTextForSmoothSpeech(
  raw: string,
  pyaarBhariMode = true,
  empathyPauseMs = 380,
  humanFillersEnabled = true,
  language: LanguageCode = 'hinglish'
): string {
  let cleaned = raw
    .replace(/[*_`#>]/g, ' ')
    .replace(/\s*[—–·|]\s*/g, ', ')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  if (
    humanFillersEnabled &&
    pyaarBhariMode &&
    !/^(achha|hmm|suno|arre|sahi mein|haan|namaste|good morning|shubh|sorry|maaf|hey|hello)/i.test(
      cleaned
    )
  ) {
    cleaned = language === 'en' ? `Hmm... ${cleaned}` : `Suno na... ${cleaned}`;
  }

  if (pyaarBhariMode && empathyPauseMs >= 250) {
    // Soft 300-500ms conversational empathy pause after natural Hinglish/English fillers
    cleaned = cleaned.replace(
      /\b(Achha|Hmm|Suno na|Arre|Sahi mein|Maaf kijiye|Excuse me)\b([,!?]?)\s*/gi,
      (_match, word: string, punct: string) => `${word}${punct || '...'} `
    );
  }

  return cleaned;
}

export async function speakGeminiClearVoice(options: {
  text: string;
  voiceName?: VoicePersona;
  language: LanguageCode;
  emotion?: EmotionCue;
  emotionalResonance?: number;
  pyaarBhariMode?: boolean;
  humanFillersEnabled?: boolean;
  breathingSoundsEnabled?: boolean;
  empathyPauseMs?: number;
  fallbackPitch?: number;
  fallbackRate?: number;
  preferGemini?: boolean;
  strictHdVoice?: boolean;
  onError?: (message: string) => void;
}): Promise<'gemini-tts' | 'device-voice' | 'error'> {
  const {
    text,
    voiceName = 'Kore',
    language,
    emotion = 'Warm',
    emotionalResonance = 0.7,
    pyaarBhariMode = true,
    humanFillersEnabled = true,
    breathingSoundsEnabled = true,
    empathyPauseMs = 380,
    fallbackPitch = 1.0,
    fallbackRate = 1.0,
    preferGemini = true,
    strictHdVoice = true,
    onError,
  } = options;

  stopSpeaking();

  const femaleVoice = ensureFemaleVoice(voiceName);
  const smoothText = formatTextForSmoothSpeech(
    text,
    pyaarBhariMode,
    empathyPauseMs,
    humanFillersEnabled,
    language
  );
  if (!smoothText) return 'error';

  const prosody = computeResonanceProsody({
    emotion,
    emotionalResonance,
    basePitch: fallbackPitch,
    baseRate: fallbackRate,
  });

  if (!preferGemini) {
    speakLocalNaturalVoice(smoothText, language, prosody.effectivePitch, prosody.effectiveRate);
    return 'device-voice';
  }

  try {
    const res = await fetch('/api/hayat/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: smoothText,
        voiceName: femaleVoice,
        language,
        emotion: prosody.emotion,
        emotionalResonance: prosody.resonance,
        pyaarBhariMode,
        humanFillersEnabled,
        breathingSoundsEnabled,
        empathyPauseMs,
        femaleVoiceLocked: true,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg =
        (errData?.message as string) ||
        'Gemini HD Voice request failed. Check Settings > Secrets.';
      onError?.(msg);
      if (!strictHdVoice) {
        speakLocalNaturalVoice(smoothText, language, prosody.effectivePitch, prosody.effectiveRate);
        return 'device-voice';
      }
      return 'error';
    }

    const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64) {
      onError?.('Gemini HD Voice returned empty audio.');
      if (!strictHdVoice) {
        speakLocalNaturalVoice(smoothText, language, prosody.effectivePitch, prosody.effectiveRate);
        return 'device-voice';
      }
      return 'error';
    }

    // Play native 24kHz neural WAV untouched (1.0x rate, 0 detune) so human female formants remain pure with zero robotic phase artifacts
    const ctx = getOrCreateTtsAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const wavBuffer = base64ToArrayBuffer(data.audioBase64);
        const audioBuffer = await ctx.decodeAudioData(wavBuffer);
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.playbackRate.value = 1.0;
        if ('detune' in source) {
          source.detune.value = 0;
        }

        const envGain = ctx.createGain();
        const smoothBus = getOrCreateTtsSmoothOutput(ctx);
        const sentenceCount = smoothText.split(/[.!?।]+/).filter((s) => s.trim().length > 0).length;
        const breathLeadSec = breathingSoundsEnabled ? 0.14 : 0;

        if (breathingSoundsEnabled) {
          playSoftHumanBreath(ctx, smoothBus, 0);
          if (sentenceCount >= 3 && audioBuffer.duration > 4.2) {
            playSoftHumanBreath(ctx, smoothBus, audioBuffer.duration * 0.52);
          }
        }

        const startAt = ctx.currentTime + breathLeadSec;
        const dur = audioBuffer.duration;
        envGain.gain.setValueAtTime(0.001, startAt);
        envGain.gain.linearRampToValueAtTime(1.0, startAt + Math.min(0.015, dur * 0.2));
        if (dur > 0.05) {
          envGain.gain.setValueAtTime(1.0, startAt + dur - 0.018);
          envGain.gain.linearRampToValueAtTime(0.001, startAt + dur);
        }

        source.connect(envGain);
        envGain.connect(smoothBus);

        activeBufferSource = source;
        activeGainNode = envGain;
        source.onended = () => {
          if (activeBufferSource === source) {
            activeBufferSource = null;
            activeGainNode = null;
          }
        };
        source.start(startAt);
        return 'gemini-tts';
      } catch {
        // Fallback to HTMLAudioElement if decodeAudioData fails
      }
    }

    const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
    activeAudioElement = audio;
    await audio.play();
    return 'gemini-tts';
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : 'Unable to play Gemini HD Voice.';
    onError?.(msg);
    if (!strictHdVoice) {
      speakLocalNaturalVoice(text, language, prosody.effectivePitch, prosody.effectiveRate);
      return 'device-voice';
    }
    return 'error';
  }
}
