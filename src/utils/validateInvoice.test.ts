import { describe, expect, it } from 'vitest';
import { SEEDED_HISTORY, SAMPLE_INVOICES } from '../data/sampleInvoices';
import { InvoiceData } from '../types/invoice';
import {
  isValidIsoDate,
  normalizeInvoiceNumber,
  normalizeVendor,
  validateInvoice,
} from './validateInvoice';

const TEST_TODAY = '2026-12-19';

function makeCleanInvoice(overrides: Partial<InvoiceData> = {}): InvoiceData {
  return {
    vendorName: 'Beacon Road Lighting Ltd',
    invoiceNumber: 'BRL-2026-4418',
    invoiceDate: '2026-12-12',
    dueDate: '2027-01-11',
    currency: 'AUD',
    lineItems: [
      { description: 'LED streetlight', quantity: 2, unitPrice: 500, lineTotal: 1000 },
      { description: 'Installation', quantity: 1, unitPrice: 250, lineTotal: 250 },
    ],
    subtotal: 1250,
    taxAmount: 125,
    totalAmount: 1375,
    aiConfidenceNotes: [],
    ...overrides,
  };
}

describe('normalization helpers', () => {
  it('normalizes vendor names ignoring punctuation, case, and legal suffixes', () => {
    expect(normalizeVendor('GreenSpace Parks Maintenance Pty Ltd')).toBe(
      normalizeVendor('greenspace parks maintenance')
    );
    expect(normalizeVendor('CivicPrint & Signage Co.')).toBe(
      normalizeVendor('civicprint and signage')
    );
  });

  it('normalizes invoice numbers ignoring separators and casing', () => {
    expect(normalizeInvoiceNumber('GPM-8842')).toBe(normalizeInvoiceNumber('gpm 8842'));
    expect(normalizeInvoiceNumber('#INV/2026-01')).toBe(normalizeInvoiceNumber('inv202601'));
  });

  it('validates strict ISO calendar dates', () => {
    expect(isValidIsoDate('2026-12-19')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('03/07/2026')).toBe(false);
    expect(isValidIsoDate(null)).toBe(false);
  });
});

describe('validateInvoice', () => {
  it('approves a clean invoice with GREEN verdict and zero flags', () => {
    const result = validateInvoice(makeCleanInvoice(), SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('GREEN');
    expect(result.flags).toHaveLength(0);
    expect(result.computedLineSum).toBe(1250);
    expect(result.computedGrandTotal).toBe(1375);
  });

  it('allows rounding differences within ±0.02 tolerance', () => {
    const invoice = makeCleanInvoice({
      subtotal: 1250.02,
      taxAmount: 125.0,
      totalAmount: 1375.01,
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('GREEN');
  });

  it('flags exact duplicate as RED even with vendor/invoice formatting differences', () => {
    const invoice = makeCleanInvoice({
      vendorName: 'greenspace parks maintenance',
      invoiceNumber: 'gpm 8842',
      invoiceDate: '2026-11-28',
      dueDate: '2026-12-28',
      lineItems: [{ description: 'Mowing', quantity: 1, unitPrice: 5000, lineTotal: 5000 }],
      subtotal: 5000,
      taxAmount: 500,
      totalAmount: 5500,
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('RED');
    expect(result.duplicateMatch?.id).toBe('hist-001');
    expect(result.flags.some((f) => f.category === 'duplicate')).toBe(true);
  });

  it('flags fuzzy duplicate as AMBER when vendor + date + total match but invoice number differs', () => {
    const invoice = makeCleanInvoice({
      vendorName: 'GreenSpace Parks Maintenance',
      invoiceNumber: 'GPM-8842-REVISED',
      invoiceDate: '2026-11-28',
      dueDate: '2026-12-28',
      lineItems: [{ description: 'Mowing', quantity: 1, unitPrice: 5000, lineTotal: 5000 }],
      subtotal: 5000,
      taxAmount: 500,
      totalAmount: 5500,
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('AMBER');
    expect(result.duplicateMatch).toBeNull();
    expect(result.fuzzyDuplicateMatch?.id).toBe('hist-001');
    expect(result.flags.some((f) => f.category === 'fuzzy-duplicate')).toBe(true);
  });

  it('flags line item sum vs subtotal mismatch as RED', () => {
    const invoice = makeCleanInvoice({
      subtotal: 1450,
      taxAmount: 145,
      totalAmount: 1595,
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('RED');
    expect(result.lineItemsDiff).toBe(-200);
    expect(result.flags.some((f) => f.id === 'math-line-sum-subtotal')).toBe(true);
  });

  it('flags subtotal + tax vs total mismatch as RED', () => {
    const invoice = makeCleanInvoice({
      totalAmount: 1400,
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('RED');
    expect(result.grandTotalDiff).toBe(-25);
    expect(result.flags.some((f) => f.id === 'math-subtotal-tax-total')).toBe(true);
  });

  it('flags missing required fields as RED', () => {
    const invoice = makeCleanInvoice({
      vendorName: null,
      invoiceNumber: '   ',
      totalAmount: null,
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('RED');
    expect(result.flags.filter((f) => f.category === 'required')).toHaveLength(3);
  });

  it('flags dueDate before invoiceDate as RED and future invoiceDate as AMBER', () => {
    const reversed = makeCleanInvoice({
      invoiceDate: '2026-12-10',
      dueDate: '2026-12-01',
    });
    const reversedResult = validateInvoice(reversed, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(reversedResult.verdict).toBe('RED');
    expect(reversedResult.flags.some((f) => f.id === 'date-due-before-invoice')).toBe(true);

    const future = makeCleanInvoice({
      invoiceDate: '2026-12-25',
      dueDate: '2027-01-25',
    });
    const futureResult = validateInvoice(future, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(futureResult.verdict).toBe('AMBER');
    expect(futureResult.flags.some((f) => f.id === 'date-future-invoice')).toBe(true);
  });

  it('surfaces AI confidence notes as AMBER warnings', () => {
    const invoice = makeCleanInvoice({
      aiConfidenceNotes: ['Smudged account number digit on scan.'],
    });
    const result = validateInvoice(invoice, SEEDED_HISTORY, { today: TEST_TODAY });
    expect(result.verdict).toBe('AMBER');
    expect(result.flags.some((f) => f.category === 'ai-confidence')).toBe(true);
  });

  it('matches the expected verdict for every pre-loaded sample invoice', () => {
    for (const sample of SAMPLE_INVOICES) {
      const result = validateInvoice(sample.data, SEEDED_HISTORY, { today: TEST_TODAY });
      expect(result.verdict, `Sample "${sample.id}" verdict mismatch`).toBe(
        sample.expectedVerdict
      );
    }
  });
});
