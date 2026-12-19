import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';
import { KeyStorageMode } from '../types/invoice';
import {
  clearUserApiKey,
  getEnvApiKey,
  loadUserApiKey,
  saveUserApiKey,
} from '../services/historyStorage';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeyChanged: () => void;
}

export function ApiKeyModal({ isOpen, onClose, onKeyChanged }: ApiKeyModalProps) {
  const [keyInput, setKeyInput] = useState('');
  const [storageMode, setStorageMode] = useState<KeyStorageMode>('session');
  const [showKey, setShowKey] = useState(false);
  const envConfigured = Boolean(getEnvApiKey());

  useEffect(() => {
    if (!isOpen) return;
    const saved = loadUserApiKey();
    setKeyInput(saved.key);
    setStorageMode(saved.mode ?? 'session');
    setShowKey(false);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    saveUserApiKey(keyInput, storageMode);
    onKeyChanged();
    onClose();
  }

  function handleClear() {
    clearUserApiKey();
    setKeyInput('');
    onKeyChanged();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 id="api-key-modal-title" className="text-base font-semibold text-slate-900">
                Gemini API Key Settings
              </h2>
              <p className="text-xs text-slate-500">
                Optional &mdash; only needed for live PDF/image uploads.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          {envConfigured && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p>
                A <code className="font-mono font-semibold">VITE_GEMINI_API_KEY</code> environment
                variable is detected. Any key saved below will override it for this browser.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Google Gemini API Key
            </label>
            <div className="relative">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-3 pr-10 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Sent directly from your browser to Google&rsquo;s Gemini 2.5 Flash endpoint via the{' '}
              <code className="font-mono">x-goog-api-key</code> header. Never stored on any backend server.
            </p>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Browser Storage
            </legend>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
              <input
                type="radio"
                name="storageMode"
                value="session"
                checked={storageMode === 'session'}
                onChange={() => setStorageMode('session')}
                className="mt-0.5"
              />
              <div className="text-xs">
                <p className="font-semibold text-slate-800">
                  Session Storage (Recommended)
                </p>
                <p className="text-slate-500">
                  Cleared automatically when this browser tab closes. Safer on shared council PCs.
                </p>
              </div>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
              <input
                type="radio"
                name="storageMode"
                value="local"
                checked={storageMode === 'local'}
                onChange={() => setStorageMode('local')}
                className="mt-0.5"
              />
              <div className="text-xs">
                <p className="font-semibold text-slate-800">Local Storage</p>
                <p className="text-slate-500">
                  Persists across reloads on this device until you clear it below.
                </p>
              </div>
            </label>
          </fieldset>

          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Stored Key
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
              >
                Save Key
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
