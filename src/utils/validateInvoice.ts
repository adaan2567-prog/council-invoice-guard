import {
  HistoricalInvoice,
  InvoiceData,
  ValidationFlag,
  ValidationResult,
  VerdictLevel,
} from '../types/invoice';

const MATH_TOLERANCE = 0.02;

const LEGAL_SUFFIX_REGEX =
  /\b(pty|ltd|limited|inc|incorporated|llc|llp|plc|corp|corporation|co|company|group|holdings|australia|uk)\b/g;

/**
 * Round to 2 decimal places for safe floating-point currency comparisons.
 */
export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Normalizes vendor names so minor punctuation, case, or legal suffix differences
 * still match reliably in duplicate checks.
 */
export function normalizeVendor(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(LEGAL_SUFFIX_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes invoice numbers so formatting differences like "INV-2026-01",
 * "INV 2026 01", and "#inv/2026/01" resolve to the same identifier.
 */
export function normalizeInvoiceNumber(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .replace(/[\s\-_/#.:]/g, '')
    .trim();
}

/**
 * Strict YYYY-MM-DD calendar validation (rejects dates like 2026-02-30 or 03/07/2026).
 */
export function isValidIsoDate(value: string | null | undefined): boolean {
  if (!value) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Returns today's local calendar date formatted as YYYY-MM-DD.
 */
export function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMoneyForMessage(amount: number, currency: string | null): string {
  const code = currency && currency.trim().length > 0 ? currency.trim().toUpperCase() : 'USD';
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

export interface ValidateOptions {
  /** Override current YYYY-MM-DD date (useful for deterministic unit tests). */
  today?: string;
}

/**
 * Pure, deterministic validation engine for council supplier invoices.
 * Never delegates arithmetic or duplicate checks to an LLM.
 */
export function validateInvoice(
  data: InvoiceData,
  history: HistoricalInvoice[],
  options: ValidateOptions = {}
): ValidationResult {
  const flags: ValidationFlag[] = [];
  const todayIso = options.today ?? getLocalTodayIso();
  const currency = data.currency ?? 'USD';

  const normVendor = normalizeVendor(data.vendorName);
  const normInvNo = normalizeInvoiceNumber(data.invoiceNumber);

  // ---------------------------------------------------------------------------
  // 1. Required Fields Check (RED on missing vendor, invoiceNumber, or total)
  // ---------------------------------------------------------------------------
  if (!data.vendorName || data.vendorName.trim().length === 0) {
    flags.push({
      id: 'required-vendor',
      severity: 'error',
      category: 'required',
      field: 'vendorName',
      title: 'Missing vendor name',
      message:
        'Supplier name is blank. Accounts Payable cannot verify payee details or run duplicate protection without it.',
    });
  }

  if (!data.invoiceNumber || data.invoiceNumber.trim().length === 0) {
    flags.push({
      id: 'required-invoice-number',
      severity: 'error',
      category: 'required',
      field: 'invoiceNumber',
      title: 'Missing invoice number',
      message:
        'Invoice number is missing or unreadable. Enter the supplier reference number before approving to prevent double payment.',
    });
  }

  if (data.totalAmount === null || Number.isNaN(data.totalAmount)) {
    flags.push({
      id: 'required-total',
      severity: 'error',
      category: 'required',
      field: 'totalAmount',
      title: 'Missing total amount',
      message: 'Total payable amount is missing. Verify the invoice total directly on the original document.',
    });
  } else if (data.totalAmount <= 0) {
    flags.push({
      id: 'nonpositive-total',
      severity: 'warning',
      category: 'math',
      field: 'totalAmount',
      title: 'Zero or negative total amount',
      message: `Total amount is ${formatMoneyForMessage(
        data.totalAmount,
        currency
      )}. Confirm whether this is a credit note rather than a payable invoice.`,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Duplicate Check (Exact = RED, Fuzzy = AMBER)
  // ---------------------------------------------------------------------------
  let duplicateMatch: HistoricalInvoice | null = null;
  let fuzzyDuplicateMatch: HistoricalInvoice | null = null;

  if (normVendor && normInvNo) {
    duplicateMatch =
      history.find(
        (entry) =>
          normalizeVendor(entry.vendorName) === normVendor &&
          normalizeInvoiceNumber(entry.invoiceNumber) === normInvNo
      ) ?? null;

    if (duplicateMatch) {
      const approvedDate = duplicateMatch.approvedAt.slice(0, 10);
      flags.push({
        id: `duplicate-exact-${duplicateMatch.id}`,
        severity: 'error',
        category: 'duplicate',
        field: 'invoiceNumber',
        matchedInvoiceId: duplicateMatch.id,
        title: 'Duplicate invoice detected',
        message: `Matches previously approved invoice "${duplicateMatch.invoiceNumber}" from ${duplicateMatch.vendorName} (approved ${approvedDate} by ${duplicateMatch.approvedBy} for ${formatMoneyForMessage(
          duplicateMatch.totalAmount ?? 0,
          duplicateMatch.currency
        )}). Do not pay again.`,
      });
    }
  }

  if (
    !duplicateMatch &&
    normVendor &&
    data.totalAmount !== null &&
    !Number.isNaN(data.totalAmount) &&
    data.invoiceDate &&
    isValidIsoDate(data.invoiceDate)
  ) {
    fuzzyDuplicateMatch =
      history.find(
        (entry) =>
          normalizeVendor(entry.vendorName) === normVendor &&
          entry.invoiceDate === data.invoiceDate &&
          entry.totalAmount !== null &&
          Math.abs(entry.totalAmount - data.totalAmount!) <= MATH_TOLERANCE
      ) ?? null;

    if (fuzzyDuplicateMatch) {
      flags.push({
        id: `duplicate-fuzzy-${fuzzyDuplicateMatch.id}`,
        severity: 'warning',
        category: 'fuzzy-duplicate',
        field: 'invoiceNumber',
        matchedInvoiceId: fuzzyDuplicateMatch.id,
        title: 'Possible duplicate (fuzzy match)',
        message: `Same supplier (${fuzzyDuplicateMatch.vendorName}), invoice date (${fuzzyDuplicateMatch.invoiceDate}), and total (${formatMoneyForMessage(
          fuzzyDuplicateMatch.totalAmount ?? 0,
          fuzzyDuplicateMatch.currency
        )}) as historical invoice "${fuzzyDuplicateMatch.invoiceNumber}". Confirm this is not a re-submitted invoice under a revised number.`,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Math Check 1 — Line Items Sum vs. Subtotal
  // ---------------------------------------------------------------------------
  const validLineTotals = data.lineItems
    .map((item) => item.lineTotal)
    .filter((value): value is number => value !== null && !Number.isNaN(value));

  const missingLineTotalsCount = data.lineItems.filter(
    (item) => item.lineTotal === null || Number.isNaN(item.lineTotal)
  ).length;

  const computedLineSum =
    validLineTotals.length > 0
      ? roundCurrency(validLineTotals.reduce((acc, value) => acc + value, 0))
      : null;

  let lineItemsDiff: number | null = null;

  if (data.lineItems.length > 0 && missingLineTotalsCount > 0) {
    flags.push({
      id: 'line-items-missing-totals',
      severity: 'warning',
      category: 'math',
      field: 'lineItems',
      title: 'Incomplete line item totals',
      message: `${missingLineTotalsCount} line ${
        missingLineTotalsCount === 1 ? 'item is' : 'items are'
      } missing a line total, so the calculated sum may be understated.`,
    });
  }

  // Individual row sanity check: quantity * unitPrice vs lineTotal
  data.lineItems.forEach((item, index) => {
    if (
      item.quantity !== null &&
      item.unitPrice !== null &&
      item.lineTotal !== null &&
      !Number.isNaN(item.quantity) &&
      !Number.isNaN(item.unitPrice) &&
      !Number.isNaN(item.lineTotal)
    ) {
      const expectedRowTotal = roundCurrency(item.quantity * item.unitPrice);
      const rowDiff = roundCurrency(Math.abs(expectedRowTotal - item.lineTotal));
      if (rowDiff > MATH_TOLERANCE) {
        flags.push({
          id: `line-item-row-math-${index}`,
          severity: 'warning',
          category: 'math',
          field: 'lineItems',
          title: `Row ${index + 1} quantity × unit price mismatch`,
          message: `"${item.description || `Line ${index + 1}`}" calculates to ${formatMoneyForMessage(
            expectedRowTotal,
            currency
          )} (${item.quantity} × ${formatMoneyForMessage(
            item.unitPrice,
            currency
          )}), but line total is ${formatMoneyForMessage(item.lineTotal, currency)}.`,
        });
      }
    }
  });

  if (computedLineSum !== null && data.subtotal !== null && !Number.isNaN(data.subtotal)) {
    lineItemsDiff = roundCurrency(computedLineSum - data.subtotal);
    if (Math.abs(lineItemsDiff) > MATH_TOLERANCE) {
      const direction = lineItemsDiff > 0 ? 'lower' : 'higher';
      flags.push({
        id: 'math-line-sum-subtotal',
        severity: 'error',
        category: 'math',
        field: 'subtotal',
        title: 'Line items do not match subtotal',
        message: `Line items add up to ${formatMoneyForMessage(
          computedLineSum,
          currency
        )}, but the subtotal is ${formatMoneyForMessage(
          data.subtotal,
          currency
        )} (${formatMoneyForMessage(Math.abs(lineItemsDiff), currency)} ${direction} than line sum).`,
      });
    }
  } else if (data.lineItems.length > 0 && data.subtotal === null) {
    flags.push({
      id: 'missing-subtotal',
      severity: 'warning',
      category: 'math',
      field: 'subtotal',
      title: 'Missing subtotal',
      message:
        'Line items were extracted, but no subtotal is recorded. Confirm the subtotal against the original document.',
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Math Check 2 — Subtotal + Tax vs. Total Amount
  // ---------------------------------------------------------------------------
  let computedGrandTotal: number | null = null;
  let grandTotalDiff: number | null = null;

  if (data.subtotal !== null && !Number.isNaN(data.subtotal)) {
    const safeTax = data.taxAmount !== null && !Number.isNaN(data.taxAmount) ? data.taxAmount : 0;
    computedGrandTotal = roundCurrency(data.subtotal + safeTax);

    if (data.totalAmount !== null && !Number.isNaN(data.totalAmount)) {
      grandTotalDiff = roundCurrency(computedGrandTotal - data.totalAmount);
      if (Math.abs(grandTotalDiff) > MATH_TOLERANCE) {
        flags.push({
          id: 'math-subtotal-tax-total',
          severity: 'error',
          category: 'math',
          field: 'totalAmount',
          title: 'Subtotal + tax does not equal total',
          message: `Subtotal (${formatMoneyForMessage(
            data.subtotal,
            currency
          )}) + tax (${formatMoneyForMessage(
            safeTax,
            currency
          )}) equals ${formatMoneyForMessage(
            computedGrandTotal,
            currency
          )}, but total payable is ${formatMoneyForMessage(
            data.totalAmount,
            currency
          )} (difference of ${formatMoneyForMessage(Math.abs(grandTotalDiff), currency)}).`,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Date Sanity Checks
  // ---------------------------------------------------------------------------
  const hasValidInvoiceDate = isValidIsoDate(data.invoiceDate);
  const hasValidDueDate = isValidIsoDate(data.dueDate);

  if (!data.invoiceDate || data.invoiceDate.trim().length === 0) {
    flags.push({
      id: 'date-missing-invoice',
      severity: 'warning',
      category: 'date',
      field: 'invoiceDate',
      title: 'Missing invoice date',
      message: 'Invoice date is blank. Confirm the issue date on the original document before paying.',
    });
  } else if (!hasValidInvoiceDate) {
    flags.push({
      id: 'date-invalid-invoice',
      severity: 'warning',
      category: 'date',
      field: 'invoiceDate',
      title: 'Ambiguous or invalid invoice date',
      message: `Invoice date "${data.invoiceDate}" is not an unambiguous YYYY-MM-DD date. Verify day/month order against the original invoice.`,
    });
  } else if (data.invoiceDate > todayIso) {
    flags.push({
      id: 'date-future-invoice',
      severity: 'warning',
      category: 'date',
      field: 'invoiceDate',
      title: 'Future-dated invoice',
      message: `Invoice date (${data.invoiceDate}) is after today (${todayIso}). Check for an OCR typo or advance billing.`,
    });
  }

  if (!data.dueDate || data.dueDate.trim().length === 0) {
    flags.push({
      id: 'date-missing-due',
      severity: 'warning',
      category: 'date',
      field: 'dueDate',
      title: 'Missing due date',
      message: 'Payment due date is missing. Confirm council payment terms before scheduling EFT.',
    });
  } else if (!hasValidDueDate) {
    flags.push({
      id: 'date-invalid-due',
      severity: 'warning',
      category: 'date',
      field: 'dueDate',
      title: 'Ambiguous or invalid due date',
      message: `Due date "${data.dueDate}" is not an unambiguous YYYY-MM-DD date. Verify day/month order on the source scan.`,
    });
  }

  if (hasValidInvoiceDate && hasValidDueDate && data.dueDate! < data.invoiceDate!) {
    flags.push({
      id: 'date-due-before-invoice',
      severity: 'error',
      category: 'date',
      field: 'dueDate',
      title: 'Due date is before invoice date',
      message: `Due date (${data.dueDate}) is earlier than invoice date (${data.invoiceDate}). Check for swapped day/month digits or supplier error.`,
    });
  }

  // ---------------------------------------------------------------------------
  // 6. AI Confidence / OCR Notes (AMBER review items)
  // ---------------------------------------------------------------------------
  data.aiConfidenceNotes.forEach((note, index) => {
    const trimmed = note.trim();
    if (!trimmed) return;
    flags.push({
      id: `ai-note-${index}`,
      severity: 'warning',
      category: 'ai-confidence',
      title: 'Document scan / confidence note',
      message: trimmed,
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Compute Final Verdict
  // ---------------------------------------------------------------------------
  const errorCount = flags.filter((f) => f.severity === 'error').length;
  const warningCount = flags.filter((f) => f.severity === 'warning').length;

  let verdict: VerdictLevel = 'GREEN';
  let label = 'SAFE TO APPROVE';
  let summary =
    'All required fields are present, math checks pass, dates are valid, and no duplicates were found in the payment ledger.';

  if (errorCount > 0) {
    verdict = 'RED';
    label = 'HIGH RISK — HOLD';
    const parts: string[] = [`${errorCount} blocking ${errorCount === 1 ? 'issue' : 'issues'}`];
    if (warningCount > 0) {
      parts.push(`${warningCount} ${warningCount === 1 ? 'warning' : 'warnings'}`);
    }
    summary = `Do not pay yet. Found ${parts.join(' and ')} requiring correction or escalation.`;
  } else if (warningCount > 0) {
    verdict = 'AMBER';
    label = 'NEEDS HUMAN LOOK';
    summary = `No blocking errors, but ${warningCount} ${
      warningCount === 1 ? 'item needs' : 'items need'
    } visual verification against the original invoice before approval.`;
  }

  return {
    verdict,
    label,
    summary,
    flags,
    computedLineSum,
    computedGrandTotal,
    lineItemsDiff,
    grandTotalDiff,
    duplicateMatch,
    fuzzyDuplicateMatch,
    missingLineTotalsCount,
  };
}
