import {
  AlarmClock,
  BatteryCharging,
  Bluetooth,
  Camera,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Flashlight,
  Heart,
  Home,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Music,
  Navigation,
  NotebookPen,
  Pause,
  Phone,
  PhoneCall,
  PhoneOff,
  Play,
  Power,
  Send,
  SkipForward,
  Sun,
  Unlock,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  ChatMessage,
  PhoneState,
  VoiceGateAnalysis,
  VoiceGateConfig,
  VoicePersona,
} from '../types/hayat';
import { getAssistantMoodMeta } from '../lib/edgeEngine';
import {
  DEFAULT_VOICE_GATE_CONFIG,
  probeLiveMicrophoneVoiceGate,
} from '../lib/voiceGateEngine';
import {
  ensureFemaleVoice,
  isSpeechRecognitionSupported,
  startVoiceRecognition,
  unlockAudioPlayback,
} from '../lib/speech';
import { LiveAudioWaveform, type SpectrumSnapshot } from './LiveAudioWaveform';
import { VoiceInteractionOrb } from './VoiceInteractionOrb';

interface AndroidPhoneSimulatorProps {
  assistantName: string;
  wakeWord: string;
  voiceName: VoicePersona;
  pyaarBhariMode?: boolean;
  voiceGateConfig?: VoiceGateConfig;
  onVoiceGateResult?: (analysis: VoiceGateAnalysis) => void;
  onVoiceGateRefusal?: (analysis: VoiceGateAnalysis) => void;
  onTogglePyaarBhariMode?: () => void;
  onChangeVoiceName: (voice: VoicePersona) => void;
  messages: ChatMessage[];
  phoneState: PhoneState;
  isProcessing: boolean;
  voiceEnabled: boolean;
  liveStatus: 'idle' | 'connecting' | 'connected' | 'closed' | 'error';
  isLiveSpeaking: boolean;
  liveInputTranscript: string;
  liveOutputTranscript: string;
  getLiveSpectrum: (barCount: number) => SpectrumSnapshot;
  onToggleLiveVoice: () => void;
  onToggleVoice: () => void;
  onReplayMessageVoice: (msg: ChatMessage) => void;
  onSendMessage: (text: string) => void;
  onPinChatMessage?: (msg: ChatMessage) => void;
  onToggleHardware: (key: 'wifi' | 'bluetooth' | 'dnd' | 'flashlight') => void;
  onSwitchApp: (app: PhoneState['activeApp']) => void;
  onControlAndroid: (action: string, target?: string, detail?: string) => void;
}

const QUICK_PROMPTS: { label: string; command: string }[] = [
  { label: 'Pyaar Bhari Baat', command: 'Pyaar bhari mode mein dil se pyaar bhari baat karo' },
  { label: 'Kya Seekha?', command: 'Tumne ab tak kya seekha hai?' },
  { label: 'Lock Screen', command: 'Lock screen' },
  { label: 'Battery Saver', command: 'Turn on battery saver mode' },
  { label: 'Emotional Support', command: 'Dil thoda bhari hai, mujhe emotional support chahiye' },
  { label: 'Driving Mode', command: 'Activate driving mode' },
  { label: 'Play Music', command: 'Play music' },
  { label: 'Open Camera', command: 'Camera kholo' },
  { label: 'Tumhe kisne banaya?', command: 'Tumhe kisne banaya?' },
  { label: 'Call Maa', command: 'Maa ko call karo' },
  { label: 'WhatsApp Rahul', command: 'WhatsApp Rahul I will be there in 10 mins' },
  { label: '6:30 AM Alarm', command: 'Set alarm for 6:30 AM' },
  { label: 'DND On', command: 'Turn on Do Not Disturb' },
];

const APP_DOCK_ITEMS: {
  id: PhoneState['activeApp'];
  label: string;
  icon: typeof Home;
}[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dialer', label: 'Dialer', icon: Phone },
  { id: 'messages', label: 'Msgs', icon: MessageSquare },
  { id: 'camera', label: 'Cam', icon: Camera },
  { id: 'maps', label: 'Maps', icon: MapPin },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
];

