# The Invoice That Almost Got Paid: Adaan

> **Live Demo (Vercel):** https://council-invoice-guard.vercel.app *(Demo Mode works immediately — no API key required)*
> **Backup Demo (GitHub Pages):** https://adaan2567-prog.github.io/council-invoice-guard/
> **Repository:** https://github.com/adaan2567-prog/council-invoice-guard

---

## The problem, in my words

A city council accounts payable team processes hundreds of supplier PDFs and scanned images every week by hand. Manual retyping introduces silent errors — transposed digits, misread dates, missed tax lines — and last month caused the council to **pay the same invoice twice**.

What the clerks actually need is **not** a black-box chatbot that says "looks good." They need a fast, calm verification desk where they can:

1. Upload a PDF or scan and inspect the original document right next to structured, editable extracted fields.
2. Immediately tell **what is safe to pay (`GREEN`)**, **what needs a quick human look (`AMBER`)**, and **what must be held (`RED`)** — with exact, plain-English reasons for every flag.
3. Trust the math and duplicate checks unconditionally, which means **the LLM must only read the document — never do the arithmetic or decide whether an invoice was already paid.**

---

## Questions I asked (and the answers), and questions I'd still ask

No live stakeholder Q&A was available during the timed challenge, so I treated the brief constraints as my starting spec and listed the key questions I would ask the council's Accounts Payable lead before moving to production:

### Questions I'd still ask the council
1. **System of record:** Which finance/ERP ledger (e.g., TechnologyOne, SAP, Xero) holds historical paid invoices, and is there an API or nightly CSV export we can query for cross-clerk duplicate checks?
2. **Duplicate definition & vendor identity:** Do suppliers ever re-send the same invoice under a revised number (e.g., `INV-101-A`) or separate trading name? Should we match on ABN/tax ID and bank account number in addition to normalized vendor + invoice number?
3. **Approval controls & fraud protection:** Above what dollar threshold is two-officer sign-off required? Should extracted bank account numbers (`BSB` / `Account #` / `IBAN`) be cross-checked against an approved supplier master file to stop payment-redirection fraud?
4. **Purchase orders & tax rules:** Are PO numbers mandatory before paying? How should tax-exempt items, mixed GST rates, or credit notes (negative totals) be handled?
5. **Data residency & privacy:** Are supplier PDFs permitted to pass through a third-party cloud LLM endpoint, or does council policy require a regional enterprise endpoint (e.g., Vertex AI / Azure OpenAI) behind a council-hosted proxy?
6. **Audit & retention:** How long must overrides (e.g., dismissing an OCR note or overriding a `RED` hold) and the source scan be retained for public-sector financial audits?

---

## Assumptions I made

1. **Two-layer trust boundary:** Gemini 2.5 Flash handles OCR and structured extraction (`responseSchema`), explicitly instructed to copy numbers *as printed* without fixing errors. All arithmetic, date validation, required-field checks, and duplicate matching run deterministically in pure TypeScript (`src/utils/validateInvoice.ts`).
2. **Currency & rounding tolerance:** Seeded samples represent a realistic council (`Oakridge City Council`) using `AUD` and 10% GST, while the schema supports any 3-letter ISO currency code. Arithmetic checks use a `±0.02` rounding tolerance.
3. **Duplicate normalization:** Vendor names ignore case, punctuation, `&` vs `and`, and common legal suffixes (`Pty`, `Ltd`, `Inc`, `LLC`, `Co`, etc.). Invoice numbers ignore case, spaces, dashes, slashes, underscores, and `#`.
4. **Ambiguous dates stay flagged:** Numeric dates like `03/07/2026` are **never** silently guessed as DD/MM or MM/DD. They remain raw text and trigger an `AMBER` review warning.
5. **Client-side prototype ledger:** Because this is a zero-cost static demo with no backend database, payment history is stored in browser `localStorage` (pre-seeded with 4 historical council invoices) so reviewers can approve an invoice and immediately re-test duplicate detection.
6. **BYO API key + zero-key Demo Mode:** Never commit secrets into client bundles. Reviewers can test all 5 core scenarios immediately with no key, or optionally enter their own Gemini API key (stored in `sessionStorage` by default for shared council computers).

