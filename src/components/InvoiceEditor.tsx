import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  InvoiceData,
  InvoiceFieldKey,
  LineItem,
  ValidationResult,
} from '../types/invoice';
import { roundCurrency } from '../utils/validateInvoice';
import {
  buildExportPayload,
  buildPlainTextSummary,
  downloadTextFile,
  formatCurrency,
  invoiceToCsv,
} from '../utils/exportInvoice';

interface InvoiceEditorProps {
  invoice: InvoiceData;
  validation: ValidationResult;
  sourceLabel: string;
  onChange: (next: InvoiceData) => void;
  onApprove: () => void;
  onResetOriginal?: () => void;
  hasEdits: boolean;
}

function parseNullableNumberInput(raw: string): number | null {
  if (raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function InvoiceEditor({
  invoice,
  validation,
  sourceLabel,
  onChange,
  onApprove,
  onResetOriginal,
  hasEdits,
}: InvoiceEditorProps) {
  const [newNote, setNewNote] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmHoldApproval, setConfirmHoldApproval] = useState(false);

  // Map field keys to their highest active severity for subtle border highlighting
  const fieldSeverityMap = useMemo(() => {
    const map = new Map<InvoiceFieldKey, 'error' | 'warning'>();
    for (const flag of validation.flags) {
      if (!flag.field) continue;
      const existing = map.get(flag.field);
      if (flag.severity === 'error' || !existing) {
        map.set(flag.field, flag.severity);
      }
    }
    return map;
  }, [validation.flags]);

  function inputClass(field: InvoiceFieldKey, base = '') {
    const sev = fieldSeverityMap.get(field);
    if (sev === 'error') {
      return `${base} border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/20`;
    }
    if (sev === 'warning') {
      return `${base} border-amber-400 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-500/20`;
    }
    return `${base} border-slate-300 bg-white focus:border-slate-900 focus:ring-slate-900/10`;
  }

  function updateField<K extends keyof InvoiceData>(key: K, value: InvoiceData[K]) {
    setConfirmHoldApproval(false);
    onChange({ ...invoice, [key]: value });
  }

  function updateLineItem(index: number, patch: Partial<LineItem>) {
    setConfirmHoldApproval(false);
    const nextItems = invoice.lineItems.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChange({ ...invoice, lineItems: nextItems });
  }

  function addLineItem() {
    setConfirmHoldApproval(false);
    onChange({
      ...invoice,
      lineItems: [
        ...invoice.lineItems,
        { description: '', quantity: 1, unitPrice: null, lineTotal: null },
      ],
    });
  }

  function removeLineItem(index: number) {
    setConfirmHoldApproval(false);
    onChange({
      ...invoice,
      lineItems: invoice.lineItems.filter((_, idx) => idx !== index),
    });
  }

  function removeConfidenceNote(index: number) {
    setConfirmHoldApproval(false);
    onChange({
      ...invoice,
      aiConfidenceNotes: invoice.aiConfidenceNotes.filter((_, idx) => idx !== index),
    });
  }

  function addConfidenceNote() {
    const trimmed = newNote.trim();
    if (!trimmed) return;
    onChange({
      ...invoice,
      aiConfidenceNotes: [...invoice.aiConfidenceNotes, trimmed],
    });
    setNewNote('');
  }

  function handleExportJson() {
    const payload = buildExportPayload(invoice, validation);
    const safeName = (invoice.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadTextFile(
      `${safeName}-verification.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }

  function handleExportCsv() {
    const csv = invoiceToCsv(invoice, validation);
    const safeName = (invoice.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadTextFile(`${safeName}-verification.csv`, csv, 'text/csv;charset=utf-8');
  }

  async function handleCopySummary() {
    const text = buildPlainTextSummary(invoice, validation);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  }

  function handleApproveClick() {
    if (validation.verdict === 'RED' && !confirmHoldApproval) {
      setConfirmHoldApproval(true);
      return;
    }
    setConfirmHoldApproval(false);
    onApprove();
  }

  const lineSumMismatch =
    validation.lineItemsDiff !== null && Math.abs(validation.lineItemsDiff) > 0.02;
  const grandTotalMismatch =
    validation.grandTotalDiff !== null && Math.abs(validation.grandTotalDiff) > 0.02;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Editor Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Extracted Invoice Fields
          </h2>
          <p className="text-xs text-slate-500">
            Source: {sourceLabel} &bull; Edits re-run all checks live
          </p>
        </div>

        {hasEdits && onResetOriginal && (
          <button
            type="button"
            onClick={() => {
              setConfirmHoldApproval(false);
              onResetOriginal();
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Revert Edits
          </button>
        )}
      </div>

      <div className="space-y-6 p-4 sm:p-5">
        {/* Metadata Form */}
        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Invoice Metadata
          </h3>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="field-vendorName"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Vendor Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="field-vendorName"
                type="text"
                value={invoice.vendorName ?? ''}
                onChange={(e) => updateField('vendorName', e.target.value || null)}
                placeholder="e.g. Beacon Road Lighting Ltd"
                className={inputClass(
                  'vendorName',
                  'w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2'
                )}
              />
            </div>

            <div>
              <label
                htmlFor="field-invoiceNumber"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Invoice Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="field-invoiceNumber"
                type="text"
                value={invoice.invoiceNumber ?? ''}
                onChange={(e) => updateField('invoiceNumber', e.target.value || null)}
                placeholder="e.g. BRL-2026-4418"
                className={inputClass(
                  'invoiceNumber',
                  'w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2'
                )}
              />
            </div>

            <div>
              <label
                htmlFor="field-currency"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Currency
              </label>
              <input
                id="field-currency"
                type="text"
                maxLength={6}
                value={invoice.currency ?? ''}
                onChange={(e) => updateField('currency', e.target.value.toUpperCase() || null)}
                placeholder="AUD"
                className={inputClass(
                  'currency',
                  'w-full rounded-lg border px-3 py-2 font-mono text-sm uppercase text-slate-900 focus:outline-none focus:ring-2'
                )}
              />
            </div>

            <div>
              <label
                htmlFor="field-invoiceDate"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Invoice Date (YYYY-MM-DD)
              </label>
              <input
                id="field-invoiceDate"
                type="text"
                value={invoice.invoiceDate ?? ''}
                onChange={(e) => updateField('invoiceDate', e.target.value || null)}
                placeholder="YYYY-MM-DD"
                className={inputClass(
                  'invoiceDate',
                  'w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2'
                )}
              />
            </div>

            <div>
              <label
                htmlFor="field-dueDate"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Due Date (YYYY-MM-DD)
              </label>
              <input
                id="field-dueDate"
                type="text"
                value={invoice.dueDate ?? ''}
                onChange={(e) => updateField('dueDate', e.target.value || null)}
                placeholder="YYYY-MM-DD"
                className={inputClass(
                  'dueDate',
                  'w-full rounded-lg border px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2'
                )}
              />
            </div>
          </div>
        </section>

        {/* Editable Line Items Table */}
        <section>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Line Items ({invoice.lineItems.length})
            </h3>
            <button
              type="button"
              onClick={addLineItem}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[540px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left uppercase tracking-wider text-slate-500">
                  <th className="px-2.5 py-2 font-semibold">Description</th>
                  <th className="w-20 px-2 py-2 text-right font-semibold">Qty</th>
                  <th className="w-28 px-2 py-2 text-right font-semibold">Unit Price</th>
                  <th className="w-28 px-2 py-2 text-right font-semibold">Line Total</th>
                  <th className="w-10 px-1 py-2 text-center font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {invoice.lineItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-5 text-center text-slate-400">
                      No line items extracted. Click &ldquo;Add Row&rdquo; to enter items manually.
                    </td>
                  </tr>
                ) : (
                  invoice.lineItems.map((item, idx) => {
                    const rowExpected =
                      item.quantity !== null && item.unitPrice !== null
                        ? roundCurrency(item.quantity * item.unitPrice)
                        : null;
                    const rowMismatch =
                      rowExpected !== null &&
                      item.lineTotal !== null &&
                      Math.abs(rowExpected - item.lineTotal) > 0.02;

                    return (
                      <tr key={idx} className={rowMismatch ? 'bg-amber-50/40' : ''}>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) =>
                              updateLineItem(idx, { description: e.target.value })
                            }
                            placeholder="Item description"
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="any"
                            value={item.quantity ?? ''}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                quantity: parseNullableNumberInput(e.target.value),
                              })
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-right font-mono tabular-nums text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={item.unitPrice ?? ''}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                unitPrice: parseNullableNumberInput(e.target.value),
                              })
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-right font-mono tabular-nums text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </td>
                        <td className="p-1.5">
                          <div className="space-y-0.5">
                            <input
                              type="number"
                              step="0.01"
                              value={item.lineTotal ?? ''}
                              onChange={(e) =>
                                updateLineItem(idx, {
                                  lineTotal: parseNullableNumberInput(e.target.value),
                                })
                              }
                              className={`w-full rounded border px-2 py-1.5 text-right font-mono tabular-nums text-xs font-medium text-slate-900 focus:outline-none ${
                                rowMismatch
                                  ? 'border-amber-400 bg-amber-50'
                                  : 'border-slate-200 focus:border-slate-900'
                              }`}
                            />
                            {rowMismatch && rowExpected !== null && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateLineItem(idx, { lineTotal: rowExpected })
                                }
                                className="block w-full text-right text-[10px] font-medium text-amber-800 underline hover:text-amber-950"
                              >
                                Use {formatCurrency(rowExpected, invoice.currency)}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Remove line item ${idx + 1}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Totals & Deterministic Side-by-Side Comparison */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Totals &amp; Independent Math Verification
          </h3>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Editable printed totals */}
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="field-subtotal"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Printed Subtotal
                </label>
                <input
                  id="field-subtotal"
                  type="number"
                  step="0.01"
                  value={invoice.subtotal ?? ''}
                  onChange={(e) =>
                    updateField('subtotal', parseNullableNumberInput(e.target.value))
                  }
                  className={inputClass(
                    'subtotal',
                    'w-full rounded-lg border px-3 py-2 text-right font-mono tabular-nums text-sm font-medium text-slate-900 focus:outline-none focus:ring-2'
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="field-taxAmount"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Tax / GST Amount
                </label>
                <input
                  id="field-taxAmount"
                  type="number"
                  step="0.01"
                  value={invoice.taxAmount ?? ''}
                  onChange={(e) =>
                    updateField('taxAmount', parseNullableNumberInput(e.target.value))
                  }
                  className={inputClass(
                    'taxAmount',
                    'w-full rounded-lg border px-3 py-2 text-right font-mono tabular-nums text-sm font-medium text-slate-900 focus:outline-none focus:ring-2'
                  )}
                />
              </div>

              <div>
                <label
                  htmlFor="field-totalAmount"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Printed Total Amount <span className="text-rose-500">*</span>
                </label>
                <input
                  id="field-totalAmount"
                  type="number"
                  step="0.01"
                  value={invoice.totalAmount ?? ''}
                  onChange={(e) =>
                    updateField('totalAmount', parseNullableNumberInput(e.target.value))
                  }
                  className={inputClass(
                    'totalAmount',
                    'w-full rounded-lg border px-3 py-2 text-right font-mono tabular-nums text-sm font-bold text-slate-900 focus:outline-none focus:ring-2'
                  )}
                />
              </div>
            </div>

            {/* Side-by-side Calculated Comparison Box */}
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <p className="font-semibold text-slate-700">Calculated Line Items Sum</p>
                    <p className="text-[11px] text-slate-500">
                      Compared against Printed Subtotal
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(validation.computedLineSum, invoice.currency)}
                    </p>
                    {validation.computedLineSum !== null && invoice.subtotal !== null ? (
                      <span
                        className={`mt-0.5 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          lineSumMismatch
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {lineSumMismatch
                          ? `Off by ${formatCurrency(
                              Math.abs(validation.lineItemsDiff ?? 0),
                              invoice.currency
                            )}`
                          : 'Matches subtotal'}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">Pending values</span>
                    )}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-700">Subtotal + Tax</p>
                    <p className="text-[11px] text-slate-500">
                      Compared against Printed Total
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {formatCurrency(validation.computedGrandTotal, invoice.currency)}
                    </p>
                    {validation.computedGrandTotal !== null &&
                    invoice.totalAmount !== null ? (
                      <span
                        className={`mt-0.5 inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          grandTotalMismatch
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {grandTotalMismatch
                          ? `Off by ${formatCurrency(
                              Math.abs(validation.grandTotalDiff ?? 0),
                              invoice.currency
                            )}`
                          : 'Matches total'}
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">Pending values</span>
                    )}
                  </div>
                </div>
              </div>

              <p className="rounded bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
                Tolerance: &plusmn;0.02 rounding margin. Verified deterministically in TypeScript,
                not by the AI model.
              </p>
            </div>
          </div>
        </section>

        {/* AI Confidence / OCR Notes */}
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            OCR / Confidence Notes ({invoice.aiConfidenceNotes.length})
          </h3>
          {invoice.aiConfidenceNotes.length > 0 ? (
            <ul className="mb-2.5 space-y-1.5">
              {invoice.aiConfidenceNotes.map((note, idx) => (
                <li
                  key={idx}
                  className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900"
                >
                  <span className="leading-relaxed">{note}</span>
                  <button
                    type="button"
                    onClick={() => removeConfidenceNote(idx)}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100"
                    title="Mark as visually verified and dismiss"
                  >
                    <X className="h-3 w-3" />
                    Dismiss
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mb-2.5 text-xs text-slate-500">
              No active OCR warnings or handwritten edit flags.
            </p>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addConfidenceNote();
                }
              }}
              placeholder="Add manual reviewer note (optional)..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={addConfidenceNote}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Add Note
            </button>
          </div>
        </section>

        {/* Action Bar */}
        <section className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              {copiedSummary ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied Summary</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Copy Summary
                </>
              )}
            </button>
          </div>

          <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
            <button
              type="button"
              onClick={handleApproveClick}
              className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition ${
                confirmHoldApproval
                  ? 'bg-rose-700 hover:bg-rose-800'
                  : validation.verdict === 'GREEN'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : validation.verdict === 'AMBER'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-slate-800 hover:bg-slate-900'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {confirmHoldApproval
                ? 'Confirm Override & Save'
                : 'Approve & Save to History'}
            </button>
            {confirmHoldApproval && (
              <p className="text-[11px] font-medium text-rose-700">
                Blocking flags exist. Click again only to force-save for testing.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
