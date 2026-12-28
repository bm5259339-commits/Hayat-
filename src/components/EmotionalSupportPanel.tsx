import { HeartHandshake, Lock, Moon, Sparkles, Wind } from 'lucide-react';
import { useEffect, useState } from 'react';
import { detectEmotionalCue, detectLanguage } from '../lib/edgeEngine';
import type { EmotionCue, LanguageCode } from '../types/hayat';

interface EmotionalSupportPanelProps {
  assistantName: string;
  creatorName: string;
  isProcessing: boolean;
  onSendMessage: (text: string) => void;
  onControlAndroid: (action: string, target?: string, detail?: string) => void;
  onSpeakComfort: (text: string, language: LanguageCode) => void;
  onSavePrivateFeeling: (payload: {
    title: string;
    body: string;
    mood: EmotionCue;
    language: LanguageCode;
  }) => void;
}

type BreathPhase = 'inhale' | 'hold' | 'exhale';

const PHASE_CONFIG: Record<
  BreathPhase,
  { label: string; hint: string; duration: number; next: BreathPhase }
> = {
  inhale: {
    label: 'Breathe In Slowly',
    hint: 'Naak se gehri saans andar lijiye',
    duration: 4,
    next: 'hold',
  },
  hold: {
    label: 'Hold Gently',
    hint: 'Kuch pal shaanti se rokein',
    duration: 4,
    next: 'exhale',
  },
  exhale: {
    label: 'Long Soft Exhale',
    hint: 'Dheere se saara tension bahar chhod dein',
    duration: 6,
    next: 'inhale',
  },
};