---

## What I built and how to run it

### Architecture
```text
Uploaded PDF / PNG / JPG / WEBP
        │
        ▼
┌─────────────────────────────────────────┐
│  1. AI Extraction Layer                 │  src/services/extractInvoice.ts
│     Gemini 2.5 Flash REST API           │  - Structured Outputs (responseSchema)
│     Copies values STRICTLY AS PRINTED   │  - Flags blur, skew, stains, ambiguous dates
└─────────────────────────────────────────┘
        │
        ▼ (also re-runs live on every clerk edit)
┌─────────────────────────────────────────┐
│  2. Deterministic Validation Engine     │  src/utils/validateInvoice.ts
│     Pure, unit-testable TypeScript      │  - Exact duplicate (normalized vendor + #)
│     Zero LLM dependency                 │  - Fuzzy duplicate (vendor + date + total)
│                                         │  - Line sum vs subtotal (±0.02)
│                                         │  - Subtotal + tax vs total (±0.02)
│                                         │  - Row qty × unitPrice check
│                                         │  - Date sanity & required fields
│                                         │  - OCR confidence notes -> AMBER
└─────────────────────────────────────────┘
        │
        ▼
   GREEN / AMBER / RED Verdict + Side-by-Side Editable UI + JSON/CSV Export
```

### Key Features
- **Demo Mode (5 synthetic invoices)** covering: Clean (`GREEN`), Duplicate (`RED`), Math Mismatch (`RED`), Missing / Ambiguous Field (`RED` + 4 warnings), and Messy / Low-Confidence Scan (`AMBER`).
- **Live Side-by-Side Editor:** Original PDF/image/sample preview alongside editable metadata, add/remove line items (with one-click `qty × unitPrice` fix), side-by-side **Printed vs. Calculated** totals, and dismissible OCR confidence notes.
- **Verifiable Duplicate Ledger:** Slide-over **Processed History** drawer showing seeded + newly approved invoices, search filter, reset-to-seeded, and one-click **Test Duplicate**.
- **Exports:** Download structured JSON, RFC-4180 CSV, or copy a plain-text review summary.
- **Verdict Rules:**
  - `RED` (**HIGH RISK — HOLD**): Exact duplicate, missing critical field (`vendorName`, `invoiceNumber`, or `totalAmount`), line sum ≠ subtotal (`> 0.02`), subtotal + tax ≠ total (`> 0.02`), or `dueDate < invoiceDate`.
  - `AMBER` (**NEEDS HUMAN LOOK**): Fuzzy duplicate, missing/invalid/future dates, row math mismatch, incomplete line totals, non-positive total, or active OCR confidence notes.
  - `GREEN` (**SAFE TO APPROVE**): Zero errors and zero warnings.

### Project Structure
- `src/types/invoice.ts` — Core interfaces (`LineItem`, `InvoiceData`, `HistoricalInvoice`, `ValidationResult`).
- `src/services/extractInvoice.ts` — Base64 upload + Gemini 2.5 Flash Structured Outputs call (`x-goog-api-key` header).
- `src/utils/validateInvoice.ts` — Pure deterministic validation engine.
- `src/utils/validateInvoice.test.ts` — Vitest unit test suite (13 tests).
- `src/utils/exportInvoice.ts` — JSON, CSV, and plain-text summary exporters.
- `src/services/historyStorage.ts` — `localStorage` ledger + `sessionStorage`/`localStorage`/env API key helpers.
- `src/data/sampleInvoices.ts` — 4 seeded council invoices + 5 synthetic sample invoices.
- `src/components/` — `Header`, `DocumentPreview`, `SampleInvoiceCard`, `VerdictBanner`, `InvoiceEditor`, `HistoryDrawer`, `ApiKeyModal`.
- `.github/workflows/deploy-pages.yml` — Automated CI test, build, and GitHub Pages deploy on push to `main`.