const VOICE_PERSONAS: { id: VoicePersona; label: string }[] = [
  { id: 'Kore', label: 'Kore (Female · Smooth Fixed)' },
  { id: 'Aoede', label: 'Aoede (Female · Expressive)' },
  { id: 'Leda', label: 'Leda (Female · Soft Gentle)' },
];

export function AndroidPhoneSimulator({
  assistantName,
  wakeWord,
  voiceName,
  pyaarBhariMode = true,
  voiceGateConfig,
  onVoiceGateResult,
  onVoiceGateRefusal,
  onTogglePyaarBhariMode,
  onChangeVoiceName,
  messages,
  phoneState,
  isProcessing,
  voiceEnabled,
  liveStatus,
  isLiveSpeaking,
  liveInputTranscript,
  liveOutputTranscript,
  getLiveSpectrum,
  onToggleLiveVoice,
  onToggleVoice,
  onReplayMessageVoice,
  onSendMessage,
  onPinChatMessage,
  onToggleHardware,
  onSwitchApp,
  onControlAndroid,
}: AndroidPhoneSimulatorProps) {
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [micError, setMicError] = useState<string | null>(null);
  const [showAlarmsDrawer, setShowAlarmsDrawer] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stopRecRef = useRef<(() => void) | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const startLongPressPin = (msg: ChatMessage) => {
    if (!onPinChatMessage || msg.pinnedToMemory) return;
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      onPinChatMessage(msg);
      longPressTimerRef.current = null;
    }, 550);
  };

  const cancelLongPressPin = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const isLiveActive = liveStatus === 'connected' || liveStatus === 'connecting';
  const assistantMood = getAssistantMoodMeta(
    messages[messages.length - 1]?.detectedEmotion,
    pyaarBhariMode
  );
  const volumeLevel = phoneState.volumeLevel ?? 70;
  const brightnessLevel = phoneState.brightnessLevel ?? 80;
  const screenFilterBrightness = 0.6 + (brightnessLevel / 100) * 0.45;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isProcessing, liveInputTranscript, liveOutputTranscript]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioPlayback();
    const cleaned = inputText.trim();
    if (!cleaned || isProcessing) return;
    setInputText('');
    onSendMessage(cleaned);
  };

  const gateProbeRef = useRef<Promise<VoiceGateAnalysis | null> | null>(null);

  const handleMicToggle = () => {
    setMicError(null);
    if (isLiveActive) {
      onToggleLiveVoice();
      return;
    }
    if (isListening) {
      stopRecRef.current?.();
      setIsListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setMicError('Use Gemini Live Voice above or type your Hindi/English command below.');
      return;
    }

    const activeGate = voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG;
    if (activeGate.femaleOnlyEnabled || activeGate.antiSpoofEnabled) {
      gateProbeRef.current = probeLiveMicrophoneVoiceGate({
        config: activeGate,
        language: voiceLang === 'en-IN' ? 'en' : 'hinglish',
        assistantName,
        durationMs: 1100,
      }).catch(() => null);
    } else {
      gateProbeRef.current = null;
    }

    setIsListening(true);
    stopRecRef.current = startVoiceRecognition({
      lang: voiceLang,
      onResult: (transcript) => {
        const pendingProbe = gateProbeRef.current;
        if (!pendingProbe) {
          setInputText(transcript);
          onSendMessage(transcript);
          return;
        }
        void pendingProbe.then((analysis) => {
          if (analysis) {
            onVoiceGateResult?.(analysis);
            if (!analysis.passed && analysis.verdict !== 'unclear_noise') {
              onVoiceGateRefusal?.(analysis);
              return;
            }
          }
          setInputText(transcript);
          onSendMessage(transcript);
        });
      },
      onError: (reason) => {
        setMicError(`Mic note: ${reason}`);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  };

  return (
    <div
      className={`mx-auto w-full max-w-[420px] rounded-[2.5rem] border p-3 shadow-2xl shadow-black/50 transition-colors duration-500 ${
        pyaarBhariMode
          ? 'border-rose-500/35 bg-[#150E17]'
          : 'border-slate-700/80 bg-[#0F1520]'
      }`}
    >
      {/* Inner Android Display */}
      <div
        className={`relative flex h-[740px] flex-col overflow-hidden rounded-[2rem] border transition-all duration-500 ${
          pyaarBhariMode
            ? 'border-rose-500/20 bg-[#0D0910]'
            : 'border-slate-800 bg-[#090D14]'
        }`}
        style={{ filter: `brightness(${screenFilterBrightness.toFixed(2)})` }}
      >
        {/* Android Status Bar */}
        <div className="relative z-20 flex items-center justify-between px-5 pt-3 pb-2 text-xs text-slate-300 tabular-nums">
          <span className="font-mono font-medium">{clockText}</span>
          <div className="h-4 w-20 rounded-full bg-slate-900 border border-slate-800" aria-hidden="true" />
          <div className="flex items-center gap-2 text-slate-400">
            {phoneState.isScreenLocked && (
              <Lock className="h-3 w-3 text-amber-400" aria-label="Screen locked" />
            )}
            {phoneState.batterySaver && (
              <Zap className="h-3 w-3 text-amber-400" aria-label="Battery saver active" />
            )}
            {phoneState.musicPlaying && (
              <Music className="h-3.5 w-3.5 text-sky-400" aria-label="Music playing" />
            )}
            {phoneState.dnd && <Moon className="h-3.5 w-3.5 text-amber-400" aria-label="DND active" />}
            {phoneState.bluetooth && (
              <Bluetooth className="h-3.5 w-3.5 text-sky-400" aria-label="Bluetooth on" />
            )}
            {phoneState.wifi && <Wifi className="h-3.5 w-3.5 text-emerald-400" aria-label="Wi-Fi on" />}
            <span className="inline-flex items-center gap-1 font-mono text-[11px]">
              <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              {phoneState.batteryLevel}%
            </span>
          </div>
        </div>

        {/* Assistant Identity & Gemini Live Voice Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Interactive Breathing & Audio-Reactive Acoustic Orb */}
            <VoiceInteractionOrb
              pyaarBhariMode={pyaarBhariMode}
              liveStatus={liveStatus}
              isLiveSpeaking={isLiveSpeaking}
              isListening={isListening}
              isProcessing={isProcessing}
              getLiveSpectrum={getLiveSpectrum}
              onClick={onToggleLiveVoice}
              title={
                isLiveActive
                  ? 'Tap orb to end Gemini Live voice session'
                  : 'Tap orb to start Gemini Live voice session'
              }
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-100 truncate">
                <span className="truncate">{assistantName} OS</span>
                <span
                  aria-hidden="true"
                  title={`Assistant mood: ${assistantMood.label} (${assistantMood.emotion})`}
                  className="text-xs leading-none shrink-0"
                >
                  {assistantMood.emoji}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {liveStatus === 'connected'
                  ? `Live HD Voice (${voiceName})`
                  : liveStatus === 'connecting'
                  ? 'Connecting Gemini Live...'
                  : (
                    <span className={assistantMood.toneClass}>
                      {assistantMood.label} · &ldquo;{wakeWord}&rdquo;
                    </span>
                    )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLiveVoice}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                isLiveActive
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
              title="Start real-time Gemini Live voice conversation (24kHz HD audio)"
            >
              {isLiveActive ? (
                <>
                  <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>End Live</span>
                </>
              ) : (
                <>
                  <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gemini Live</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleVoice}
              aria-label={voiceEnabled ? 'Mute voice output' : 'Enable voice output'}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Voice Persona & System Levels Row */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/70 bg-[#0B1019] px-3 py-1.5 text-[11px] tabular-nums">
          <div className="flex items-center gap-1.5 min-w-0">
            <select
              aria-label="Select Gemini female voice persona"
              value={ensureFemaleVoice(voiceName)}
              onChange={(e) => onChangeVoiceName(e.target.value as VoicePersona)}
              disabled={isLiveActive}
              className="max-w-[165px] rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[11px] text-slate-200 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
            >
              {VOICE_PERSONAS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setVoiceLang((prev) => (prev === 'hi-IN' ? 'en-IN' : 'hi-IN'))}
              className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-slate-700 whitespace-nowrap"
              title="Switch dictation recognition language"
            >
              {voiceLang === 'hi-IN' ? 'HI/EN' : 'EN-IN'}
            </button>

            {onTogglePyaarBhariMode && (
              <button
                type="button"
                onClick={onTogglePyaarBhariMode}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
                  pyaarBhariMode
                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
                title="Toggle Pyaar Bhari affectionate voice & chat mode"
              >
                <Heart className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{pyaarBhariMode ? 'Pyaar' : 'Norm'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 shrink-0 font-mono">
            <button
              type="button"
              onClick={() => onControlAndroid('volume', volumeLevel >= 90 ? 'down' : 'up')}
              className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 hover:border-slate-700 text-slate-300"
              title="Adjust Android system volume"
            >
              <Volume2 className="h-3 w-3 text-sky-400" aria-hidden="true" />
              <span>{volumeLevel}%</span>
            </button>
            <button
              type="button"
              onClick={() => onControlAndroid('brightness', brightnessLevel >= 90 ? 'down' : 'up')}
              className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 hover:border-slate-700 text-slate-300"
              title="Adjust Android screen brightness"
            >
              <Sun className="h-3 w-3 text-amber-400" aria-hidden="true" />
              <span>{brightnessLevel}%</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onControlAndroid(
                  'power',
                  phoneState.powerProfile === 'battery_saver'
                    ? 'performance'
                    : phoneState.powerProfile === 'performance'
                    ? 'ultra_standby'
                    : phoneState.powerProfile === 'ultra_standby'
                    ? 'balanced'
                    : 'battery_saver'
                )
              }
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 hover:border-slate-700 ${
                phoneState.batterySaver
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-slate-800 bg-slate-900 text-slate-300'
              }`}
              title="Cycle Android power profile"
            >
              <Power className="h-3 w-3" aria-hidden="true" />
              <span>
                {phoneState.powerProfile === 'battery_saver'
                  ? 'Saver'
                  : phoneState.powerProfile === 'ultra_standby'
                  ? 'Ultra'
                  : phoneState.powerProfile === 'performance'
                  ? 'Perf'
                  : 'Bal'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onControlAndroid('lock_screen', 'lock')}
              className="inline-flex items-center justify-center rounded border border-slate-800 bg-slate-900 p-1 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
              aria-label="Lock Android screen"
              title="Lock Android screen"
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Android Quick Settings Hardware Strip */}
        <div className="grid grid-cols-4 gap-1.5 border-b border-slate-800/80 bg-[#0D131D] px-3 py-1.5">
          <button
            type="button"
            onClick={() => onToggleHardware('wifi')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium transition-colors ${
              phoneState.wifi
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-900 text-slate-400 border border-slate-800'
            }`}
          >
            <Wifi className="h-3 w-3" aria-hidden="true" />
            <span>Wi-Fi</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleHardware('bluetooth')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium transition-colors ${
              phoneState.bluetooth
                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                : 'bg-slate-900 text-slate-400 border border-slate-800'
            }`}
          >
            <Bluetooth className="h-3 w-3" aria-hidden="true" />
            <span>BT</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleHardware('dnd')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium transition-colors ${
              phoneState.dnd
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                : 'bg-slate-900 text-slate-400 border border-slate-800'
            }`}
          >
            <Moon className="h-3 w-3" aria-hidden="true" />
            <span>DND</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleHardware('flashlight')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-medium transition-colors ${
              phoneState.flashlight
                ? 'bg-slate-100 text-slate-950 border border-slate-200'
                : 'bg-slate-900 text-slate-400 border border-slate-800'
            }`}
          >
            <Flashlight className="h-3 w-3" aria-hidden="true" />
            <span>Torch</span>
          </button>
        </div>

        {/* Interactive Android App Launcher Strip */}
        <div className="grid grid-cols-7 gap-1 border-b border-slate-800/70 bg-[#0A0F18] px-2.5 py-1.5">
          {APP_DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = phoneState.activeApp === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSwitchApp(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Interactive Active Android App Viewport */}
        {phoneState.activeApp !== 'home' && (
          <div className="border-b border-slate-800/80 bg-[#101827] px-3.5 py-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium capitalize text-emerald-300">
                {phoneState.activeApp} · Android Window
              </span>
              <button
                type="button"
                onClick={() => onSwitchApp('home')}
                className="text-[11px] font-medium text-slate-400 hover:text-slate-200"
              >
                Minimize
              </button>
            </div>

            {phoneState.activeApp === 'dialer' && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-800 bg-[#090D14] px-3 py-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-100 truncate">
                    {phoneState.lastDispatch?.channel === 'Call'
                      ? phoneState.lastDispatch.recipient
                      : 'Android Dialer Ready'}
                  </div>
                  <div className="text-[11px] text-emerald-400">
                    {phoneState.lastDispatch?.channel === 'Call'
                      ? 'Active local call intent'
                      : 'Say "Call Maa" to dial'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSwitchApp('home')}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/30 whitespace-nowrap"
                >
                  <PhoneOff className="h-3 w-3" aria-hidden="true" />
                  <span>End</span>
                </button>
              </div>
            )}

            {phoneState.activeApp === 'messages' && (
              <div className="mt-2 rounded-lg border border-slate-800 bg-[#090D14] px-3 py-2">
                <div className="flex items-center justify-between text-[11px] text-sky-300">
                  <span>
                    {phoneState.lastDispatch?.channel || 'WhatsApp'} ·{' '}
                    {phoneState.lastDispatch?.recipient || 'Inbox'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300 line-clamp-2">
                  {phoneState.lastDispatch?.message || 'Say "WhatsApp Rahul On my way" to dispatch hands-free.'}
                </p>
              </div>
            )}

            {phoneState.activeApp === 'music' && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090D14] px-3 py-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-100 truncate">
                    {phoneState.currentTrack || 'Midnight Lo-Fi · Local Storage'}
                  </div>
                  <div className="text-[11px] text-sky-400">
                    {phoneState.musicPlaying ? 'Playing on Android Audio' : 'Paused'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onControlAndroid('media', phoneState.musicPlaying ? 'pause' : 'play')
                    }
                    aria-label={phoneState.musicPlaying ? 'Pause music' : 'Play music'}
                    className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                  >
                    {phoneState.musicPlaying ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onControlAndroid('media', 'next')}
                    aria-label="Next track"
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {phoneState.activeApp === 'camera' && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090D14] px-3 py-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-100">
                    Camera Sensor · Flash {phoneState.flashlight ? 'ON' : 'AUTO'}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    {phoneState.lastCapturedPhotoAt
                      ? `Last shot saved ${new Date(phoneState.lastCapturedPhotoAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}`
                      : 'Local encrypted shutter active'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onControlAndroid('open_app', 'camera', 'capture photo')}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-white whitespace-nowrap shrink-0"
                >
                  <Camera className="h-3 w-3" aria-hidden="true" />
                  <span>Capture</span>
                </button>
              </div>
            )}

            {phoneState.activeApp === 'maps' && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090D14] px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Navigation className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      {phoneState.activeNavigation || 'City Center · Live Local GPS'}
                    </div>
                    <div className="text-[11px] text-emerald-400">Turn-by-turn audio guidance ready</div>
                  </div>
                </div>
              </div>
            )}

            {phoneState.activeApp === 'notes' && (
              <div className="mt-2 rounded-lg border border-slate-800 bg-[#090D14] px-3 py-2">
                <div className="font-medium text-amber-300">Encrypted Notes Sync</div>
                <div className="text-[11px] text-slate-400">
                  Say &ldquo;Yaad rakhna...&rdquo; to append a timestamped private entry.
                </div>
              </div>
            )}
          </div>
        )}

        {/* Real-Time Reactive Voice Input / Output Waveform */}
        {isLiveActive && (
          <LiveAudioWaveform
            assistantName={assistantName}
            voiceName={voiceName}
            pyaarBhariMode={pyaarBhariMode}
            liveStatus={liveStatus}
            isLiveSpeaking={isLiveSpeaking}
            getSpectrumSnapshot={getLiveSpectrum}
          />
        )}

        {/* Bilingual Conversation Stream */}
        <div
          ref={chatScrollRef}
          className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const timeLabel = new Date(msg.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={msg.id}
                onPointerDown={() => startLongPressPin(msg)}
                onPointerUp={cancelLongPressPin}
                onPointerLeave={cancelLongPressPin}
                className={`hayat-message-fade flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                title={!msg.pinnedToMemory ? 'Long-press or tap "Yeh yaad rakhu" to pin to Memory Vault' : undefined}
              >
                <div
                  className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed transition-colors ${
                    isUser
                      ? pyaarBhariMode
                        ? 'bg-rose-400 text-slate-950 font-medium rounded-br-sm'
                        : 'bg-emerald-500 text-slate-950 font-medium rounded-br-sm'
                      : pyaarBhariMode
                      ? 'bg-[#19111D] text-slate-100 border border-rose-500/25 rounded-bl-sm'
                      : 'bg-[#141C2B] text-slate-100 border border-slate-800 rounded-bl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                  {msg.executedAction && (
                    <div className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200">
                      <div className="font-semibold">{msg.executedAction.summary}</div>
                      <div className="text-emerald-300/80">{msg.executedAction.detail}</div>
                    </div>
                  )}
                </div>

                {/* Unboxed metadata + HD Voice Replay + Long-press/Tap Pin ("Yeh yaad rakhu") */}
                <div className="mt-1 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-slate-500 tabular-nums">
                  <span className="font-mono">{timeLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{msg.detectedEmotion}</span>
                  {msg.safetyGuarded && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-teal-400">SafetyGuard</span>
                    </>
                  )}
                  {!isUser && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudioPlayback();
                          onReplayMessageVoice(msg);
                        }}
                        className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                        title="Play with natural Gemini female voice"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Speak</span>
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setInputText('Nahi, aise nahi — aise karo: ');
                          inputRef.current?.focus();
                        }}
                        className="text-sky-400 hover:text-sky-300"
                        title="Teach HAYAT via Feedback Learning"
                      >
                        Aise karo
                      </button>
                    </>
                  )}
                  {onPinChatMessage && (
                    <>
                      <span aria-hidden="true">·</span>
                      {msg.pinnedToMemory ? (
                        <span className="inline-flex items-center gap-1 text-rose-300">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Yaad rakh liya</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPinChatMessage(msg)}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-300"
                          title="Pin this message to your encrypted Emotional Memory Vault"
                        >
                          <Bookmark className="h-3 w-3" aria-hidden="true" />
                          <span>Yeh yaad rakhu</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {liveInputTranscript && (
            <div className="flex flex-col items-end">
              <div className="max-w-[86%] rounded-2xl rounded-br-sm bg-emerald-500/80 px-3.5 py-2 text-[13px] font-medium text-slate-950">
                {liveInputTranscript}
              </div>
            </div>
          )}

          {liveOutputTranscript && (
            <div className="flex flex-col items-start">
              <div className="max-w-[86%] rounded-2xl rounded-bl-sm border border-emerald-500/30 bg-[#141C2B] px-3.5 py-2 text-[13px] text-slate-100">
                {liveOutputTranscript}
              </div>
            </div>
          )}

          {isProcessing && (
            <div className="flex items-start">
              <div className="rounded-2xl rounded-bl-sm border border-slate-800 bg-[#141C2B] px-3.5 py-2.5 text-xs text-slate-400">
                Thinking across local encrypted context...
              </div>
            </div>
          )}
        </div>

        {/* Quick Hindi/English Action Prompts */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-800/70 bg-[#0D131D] px-3 py-2">
          {QUICK_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                unlockAudioPlayback();
                onSendMessage(item.command);
              }}
              className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-emerald-500/40 hover:text-emerald-200 whitespace-nowrap shrink-0 transition-colors"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Active Alarms Micro Strip & Conditional Rule Trigger Drawer */}
        {phoneState.alarms.length > 0 && (
          <div className="border-t border-slate-800/60 bg-[#0B1019] text-[11px] text-slate-400 tabular-nums">
            <div className="flex items-center justify-between gap-2 px-3 py-1.5">
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <AlarmClock className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Next: <strong className="text-slate-200 font-mono">{phoneState.alarms[0].time}</strong> · {phoneState.alarms[0].label}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onControlAndroid(
                      'trigger_alarm',
                      phoneState.alarms[0].time,
                      phoneState.alarms[0].label
                    )
                  }
                  className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                  title="Simulate this alarm ringing to test NEON Build Kit conditional rules"
                >
                  Ring Now
                </button>
                <button
                  type="button"
                  onClick={() => setShowAlarmsDrawer((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:border-slate-700 whitespace-nowrap"
                  aria-expanded={showAlarmsDrawer}
                  aria-label="Toggle scheduled alarms list"
                >
                  <span>{phoneState.alarms.length}</span>
                  {showAlarmsDrawer ? (
                    <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {showAlarmsDrawer && (
              <div className="max-h-28 overflow-y-auto divide-y divide-slate-800/70 border-t border-slate-800/70 bg-[#090D14] px-3 py-1">
                {phoneState.alarms.map((alm) => (
                  <div
                    key={alm.id}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-slate-200 shrink-0">
                        {alm.time}
                      </span>
                      <span className="truncate text-slate-400">{alm.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onControlAndroid('trigger_alarm', alm.time, alm.label)}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:border-emerald-500/40 whitespace-nowrap shrink-0"
                    >
                      Test Rules
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {micError && (
          <div className="border-t border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-[11px] text-amber-200">
            {micError}
          </div>
        )}

        {/* Voice + Text Input Dock */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-800 bg-[#0F1520] px-3 py-3"
        >
          <button
            type="button"
            onClick={handleMicToggle}
            aria-label={isListening ? 'Stop voice capture' : 'Start voice capture'}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isListening || isLiveActive
                ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                : 'border-slate-700 bg-slate-800/80 text-emerald-400 hover:border-emerald-500/50'
            }`}
          >
            {isListening || isLiveActive ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isLiveActive
                ? 'Or type a message into Live session...'
                : isListening
                ? 'Listening in Hindi / English...'
                : 'Ask in Hindi, Hinglish or English...'
            }
            className="h-11 min-w-0 flex-1 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || isProcessing}
            aria-label="Send message"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        {/* Interactive Android Lock Screen Overlay */}
        {phoneState.isScreenLocked && (
          <div className="absolute inset-0 top-9 z-10 flex flex-col justify-between bg-[#060910]/96 px-6 py-8 backdrop-blur-md">
            <div className="flex flex-col items-center text-center pt-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{assistantName} Lock Screen Automation</span>
              </div>
              <div className="mt-4 font-display text-5xl font-bold tracking-tight text-slate-50 tabular-nums">
                {clockText}
              </div>
              <div className="mt-1.5 text-xs text-slate-400">
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}{' '}
                ·{' '}
                <span className={assistantMood.toneClass}>
                  {assistantMood.emoji} {assistantMood.label}
                </span>
              </div>

              <div className="mt-6 w-full space-y-2 border-y border-slate-800/80 py-3.5 text-xs tabular-nums">
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">Power Profile</span>
                  <span className="font-mono font-medium text-amber-300">
                    {(phoneState.powerProfile ?? 'balanced').replace('_', ' ')}
                  </span>
                </div>
                {phoneState.alarms[0] && (
                  <div className="flex items-center justify-between text-slate-300">
                    <span className="text-slate-400">Next Alarm</span>
                    <span className="font-mono font-medium text-emerald-300">
                      {phoneState.alarms[0].time} · {phoneState.alarms[0].label}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">Display Timeout</span>
                  <span className="font-mono text-slate-200">
                    {phoneState.screenTimeoutSeconds ?? 60}s · Brightness {brightnessLevel}%
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onControlAndroid(
                      'power',
                      phoneState.batterySaver ? 'balanced' : 'battery_saver'
                    )
                  }
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors ${
                    phoneState.batterySaver
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{phoneState.batterySaver ? 'Balanced Mode' : 'Battery Saver'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendMessage('Unlock screen')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-emerald-300 hover:border-emerald-500/40"
                >
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Voice Unlock</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onControlAndroid('lock_screen', 'unlock')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
              >
                <Unlock className="h-4 w-4" aria-hidden="true" />
                <span>Unlock Android Display</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
