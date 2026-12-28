import {
  Brain,
  Clock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  isWithinQuietHours,
  LEARNING_APPLY_THRESHOLD,
} from '../lib/selfLearningEngine';
import type { LearnedPattern, LearningType } from '../types/hayat';

interface SelfLearningPanelProps {
  assistantName: string;
  patterns: LearnedPattern[];
  selfLearningEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  isProcessing: boolean;
  onToggleSelfLearning: () => void;
  onUpdateQuietHours: (start: string, end: string) => void;
  onUpdatePattern: (id: string, patch: Partial<LearnedPattern>) => void;
  onDeletePattern: (id: string) => void;
  onRunDecayAndMining: () => void;
  onSendMessage: (prompt: string) => void;
}

const DOMAIN_LABELS: Record<LearnedPattern['domain'], string> = {
  routine: 'Routine',
  vocabulary: 'Vocabulary',
  emotion: 'Emotion',
  timing: 'Timing',
  preference: 'Preference',
};

const TYPE_LABELS: Record<LearningType, string> = {
  implicit: 'Implicit',
  explicit: 'Explicit',
  feedback: 'Feedback',
};

export function SelfLearningPanel({
  assistantName,
  patterns,
  selfLearningEnabled,
  quietHoursStart,
  quietHoursEnd,
  isProcessing,
  onToggleSelfLearning,
  onUpdateQuietHours,
  onUpdatePattern,
  onDeletePattern,
  onRunDecayAndMining,
  onSendMessage,
}: SelfLearningPanelProps) {
  const [filterType, setFilterType] = useState<'all' | LearningType>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftSummary, setDraftSummary] = useState('');
  const [draftBehavior, setDraftBehavior] = useState('');
  const [minerStatus, setMinerStatus] = useState<string | null>(null);

  const quietNow = isWithinQuietHours(quietHoursStart, quietHoursEnd);
  const activeCount = patterns.filter((p) => p.confidence >= LEARNING_APPLY_THRESHOLD).length;
  const feedbackCount = patterns.filter((p) => p.learningType === 'feedback').length;

  const filtered =
    filterType === 'all'
      ? patterns
      : patterns.filter((p) => p.learningType === filterType);

  const sorted = [...filtered].sort((a, b) => b.confidence - a.confidence);

  const beginEdit = (pattern: LearnedPattern) => {
    setEditingId(pattern.id);
    setDraftSummary(pattern.summary);
    setDraftBehavior(pattern.preferredBehavior);
  };

  const handleSaveEdit = (pattern: LearnedPattern) => {
    const cleanedSummary = draftSummary.trim();
    const cleanedBehavior = draftBehavior.trim();
    if (!cleanedSummary || !cleanedBehavior) return;
    onUpdatePattern(pattern.id, {
      summary: cleanedSummary,
      preferredBehavior: cleanedBehavior,
      learningType: 'feedback',
      confidence: Math.max(pattern.confidence, 0.88),
      reinforcementCount: pattern.reinforcementCount + 1,
      lastReinforcedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  const handleReinforce = (pattern: LearnedPattern) => {
    onUpdatePattern(pattern.id, {
      confidence: Math.min(0.99, Number((pattern.confidence + 0.08).toFixed(2))),
      reinforcementCount: pattern.reinforcementCount + 1,
      lastReinforcedAt: new Date().toISOString(),
    });
  };

  const handleTriggerMiner = () => {
    onRunDecayAndMining();
    setMinerStatus('Nightly Pattern Miner & Memory Decay cycle completed.');
    window.setTimeout(() => setMinerStatus(null), 3500);
  };

  return (
    <section
      aria-label="HAYAT Self-Learning and Kya Seekha transparency controls"
      className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
            <Brain className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Self-Learning Engine · &ldquo;Kya Seekha&rdquo; Transparency</span>
          </div>
          <h2 className="mt-1 font-display text-lg font-semibold text-slate-50">
            {assistantName} Self-Learning &amp; Confidence Memory
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Observes your Hinglish vocabulary, routines, and &ldquo;Nahi, aise karo&rdquo;
            feedback automatically—applying traits above 55% live without retraining.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleSelfLearning}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            selfLearningEnabled
              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{selfLearningEnabled ? 'Self-Learning Active' : 'Learning Paused'}</span>
        </button>
      </div>

      {/* Summary Metrics + Quiet Hours Strip */}
      <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-4 sm:grid-cols-12 items-center tabular-nums">
        <div className="grid grid-cols-3 gap-3 sm:col-span-6 text-xs">
          <div>
            <div className="text-slate-400">Applied Live (&ge; 55%)</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-emerald-400">
              {activeCount}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Feedback Corrections</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-sky-400">
              {feedbackCount}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Total Observed</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-slate-100">
              {patterns.length}
            </div>
          </div>
        </div>

        <div className="sm:col-span-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-slate-300">
            <Clock className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              Quiet Hours{quietNow ? ' (Active Now)' : ''}:
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-slate-200">
            <input
              type="time"
              aria-label="Quiet hours start"
              value={quietHoursStart}
              onChange={(e) => onUpdateQuietHours(e.target.value, quietHoursEnd)}
              className="rounded border border-slate-700 bg-[#0F1520] px-2 py-1 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
            <span className="text-slate-500">to</span>
            <input
              type="time"
              aria-label="Quiet hours end"
              value={quietHoursEnd}
              onChange={(e) => onUpdateQuietHours(quietHoursStart, e.target.value)}
              className="rounded border border-slate-700 bg-[#0F1520] px-2 py-1 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Filter Bar + Action Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
        <div
          role="group"
          aria-label="Filter learned patterns by learning type"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#090D14] p-1"
        >
          {(
            [
              ['all', 'All'],
              ['implicit', 'Implicit'],
              ['explicit', 'Explicit'],
              ['feedback', 'Feedback'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilterType(id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                filterType === id
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTriggerMiner}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 whitespace-nowrap"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Run Nightly Miner &amp; Decay</span>
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage(
                'Nahi, jab main thaka hoon toh sirf DND on karo, music mat chalao'
              )
            }
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-sky-300 hover:border-sky-500/40 whitespace-nowrap disabled:opacity-50"
          >
            Test Feedback Correction
          </button>
        </div>
      </div>

      {minerStatus && (
        <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {minerStatus}
        </div>
      )}

      {/* Learned Patterns List */}
      <div className="mt-4 divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#090D14]">
        {sorted.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No learned traits in this filter yet. Chat naturally or say &ldquo;Seekh lo...&rdquo; to
            teach {assistantName} a new rule.
          </div>
        ) : (
          sorted.map((pattern) => {
            const pct = Math.round(pattern.confidence * 100);
            const appliedLive = pattern.confidence >= LEARNING_APPLY_THRESHOLD;
            const isEditing = editingId === pattern.id;

            return (
              <div key={pattern.id} className="p-4 space-y-2.5">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Learned Observation
                      </label>
                      <input
                        type="text"
                        value={draftSummary}
                        onChange={(e) => setDraftSummary(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Preferred Behavior (&ldquo;Aise Karo&rdquo;)
                      </label>
                      <input
                        type="text"
                        value={draftBehavior}
                        onChange={(e) => setDraftBehavior(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(pattern)}
                        className="rounded-md bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Save &ldquo;Aise Karo&rdquo;
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                          <span className="font-medium text-slate-300">
                            {DOMAIN_LABELS[pattern.domain]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{TYPE_LABELS[pattern.learningType]}</span>
                          <span aria-hidden="true">·</span>
                          <span className={appliedLive ? 'text-emerald-400 font-medium' : 'text-amber-400'}>
                            {appliedLive ? 'Applied Live' : 'Observing'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{pattern.reinforcementCount}x</span>
                          {pattern.decayExempt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-400">Pinned</span>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-medium text-slate-100">
                          {pattern.summary}
                        </div>
                        <div className="text-xs text-slate-400">
                          Behavior: {pattern.preferredBehavior}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleReinforce(pattern)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/40 whitespace-nowrap"
                          title="Boost confidence score"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>Reinforce</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => beginEdit(pattern)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-600 whitespace-nowrap"
                          title="Edit or correct this learned rule"
                        >
                          <Pencil className="h-3 w-3" aria-hidden="true" />
                          <span>Aise Karo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePattern(pattern.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-rose-300 hover:border-rose-500/40 whitespace-nowrap"
                          title="Forget this learned pattern immediately"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Bhool Jao</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-1 tabular-nums">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${
                            appliedLive ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-slate-300 w-10 text-right">
                        {pct}%
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Self-Learning Safety Guard Note */}
      <div className="mt-4 flex items-center gap-2 text-[11px] text-slate-400">
        <ShieldAlert className="h-3.5 w-3.5 text-teal-400 shrink-0" aria-hidden="true" />
        <span>
          Safety Filter Active: OTPs, PINs, passwords, Aadhaar/PAN, and emotional dependency loops
          are automatically blocked from self-learning.
        </span>
      </div>
    </section>
  );
}
