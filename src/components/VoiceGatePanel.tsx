import {
  Activity,
  AudioLines,
  Mic,
  ShieldCheck,
  ShieldX,
  Volume2,
  Wind,
} from 'lucide-react';
import { useState } from 'react';
import {
  DEFAULT_VOICE_GATE_CONFIG,
  evaluateCombinedVoiceGate,
  probeLiveMicrophoneVoiceGate,
} from '../lib/voiceGateEngine';
import type {
  LanguageCode,
  VoiceGateAnalysis,
  VoiceGateConfig,
  VoiceGateStrictness,
} from '../types/hayat';

interface VoiceGatePanelProps {
  assistantName: string;
  language: LanguageCode;
  voiceGateConfig: VoiceGateConfig;
  humanFillersEnabled: boolean;
  breathingSoundsEnabled: boolean;
  lastAnalysis: VoiceGateAnalysis | null;
  onUpdateVoiceGateConfig: (next: VoiceGateConfig) => void;
  onToggleHumanFillers: () => void;
  onToggleBreathingSounds: () => void;
  onRecordAnalysis: (analysis: VoiceGateAnalysis, triggerRefusalSpeech?: boolean) => void;
}

export function VoiceGatePanel({
  assistantName,
  language,
  voiceGateConfig,
  humanFillersEnabled,
  breathingSoundsEnabled,
  lastAnalysis,
  onUpdateVoiceGateConfig,
  onToggleHumanFillers,
  onToggleBreathingSounds,
  onRecordAnalysis,
}: VoiceGatePanelProps) {
  const [probingMic, setProbingMic] = useState(false);
  const [micProbeError, setMicProbeError] = useState<string | null>(null);

  const cfg = voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG;

  const handleLiveMicProbe = async () => {
    setMicProbeError(null);
    setProbingMic(true);
    try {
      const analysis = await probeLiveMicrophoneVoiceGate({
        config: cfg,
        language,
        assistantName,
        durationMs: 1350,
      });
      onRecordAnalysis(analysis, !analysis.passed && cfg.speakPoliteRefusal);
    } catch {
      setMicProbeError(
        'Microphone access unavailable here — use the Female / Male / Robot simulation tests below.'
      );
    } finally {
      setProbingMic(false);
    }
  };

  const handleSimulatePreset = (preset: 'female' | 'male' | 'spoof') => {
    setMicProbeError(null);
    const analysis =
      preset === 'female'
        ? evaluateCombinedVoiceGate({
            pitchHz: 214.6,
            pitchConfidence: 0.94,
            formantScore: 0.78,
            spectralFlatness: 0.24,
            jitterPercent: 1.15,
            breathLivenessScore: 0.68,
            config: cfg,
            language,
            assistantName,
          })
        : preset === 'male'
        ? evaluateCombinedVoiceGate({
            pitchHz: 118.4,
            pitchConfidence: 0.92,
            formantScore: 0.28,
            spectralFlatness: 0.27,
            jitterPercent: 0.95,
            breathLivenessScore: 0.62,
            config: cfg,
            language,
            assistantName,
          })
        : evaluateCombinedVoiceGate({
            pitchHz: 205.0,
            pitchConfidence: 0.89,
            formantScore: 0.51,
            spectralFlatness: 0.72,
            jitterPercent: 0.04,
            breathLivenessScore: 0.05,
            config: cfg,
            language,
            assistantName,
          });

    onRecordAnalysis(analysis, !analysis.passed && cfg.speakPoliteRefusal);
  };

  return (
    <section
      aria-label="Female Voice Input Gate and Zero-Robot Speech Pipeline"
      className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-300">
            <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Part A &amp; B · Voice Security Gate + Zero-Robot Human Pipeline</span>
          </div>
          <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
            Female-Only Voice Filter &amp; Anti-Robot Delivery
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Input gate runs YIN Pitch + Formant + Anti-Spoof liveness with polite refusals; output
            adds human fillers and organic inhalation breaths every 2–3 sentences.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLiveMicProbe}
          disabled={probingMic}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{probingMic ? 'Analyzing Mic Audio...' : 'Test Live Mic Voice'}</span>
        </button>
      </div>

      {/* Controls Grid */}
      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() =>
            onUpdateVoiceGateConfig({
              ...cfg,
              femaleOnlyEnabled: !cfg.femaleOnlyEnabled,
            })
          }
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left hover:border-slate-700"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">
              Female-Only Input Gate (YIN Pitch)
            </div>
            <div className="text-[11px] text-slate-400 truncate tabular-nums">
              Accepts {cfg.minFemalePitchHz}–{cfg.maxFemalePitchHz} Hz + upper female formants
            </div>
          </div>
          <span
            className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              cfg.femaleOnlyEnabled
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {cfg.femaleOnlyEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onUpdateVoiceGateConfig({
              ...cfg,
              antiSpoofEnabled: !cfg.antiSpoofEnabled,
            })
          }
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left hover:border-slate-700"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">
              Anti-Spoof / Anti-Robot Filter
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Blocks TTS, speaker replays &amp; zero-jitter synthetic audio
            </div>
          </div>
          <span
            className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              cfg.antiSpoofEnabled
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {cfg.antiSpoofEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleHumanFillers}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left hover:border-slate-700"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">
              Output Human Fillers (&ldquo;Hmm&rdquo;, &ldquo;Suno na&rdquo;)
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Removes robotic openings with warm conversational phrasing
            </div>
          </div>
          <span
            className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              humanFillersEnabled
                ? 'bg-rose-500/20 text-rose-300'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {humanFillersEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleBreathingSounds}
          className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left hover:border-slate-700"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-100">
              <Wind className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              <span>Organic Breathing Sounds</span>
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Soft inhalation texture before &amp; between longer sentences
            </div>
          </div>
          <span
            className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              breathingSoundsEnabled
                ? 'bg-sky-500/20 text-sky-300'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {breathingSoundsEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Strictness + Simulation Bench */}
      <div className="mt-4 flex flex-col gap-3 border-t border-slate-800/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Gate Strictness:</span>
          <div
            role="group"
            aria-label="Voice gate strictness"
            className="inline-flex rounded-lg border border-slate-800 bg-[#090D14] p-0.5"
          >
            {(['balanced', 'strict', 'ultra'] as VoiceGateStrictness[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdateVoiceGateConfig({ ...cfg, strictness: mode })}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                  cfg.strictness === mode
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSimulatePreset('female')}
            className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
          >
            Test Female (215Hz)
          </button>
          <button
            type="button"
            onClick={() => handleSimulatePreset('male')}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 hover:border-amber-500/40 whitespace-nowrap"
          >
            Test Male (118Hz)
          </button>
          <button
            type="button"
            onClick={() => handleSimulatePreset('spoof')}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:border-rose-500/40 whitespace-nowrap"
          >
            Test Robot / Replay
          </button>
        </div>
      </div>

      {micProbeError && (
        <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {micProbeError}
        </div>
      )}

      {/* Last 3-Check Acoustic Telemetry Output */}
      {lastAnalysis ? (
        <div className="mt-4 rounded-xl border border-slate-800 bg-[#090D14] p-4 space-y-3 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              {lastAnalysis.passed ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-emerald-300">
                    PASS · Live Female Human Voice Verified
                  </span>
                </>
              ) : (
                <>
                  <ShieldX className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                  <span className="text-rose-300">
                    REFUSED ·{' '}
                    {lastAnalysis.verdict === 'male_voice'
                      ? 'Male Vocal Range Detected'
                      : lastAnalysis.verdict === 'robot_or_replay_spoof'
                      ? 'Recorded / Synthetic Spoof Detected'
                      : 'Unclear / Silent Signal'}
                  </span>
                </>
              )}
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Confidence {Math.round(lastAnalysis.confidence * 100)}%
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-slate-400">YIN Pitch (F0)</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-100">
                {lastAnalysis.pitchHz > 0 ? `${lastAnalysis.pitchHz} Hz` : '--'}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Formant Ratio</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-100">
                {Math.round(lastAnalysis.formantScore * 100)}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Vocal Jitter</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-100">
                {lastAnalysis.jitterPercent}%
              </div>
            </div>
            <div>
              <div className="text-slate-400">Breath Liveness</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-100">
                {Math.round(lastAnalysis.breathLivenessScore * 100)}%
              </div>
            </div>
          </div>

          {!lastAnalysis.passed && lastAnalysis.refusalMessage && (
            <div className="flex items-start gap-2 border-t border-slate-800/80 pt-3 text-xs text-rose-200">
              <Volume2 className="mt-0.5 h-3.5 w-3.5 text-rose-400 shrink-0" aria-hidden="true" />
              <span>Polite Refusal: &ldquo;{lastAnalysis.refusalMessage}&rdquo;</span>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-800 bg-[#090D14] px-4 py-3 text-xs text-slate-400">
          <Activity className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
          <span>
            Run &ldquo;Test Live Mic Voice&rdquo; or a preset test above to inspect YIN pitch,
            formants, anti-spoof flatness, and polite refusal behavior.
          </span>
        </div>
      )}

      {/* Honest Architecture Note */}
      <div className="mt-3 text-[11px] text-slate-400 leading-relaxed">
        Web uses real-time WebAudio YIN + Anti-Spoof + 24kHz Gemini Female HD voice (`Kore` / `Aoede`
        / `Leda`). Android export replaces default robotic TTS with offline Sherpa-ONNX Hindi VITS
        (~70MB) and AASIST ONNX (~8MB).
      </div>
    </section>
  );
}