### Run Locally
```bash
npm install
npm test        # 13 unit tests (Vitest)
npm run build   # TypeScript check + production build
npm run dev     # Start local dev server (Demo Mode needs no key)
```
Optional live extraction: click **API Key** in the header, or copy `.env.example` to `.env` and set `VITE_GEMINI_API_KEY`.

---

## How I checked it works

I verified the app at two levels: **automated unit tests** (`npm test`, 13/13 passing) and **live end-to-end browser QA** against the deployed URL (`https://council-invoice-guard.vercel.app/`).

### Verification Log (7 Test Scenarios)

| # | Test Invoice / Scenario | How Checked | Expected | Actual Result | Notes |
| :- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Clean Invoice** (`BRL-2026-4418`, Beacon Road Lighting) | Vitest + Live UI | `GREEN`, 0 flags | **PASS** — `SAFE TO APPROVE`, 0 flags | Line sum `A$2,750.00` matches subtotal; total `A$3,025.00` matches; 0 console/network errors. |
| 2 | **Duplicate Invoice** (`gpm 8842`, `greenspace parks maintenance`) | Vitest + Live UI | `RED`, duplicate flag | **PASS** — `HIGH RISK — HOLD`, 1 error | Normalized match against seeded `GPM-8842` (approved `2026-12-03` by M. Patel for `A$5,500.00`). |
| 3 | **Math Mismatch** (`AAD-9034`, Apex Asphalt & Drainage) | Vitest + Live UI + Live Edit | `RED`, `A$200.00` gap; editing fixes it live | **PASS** — Initially `RED` (`A$4,050.00` vs `A$4,250.00`); after editing to `4050`/`405`/`4455` flipped live to `GREEN` | Confirmed live re-validation + `Revert Edits` button. |
| 4 | **Missing / Ambiguous Field** (ClearWater Testing Lab) | Vitest + Live UI | `RED` + date & OCR warnings | **PASS** — `HIGH RISK — HOLD` (1 error, 4 warnings) | Caught missing invoice `#`, ambiguous `03/07/2026` and `02/08/2026`, cropped header note, and DD/MM ambiguity note. |
| 5 | **Messy / Low-Confidence Scan** (`RB-2026-318`, Riverbend Arborists) | Vitest + Live UI | `AMBER`, 3 OCR notes | **PASS** — `NEEDS HUMAN LOOK`, 3 warnings | Skewed scan, coffee stain, mailroom stamp, and handwritten margin note render cleanly without clipping. |
| 6 | **Approve → Re-check Duplicate Loop** (`BRL-2026-4418`) | Live UI | Count `4 → 5`, re-test turns `RED` | **PASS** | Saved to `localStorage`, drawer count updated to `5`, clicking **Test Duplicate** immediately flagged `RED`. |
| 7 | **Fuzzy Duplicate Check** (`BRL-2026-4418-REV`) | Live UI | `AMBER`, fuzzy match warning | **PASS** | Changing invoice `#` while keeping vendor + date + total switched verdict from `RED` to `AMBER` (`Possible duplicate (fuzzy match)`). |
| 8 | **Live PDF/Image OCR Upload w/ Gemini Key** | Manual | Extracted `InvoiceData` JSON | _Not run (no API key in CI/browser)_ | REST payload and schema validated against Gemini 2.5 Flash docs; ready for reviewer BYO key. |