export function EmotionalSupportPanel({
  assistantName,
  creatorName,
  isProcessing,
  onSendMessage,
  onControlAndroid,
  onSpeakComfort,
  onSavePrivateFeeling,
}: EmotionalSupportPanelProps) {
  const [breathingActive, setBreathingActive] = useState(false);
  const [phase, setPhase] = useState<BreathPhase>('inhale');
  const [secondsLeft, setSecondsLeft] = useState(PHASE_CONFIG.inhale.duration);
  const [cyclesCompleted, setCyclesCompleted] = useState(0);

  const [feelingText, setFeelingText] = useState('');
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!breathingActive) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        setPhase((currentPhase) => {
          const nextPhase = PHASE_CONFIG[currentPhase].next;
          if (currentPhase === 'exhale') {
            setCyclesCompleted((c) => c + 1);
          }
          setSecondsLeft(PHASE_CONFIG[nextPhase].duration);
          return nextPhase;
        });
        return 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [breathingActive]);

  const handleToggleBreathing = () => {
    if (breathingActive) {
      setBreathingActive(false);
      setPhase('inhale');
      setSecondsLeft(PHASE_CONFIG.inhale.duration);
      return;
    }
    setPhase('inhale');
    setSecondsLeft(PHASE_CONFIG.inhale.duration);
    setCyclesCompleted(0);
    setBreathingActive(true);
    onSpeakComfort(
      `Shaant ho jaiye ${creatorName}, main yahin aapke saath hoon. Mere saath chaar second gehri saans andar lijiye, phir dheere se chhodiye.`,
      'hinglish'
    );
  };

  const handleGentleComfortMode = () => {
    onControlAndroid('toggle_setting', 'dnd', 'on');
    onControlAndroid('brightness', '25');
    onControlAndroid('media', 'play');
    onSendMessage(
      'Gentle comfort mode chalu karo — dil thoda heavy lag raha hai, DND aur soft music ke saath emotional support do.'
    );
  };

  const handleSaveFeeling = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = feelingText.trim();
    if (!cleaned) return;
    const mood = detectEmotionalCue(cleaned);
    const language = detectLanguage(cleaned);
    onSavePrivateFeeling({
      title: `Private Reflection (${mood})`,
      body: cleaned,
      mood,
      language,
    });
    setFeelingText('');
    setSavedFeedback(`Saved privately as "${mood}" inside your local encrypted vault.`);
    window.setTimeout(() => setSavedFeedback(null), 4000);
    onSpeakComfort(
      language === 'en'
        ? `Thank you for trusting me with what you feel, ${creatorName}. I have sealed this safely inside your private vault.`
        : `Dil ki baat batane ke liye shukriya ${creatorName}. Maine ise aapke private vault mein surakshit rakh liya hai.`,
      language
    );
  };

  const phaseMeta = PHASE_CONFIG[phase];

  return (
    <section
      aria-label="Emotional support and calming companion"
      className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-400">
            <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Emotional Support Mode · Private Human Care</span>
          </div>
          <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
            {assistantName} Emotional Comfort &amp; Grounding
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Talk freely in Hindi, Hinglish, or English when stressed or lonely—{assistantName} listens
            without judgment and keeps every feeling on-device.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleBreathing}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            breathingActive
              ? 'border border-teal-400/50 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25'
              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
          }`}
        >
          <Wind className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{breathingActive ? 'Stop Breathing' : 'Start Calm Breathing'}</span>
        </button>
      </div>

      {/* Live 4-4-6 Breathing Pacer (Shown smoothly when active) */}
      {breathingActive && (
        <div className="mt-4 flex flex-col items-center justify-between gap-4 border-t border-slate-800/80 pt-4 sm:flex-row">
          <div className="flex items-center gap-4">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <div
                className={`h-14 w-14 rounded-full border-2 border-teal-400/70 bg-teal-500/15 transition-transform duration-1000 ease-in-out ${
                  phase === 'inhale' || phase === 'hold' ? 'scale-110' : 'scale-85 opacity-80'
                }`}
              />
              <span className="absolute font-mono text-base font-semibold text-teal-200 tabular-nums">
                {secondsLeft}s
              </span>
            </div>
            <div>
              <div className="text-sm font-semibold text-teal-300">{phaseMeta.label}</div>
              <div className="text-xs text-slate-400">{phaseMeta.hint}</div>
              <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                4s In · 4s Hold · 6s Out · Cycles completed: {cyclesCompleted}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onSpeakComfort(
                `Main yahin hoon ${creatorName}. Aap surakshit hain, sab theek ho jayega.`,
                'hinglish'
              )
            }
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-teal-500/40 hover:text-teal-300 whitespace-nowrap shrink-0"
          >
            Hear Comfort Voice
          </button>
        </div>
      )}

      {/* Quick Bilingual Emotional Support Actions */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={isProcessing}
          onClick={() =>
            onSendMessage('Mujhe bahut stress aur tension ho rahi hai, emotional support chahiye')
          }
          className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left transition-colors hover:border-amber-500/40 disabled:opacity-50"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">Stressed or Overwhelmed</div>
            <div className="text-[11px] text-slate-400 truncate">
              Calming reassurance &amp; gentle listener
            </div>
          </div>
          <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0 ml-2" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={isProcessing}
          onClick={() =>
            onSendMessage('Aaj thoda akela aur udas feel ho raha hai, mere saath baat karo')
          }
          className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left transition-colors hover:border-teal-500/40 disabled:opacity-50"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">Feeling Lonely or Low</div>
            <div className="text-[11px] text-slate-400 truncate">
              Warm human-bond company in Hindi/English
            </div>
          </div>
          <HeartHandshake className="h-3.5 w-3.5 text-teal-400 shrink-0 ml-2" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={isProcessing}
          onClick={handleGentleComfortMode}
          className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left transition-colors hover:border-sky-500/40 disabled:opacity-50"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">Quiet Comfort Phone Mode</div>
            <div className="text-[11px] text-slate-400 truncate">
              DND On · Brightness 25% · Play soothing Lo-Fi
            </div>
          </div>
          <Moon className="h-3.5 w-3.5 text-sky-400 shrink-0 ml-2" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={isProcessing}
          onClick={() =>
            onSendMessage('Thank you HAYAT, tumhare saath baat karke dil halka ho gaya')
          }
          className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-left transition-colors hover:border-emerald-500/40 disabled:opacity-50"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">Feeling Better · Gratitude</div>
            <div className="text-[11px] text-slate-400 truncate">
              Share appreciation &amp; update mood trend
            </div>
          </div>
          <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0 ml-2" aria-hidden="true" />
        </button>
      </div>

      {/* Private Encrypted Heart-to-Heart Journal Input */}
      <form
        onSubmit={handleSaveFeeling}
        className="mt-4 flex flex-col gap-2 border-t border-slate-800/80 pt-4 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <input
            type="text"
            value={feelingText}
            onChange={(e) => setFeelingText(e.target.value)}
            placeholder="Dil ki koi baat likhein (saved encrypted only on this device)..."
            aria-label="Write a private emotional reflection"
            className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-teal-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={!feelingText.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-teal-500/40 hover:text-teal-300 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Save to Private Vault</span>
        </button>
      </form>

      {savedFeedback && (
        <div className="mt-2 text-xs text-emerald-400">{savedFeedback}</div>
      )}
    </section>
  );
}
