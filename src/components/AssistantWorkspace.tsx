import {
  CheckCircle2,
  Cpu,
  Heart,
  Lock,
  Play,
  Power,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unlock,
  UserCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  DEFAULT_CREATOR_AVATAR,
  DEFAULT_LOCK_POWER_CONFIG,
  DEFAULT_PYAAR_BHARI_CONFIG,
} from '../lib/cryptoVault';
import { getAssistantMoodMeta } from '../lib/edgeEngine';
import { findProactiveFollowUp } from '../lib/emotionalFollowUp';
import { computeResonanceProsody, ensureFemaleVoice } from '../lib/speech';
import { DEFAULT_VOICE_GATE_CONFIG } from '../lib/voiceGateEngine';
import type {
  ChatMessage,
  CreatorProfile,
  EmotionCue,
  EngineMode,
  LanguageCode,
  LearnedPattern,
  LockScreenAutomationConfig,
  MemoryEntry,
  NeonKitConfig,
  PhoneState,
  PowerProfileMode,
  PyaarBhariConfig,
  VaultEnvelope,
  VoiceGateAnalysis,
  VoiceGateConfig,
  VoicePersona,
} from '../types/hayat';
import { AndroidPhoneSimulator } from './AndroidPhoneSimulator';
import { EmotionalSupportPanel } from './EmotionalSupportPanel';
import { EmotionalTrendsChart } from './EmotionalTrendsChart';
import type { SpectrumSnapshot } from './LiveAudioWaveform';
import { SelfLearningPanel } from './SelfLearningPanel';
import { VoiceGatePanel } from './VoiceGatePanel';

interface AssistantWorkspaceProps {
  kitConfig: NeonKitConfig;
  creatorProfile: CreatorProfile;
  memories: MemoryEntry[];
  messages: ChatMessage[];
  phoneState: PhoneState;
  engineMode: EngineMode;
  onChangeEngineMode: (mode: EngineMode) => void;
  isProcessing: boolean;
  engineError: string | null;
  voiceEnabled: boolean;
  liveStatus: 'idle' | 'connecting' | 'connected' | 'closed' | 'error';
  isLiveSpeaking: boolean;
  liveInputTranscript: string;
  liveOutputTranscript: string;
  getLiveSpectrum: (barCount: number) => SpectrumSnapshot;
  onChangeVoiceName: (voice: VoicePersona) => void;
  onToggleStrictHdVoice: () => void;
  onTogglePyaarBhariMode: () => void;
  onChangeEmotionalResonance: (resonance: number) => void;
  onTestSystemCoreVoice: () => void;
  onToggleLiveVoice: () => void;
  onToggleVoice: () => void;
  onReplayMessageVoice: (msg: ChatMessage) => void;
  onSendMessage: (text: string) => void;
  onToggleHardware: (key: 'wifi' | 'bluetooth' | 'dnd' | 'flashlight') => void;
  onSwitchApp: (app: PhoneState['activeApp']) => void;
  onControlAndroid: (action: string, target?: string, detail?: string) => void;
  onUpdateLockPowerConfig: (config: LockScreenAutomationConfig) => void;
  onUpdatePyaarBhariConfig: (config: PyaarBhariConfig) => void;
  onPinChatMessage: (msg: ChatMessage) => void;
  onResolveFollowUp: (memoryId: string, respondText?: string) => void;
  onSpeakComfort: (text: string, language: LanguageCode) => void;
  onSavePrivateFeeling: (payload: {
    title: string;
    body: string;
    mood: EmotionCue;
    language: LanguageCode;
  }) => void;
  onUpdateCreator: (updated: CreatorProfile) => void;
  onNavigateMemories: () => void;
  learnedPatterns: LearnedPattern[];
  onToggleSelfLearning: () => void;
  onUpdateQuietHours: (start: string, end: string) => void;
  onUpdateLearnedPattern: (id: string, patch: Partial<LearnedPattern>) => void;
  onDeleteLearnedPattern: (id: string) => void;
  onRunPatternDecay: () => void;
  lastVoiceGateAnalysis: VoiceGateAnalysis | null;
  onUpdateVoiceGateConfig: (next: VoiceGateConfig) => void;
  onToggleHumanFillers: () => void;
  onToggleBreathingSounds: () => void;
  onRecordVoiceGateAnalysis: (analysis: VoiceGateAnalysis, triggerRefusalSpeech?: boolean) => void;
  vaultEnvelope: VaultEnvelope | null;
}