### What broke / got caught during building & QA (and how I fixed it)
1. **TypeScript config clash (`tsc -b`):** Combining Vite 6 and Vitest 2.1 in a single `vite.config.ts` caused a bundled Vite 5 vs Vite 6 plugin type error. Fixed by separating Vitest config into `vitest.config.ts`.
2. **Mobile (`375×812`) sample dropdown clipping:** Live responsive QA caught the sample dropdown anchoring off the left edge of a narrow viewport. Fixed by anchoring `left-0` on mobile (`sm:right-0 sm:left-auto`) with `w-[min(24rem,calc(100vw-2rem))]` and adding `overflow-x-hidden` / `min-w-0` to prevent horizontal page scrolling.
3. **Mobile accessibility labels & modal keyboard UX:** Live QA noticed icon-only mobile header buttons lacked explicit `aria-label`s, the `Matches subtotal` badge wrapped awkwardly onto two lines on desktop, and pressing `Escape` did not close the API Key modal or History drawer. All four were fixed and redeployed.
4. **Live OCR limit:** Without a live Gemini API key attached to this public deployment, real uploaded PDF/PNG extraction has not been benchmarked against a corpus of messy real-world scans yet (see Known Limits below).

### Known Limits
- **Client-side API key:** Calling Gemini directly from the browser exposes the user-entered key in client memory/network tools. Acceptable for a BYO-key prototype; production requires a backend proxy.
- **Browser-local ledger:** `localStorage` history is per-browser and not shared across clerks or devices.
- **No supplier master / PO verification:** Bank account changes, PO limits, and vendor tax IDs are not yet checked against an ERP master file.
- **Single-request PDF extraction:** Very large (>15 MB) or multi-page invoices would need server-side page splitting and background jobs.
- **No persistent audit trail:** Dismissing an OCR note or overriding a `RED` hold is not yet logged to an immutable server-side audit table with authenticated user identity.
- **Inline PDF viewer support:** Uses native browser `<object>`/`<iframe>` blob URLs; some mobile browsers prompt to open PDFs externally.

---

## How I used AI tools

I used an AI coding assistant (**Antigravity / Gemini**) throughout this build as a pair-programmer and QA partner — while owning the architecture, review, and verification decisions:

- **Architecture & scoping:** Separated AI extraction (`extractInvoice.ts`) from deterministic validation (`validateInvoice.ts`) up front so the LLM is never trusted with arithmetic or duplicate checks.
- **Implementation:** Scaffolded the Vite + React + TypeScript + Tailwind project, implemented the 5 synthetic invoices, modular UI components, CSV/JSON exports, and `vitest` test suite.
- **Automated & live QA:** Used `tsc -b`, `vitest`, and an automated browser pass over the live Vercel URL (`desktop 1280×850`, `tablet 770×722`, `mobile 375×812`) to catch real UI/responsive defects (dropdown clipping, overflow, missing `aria-label`s, `Escape` handling) and verify fixes.
- **Deployment:** Deployed directly to Vercel Hobby via MCP and published all 32 files + the GitHub Pages workflow to GitHub.
- **Transcripts:** Attached separately with this submission.

---

## What I'd do next with more time

1. **Backend proxy + database:** Move Gemini calls server-side (zero exposed API keys) and replace `localStorage` with Postgres so duplicate detection works across every clerk and fiscal year.
2. **Real-world OCR benchmark:** Build a golden test set of 25–50 messy, rotated, handwritten, and multi-page invoices to measure field-level extraction accuracy and tune prompts / schema descriptions.
3. **Supplier master & fraud checks:** Extract bank details (`BSB`/`Acct`/`IBAN`) and flag any change against the council's approved vendor register, plus enforce PO matching and dollar approval thresholds.
4. **Immutable audit log:** Record who approved, edited, dismissed an OCR flag, or overrode a `RED` hold, linked to the archived source PDF.
5. **Authentication & RBAC:** Integrate council SSO (clerk vs. senior approver roles) and enforce two-person approval for high-value invoices.

---

## Demo: https://drive.google.com/file/d/1Qq9Cqz5bo81UHkJLAwf5-EZkFO0vNUkB/view?usp=sharing

*(4 min 29 sec narrated walkthrough covering architecture, two-layer validation, all 5 scenarios, Approve → Duplicate & Fuzzy Duplicate checks, QA bugs caught & fixed, and next steps. Live interactive demo available at https://council-invoice-guard.vercel.app — no login or API key needed.)*
