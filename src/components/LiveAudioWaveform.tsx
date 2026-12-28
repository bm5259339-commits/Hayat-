import { useEffect, useRef, useState } from 'react';
import type { VoicePersona } from '../types/hayat';

export interface SpectrumSnapshot {
  inputBars: number[];
  outputBars: number[];
  inputLevel: number;
  outputLevel: number;
}

interface LiveAudioWaveformProps {
  assistantName: string;
  voiceName: VoicePersona;
  pyaarBhariMode?: boolean;
  liveStatus: 'idle' | 'connecting' | 'connected' | 'closed' | 'error';
  isLiveSpeaking: boolean;
  getSpectrumSnapshot: (barCount: number) => SpectrumSnapshot;
}

const BAR_COUNT = 28;

export function LiveAudioWaveform({
  assistantName,
  voiceName,
  pyaarBhariMode = false,
  liveStatus,
  isLiveSpeaking,
  getSpectrumSnapshot,
}: LiveAudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getSpectrumRef = useRef(getSpectrumSnapshot);
  getSpectrumRef.current = getSpectrumSnapshot;

  const [activeChannel, setActiveChannel] = useState<'connecting' | 'output' | 'input' | 'listening'>(
    liveStatus === 'connecting' ? 'connecting' : 'listening'
  );
  const [peakPercent, setPeakPercent] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastLabelUpdate = 0;
    const smoothedIn = new Float32Array(BAR_COUNT);
    const smoothedOut = new Float32Array(BAR_COUNT);

    const renderFrame = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const cssWidth = canvas.clientWidth || 340;
      const cssHeight = canvas.clientHeight || 52;

      if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
        canvas.width = Math.round(cssWidth * dpr);
        canvas.height = Math.round(cssHeight * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const snapshot = getSpectrumRef.current(BAR_COUNT);
      const midY = cssHeight / 2;

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(cssWidth, midY);
      ctx.stroke();

      const slotWidth = cssWidth / BAR_COUNT;
      const barWidth = Math.max(2.5, slotWidth * 0.52);

      // Center-weighted symmetry mapping so low-mid vocal energy radiates outward cleanly
      const half = Math.floor(BAR_COUNT / 2);

      for (let i = 0; i < BAR_COUNT; i++) {
        const distFromCenter = Math.abs(i - (BAR_COUNT - 1) / 2) / half;
        const freqIdx = Math.min(BAR_COUNT - 1, Math.floor(distFromCenter * (BAR_COUNT * 0.85)));

        const targetIn = snapshot.inputBars[freqIdx] ?? 0;
        const targetOut = snapshot.outputBars[freqIdx] ?? 0;

        // Smooth decay/attack
        const lerp = prefersReducedMotion ? 0.15 : 0.34;
        smoothedIn[i] = smoothedIn[i] + (targetIn - smoothedIn[i]) * lerp;
        smoothedOut[i] = smoothedOut[i] + (targetOut - smoothedOut[i]) * lerp;

        // Gentle idle breathing ripple only while connected and silent
        const idlePulse =
          liveStatus === 'connected' && !prefersReducedMotion
            ? 0.06 + 0.04 * Math.sin(now * 0.004 + i * 0.45)
            : 0.04;

        const outAmp = Math.max(idlePulse, smoothedOut[i]);
        const inAmp = smoothedIn[i];

        const x = i * slotWidth + (slotWidth - barWidth) / 2;

        // Draw Assistant 24kHz Output Bar (Warm Rose in Pyaar Bhari mode, Emerald otherwise)
        const outHeight = Math.max(3, outAmp * (cssHeight * 0.88));
        ctx.fillStyle = pyaarBhariMode
          ? outAmp > 0.14
            ? 'rgba(244, 114, 182, 0.92)'
            : 'rgba(244, 114, 182, 0.28)'
          : outAmp > 0.14
          ? 'rgba(16, 185, 129, 0.92)'
          : 'rgba(16, 185, 129, 0.28)';
        ctx.beginPath();
        ctx.roundRect(x, midY - outHeight / 2, barWidth, outHeight, barWidth / 2);
        ctx.fill();

        // Draw User Mic Input Bar (Sky Blue) overlaid when user speaks
        if (inAmp > 0.06) {
          const inHeight = Math.max(3, inAmp * (cssHeight * 0.84));
          ctx.fillStyle = 'rgba(56, 189, 248, 0.88)';
          ctx.beginPath();
          ctx.roundRect(x, midY - inHeight / 2, barWidth, inHeight, barWidth / 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Throttle React text readout updates to ~8Hz for clean legibility & low overhead
      if (now - lastLabelUpdate > 120) {
        lastLabelUpdate = now;
        const outPct = Math.round(Math.min(1, snapshot.outputLevel * 2.1) * 100);
        const inPct = Math.round(Math.min(1, snapshot.inputLevel * 2.1) * 100);
        setPeakPercent(Math.max(outPct, inPct));

        if (liveStatus === 'connecting') {
          setActiveChannel('connecting');
        } else if (isLiveSpeaking || snapshot.outputLevel > 0.05) {
          setActiveChannel('output');
        } else if (snapshot.inputLevel > 0.05) {
          setActiveChannel('input');
        } else {
          setActiveChannel('listening');
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [liveStatus, isLiveSpeaking]);

  const statusText =
    activeChannel === 'connecting'
      ? 'Connecting 24kHz Gemini Live...'
      : activeChannel === 'output'
      ? `${assistantName} Speaking · ${voiceName} 24kHz`
      : activeChannel === 'input'
      ? 'Voice Input Active · 16kHz Mic'
      : 'Listening Live · Hindi & English';

  return (
    <div className="border-b border-emerald-500/25 bg-[#0C131F] px-4 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`font-medium truncate ${
              activeChannel === 'input'
                ? 'text-sky-300'
                : activeChannel === 'output'
                ? 'text-emerald-300'
                : 'text-slate-300'
            }`}
          >
            {statusText}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
          <span className="text-sky-400">IN</span>
          <span aria-hidden="true">/</span>
          <span className={pyaarBhariMode ? 'text-rose-400' : 'text-emerald-400'}>OUT</span>
          <span aria-hidden="true">·</span>
          <span>{String(peakPercent).padStart(2, '0')}%</span>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        aria-label="Real-time voice input and Gemini Live output waveform"
        className="block h-[50px] w-full"
      />
    </div>
  );
}
