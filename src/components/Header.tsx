import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  FileText,
  History,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { SampleInvoice, VerdictLevel } from '../types/invoice';
import { StoredApiKeyInfo } from '../services/historyStorage';

interface HeaderProps {
  samples: SampleInvoice[];
  activeSampleId: string | null;
  onSelectSample: (sample: SampleInvoice) => void;
  historyCount: number;
  onOpenHistory: () => void;
  apiKeyInfo: StoredApiKeyInfo;
  onOpenApiKey: () => void;
}

const DOT_COLORS: Record<VerdictLevel, string> = {
  GREEN: 'bg-emerald-500',
  AMBER: 'bg-amber-500',
  RED: 'bg-rose-500',
};

export function Header({
  samples,
  activeSampleId,
  onSelectSample,
  historyCount,
  onOpenHistory,
  apiKeyInfo,
  onOpenApiKey,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const hasKey = apiKeyInfo.source !== 'none';
  const activeSample = samples.find((s) => s.id === activeSampleId);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold leading-tight tracking-tight text-slate-900 sm:text-lg">
              Council Invoice Guard
            </h1>
            <p className="text-xs text-slate-500">
              Oakridge City Council &bull; Accounts Payable Verification
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Load Sample Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              aria-expanded={menuOpen}
              aria-haspopup="listbox"
            >
              <FileText className="h-4 w-4 text-slate-500" />
              <span className="max-w-[170px] truncate">
                {activeSample ? `Sample: ${activeSample.shortLabel}` : 'Try Sample Invoice'}
              </span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>

            {menuOpen && (
              <div
                className="absolute left-0 mt-2 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:left-auto sm:right-0 sm:w-96"
                role="listbox"
              >
                <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Demo Mode &mdash; Synthetic Invoices
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Test every validation path instantly with no API key required.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {samples.map((sample) => {
                    const isSelected = sample.id === activeSampleId;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          onSelectSample(sample);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition hover:bg-slate-50 ${
                          isSelected ? 'bg-slate-50/90' : ''
                        }`}
                        role="option"
                        aria-selected={isSelected}
                      >
                        <span
                          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                            DOT_COLORS[sample.expectedVerdict]
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-slate-900">
                              {sample.shortLabel}
                            </span>
                            {isSelected && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                                Active
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs leading-snug text-slate-500">
                            {sample.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Processed History Drawer Trigger */}
          <button
            type="button"
            onClick={onOpenHistory}
            aria-label={`Processed History (${historyCount})`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          >
            <History className="h-4 w-4 text-slate-500" />
            <span className="hidden sm:inline">Processed History</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
              {historyCount}
            </span>
          </button>

          {/* API Key Button */}
          <button
            type="button"
            onClick={onOpenApiKey}
            aria-label={hasKey ? `API Key Settings (connected via ${apiKeyInfo.source})` : 'API Key Settings (Demo Mode)'}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium shadow-sm transition focus:outline-none focus:ring-2 focus:ring-slate-900/10 ${
              hasKey
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            <span className="hidden sm:inline">API Key</span>
            <span
              className={`h-2 w-2 rounded-full ${hasKey ? 'bg-emerald-500' : 'bg-slate-300'}`}
              title={hasKey ? `Connected via ${apiKeyInfo.source}` : 'Demo Mode (no key set)'}
            />
          </button>
        </div>
      </div>
    </header>
  );
}
