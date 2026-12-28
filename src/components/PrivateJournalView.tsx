import {
  Check,
  Clock,
  Lock,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { isSpeechRecognitionSupported, startVoiceRecognition } from '../lib/speech';
import type { EmotionCue, JournalEntry, LanguageCode } from '../types/hayat';

interface PrivateJournalViewProps {
  entries: JournalEntry[];
  onCreateEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>) => string;
  onUpdateEntry: (id: string, patch: Partial<JournalEntry>) => void;
  onDeleteEntry: (id: string) => void;
  onPromoteToMemory: (entry: JournalEntry) => void;
}

const MOODS: EmotionCue[] = [
  'Calm',
  'Grateful',
  'Inspired',
  'Focused',
  'Reflective',
  'Warm',
  'Tired',
];

export function PrivateJournalView({
  entries,
  onCreateEntry,
  onUpdateEntry,
  onDeleteEntry,
  onPromoteToMemory,
}: PrivateJournalViewProps) {
  const [selectedId, setSelectedId] = useState<string>(entries[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<'all' | EmotionCue>('all');
  const [isDictating, setIsDictating] = useState(false);
  const [dictationLang, setDictationLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [dictationError, setDictationError] = useState<string | null>(null);

  const stopDictationRef = useRef<(() => void) | null>(null);

  const sortedEntries = [...entries]
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .filter((entry) => {
      const matchesMood = moodFilter === 'all' || entry.mood === moodFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        entry.title.toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q);
      return matchesMood && matchesSearch;
    });

  const activeEntry =
    entries.find((e) => e.id === selectedId) ?? sortedEntries[0] ?? null;

  const handleNewNote = () => {
    const id = onCreateEntry({
      title: 'Untitled Private Note',
      body: '',
      mood: 'Calm',
      language: 'hinglish',
      pinned: false,
    });
    setSelectedId(id);
  };

  const handleToggleDictation = () => {
    if (!activeEntry) return;
    setDictationError(null);
    if (isDictating) {
      stopDictationRef.current?.();
      setIsDictating(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setDictationError('Voice dictation is not supported in this browser.');
      return;
    }
    setIsDictating(true);
    stopDictationRef.current = startVoiceRecognition({
      lang: dictationLang,
      onResult: (transcript) => {
        const separator = activeEntry.body.trim().length > 0 ? ' ' : '';
        onUpdateEntry(activeEntry.id, {
          body: `${activeEntry.body}${separator}${transcript}`,
        });
      },
      onError: (reason) => setDictationError(reason),
      onEnd: () => setIsDictating(false),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Lock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>Alone &amp; Secure</span>
            <span aria-hidden="true">·</span>
            <span>Zero Cloud Access</span>
            <span aria-hidden="true">·</span>
            <span>Exact Chronological Timestamps</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50">
            Private Encrypted Journal
          </h1>
          <p className="text-sm text-slate-400">
            A calm, completely offline sanctuary for personal reflections in Hindi or English.
            Every entry is timestamped and encrypted locally inside your browser vault.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewNote}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>New Timestamped Note</span>
        </button>
      </div>

      {/* Main Split: Chronological Timeline + Editor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Timeline Sidebar */}
        <aside className="lg:col-span-4 space-y-4 rounded-2xl border border-slate-800 bg-[#0F1520] p-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search private entries..."
              className="w-full rounded-xl border border-slate-800 bg-[#090D14] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setMoodFilter('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                moodFilter === 'all'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All
            </button>
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMoodFilter(m)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  moodFilter === m
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-800/80 max-h-[540px] overflow-y-auto pr-1">
            {sortedEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No journal entries found. Create a private note to begin your chronological bond
                history.
              </div>
            ) : (
              sortedEntries.map((entry) => {
                const isSelected = activeEntry?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedId(entry.id)}
                    className={`w-full py-3.5 px-2.5 text-left transition-colors rounded-lg ${
                      isSelected
                        ? 'bg-slate-800/70'
                        : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm text-slate-100 truncate">
                        {entry.title || 'Untitled Note'}
                      </span>
                      {entry.pinned && (
                        <Pin className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-label="Pinned" />
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                      {entry.body || 'Empty note — click to start writing...'}
                    </p>
                    <div className="mt-2 flex items-center gap-2 font-mono text-[11px] text-slate-500 tabular-nums">
                      <span>{new Date(entry.createdAt).toLocaleDateString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(entry.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans text-emerald-400">{entry.mood}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Note Editor */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-800 bg-[#0F1520] p-6">
          {!activeEntry ? (
            <div className="py-20 text-center space-y-3">
              <p className="text-sm text-slate-400">
                Select an entry from your chronological timeline or create a new private note.
              </p>
              <button
                type="button"
                onClick={handleNewNote}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Create First Entry
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Timestamp & Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Created: {new Date(activeEntry.createdAt).toLocaleString()}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated: {new Date(activeEntry.updatedAt).toLocaleTimeString()}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEntry(activeEntry.id, { pinned: !activeEntry.pinned })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      activeEntry.pinned
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span>{activeEntry.pinned ? 'Pinned' : 'Pin'}</span>
                  </button>

                  {activeEntry.promotedToMemoryId ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 px-2">
                      <Check className="h-3.5 w-3.5" />
                      <span>Shared with HAYAT Memory</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPromoteToMemory(activeEntry)}
                      disabled={!activeEntry.body.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-40"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Recall in HAYAT Memory</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const remaining = entries.filter((e) => e.id !== activeEntry.id);
                      onDeleteEntry(activeEntry.id);
                      setSelectedId(remaining[0]?.id ?? '');
                    }}
                    aria-label="Delete journal entry"
                    className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Title */}
              <input
                type="text"
                value={activeEntry.title}
                onChange={(e) =>
                  onUpdateEntry(activeEntry.id, { title: e.target.value })
                }
                placeholder="Entry title..."
                className="w-full bg-transparent font-display text-2xl font-bold text-slate-50 placeholder:text-slate-600 focus:outline-none"
              />

              {/* Mood & Language Selectors + Voice Dictation */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-400">Mood</label>
                    <select
                      value={activeEntry.mood}
                      onChange={(e) =>
                        onUpdateEntry(activeEntry.id, {
                          mood: e.target.value as EmotionCue,
                        })
                      }
                      className="rounded-lg border border-slate-700 bg-[#090D14] px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      {MOODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-400">Language</label>
                    <select
                      value={activeEntry.language}
                      onChange={(e) =>
                        onUpdateEntry(activeEntry.id, {
                          language: e.target.value as LanguageCode,
                        })
                      }
                      className="rounded-lg border border-slate-700 bg-[#090D14] px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      <option value="hinglish">Hinglish</option>
                      <option value="hi">Hindi</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDictationLang((prev) => (prev === 'hi-IN' ? 'en-IN' : 'hi-IN'))
                    }
                    className="rounded-lg border border-slate-700 bg-[#090D14] px-2.5 py-1.5 font-mono text-xs text-slate-300"
                  >
                    {dictationLang}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleDictation}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isDictating
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-slate-700 bg-[#090D14] text-slate-200 hover:border-emerald-500/40'
                    }`}
                  >
                    {isDictating ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span>{isDictating ? 'Stop Dictation' : 'Voice Dictate'}</span>
                  </button>
                </div>
              </div>

              {dictationError && (
                <p className="text-xs text-amber-300">{dictationError}</p>
              )}

              {/* Body Editor */}
              <textarea
                rows={13}
                value={activeEntry.body}
                onChange={(e) =>
                  onUpdateEntry(activeEntry.id, { body: e.target.value })
                }
                placeholder="Write freely in Hindi, Hinglish, or English. Everything is encrypted instantaneously on your device..."
                className="w-full rounded-xl border border-slate-800 bg-[#090D14] p-4 text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
