# Council Invoice Guard

> **Live Demo:** https://council-invoice-guard.vercel.app *(Demo Mode works with no API key)*

A production-minded prototype built for **"The Invoice That Almost Got Paid"** — helping a city council accounts payable team verify incoming supplier invoices, catch duplicates and arithmetic errors deterministically, and review extracted fields side by side with the original document.

## Quick Start & Setup

### Prerequisites
- Node.js 20+ and npm 10+

### Local Development
```bash
npm install
npm run dev
```
Open the local URL printed by Vite. The app launches immediately in **Demo Mode** with 5 pre-loaded synthetic invoices — **no API key is required** to test every validation scenario.

### Live Document Extraction (Optional)
Provide a Google Gemini API key using either method:
1. **In-app Settings:** Click **API Key** in the top header and paste your key. Choose **Session Storage** (default, clears when the tab closes — safer for shared PCs) or **Local Storage**.
2. **Environment variable:** Copy `.env.example` to `.env` and set:
   ```env
   VITE_GEMINI_API_KEY=your_key_here
   ```
   Never commit a real `.env` file.

### Build & Test
```bash
npm test        # Run deterministic validation unit tests (Vitest)
npm run build   # Type-check with tsc -b and build production bundle
npm run preview # Serve the production build locally
```

---

## Architecture & Design Choices

To maximize trust for financial workflows, the application **strictly separates AI extraction from deterministic verification**:

```text
Uploaded PDF / Image
        │
        ▼
┌────────────────────────────────────┐
│  1. AI Extraction Layer            │  src/services/extractInvoice.ts
│     Gemini 2.5 Flash REST API      │  - Structured Outputs (responseSchema)
│     Prompt: copy values AS PRINTED │  - Never fixes math or checks duplicates
│     Flags blurry/ambiguous OCR     │  - Outputs strict InvoiceData JSON
└────────────────────────────────────┘
        │
        ▼ (also runs live on EVERY clerk edit)
┌────────────────────────────────────┐
│  2. Deterministic Validation       │  src/utils/validateInvoice.ts
│     Pure, unit-testable TypeScript │  - Exact duplicate (normalized vendor + #)
│     Zero LLM dependency            │  - Fuzzy duplicate (vendor + date + total)
│                                    │  - Line items sum vs subtotal (±0.02)
│                                    │  - Subtotal + tax vs total (±0.02)
│                                    │  - Date sanity & required field checks
│                                    │  - AI confidence notes -> AMBER review
└────────────────────────────────────┘
        │
        ▼
   GREEN / AMBER / RED Verdict + Editable Side-by-Side UI + JSON/CSV Export
```

### Project Structure
- `src/types/invoice.ts` — Core TypeScript interfaces (`LineItem`, `InvoiceData`, `HistoricalInvoice`, `ValidationResult`, etc.).
- `src/services/extractInvoice.ts` — Converts uploaded PDF/PNG/JPG/WEBP to base64 and calls `gemini-2.5-flash` with strict Structured Outputs schema (`x-goog-api-key` header).
- `src/utils/validateInvoice.ts` — Pure deterministic rules engine with normalization helpers and full JSDoc.
- `src/utils/validateInvoice.test.ts` — Vitest unit tests covering all verdict paths, tolerances, normalization, and all 5 sample invoices.
- `src/utils/exportInvoice.ts` — JSON payload builder, RFC-4180 CSV exporter, and plain-text summary formatter.
- `src/services/historyStorage.ts` — `localStorage` ledger persistence + `sessionStorage`/`localStorage`/env API key helpers.
- `src/data/sampleInvoices.ts` — 4 seeded historical council invoices and 5 synthetic test invoices (clean, duplicate, math mismatch, missing/ambiguous field, messy/low-confidence scan).
- `src/components/` — Modular civic UI components (`Header`, `DocumentPreview`, `SampleInvoiceCard`, `VerdictBanner`, `InvoiceEditor`, `HistoryDrawer`, `ApiKeyModal`).

### Verdict Rules
| Verdict | Meaning | Trigger Conditions |
| :--- | :--- | :--- |
| **GREEN** (`SAFE TO APPROVE`) | Ready to pay | Zero errors and zero warnings; all checks pass. |
| **AMBER** (`NEEDS HUMAN LOOK`) | Visual check needed | No blocking errors, but has OCR/confidence notes, ambiguous/missing/future dates, row math mismatch, incomplete line totals, or fuzzy duplicate match. |
| **RED** (`HIGH RISK — HOLD`) | Do not pay yet | Exact duplicate found, missing critical field (`vendorName`, `invoiceNumber`, or `totalAmount`), line items ≠ subtotal (> 0.02), subtotal + tax ≠ total (> 0.02), or `dueDate < invoiceDate`. |

