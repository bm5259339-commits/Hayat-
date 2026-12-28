export type AppSection = 'assistant' | 'memories' | 'journal' | 'buildkit';

export type EngineMode = 'local-edge' | 'gemini-neural';

export type LanguageCode = 'hi' | 'en' | 'hinglish';

export type EmotionCue =
  | 'Warm'
  | 'Focused'
  | 'Calm'
  | 'Inspired'
  | 'Reflective'
  | 'Grateful'
  | 'Tired';

export type MemoryCategory =
  | 'creator_bond'
  | 'shared_experience'
  | 'emotional_cue'
  | 'preference'
  | 'phone_habit';

export interface CreatorProfile {
  name: string;
  role: string;
  signaturePhrase: string;
  greetingHindi: string;
  greetingEnglish: string;
  bondStartedAt: string;
  totalInteractions: number;
  lastRecognizedAt: string;
}

export interface MemoryEntry {
  id: string;
  title: string;
  content: string;
  category: MemoryCategory;
  emotionalCue: EmotionCue;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
  recallCount: number;
  lastRecalledAt: string | null;
  followUpQuestion?: string;
  followUpScheduledFor?: string;
  followUpResolved?: boolean;
}

export interface JournalEntry {
  id: string;
  title: string;
  body: string;
  mood: EmotionCue;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  promotedToMemoryId?: string;
}

export interface PhoneAlarm {
  id: string;
  time: string;
  label: string;
  enabled: boolean;
}

export interface ExecutedPhoneAction {
  id: string;
  type:
    | 'call'
    | 'message'
    | 'alarm'
    | 'toggle'
    | 'app_launch'
    | 'media'
    | 'device_setting'
    | 'lock_screen'
    | 'power'
    | 'memory_saved'
    | 'workflow';
  summary: string;
  detail: string;
  timestamp: string;
}

export interface PhoneState {
  wifi: boolean;
  bluetooth: boolean;
  dnd: boolean;
  flashlight: boolean;
  batteryLevel: number;
  volumeLevel?: number;
  brightnessLevel?: number;
  isScreenLocked?: boolean;
  powerProfile?: 'balanced' | 'battery_saver' | 'performance' | 'ultra_standby';
  batterySaver?: boolean;
  screenTimeoutSeconds?: number;
  musicPlaying?: boolean;
  currentTrack?: string;
  activeNavigation?: string;
  lastCapturedPhotoAt?: string;
  activeApp: 'home' | 'dialer' | 'messages' | 'camera' | 'maps' | 'music' | 'notes';
  alarms: PhoneAlarm[];
  recentActions: ExecutedPhoneAction[];
  lastDispatch?: {
    channel: 'WhatsApp' | 'SMS' | 'Call';
    recipient: string;
    message?: string;
    timestamp: string;
  };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: LanguageCode;
  detectedEmotion: EmotionCue;
  recalledMemoryIds: string[];
  executedAction?: ExecutedPhoneAction;
  engineUsed: EngineMode;
  timestamp: string;
  safetyGuarded?: boolean;
  pinnedToMemory?: boolean;
}

export type VoicePersona =
  | 'Kore'
  | 'Aoede'
  | 'Leda'
  | 'Zephyr'
  | 'Puck'
  | 'Charon'
  | 'Fenrir';

export type AlarmTimeCondition =
  | 'time_range'
  | 'exact_time'
  | 'before_time'
  | 'after_time';

export type AlarmRuleActionType =
  | 'set_volume'
  | 'set_brightness'
  | 'launch_app'
  | 'toggle_setting'
  | 'media';

export interface AlarmAutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  condition: AlarmTimeCondition;
  timeValue: string;
  endTimeValue?: string;
  actionType: AlarmRuleActionType;
  actionTarget: string;
  actionDetail?: string;
  createdAt: string;
}

export interface PyaarBhariConfig {
  caringRatioPercent: number;
  naturalFillers: boolean;
  empathyPauseMs: number;
  followUpCheckIns: boolean;
  safetyGuardEnabled: boolean;
}

