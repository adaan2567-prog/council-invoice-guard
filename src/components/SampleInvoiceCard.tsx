import { AlertTriangle } from 'lucide-react';
import { SampleInvoice } from '../types/invoice';
import { formatCurrency } from '../utils/exportInvoice';

interface SampleInvoiceCardProps {
  sample: SampleInvoice;
}

export function SampleInvoiceCard({ sample }: SampleInvoiceCardProps) {
  const { data, documentMeta, visualStyle } = sample;
  const isMessy = visualStyle === 'messy-scan';
  const isDuplicate = visualStyle === 'duplicate';
  const isMissingField = visualStyle === 'missing-field';

  return (
    <div className="relative mx-auto w-full max-w-[680px]">
      {documentMeta.scanWarningBanner && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Simulated OCR Scan: {documentMeta.scanWarningBanner}</span>
        </div>
      )}

      {/* Synthetic Paper Sheet */}
      <div
        className={`relative overflow-hidden rounded-sm border bg-white p-6 shadow-md transition sm:p-8 ${
          isMessy
            ? 'scan-grain border-stone-300 text-slate-800 -rotate-[0.7deg] contrast-[0.95]'
            : 'border-slate-300'
        }`}
      >
        {/* Subtle coffee stain on messy scan */}
        {isMessy && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-10 top-24 h-24 w-24 rounded-full border-[6px] border-amber-900/10 bg-amber-800/[0.03]"
          />
        )}

        {/* Rubber stamp */}
        {documentMeta.stampText && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-6 top-28 rotate-12 rounded border-2 px-3 py-1 text-xs font-bold uppercase tracking-widest ${
              isDuplicate
                ? 'border-rose-500/70 text-rose-600/80'
                : 'border-slate-500/50 text-slate-600/60'
            }`}
          >
            {documentMeta.stampText}
          </div>
        )}

        {/* Synthetic watermark badge */}
        <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="min-w-0">
            <span className="mb-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Synthetic Sample Document
            </span>
            <h3
              className={`text-xl font-bold tracking-tight ${
                isMessy ? 'text-slate-700' : 'text-slate-900'
              }`}
            >
              {data.vendorName ?? 'Unknown Supplier'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">{documentMeta.vendorAddress}</p>
            <p className="text-xs text-slate-500">
              {documentMeta.vendorEmail} &bull; {documentMeta.taxId}
            </p>
          </div>
          <div className="shrink-0 pl-4 text-right">
            <p className="text-lg font-extrabold uppercase tracking-wider text-slate-400">
              Tax Invoice
            </p>
            <p
              className={`mt-1 font-mono text-sm font-semibold ${
                isMissingField ? 'rounded bg-rose-50 px-2 py-0.5 text-rose-600' : 'text-slate-900'
              }`}
            >
              {documentMeta.printedInvoiceNumber ?? data.invoiceNumber ?? '—'}
            </p>
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="mb-6 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="font-semibold uppercase tracking-wider text-slate-400">Bill To</p>
            <p className="mt-1 whitespace-pre-line font-medium text-slate-700">
              {documentMeta.billTo}
            </p>
            {documentMeta.purchaseOrder && (
              <p className="mt-2 text-slate-600">
                <span className="font-semibold">PO Ref:</span>{' '}
                <span className="font-mono">{documentMeta.purchaseOrder}</span>
              </p>
            )}
          </div>
          <div className="space-y-1.5 sm:text-right">
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-slate-400">Invoice Date:</span>
              <span
                className={`font-mono font-medium ${
                  isMissingField ? 'rounded bg-amber-50 px-1.5 text-amber-800' : 'text-slate-800'
                }`}
              >
                {documentMeta.printedInvoiceDate}
              </span>
            </div>
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-slate-400">Due Date:</span>
              <span
                className={`font-mono font-medium ${
                  isMessy || isMissingField
                    ? 'rounded bg-amber-50 px-1.5 text-amber-800'
                    : 'text-slate-800'
                }`}
              >
                {documentMeta.printedDueDate}
              </span>
            </div>
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-slate-400">Terms:</span>
              <span className="font-medium text-slate-700">{documentMeta.paymentTerms}</span>
            </div>
            <div className="flex justify-between gap-4 sm:justify-end">
              <span className="text-slate-400">Currency:</span>
              <span className="font-mono font-medium text-slate-700">
                {data.currency ?? '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mb-6 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-50 text-left uppercase tracking-wider text-slate-500">
                <th className="px-2.5 py-2 font-semibold">Description</th>
                <th className="px-2 py-2 text-right font-semibold">Qty</th>
                <th className="px-2 py-2 text-right font-semibold">Unit Price</th>
                <th className="px-2.5 py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.lineItems.map((item, idx) => (
                <tr key={idx}>
                  <td className="px-2.5 py-2.5 text-slate-800">{item.description}</td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {item.quantity ?? '—'}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrency(item.unitPrice, data.currency)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono font-medium tabular-nums text-slate-900">
                    {formatCurrency(item.lineTotal, data.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Payment Info */}
        <div className="flex flex-col-reverse justify-between gap-5 border-t border-slate-200 pt-4 sm:flex-row sm:items-end">
          <div className="text-xs text-slate-500">
            <p className="font-semibold uppercase tracking-wider text-slate-400">
              Remittance Details
            </p>
            <p
              className={`mt-1 font-mono ${
                isMessy ? 'text-slate-600 blur-[0.4px]' : 'text-slate-700'
              }`}
            >
              {documentMeta.bankDetails}
            </p>
            {documentMeta.handwrittenNote && (
              <div className="mt-3 inline-block -rotate-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 font-serif text-xs italic text-amber-900 shadow-sm">
                Handwritten note: &ldquo;{documentMeta.handwrittenNote}&rdquo;
              </div>
            )}
          </div>

          <div className="w-full space-y-1.5 text-xs sm:w-60">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span
                className={`font-mono tabular-nums font-medium ${
                  visualStyle === 'math-error'
                    ? 'rounded bg-rose-50 px-1 text-rose-700'
                    : 'text-slate-800'
                }`}
              >
                {formatCurrency(data.subtotal, data.currency)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax / GST (10%)</span>
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {formatCurrency(data.taxAmount, data.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-bold text-slate-900">
              <span>Total Due</span>
              <span className="font-mono tabular-nums">
                {formatCurrency(data.totalAmount, data.currency)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
