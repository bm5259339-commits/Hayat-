import { KeyRound, Lock, ShieldAlert, Unlock, X } from 'lucide-react';
import { useState } from 'react';

interface VaultLockModalProps {
  mode: 'locked' | 'configure';
  hasPassphrase: boolean;
  onUnlock: (passphrase: string) => Promise<boolean>;
  onSetPassphrase: (passphrase: string) => Promise<void>;
  onRemovePassphrase: () => Promise<void>;
  onLockNow: () => void;
  onClose?: () => void;
}

export function VaultLockModal({
  mode,
  hasPassphrase,
  onUnlock,
  onSetPassphrase,
  onRemovePassphrase,
  onLockNow,
  onClose,
}: VaultLockModalProps) {
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim()) return;
    setBusy(true);
    setError(null);
    const ok = await onUnlock(passphrase);
    setBusy(false);
    if (!ok) {
      setError('Incorrect vault passphrase. Ciphertext remains sealed.');
    }
  };

  const handleSetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passphrase.trim().length < 4) {
      setError('Choose a passphrase or PIN of at least 4 characters.');
      return;
    }
    if (passphrase !== confirm) {
      setError('Passphrases do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    await onSetPassphrase(passphrase);
    setBusy(false);
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F1520] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              {mode === 'locked' ? <Lock className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-50">
                {mode === 'locked'
                  ? 'Local Vault Locked'
                  : hasPassphrase
                  ? 'Vault PIN Security'
                  : 'Set Local Vault PIN'}
              </h2>
              <p className="text-xs text-slate-400">
                PBKDF2 SHA-256 · AES-256-GCM On-Device Encryption
              </p>
            </div>
          </div>
          {mode === 'configure' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {mode === 'locked' ? (
          <form onSubmit={handleUnlockSubmit} className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-slate-400">
              All memories, creator signatures, and private journal entries are currently sealed in
              local IndexedDB ciphertext. Enter your passphrase to decrypt them in memory.
            </p>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Vault Passphrase / PIN
              </label>
              <input
                type="password"
                autoFocus
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter your local passphrase..."
                className="w-full rounded-xl border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <button
              type="submit"
              disabled={busy || !passphrase}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Unlock className="h-4 w-4" />
              <span>{busy ? 'Decrypting Locally...' : 'Unlock Local Vault'}</span>
            </button>
          </form>
        ) : hasPassphrase ? (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-slate-400">
              Your local vault is protected with a custom PBKDF2 passphrase. You can lock the
              interface immediately or switch back to seamless device keystore encryption.
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onLockNow();
                  onClose?.();
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Lock className="h-4 w-4" />
                <span>Lock Vault Now</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  await onRemovePassphrase();
                  setBusy(false);
                  onClose?.();
                }}
                disabled={busy}
                className="w-full rounded-xl border border-slate-700 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Switch to Automatic Device Keystore
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSetSubmit} className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-slate-400">
              Add a personal PIN or passphrase to derive a 256-bit AES-GCM key locally via PBKDF2.
              We never transmit or store this passphrase anywhere.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                New Passphrase / PIN
              </label>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Minimum 4 characters"
                className="w-full rounded-xl border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Confirm Passphrase / PIN
              </label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter passphrase"
                className="w-full rounded-xl border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            {error && <p className="text-xs text-rose-300">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? 'Encrypting Vault...' : 'Enable Passphrase Lock'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