const WORKFLOW_ROUTINES: {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
}[] = [
  {
    id: 'wf-creator',
    title: '01. Creator Recognition Check',
    subtitle: 'Verify "Kisne Banaya" signature against local encrypted profile',
    prompt: 'Tumhe kisne banaya? Meri pehchan aur hamari pichli yaadein batao.',
  },
  {
    id: 'wf-drive',
    title: '02. Hands-Free Driving Macro',
    subtitle: 'Enable Bluetooth, launch Maps navigation, and start Music playback automatically',
    prompt: 'Activate driving mode',
  },
  {
    id: 'wf-focus',
    title: '03. Deep Focus Android Routine',
    subtitle: 'Enable DND, pause distractions, and log focus intention',
    prompt: 'Turn on Do Not Disturb and remember that I am starting a 90-minute Android coding sprint.',
  },
  {
    id: 'wf-comm',
    title: '04. Bilingual Call & WhatsApp Dispatch',
    subtitle: 'Simulate family check-in message in natural Hinglish',
    prompt: 'WhatsApp Maa saying Main abhi kaam khatam karke 8 baje ghar pahunchunga',
  },
  {
    id: 'wf-night',
    title: '05. Night Reflection & Sleep Mode',
    subtitle: 'Dim screen to 20%, enable DND, pause music, and schedule morning alarm',
    prompt: 'Activate sleep mode',
  },
];

