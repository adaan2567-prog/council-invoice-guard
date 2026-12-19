import { useEffect, useMemo, useState } from 'react';
import { History, RotateCcw, Search, Trash2, UploadCloud, X } from 'lucide-react';
import { HistoricalInvoice } from '../types/invoice';
import { formatCurrency } from '../utils/exportInvoice';

interface HistoryDrawerProps {
  isOpen: boolean;
  history: HistoricalInvoice[];
  onClose: () => void;
  onRemoveEntry: (id: string) => void;
  onResetSeeded: () => void;
  onLoadForDuplicateTest: (entry: HistoricalInvoice) => void;
}

export function HistoryDrawer({
  isOpen,
  history,
  onClose,
  onRemoveEntry,
  onResetSeeded,
  onLoadForDuplicateTest,
}: HistoryDrawerProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        (item.vendorName ?? '').toLowerCase().includes(q) ||
        (item.invoiceNumber ?? '').toLowerCase().includes(q) ||
        item.approvedBy.toLowerCase().includes(q)
    );
  }, [history, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-drawer-title"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 id="history-drawer-title" className="text-base font-semibold text-slate-900">
                Processed Payment Ledger
              </h2>
              <p className="text-xs text-slate-500">
                {history.length} {history.length === 1 ? 'invoice' : 'invoices'} stored locally
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close history drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by vendor or invoice #..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Approved invoices are saved in <code className="font-mono">localStorage</code>.
            Re-checking any invoice below triggers exact duplicate detection (or fuzzy match if
            only the invoice number changes).
          </p>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No matching invoices in payment history.
            </div>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className="px-5 py-3.5 hover:bg-slate-50/70">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {entry.vendorName ?? 'Unknown vendor'}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-600">
                      {entry.invoiceNumber ?? 'No #'} &bull; Issued {entry.invoiceDate ?? '—'}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-slate-900">
                    {formatCurrency(entry.totalAmount, entry.currency)}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Approved {entry.approvedAt.slice(0, 10)} &bull; {entry.sourceLabel}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadForDuplicateTest(entry);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      title="Load into workspace to verify duplicate alert"
                    >
                      <UploadCloud className="h-3 w-3" />
                      Test Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(entry.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Remove ${entry.invoiceNumber}`}
                      title="Remove from ledger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onResetSeeded}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Seeded (4)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
