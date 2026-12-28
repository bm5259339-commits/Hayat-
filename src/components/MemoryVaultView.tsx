import {
  Download,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type {
  EmotionCue,
  LanguageCode,
  MemoryCategory,
  MemoryEntry,
  VaultEnvelope,
} from '../types/hayat';

interface MemoryVaultViewProps {
  memories: MemoryEntry[];
  vaultEnvelope: VaultEnvelope | null;
  onAddMemory: (
    entry: Omit<
      MemoryEntry,
      'id' | 'createdAt' | 'updatedAt' | 'recallCount' | 'lastRecalledAt'
    >
  ) => void;
  onDeleteMemory: (id: string) => void;
  onImportEncryptedBackup: (envelope: VaultEnvelope) => Promise<void>;
}

const CATEGORIES: { id: 'all' | MemoryCategory; label: string }[] = [
  { id: 'all', label: 'All Memories' },
  { id: 'creator_bond', label: 'Creator Bond' },
  { id: 'shared_experience', label: 'Shared Experiences' },
  { id: 'emotional_cue', label: 'Emotional Cues' },
  { id: 'preference', label: 'Preferences' },
  { id: 'phone_habit', label: 'Phone Habits' },
];

const EMOTIONS: EmotionCue[] = [
  'Warm',
  'Grateful',
  'Inspired',
  'Focused',
  'Calm',
  'Reflective',
  'Tired',
];

export function MemoryVaultView({
  memories,
  vaultEnvelope,
  onAddMemory,
  onDeleteMemory,
  onImportEncryptedBackup,
}: MemoryVaultViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MemoryCategory>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showCiphertext, setShowCiphertext] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('shared_experience');
  const [newEmotion, setNewEmotion] = useState<EmotionCue>('Warm');
  const [newLanguage, setNewLanguage] = useState<LanguageCode>('hinglish');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = memories.filter((mem) => {
    const matchesCategory = categoryFilter === 'all' || mem.category === categoryFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      mem.title.toLowerCase().includes(q) ||
      mem.content.toLowerCase().includes(q) ||
      mem.emotionalCue.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    onAddMemory({
      title: newTitle.trim(),
      content: newContent.trim(),
      category: newCategory,
      emotionalCue: newEmotion,
      language: newLanguage,
    });
    setNewTitle('');
    setNewContent('');
    setShowAddForm(false);
  };

  const handleExportEncrypted = () => {
    if (!vaultEnvelope) return;
    const blob = new Blob([JSON.stringify(vaultEnvelope, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hayat-local-vault-${new Date().toISOString().slice(0, 10)}.hayat.enc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as VaultEnvelope;
      if (!parsed.ciphertextBase64 || !parsed.ivBase64) {
        setImportFeedback('Invalid encrypted vault file format.');
        return;
      }
      await onImportEncryptedBackup(parsed);
      setImportFeedback('Encrypted vault backup restored locally.');
    } catch {
      setImportFeedback('Could not decrypt backup with the active local key/PIN.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>On-Device Encrypted Memory Database</span>
            <span aria-hidden="true">·</span>
            <span>Web Crypto AES-256-GCM</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50">
            Human Memories &amp; Emotional Context
          </h1>
          <p className="text-sm text-slate-400">
            Every shared experience, creator recognition cue, and personal habit is timestamped
            and sealed locally in IndexedDB with zero server access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCiphertext((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            {showCiphertext ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showCiphertext ? 'Hide Ciphertext' : 'Inspect AES Ciphertext'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportEncrypted}
            disabled={!vaultEnvelope}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export .hayat.enc</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".enc,.json"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Store Memory</span>
          </button>
        </div>
      </div>

      {importFeedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {importFeedback}
        </div>
      )}

      {/* Live AES-256-GCM Ciphertext Inspector */}
      {showCiphertext && vaultEnvelope && (
        <section className="rounded-2xl border border-slate-800 bg-[#090D14] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
              <Lock className="h-3.5 w-3.5" />
              <span>Actual IndexedDB Encrypted Envelope ({vaultEnvelope.algorithm})</span>
            </div>
            <div className="font-mono text-[11px] text-slate-400 tabular-nums">
              Key Mode: {vaultEnvelope.keyMode} · Size: {vaultEnvelope.byteSize} chars · Updated:{' '}
              {new Date(vaultEnvelope.updatedAt).toLocaleTimeString()}
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 font-mono text-[11px] text-slate-300 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#0F1520] p-3">
              <div className="text-slate-500">12-Byte AES-GCM Initialization Vector (Base64)</div>
              <div className="mt-1 break-all text-emerald-300">{vaultEnvelope.ivBase64}</div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0F1520] p-3">
              <div className="text-slate-500">PBKDF2 Salt (Base64)</div>
              <div className="mt-1 break-all text-sky-300">{vaultEnvelope.saltBase64}</div>
            </div>
            <div className="md:col-span-2 rounded-lg border border-slate-800 bg-[#0F1520] p-3">
              <div className="text-slate-500">Encrypted Ciphertext Payload Preview</div>
              <div className="mt-1 break-all text-slate-400">
                {vaultEnvelope.ciphertextBase64.slice(0, 420)}...
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Add Memory Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Add Encrypted Memory Entry
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-slate-400">Memory Title</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Late-night chai break after solving Android service bug"
                className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
                className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Memory Details (Hindi, Hinglish, or English)
            </label>
            <textarea
              required
              rows={3}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Write what HAYAT should recall naturally in future conversations..."
              className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="mr-2 text-xs text-slate-400">Emotional Cue</label>
                <select
                  value={newEmotion}
                  onChange={(e) => setNewEmotion(e.target.value as EmotionCue)}
                  className="rounded-lg border border-slate-700 bg-[#090D14] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {EMOTIONS.map((emo) => (
                    <option key={emo} value={emo}>
                      {emo}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mr-2 text-xs text-slate-400">Language</label>
                <select
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value as LanguageCode)}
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
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Encrypt &amp; Save Locally
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Segmented Filter Toolbar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-[#0F1520] p-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search encrypted memories..."
            className="w-full rounded-xl border border-slate-800 bg-[#0F1520] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Memory Records Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#0F1520] p-10 text-center">
          <p className="text-sm text-slate-300">No memories match your current filter.</p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
            className="mt-3 rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filtered.map((mem) => (
            <article
              key={mem.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0F1520] p-5 transition-colors hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {mem.title}
                  </h3>
                  {mem.category !== 'creator_bond' && (
                    <button
                      type="button"
                      aria-label={`Delete memory ${mem.title}`}
                      onClick={() => onDeleteMemory(mem.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 transition-colors shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Unboxed metadata with typographic separators */}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                  <span className="text-emerald-400 font-medium">{mem.emotionalCue}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{mem.category.replace('_', ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{mem.language === 'hi' ? 'Hindi' : mem.language === 'hinglish' ? 'Hinglish' : 'English'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Recalled {mem.recallCount} times</span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-300">{mem.content}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 font-mono text-[11px] text-slate-500 tabular-nums">
                <span>Recorded {new Date(mem.createdAt).toLocaleString()}</span>
                <span>AES-256-GCM</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