export function AssistantWorkspace({
  kitConfig,
  creatorProfile,
  memories,
  messages,
  phoneState,
  engineMode,
  onChangeEngineMode,
  isProcessing,
  engineError,
  voiceEnabled,
  liveStatus,
  isLiveSpeaking,
  liveInputTranscript,
  liveOutputTranscript,
  getLiveSpectrum,
  onChangeVoiceName,
  onToggleStrictHdVoice,
  onTogglePyaarBhariMode,
  onChangeEmotionalResonance,
  onTestSystemCoreVoice,
  onToggleLiveVoice,
  onToggleVoice,
  onReplayMessageVoice,
  onSendMessage,
  onToggleHardware,
  onSwitchApp,
  onControlAndroid,
  onUpdateLockPowerConfig,
  onUpdatePyaarBhariConfig,
  onPinChatMessage,
  onResolveFollowUp,
  onSpeakComfort,
  onSavePrivateFeeling,
  onUpdateCreator,
  onNavigateMemories,
  learnedPatterns,
  onToggleSelfLearning,
  onUpdateQuietHours,
  onUpdateLearnedPattern,
  onDeleteLearnedPattern,
  onRunPatternDecay,
  lastVoiceGateAnalysis,
  onUpdateVoiceGateConfig,
  onToggleHumanFillers,
  onToggleBreathingSounds,
  onRecordVoiceGateAnalysis,
  vaultEnvelope,
}: AssistantWorkspaceProps) {
  const [editingCreator, setEditingCreator] = useState(false);
  const [draftName, setDraftName] = useState(creatorProfile.name);
  const [draftRole, setDraftRole] = useState(creatorProfile.role);
  const [draftSignature, setDraftSignature] = useState(creatorProfile.signaturePhrase);
  const [portraitLoadFailed, setPortraitLoadFailed] = useState(false);

  const isPyaarBhari = kitConfig.pyaarBhariMode ?? true;
  const pyaarCfg = kitConfig.pyaarBhariConfig ?? DEFAULT_PYAAR_BHARI_CONFIG;
  const lastMessage = messages[messages.length - 1];
  const assistantMood = getAssistantMoodMeta(lastMessage?.detectedEmotion, isPyaarBhari);
  const resonanceFactor = kitConfig.emotionalResonance ?? 0.7;
  const liveProsody = computeResonanceProsody({
    emotion: assistantMood.emotion,
    emotionalResonance: resonanceFactor,
    basePitch: kitConfig.voicePitch,
    baseRate: kitConfig.voiceRate,
  });

  const activeFollowUp = isPyaarBhari
    ? findProactiveFollowUp({
        memories,
        chatHistory: messages,
        creatorName: creatorProfile.name,
        language: kitConfig.primaryLanguage,
        followUpEnabled: pyaarCfg.followUpCheckIns,
      })
    : null;

  const lockPower = kitConfig.lockPowerConfig ?? DEFAULT_LOCK_POWER_CONFIG;
  const activePowerProfile: PowerProfileMode = phoneState.powerProfile ?? 'balanced';
  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const recalledMemories = lastAssistantMsg
    ? memories.filter((m) => lastAssistantMsg.recalledMemoryIds.includes(m.id))
    : memories.slice(0, 2);

  const handleSaveCreator = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCreator({
      ...creatorProfile,
      name: draftName.trim() || creatorProfile.name,
      role: draftRole.trim() || creatorProfile.role,
      signaturePhrase: draftSignature.trim() || creatorProfile.signaturePhrase,
      greetingHindi: `Namaste ${draftName.trim() || creatorProfile.name}! Main ${kitConfig.assistantName} hoon — aapne hi mujhe banaya hai. Aapka har memory local device vault mein encrypted hai.`,
      greetingEnglish: `Welcome back, ${draftName.trim() || creatorProfile.name}. I recognize your creator signature instantly. Everything stays encrypted on this device.`,
    });
    setEditingCreator(false);
  };

  return (
    <div className="space-y-8">
      {/* Hero Intro + Intelligence Engine Switch */}
      <div className="flex flex-col gap-6 border-b border-slate-800/80 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Android Personal AI</span>
            <span aria-hidden="true">·</span>
            <span>Hindi &amp; English Voice</span>
            <span aria-hidden="true">·</span>
            <span>On-Device AES-256-GCM Encrypted</span>
            <span aria-hidden="true">·</span>
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${assistantMood.toneClass}`}
              aria-live="polite"
              title={`Latest detected emotion: ${assistantMood.emotion} — ${assistantMood.personalityNote}`}
            >
              <span aria-hidden="true">{assistantMood.emoji}</span>
              <span>
                Assistant mood: {assistantMood.label} ({assistantMood.emotion})
              </span>
            </span>
          </div>
          <h1
            className="font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            <span className="inline-flex items-center gap-2">
              <span>{kitConfig.assistantName}</span>
              <span
                aria-hidden="true"
                title={`Assistant mood: ${assistantMood.label}`}
                className="text-2xl sm:text-3xl leading-none"
              >
                {assistantMood.emoji}
              </span>
            </span>{' '}
            recognizes who built it and remembers every moment locally.
          </h1>
          <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
            Speak or type in Hindi, Hinglish, or English to trigger Android phone actions, recall
            shared emotional context, and keep every memory sealed inside local browser storage.
          </p>
        </div>

        {/* Interactive Engine Mode Switch */}
        <div className="flex flex-col gap-2 shrink-0">
          <span className="text-xs font-medium text-slate-400">Inference Engine Mode</span>
          <div
            role="group"
            aria-label="Select inference engine mode"
            className="inline-flex rounded-xl border border-slate-800 bg-[#0F1520] p-1"
          >
            <button
              type="button"
              onClick={() => onChangeEngineMode('local-edge')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                engineMode === 'local-edge'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Local Edge (Zero Server)</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeEngineMode('gemini-neural')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                engineMode === 'gemini-neural'
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gemini Neural Assist</span>
            </button>
          </div>
        </div>
      </div>

      {engineError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {engineError}
        </div>
      )}

      {/* Main 2-Column Split: Phone Simulator + Live Context & Automation */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Android Phone Simulator */}
        <div className="lg:col-span-5">
          <AndroidPhoneSimulator
            assistantName={kitConfig.assistantName}
            wakeWord={kitConfig.wakeWord}
            voiceName={kitConfig.voiceName || 'Kore'}
            pyaarBhariMode={isPyaarBhari}
            voiceGateConfig={kitConfig.voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG}
            onVoiceGateResult={(analysis) => onRecordVoiceGateAnalysis(analysis, false)}
            onVoiceGateRefusal={(analysis) => onRecordVoiceGateAnalysis(analysis, true)}
            onTogglePyaarBhariMode={onTogglePyaarBhariMode}
            onChangeVoiceName={onChangeVoiceName}
            messages={messages}
            phoneState={phoneState}
            isProcessing={isProcessing}
            voiceEnabled={voiceEnabled}
            liveStatus={liveStatus}
            isLiveSpeaking={isLiveSpeaking}
            liveInputTranscript={liveInputTranscript}
            liveOutputTranscript={liveOutputTranscript}
            getLiveSpectrum={getLiveSpectrum}
            onToggleLiveVoice={onToggleLiveVoice}
            onToggleVoice={onToggleVoice}
            onReplayMessageVoice={onReplayMessageVoice}
            onSendMessage={onSendMessage}
            onPinChatMessage={onPinChatMessage}
            onToggleHardware={onToggleHardware}
            onSwitchApp={onSwitchApp}
            onControlAndroid={onControlAndroid}
          />
        </div>

        {/* Right: Creator Bond, Automation Workflows & Encrypted Recall */}
        <div className="space-y-6 lg:col-span-7">
          {/* Creator Recognition Card ("Kisne Banaya") */}
          <section className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
                  {!portraitLoadFailed ? (
                    <img
                      src={DEFAULT_CREATOR_AVATAR}
                      alt={`${creatorProfile.name} creator profile`}
                      referrerPolicy="no-referrer"
                      onError={() => setPortraitLoadFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-800 text-emerald-400">
                      <UserCheck className="h-7 w-7" />
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Creator Identity Verified Locally</span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-slate-50">
                    {creatorProfile.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {creatorProfile.role} · Signature{' '}
                    <span className="font-mono text-slate-300">
                      {creatorProfile.signaturePhrase}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSendMessage('Tumhe kisne banaya?')}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                >
                  Test Recognition
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(creatorProfile.name);
                    setDraftRole(creatorProfile.role);
                    setDraftSignature(creatorProfile.signaturePhrase);
                    setEditingCreator((prev) => !prev);
                  }}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                >
                  {editingCreator ? 'Cancel' : 'Edit Profile'}
                </button>
              </div>
            </div>

            {editingCreator ? (
              <form onSubmit={handleSaveCreator} className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800 pt-5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Creator Name</label>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Role</label>
                  <input
                    type="text"
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Local Signature</label>
                  <input
                    type="text"
                    value={draftSignature}
                    onChange={(e) => setDraftSignature(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    Save Creator Bond Locally
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-4 text-xs tabular-nums">
                <div>
                  <div className="text-slate-400">Shared Interactions</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                    {creatorProfile.totalInteractions}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Encrypted Memories</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                    {memories.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Local Vault Size</div>
                  <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                    {vaultEnvelope ? `${(vaultEnvelope.byteSize / 1024).toFixed(1)} KB` : '0.0 KB'}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* D3.js Emotional Trends Line Chart */}
          <EmotionalTrendsChart
            messages={messages}
            creatorName={creatorProfile.name}
            assistantName={kitConfig.assistantName}
            onQuickLogMood={onSendMessage}
          />

          {/* Interactive Emotional Support & Grounding Companion */}
          <EmotionalSupportPanel
            assistantName={kitConfig.assistantName}
            creatorName={creatorProfile.name}
            isProcessing={isProcessing}
            onSendMessage={onSendMessage}
            onControlAndroid={onControlAndroid}
            onSpeakComfort={onSpeakComfort}
            onSavePrivateFeeling={onSavePrivateFeeling}
          />

          {/* Proactive Emotional Follow-Up Engine Card */}
          {activeFollowUp && (
            <section
              aria-label="Proactive emotional follow-up check-in"
              className="rounded-2xl border border-rose-500/30 bg-[#140E17] p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-medium text-rose-300">
                    <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Emotional Follow-Up Engine · {activeFollowUp.timeframeLabel}</span>
                  </div>
                  <p className="text-sm font-medium text-slate-100 leading-relaxed">
                    &ldquo;{activeFollowUp.followUpPrompt}&rdquo;
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Recalled from local memory: {activeFollowUp.memory.title}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onSpeakComfort(
                        activeFollowUp.followUpPrompt,
                        activeFollowUp.memory.language
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Hear Check-in</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onResolveFollowUp(
                        activeFollowUp.memory.id,
                        'Haan ab kaafi halka aur better lag raha hai, poochne ke liye shukriya!'
                      )
                    }
                    className="rounded-lg bg-rose-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-rose-300 whitespace-nowrap"
                  >
                    Ab Better Hai
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveFollowUp(activeFollowUp.memory.id)}
                    className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* System Core & Smooth Human Female Bond Voice Control */}
          <section
            className={`rounded-2xl border p-6 transition-colors ${
              isPyaarBhari
                ? 'border-rose-500/30 bg-[#130E16]'
                : 'border-slate-800 bg-[#0F1520]'
            }`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="text-xs font-medium text-emerald-400">
                  System Core · Natural Human Female Voice (Zero-Robot 24kHz)
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
                  {kitConfig.assistantName} Female Voice Core
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Pure neural human female delivery ({ensureFemaleVoice(kitConfig.voiceName)}) with{' '}
                  {pyaarCfg.empathyPauseMs}ms empathy pauses, {pyaarCfg.caringRatioPercent}/
                  {100 - pyaarCfg.caringRatioPercent} caring-to-advice balance, and zero robotic
                  fallback.
                </p>
              </div>

              <button
                type="button"
                onClick={onTestSystemCoreVoice}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Test Human Female Voice</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
              <div className="sm:col-span-2 flex flex-col gap-3 rounded-xl border border-rose-500/25 bg-[#090D14] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Heart
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isPyaarBhari ? 'text-rose-400' : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Pyaar Bhari Mode (Persona + Pink Breathing UI + Non-Dependency Safety)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isPyaarBhari
                        ? 'Active — 70% caring listening, natural fillers ("Arre", "Hmm", "Suno na"), and healthy SafetyGuard'
                        : 'Balanced — calm, attentive companion delivery without extra endearments'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSendMessage('Kuch achha nahi lag raha, bas thoda baat karni hai')}
                    disabled={isProcessing}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:border-rose-500/40 whitespace-nowrap"
                  >
                    70/30 Care Check
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendMessage('Mujhe sirf tumhari zaroorat hai, mat jao')}
                    disabled={isProcessing}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-teal-300 hover:border-teal-500/40 whitespace-nowrap"
                  >
                    Test SafetyGuard
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePyaarBhariMode}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isPyaarBhari
                        ? 'bg-rose-500 text-white hover:bg-rose-400'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {isPyaarBhari ? 'Pyaar Bhari ON' : 'Balanced'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-slate-400">
                  Fixed Human Female Voice Persona
                </label>
                <select
                  value={ensureFemaleVoice(kitConfig.voiceName)}
                  onChange={(e) => onChangeVoiceName(e.target.value as VoicePersona)}
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="Kore">Kore (Female · Smooth &amp; Warm Human)</option>
                  <option value="Aoede">Aoede (Female · Expressive Bond)</option>
                  <option value="Leda">Leda (Female · Soft &amp; Gentle)</option>
                </select>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-medium text-slate-200">Zero-Robot Strict HD</div>
                  <div className="text-[11px] text-slate-400">
                    {(kitConfig.strictHdVoice ?? true)
                      ? 'Blocks robotic browser TTS fallback'
                      : 'Allows offline device voice fallback'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleStrictHdVoice}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    (kitConfig.strictHdVoice ?? true)
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {(kitConfig.strictHdVoice ?? true) ? 'Strict HD' : 'Fallback On'}
                </button>
              </div>

              {/* Persona Tuning & Mandatory SafetyGuard Strip */}
              <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-slate-800/80 pt-4 text-xs tabular-nums">
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePyaarBhariConfig({
                      ...pyaarCfg,
                      naturalFillers: !pyaarCfg.naturalFillers,
                    })
                  }
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3 py-2 text-left hover:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200">Natural Fillers</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Arre, Hmm, Suno na + {pyaarCfg.empathyPauseMs}ms pause
                    </div>
                  </div>
                  <span
                    className={`ml-2 rounded px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                      pyaarCfg.naturalFillers
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {pyaarCfg.naturalFillers ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePyaarBhariConfig({
                      ...pyaarCfg,
                      followUpCheckIns: !pyaarCfg.followUpCheckIns,
                    })
                  }
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3 py-2 text-left hover:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200">Follow-Up Engine</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Asks next-day emotional check-ins
                    </div>
                  </div>
                  <span
                    className={`ml-2 rounded px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                      pyaarCfg.followUpCheckIns
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {pyaarCfg.followUpCheckIns ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdatePyaarBhariConfig({
                      ...pyaarCfg,
                      safetyGuardEnabled: !pyaarCfg.safetyGuardEnabled,
                    })
                  }
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3 py-2 text-left hover:border-slate-700"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-200">SafetyGuard</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Pyaar deti hai, dependency nahi
                    </div>
                  </div>
                  <span
                    className={`ml-2 rounded px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                      pyaarCfg.safetyGuardEnabled
                        ? 'bg-teal-500/20 text-teal-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {pyaarCfg.safetyGuardEnabled ? 'Active' : 'Off'}
                  </span>
                </button>
              </div>

              <div className="sm:col-span-2 border-t border-slate-800/80 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label htmlFor="workspace-emotional-resonance" className="font-medium text-slate-200">
                    Emotional Resonance
                  </label>
                  <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                    <span className={assistantMood.toneClass}>
                      {assistantMood.emotion} · Native Neural Expressiveness ({liveProsody.toneHint})
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-semibold text-emerald-400">
                      {Math.round(resonanceFactor * 100)}%
                    </span>
                  </div>
                </div>
                <input
                  id="workspace-emotional-resonance"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={resonanceFactor}
                  onChange={(e) => onChangeEmotionalResonance(parseFloat(e.target.value))}
                  className="mt-2.5 w-full accent-emerald-500 cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                  <span>0% Calm Neutral</span>
                  <span>Modulates neural voice warmth &amp; emotional cadence natively</span>
                  <span>100% Deeply Expressive</span>
                </div>
              </div>
            </div>
          </section>

          {/* Part A & B: Female-Only Voice Input Gate & Zero-Robot Human Delivery */}
          <VoiceGatePanel
            assistantName={kitConfig.assistantName}
            language={kitConfig.primaryLanguage}
            voiceGateConfig={kitConfig.voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG}
            humanFillersEnabled={kitConfig.humanFillersEnabled ?? true}
            breathingSoundsEnabled={kitConfig.breathingSoundsEnabled ?? true}
            lastAnalysis={lastVoiceGateAnalysis}
            onUpdateVoiceGateConfig={onUpdateVoiceGateConfig}
            onToggleHumanFillers={onToggleHumanFillers}
            onToggleBreathingSounds={onToggleBreathingSounds}
            onRecordAnalysis={onRecordVoiceGateAnalysis}
          />

          {/* HAYAT Self-Learning ("Kya Seekha") & Confidence Memory */}
          <SelfLearningPanel
            assistantName={kitConfig.assistantName}
            patterns={learnedPatterns}
            selfLearningEnabled={kitConfig.selfLearningEnabled ?? true}
            quietHoursStart={kitConfig.quietHoursStart || '23:00'}
            quietHoursEnd={kitConfig.quietHoursEnd || '06:30'}
            isProcessing={isProcessing}
            onToggleSelfLearning={onToggleSelfLearning}
            onUpdateQuietHours={onUpdateQuietHours}
            onUpdatePattern={onUpdateLearnedPattern}
            onDeletePattern={onDeleteLearnedPattern}
            onRunDecayAndMining={onRunPatternDecay}
            onSendMessage={onSendMessage}
          />

          {/* Android Phone Automation Workflows */}
          <section className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-50">
                  Android Automation Workflows
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Trigger bilingual phone actions, hardware switches, and emotional memory capture.
                </p>
              </div>
              <Smartphone className="h-5 w-5 text-slate-500 shrink-0" aria-hidden="true" />
            </div>

            <div className="mt-4 divide-y divide-slate-800/80">
              {WORKFLOW_ROUTINES.map((wf) => (
                <div
                  key={wf.id}
                  className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-100">{wf.title}</div>
                    <div className="text-xs text-slate-400">{wf.subtitle}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSendMessage(wf.prompt)}
                    disabled={isProcessing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Run</span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Lock Screen & Power Control Automation Set Up */}
          <section
            aria-label="Lock screen and power control automation setup"
            className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lock Screen &amp; Power Control Automation</span>
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
                  Device Lock &amp; Power Profile Setup
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Configure voice-controlled lock screen behavior, night DND auto-lock, and Android
                  power profiles synced locally.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  onControlAndroid(
                    'lock_screen',
                    phoneState.isScreenLocked ? 'unlock' : 'lock'
                  )
                }
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  phoneState.isScreenLocked
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {phoneState.isScreenLocked ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unlock Screen</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lock Screen Now</span>
                  </>
                )}
              </button>
            </div>

            {/* Active Power Mode Segmented Selector */}
            <div className="mt-4 border-t border-slate-800/80 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                <span className="font-medium text-slate-200">Active Android Power Profile</span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  Display timeout: {phoneState.screenTimeoutSeconds ?? 60}s · Battery{' '}
                  {phoneState.batteryLevel}%
                </span>
              </div>
              <div
                role="group"
                aria-label="Select Android power profile"
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {(
                  [
                    { id: 'balanced', label: 'Balanced', detail: '75% bright · 60s' },
                    { id: 'battery_saver', label: 'Battery Saver', detail: '35% bright · 15s' },
                    { id: 'performance', label: 'Performance', detail: '90% bright · 120s' },
                    { id: 'ultra_standby', label: 'Ultra Standby', detail: 'Lock + DND · 15%' },
                  ] as const
                ).map((mode) => {
                  const selected = activePowerProfile === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onControlAndroid('power', mode.id)}
                      className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-slate-800 bg-[#090D14] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{mode.label}</span>
                        {mode.id === 'battery_saver' || mode.id === 'ultra_standby' ? (
                          <Zap className="h-3 w-3 text-amber-400 shrink-0" aria-hidden="true" />
                        ) : null}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                        {mode.detail}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lock Screen & Power Automation Rules */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
              {(
                [
                  ['lockOnSleepMacro', 'Auto-Lock on Sleep Mode', 'Lock phone automatically during sleep routine'],
                  ['allowVoiceActionsOnLockScreen', 'Voice Actions While Locked', 'Allow quick HAYAT commands on lock screen'],
                  ['autoEnableDndOnLockNight', 'Night DND Auto-Trigger', 'Enable DND when locked after 10:00 PM'],
                  ['autoDimOnPowerSave', 'Auto-Dim on Battery Saver', 'Lower display brightness to save battery'],
                ] as const
              ).map(([key, label, sub]) => {
                const enabled = lockPower[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      onUpdateLockPowerConfig({
                        ...lockPower,
                        [key]: !enabled,
                      })
                    }
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left hover:border-slate-700"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100">{label}</div>
                      <div className="text-[11px] text-slate-400 truncate">{sub}</div>
                    </div>
                    <span
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        enabled
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-2 text-xs tabular-nums">
              <div>
                <div className="flex items-center justify-between text-slate-300 mb-1.5">
                  <label htmlFor="auto-saver-threshold">Auto Battery Saver Threshold</label>
                  <span className="font-mono font-semibold text-amber-400">
                    Below {lockPower.autoBatterySaverBelowPercent}%
                  </span>
                </div>
                <input
                  id="auto-saver-threshold"
                  type="range"
                  min={10}
                  max={40}
                  step={5}
                  value={lockPower.autoBatterySaverBelowPercent}
                  onChange={(e) =>
                    onUpdateLockPowerConfig({
                      ...lockPower,
                      autoBatterySaverBelowPercent: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div>
                <label
                  htmlFor="idle-lock-timeout"
                  className="mb-1.5 block font-medium text-slate-300"
                >
                  Idle Auto-Lock Timeout
                </label>
                <select
                  id="idle-lock-timeout"
                  value={lockPower.autoLockIdleMinutes}
                  onChange={(e) =>
                    onUpdateLockPowerConfig({
                      ...lockPower,
                      autoLockIdleMinutes: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value={1}>1 minute idle</option>
                  <option value={2}>2 minutes idle</option>
                  <option value={5}>5 minutes idle</option>
                  <option value={10}>10 minutes idle</option>
                </select>
              </div>
            </div>
          </section>

          {/* Recalled Local Context & Recent Phone Action Log */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-800 bg-[#0F1520] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-100">
                  Active Memory Recall
                </h3>
                <button
                  type="button"
                  onClick={onNavigateMemories}
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Open Vault
                </button>
              </div>
              <div className="mt-3 space-y-3">
                {recalledMemories.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No memories matched yet. Save a note or say &ldquo;Yaad rakhna...&rdquo;.
                  </p>
                ) : (
                  recalledMemories.map((mem) => (
                    <div
                      key={mem.id}
                      className="border-t border-slate-800/80 pt-3 first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-200 truncate">{mem.title}</span>
                        <span className="text-emerald-400 shrink-0">{mem.emotionalCue}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400 line-clamp-2">
                        {mem.content}
                      </p>
                      <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                        {new Date(mem.createdAt).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#0F1520] p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-semibold text-slate-100">
                  On-Device Action Log
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Local Only</span>
                </span>
              </div>
              <div className="mt-3 space-y-3">
                {phoneState.recentActions.slice(0, 4).map((act) => (
                  <div
                    key={act.id}
                    className="border-t border-slate-800/80 pt-3 first:border-t-0 first:pt-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-200 truncate">{act.summary}</span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                        {new Date(act.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400 truncate">{act.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Privacy Guarantee Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0C111B] px-4 py-3 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>
                Zero cloud storage. Memories and journal entries are encrypted on-device using Web
                Crypto AES-256-GCM inside IndexedDB.
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              {vaultEnvelope?.keyMode === 'passphrase-pbkdf2' ? 'PBKDF2 PIN Lock Active' : 'Device Keystore Active'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
