import { InvoiceData, ValidationResult } from '../types/invoice';

export function formatCurrency(amount: number | null, currency: string | null = 'AUD'): string {
  if (amount === null || Number.isNaN(amount)) return '—';
  const code = currency && currency.trim().length > 0 ? currency.trim().toUpperCase() : 'AUD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

export function buildExportPayload(invoice: InvoiceData, validation: ValidationResult) {
  return {
    exportedAt: new Date().toISOString(),
    verdict: validation.verdict,
    verdictLabel: validation.label,
    summary: validation.summary,
    computedChecks: {
      lineItemsSum: validation.computedLineSum,
      lineItemsDiff: validation.lineItemsDiff,
      computedGrandTotal: validation.computedGrandTotal,
      grandTotalDiff: validation.grandTotalDiff,
      duplicateMatchedInvoice: validation.duplicateMatch?.invoiceNumber ?? null,
      fuzzyDuplicateMatchedInvoice: validation.fuzzyDuplicateMatch?.invoiceNumber ?? null,
    },
    flags: validation.flags.map((flag) => ({
      severity: flag.severity,
      category: flag.category,
      title: flag.title,
      message: flag.message,
      field: flag.field ?? null,
    })),
    invoice,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function invoiceToCsv(invoice: InvoiceData, validation: ValidationResult): string {
  const header = [
    'Verdict',
    'Vendor Name',
    'Invoice Number',
    'Invoice Date',
    'Due Date',
    'Currency',
    'Line Item Description',
    'Quantity',
    'Unit Price',
    'Line Total',
    'Subtotal',
    'Tax Amount',
    'Total Amount',
    'Computed Line Sum',
    'Flag Count',
    'Flags Summary',
  ];

  const flagSummary = validation.flags.map((f) => `[${f.severity.toUpperCase()}] ${f.title}`).join('; ');

  const rows =
    invoice.lineItems.length > 0
      ? invoice.lineItems.map((item) => [
          validation.verdict,
          invoice.vendorName,
          invoice.invoiceNumber,
          invoice.invoiceDate,
          invoice.dueDate,
          invoice.currency,
          item.description,
          item.quantity,
          item.unitPrice,
          item.lineTotal,
          invoice.subtotal,
          invoice.taxAmount,
          invoice.totalAmount,
          validation.computedLineSum,
          validation.flags.length,
          flagSummary,
        ])
      : [
          [
            validation.verdict,
            invoice.vendorName,
            invoice.invoiceNumber,
            invoice.invoiceDate,
            invoice.dueDate,
            invoice.currency,
            '',
            '',
            '',
            '',
            invoice.subtotal,
            invoice.taxAmount,
            invoice.totalAmount,
            validation.computedLineSum,
            validation.flags.length,
            flagSummary,
          ],
        ];

  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildPlainTextSummary(invoice: InvoiceData, validation: ValidationResult): string {
  const lines = [
    `COUNCIL INVOICE GUARD — REVIEW SUMMARY`,
    `Verdict: ${validation.verdict} (${validation.label})`,
    `Vendor: ${invoice.vendorName ?? 'Missing'}`,
    `Invoice #: ${invoice.invoiceNumber ?? 'Missing'}`,
    `Dates: Issued ${invoice.invoiceDate ?? 'Missing'} | Due ${invoice.dueDate ?? 'Missing'}`,
    `Totals: Subtotal ${formatCurrency(invoice.subtotal, invoice.currency)} | Tax ${formatCurrency(
      invoice.taxAmount,
      invoice.currency
    )} | Total ${formatCurrency(invoice.totalAmount, invoice.currency)}`,
    `Calculated Line Sum: ${formatCurrency(validation.computedLineSum, invoice.currency)}`,
    `Flags (${validation.flags.length}):`,
  ];

  if (validation.flags.length === 0) {
    lines.push('  - None. All deterministic checks passed.');
  } else {
    validation.flags.forEach((flag) => {
      lines.push(`  - [${flag.severity.toUpperCase()}] ${flag.title}: ${flag.message}`);
    });
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