### Deployment
Static SPA ready for zero-config deployment to **Vercel** or **Netlify**:
- **Build command:** `npm run build`
- **Output directory:** `dist`

---

## Questions & Assumptions

### Assumptions Made
1. **Currency & Rounding:** Seeded council samples use `AUD` (10% GST style), while the schema supports any 3-letter ISO code. Arithmetic tolerance is `±0.02` to absorb legitimate per-line rounding differences.
2. **Duplicate Normalization:** Vendor names ignore case, punctuation, `&` vs `and`, and common legal suffixes (`Pty`, `Ltd`, `Inc`, `LLC`, `Co`, etc.). Invoice numbers ignore case, spaces, dashes, slashes, underscores, and `#`.
3. **Date Standard:** Unambiguous dates are normalized to `YYYY-MM-DD`. Ambiguous numeric dates (such as `03/07/2026`) are intentionally kept as raw text and flagged `AMBER` so a clerk never silently pays on the wrong month/day.
4. **Local Ledger Prototype:** Payment history lives in browser `localStorage` (pre-seeded with 4 historical invoices) so reviewers can approve an invoice and immediately re-test duplicate detection without standing up a database.
5. **Override Workflow:** Clerks can acknowledge/dismiss verified OCR confidence notes (e.g., after visually reading a smudged digit) and have a two-click confirmation when saving a `RED` invoice to history for testing.

### Questions for a Production Rollout
1. Should we integrate directly with the council's ERP/AP ledger (e.g., TechnologyOne, SAP, Xero) for authoritative duplicate detection across all clerks and historical fiscal years?
2. Should vendor bank details (`BSB` / `Account #` / `IBAN`) be extracted and cross-checked against an approved supplier master file to prevent payment-redirection fraud?
3. What approval threshold policy applies (e.g., invoices above \$10,000 requiring two-officer sign-off or mandatory PO matching)?
4. Are there data-residency or privacy requirements preventing direct browser-to-Gemini calls with council supplier invoices (requiring a council-hosted backend proxy or Vertex AI regional endpoint)?

---

## Verification Log

| Test / Scenario | Method | Expected Result | Actual Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Clean invoice (`sample-clean`) | Vitest (`npm test`) | `GREEN`, 0 flags | **PASS** | Beacon Road Lighting (`BRL-2026-4418`) |
| Exact duplicate (`sample-duplicate`) | Vitest (`npm test`) | `RED`, duplicate flag | **PASS** | Normalized match against `GPM-8842` |
| Fuzzy duplicate (revised `#`) | Vitest (`npm test`) | `AMBER`, fuzzy warning | **PASS** | Vendor + date + total match |
| Math mismatch (`sample-math-error`) | Vitest (`npm test`) | `RED`, line sum error | **PASS** | `$4,050.00` vs `$4,250.00` (`$200.00` gap) |
| Missing/ambiguous field (`sample-missing-field`) | Vitest (`npm test`) | `RED` + date/OCR warnings | **PASS** | Missing invoice `#` + `03/07/2026` |
| Messy scan (`sample-messy-scan`) | Vitest (`npm test`) | `AMBER`, OCR notes | **PASS** | 3 confidence notes, valid math |
| Approve → Re-check duplicate loop | Manual UI test | Saved to history, re-test turns `RED` | _Pending manual check_ | Use "Processed History" → "Test Duplicate" |
| Live PDF/PNG upload w/ Gemini key | Manual UI test | Extracted JSON + side-by-side preview | _Pending API key_ | Requires valid Gemini API key |
| Production TypeScript build | `npm run build` | 0 errors | **PASS** | `tsc -b && vite build` (237.49 kB JS / 70.12 kB gzip) |

---

## Known Limits

- **Client-side API key:** Calling Gemini directly from the browser exposes the entered key in client memory/network tools. Acceptable for a BYO-key demo; production should route requests through an authenticated backend proxy.
- **Browser-local history:** Duplicate detection only sees invoices in the current browser's `localStorage` (not shared across multiple clerks or devices).
- **Single-page / standard table extraction:** Very long multi-page PDFs (>15 MB or dozens of line items) may require server-side page chunking and dedicated document parsing queues.
- **No supplier master / PO verification:** The tool validates arithmetic, dates, required fields, and invoice duplicates, but does not yet verify purchase orders, budget codes, or bank account changes against a council master vendor file.
- **PDF preview compatibility:** PDF rendering uses native browser `<object>`/`<iframe>` blob URLs; some mobile browsers may prompt to open/download the PDF externally instead of embedding it inline.
- **No audit trail persistence:** Dismissing an OCR note or overriding a `RED` hold is not yet recorded in an immutable server-side audit log with authenticated user identity.
