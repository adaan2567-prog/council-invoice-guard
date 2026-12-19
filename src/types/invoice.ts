export interface LineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
}

export interface InvoiceData {
  vendorName: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null; // YYYY-MM-DD if unambiguous
  dueDate: string | null;
  currency: string | null;
  lineItems: LineItem[];
  subtotal: number | null;
  taxAmount: number | null;
  totalAmount: number | null;
  aiConfidenceNotes: string[]; // e.g., blurry text, ambiguous DD/MM vs MM/DD date, handwritten edits
}

export interface HistoricalInvoice extends InvoiceData {
  id: string;
  approvedAt: string; // ISO timestamp
  approvedBy: string;
  sourceLabel: string;
  notes?: string;
}

export type FlagSeverity = 'error' | 'warning';

export type FlagCategory =
  | 'duplicate'
  | 'fuzzy-duplicate'
  | 'math'
  | 'date'
  | 'required'
  | 'ai-confidence';

export type InvoiceFieldKey =
  | 'vendorName'
  | 'invoiceNumber'
  | 'invoiceDate'
  | 'dueDate'
  | 'currency'
  | 'subtotal'
  | 'taxAmount'
  | 'totalAmount'
  | 'lineItems';

export interface ValidationFlag {
  id: string;
  severity: FlagSeverity;
  category: FlagCategory;
  title: string;
  message: string;
  field?: InvoiceFieldKey;
  matchedInvoiceId?: string;
}

export type VerdictLevel = 'GREEN' | 'AMBER' | 'RED';

export interface ValidationResult {
  verdict: VerdictLevel;
  label: string;
  summary: string;
  flags: ValidationFlag[];
  computedLineSum: number | null;
  computedGrandTotal: number | null;
  lineItemsDiff: number | null;
  grandTotalDiff: number | null;
  duplicateMatch: HistoricalInvoice | null;
  fuzzyDuplicateMatch: HistoricalInvoice | null;
  missingLineTotalsCount: number;
}

export type SampleVisualStyle =
  | 'clean'
  | 'duplicate'
  | 'math-error'
  | 'missing-field'
  | 'messy-scan';

export interface SampleDocumentMeta {
  vendorAddress: string;
  vendorEmail: string;
  taxId: string;
  billTo: string;
  purchaseOrder?: string;
  paymentTerms: string;
  bankDetails: string;
  printedInvoiceDate: string;
  printedDueDate: string;
  printedInvoiceNumber?: string;
  stampText?: string;
  handwrittenNote?: string;
  scanWarningBanner?: string;
}

export interface SampleInvoice {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  expectedVerdict: VerdictLevel;
  visualStyle: SampleVisualStyle;
  documentMeta: SampleDocumentMeta;
  data: InvoiceData;
}

export type KeyStorageMode = 'session' | 'local';
