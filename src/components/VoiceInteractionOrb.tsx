import { useEffect, useRef } from 'react';
import type { SpectrumSnapshot } from './LiveAudioWaveform';

interface VoiceInteractionOrbProps {
  pyaarBhariMode: boolean;
  liveStatus: 'idle' | 'connecting' | 'connected' | 'closed' | 'error';
  isLiveSpeaking: boolean;
  isListening: boolean;
  isProcessing: boolean;
  getLiveSpectrum: (barCount: number) => SpectrumSnapshot;
  onClick?: () => void;
  title?: string;
}

const WAVE_SAMPLES = 12;

export function VoiceInteractionOrb({
  pyaarBhariMode,
  liveStatus,
  isLiveSpeaking,
  isListening,
  isProcessing,
  getLiveSpectrum,
  onClick,
  title,
}: VoiceInteractionOrbProps) {
  const coreRef = useRef<HTMLDivElement | null>(null);
  const ripple1Ref = useRef<HTMLSpanElement | null>(null);
  const ripple2Ref = useRef<HTMLSpanElement | null>(null);
  const ripple3Ref = useRef<HTMLSpanElement | null>(null);
  const wavePathRef = useRef<SVGPathElement | null>(null);
  const waveSecondaryPathRef = useRef<SVGPathElement | null>(null);

  const getSpectrumRef = useRef(getLiveSpectrum);
  getSpectrumRef.current = getLiveSpectrum;

  const isLiveActive = liveStatus === 'connected' || liveStatus === 'connecting';
  const isAudioDriven = isLiveActive || isListening || isLiveSpeaking || isProcessing;

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Reset transforms cleanly when idle
    if (!isAudioDriven || prefersReducedMotion) {
      if (coreRef.current) {
        coreRef.current.style.transform = '';
        coreRef.current.style.boxShadow = '';
      }
      if (wavePathRef.current) {
        wavePathRef.current.setAttribute('d', 'M10 18 Q14 14 18 18 T26 18');
      }
      if (waveSecondaryPathRef.current) {
        waveSecondaryPathRef.current.setAttribute('d', 'M10 18 Q14 21 18 18 T26 18');
      }
      return;
    }

    let rafId = 0;
    let smoothedOut = 0;
    let smoothedIn = 0;
    let smoothedCombined = 0;

    const buildWavePath = (
      amplitude: number,
      phase: number,
      bars: number[],
      invert: boolean
    ): string => {
      const startX = 7;
      const endX = 29;
      const width = endX - startX;
      const midY = 18;
      const points: string[] = [];
      const steps = 10;

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = startX + t * width;
        // Taper amplitude smoothly to zero at both orb edges
        const envelope = Math.sin(Math.PI * t);
        const barIdx = Math.min(bars.length - 1, Math.floor(t * bars.length));
        const spectralLift = (bars[barIdx] ?? 0) * 6.5;
        const harmonic =
          Math.sin(t * Math.PI * 2.6 + phase) * (amplitude * 5.8 + spectralLift);
        const y = midY + envelope * (invert ? -harmonic * 0.65 : harmonic);
        points.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      return points.join(' ');
    };

    const animateFrame = (now: number) => {
      const snapshot = getSpectrumRef.current(WAVE_SAMPLES);
      const rawOut = Math.min(1, snapshot.outputLevel * 2.4);
      const rawIn = Math.min(1, snapshot.inputLevel * 2.4);

      smoothedOut += (rawOut - smoothedOut) * 0.28;
      smoothedIn += (rawIn - smoothedIn) * 0.28;

      const ambientFloor =
        liveStatus === 'connecting'
          ? 0.22 + 0.12 * Math.sin(now * 0.005)
          : isProcessing
          ? 0.24 + 0.1 * Math.sin(now * 0.006)
          : isLiveActive
          ? 0.14 + 0.06 * Math.sin(now * 0.004)
          : isListening
          ? 0.2 + 0.08 * Math.sin(now * 0.0055)
          : 0;

      const targetCombined = Math.max(ambientFloor, smoothedOut, smoothedIn);
      smoothedCombined += (targetCombined - smoothedCombined) * 0.25;

      const speakingUser = smoothedIn > smoothedOut + 0.05;
      const glowColor = speakingUser
        ? '56, 189, 248' // Sky Blue for user voice input
        : pyaarBhariMode
        ? '244, 63, 94' // Warm Rose for Pyaar Bhari voice
        : '16, 185, 129'; // Emerald for balanced live output

      // 1. Core orb smooth scale & acoustic halo pulse
      if (coreRef.current) {
        const coreScale = 1 + smoothedCombined * 0.14;
        const glowRadius = 8 + smoothedCombined * 18;
        const glowAlpha = (0.22 + smoothedCombined * 0.48).toFixed(2);
        coreRef.current.style.transform = `scale(${coreScale.toFixed(3)})`;
        coreRef.current.style.boxShadow = `0 0 ${glowRadius.toFixed(1)}px rgba(${glowColor}, ${glowAlpha})`;
      }

      // 2. Three staggered concentric waveform ripples reacting to real-time energy
      const updateRipple = (
        el: HTMLSpanElement | null,
        phaseOffset: number,
        maxScale: number
      ) => {
        if (!el) return;
        const cycle = ((now * 0.00085 + phaseOffset) % 1 + 1) % 1;
        const scale = 1 + cycle * (0.35 + smoothedCombined * maxScale);
        const fade = (1 - cycle) * (0.2 + smoothedCombined * 0.65);
        el.style.transform = `scale(${scale.toFixed(3)})`;
        el.style.opacity = Math.max(0, Math.min(0.85, fade)).toFixed(2);
        el.style.borderColor = `rgba(${glowColor}, ${(0.45 + smoothedCombined * 0.45).toFixed(2)})`;
      };

      updateRipple(ripple1Ref.current, 0, 0.55);
      updateRipple(ripple2Ref.current, 0.33, 0.72);
      updateRipple(ripple3Ref.current, 0.66, 0.9);

      // 3. Harmonic dual-wave paths inside the orb
      const activeBars = speakingUser ? snapshot.inputBars : snapshot.outputBars;
      const waveAmp = Math.max(0.25, smoothedCombined);
      if (wavePathRef.current) {
        wavePathRef.current.setAttribute(
          'd',
          buildWavePath(waveAmp, now * 0.009, activeBars, false)
        );
      }
      if (waveSecondaryPathRef.current) {
        waveSecondaryPathRef.current.setAttribute(
          'd',
          buildWavePath(waveAmp * 0.85, now * 0.0065 + 1.4, activeBars, true)
        );
      }

      rafId = window.requestAnimationFrame(animateFrame);
    };

    rafId = window.requestAnimationFrame(animateFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAudioDriven, isListening, isLiveActive, isLiveSpeaking, isProcessing, liveStatus, pyaarBhariMode]);

  const orbClasses =
    isLiveSpeaking || isListening
      ? pyaarBhariMode
        ? 'border-rose-400 bg-rose-500/25 text-rose-200'
        : 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
      : liveStatus === 'connected'
      ? pyaarBhariMode
        ? 'border-rose-400/80 bg-rose-500/20 text-rose-300'
        : 'border-sky-400 bg-sky-500/20 text-sky-300'
      : isProcessing || liveStatus === 'connecting'
      ? 'border-sky-400 bg-sky-500/15 text-sky-300'
      : pyaarBhariMode
      ? 'hayat-breathing-orb border-rose-400/50 bg-rose-500/15 text-rose-300'
      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400';

  const WrapperTag = onClick ? 'button' : 'div';

  return (
    <WrapperTag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      title={title}
      aria-label={
        onClick
          ? isLiveActive
            ? 'Gemini Live voice orb active — tap to end session'
            : 'Voice orb — tap to start Gemini Live voice'
          : undefined
      }
      className="relative flex h-11 w-11 shrink-0 items-center justify-center focus:outline-none"
    >
      {/* Responsive Concentric Waveform Ripples (visible during active voice / live sessions) */}
      {isAudioDriven && (
        <>
          <span
            ref={ripple1Ref}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-emerald-400/50 will-change-transform"
          />
          <span
            ref={ripple2Ref}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-emerald-400/40 will-change-transform"
          />
          <span
            ref={ripple3Ref}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border border-sky-400/30 will-change-transform"
          />
        </>
      )}

      {/* Core Acoustic Orb */}
      <div
        ref={coreRef}
        className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-300 will-change-transform ${orbClasses}`}
      >
        <svg viewBox="0 0 36 36" className="h-6 w-6" aria-hidden="true">
          <circle
            cx="18"
            cy="18"
            r="12.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeOpacity="0.35"
          />
          <path
            ref={waveSecondaryPathRef}
            d="M10 18 Q14 21 18 18 T26 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeOpacity="0.45"
            strokeLinecap="round"
          />
          <path
            ref={wavePathRef}
            d="M10 18 Q14 14 18 18 T26 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </WrapperTag>
  );
}