export type LearningDomain =
  | 'routine'
  | 'vocabulary'
  | 'emotion'
  | 'timing'
  | 'preference';

export type LearningType = 'implicit' | 'explicit' | 'feedback';

export interface LearnedPattern {
  id: string;
  domain: LearningDomain;
  learningType: LearningType;
  key: string;
  summary: string;
  preferredBehavior: string;
  confidence: number;
  reinforcementCount: number;
  lastReinforcedAt: string;
  createdAt: string;
  decayExempt?: boolean;
}

export type VoiceGateStrictness = 'balanced' | 'strict' | 'ultra';

export type VoiceGateVerdict =
  | 'female_human'
  | 'male_voice'
  | 'robot_or_replay_spoof'
  | 'unclear_noise';

export interface VoiceGateAnalysis {
  passed: boolean;
  verdict: VoiceGateVerdict;
  pitchHz: number;
  formantScore: number;
  spectralFlatness: number;
  jitterPercent: number;
  breathLivenessScore: number;
  confidence: number;
  refusalMessage?: string;
  timestamp: string;
}

export interface VoiceGateConfig {
  femaleOnlyEnabled: boolean;
  antiSpoofEnabled: boolean;
  strictness: VoiceGateStrictness;
  minFemalePitchHz: number;
  maxFemalePitchHz: number;
  blockRecordedAudio: boolean;
  speakPoliteRefusal: boolean;
}

export interface NeonKitConfig {
  assistantName: string;
  wakeWord: string;
  creatorName: string;
  creatorTitle: string;
  primaryLanguage: LanguageCode;
  empathyLevel: 'Balanced' | 'Deep Recall' | 'Concise';
  voiceName?: VoicePersona;
  femaleVoiceLocked?: boolean;
  strictHdVoice?: boolean;
  pyaarBhariMode?: boolean;
  pyaarBhariConfig?: PyaarBhariConfig;
  voiceGateConfig?: VoiceGateConfig;
  humanFillersEnabled?: boolean;
  breathingSoundsEnabled?: boolean;
  selfLearningEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  emotionalResonance?: number;
  voicePitch: number;
  voiceRate: number;
  enabledCapabilities: {
    voiceCalls: boolean;
    messagingDispatch: boolean;
    alarmsAndTimers: boolean;
    systemToggles: boolean;
    appLauncher: boolean;
    emotionalJournalSync: boolean;
  };
  alarmRules?: AlarmAutomationRule[];
  lockPowerConfig?: LockScreenAutomationConfig;
  encryptionStandard: 'AES-256-GCM';
  autoTimestampEntries: boolean;
}

export type PowerProfileMode =
  | 'balanced'
  | 'battery_saver'
  | 'performance'
  | 'ultra_standby';

export interface LockScreenAutomationConfig {
  enabled: boolean;
  autoLockIdleMinutes: number;
  lockOnSleepMacro: boolean;
  allowVoiceActionsOnLockScreen: boolean;
  voiceUnlockEnabled: boolean;
  autoEnableDndOnLockNight: boolean;
  autoBatterySaverBelowPercent: number;
  autoDimOnPowerSave: boolean;
  defaultPowerProfile: PowerProfileMode;
}

export interface VaultPayload {
  version: number;
  creatorProfile: CreatorProfile;
  memories: MemoryEntry[];
  journalEntries: JournalEntry[];
  learnedPatterns?: LearnedPattern[];
  kitConfig: NeonKitConfig;
  chatHistory: ChatMessage[];
  phoneState: PhoneState;
}

export interface VaultEnvelope {
  version: number;
  algorithm: 'AES-GCM';
  keyMode: 'device-key' | 'passphrase-pbkdf2';
  ivBase64: string;
  saltBase64: string;
  ciphertextBase64: string;
  updatedAt: string;
  byteSize: number;
}
