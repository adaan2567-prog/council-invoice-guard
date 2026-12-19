import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Sparkles } from 'lucide-react';
import { SAMPLE_INVOICES } from './data/sampleInvoices';
import { HistoricalInvoice, InvoiceData, SampleInvoice } from './types/invoice';
import { validateInvoice } from './utils/validateInvoice';
import {
  addToHistory,
  getEffectiveApiKey,
  loadHistory,
  removeFromHistory,
  resetHistoryToSeeded,
} from './services/historyStorage';
import { extractInvoiceFromFile } from './services/extractInvoice';
import { Header } from './components/Header';
import { DocumentPreview } from './components/DocumentPreview';
import { VerdictBanner } from './components/VerdictBanner';
import { InvoiceEditor } from './components/InvoiceEditor';
import { HistoryDrawer } from './components/HistoryDrawer';
import { ApiKeyModal } from './components/ApiKeyModal';

function cloneInvoice(data: InvoiceData): InvoiceData {
  return {
    ...data,
    lineItems: data.lineItems.map((item) => ({ ...item })),
    aiConfidenceNotes: [...data.aiConfidenceNotes],
  };
}

export default function App() {
  const initialSample = SAMPLE_INVOICES[0];

  const [history, setHistory] = useState<HistoricalInvoice[]>(() => loadHistory());
  const [apiKeyInfo, setApiKeyInfo] = useState(() => getEffectiveApiKey());

  const [activeSample, setActiveSample] = useState<SampleInvoice | null>(initialSample);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);

  const [originalInvoice, setOriginalInvoice] = useState<InvoiceData>(() =>
    cloneInvoice(initialSample.data)
  );
  const [invoice, setInvoice] = useState<InvoiceData>(() =>
    cloneInvoice(initialSample.data)
  );
  const [sourceLabel, setSourceLabel] = useState<string>(
    `Sample: ${initialSample.shortLabel}`
  );

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isApiKeyOpen, setIsApiKeyOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Revoke object URL when replaced or unmounted to avoid memory leaks
  useEffect(() => {
    return () => {
      if (filePreviewUrl) {
        URL.revokeObjectURL(filePreviewUrl);
      }
    };
  }, [filePreviewUrl]);

  // Live deterministic validation runs whenever invoice data or payment history changes
  const validation = useMemo(
    () => validateInvoice(invoice, history),
    [invoice, history]
  );

  const hasEdits = useMemo(
    () => JSON.stringify(invoice) !== JSON.stringify(originalInvoice),
    [invoice, originalInvoice]
  );

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3600);
  }

  function handleSelectSample(sample: SampleInvoice) {
    setExtractionError(null);
    setUploadedFile(null);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setActiveSample(sample);
    const copy = cloneInvoice(sample.data);
    setOriginalInvoice(copy);
    setInvoice(cloneInvoice(copy));
    setSourceLabel(`Sample: ${sample.shortLabel}`);
  }

  function handleClearDocument() {
    setExtractionError(null);
    setUploadedFile(null);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setActiveSample(null);
    const blank: InvoiceData = {
      vendorName: null,
      invoiceNumber: null,
      invoiceDate: null,
      dueDate: null,
      currency: 'AUD',
      lineItems: [],
      subtotal: null,
      taxAmount: null,
      totalAmount: null,
      aiConfidenceNotes: [],
    };
    setOriginalInvoice(blank);
    setInvoice(cloneInvoice(blank));
    setSourceLabel('Manual Entry');
  }

  async function handleFileSelected(file: File) {
    setExtractionError(null);
    setActiveSample(null);
    setUploadedFile(file);

    const nextUrl = URL.createObjectURL(file);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setSourceLabel(`Uploaded: ${file.name}`);

    const currentKey = getEffectiveApiKey();
    setApiKeyInfo(currentKey);
    if (!currentKey.key) {
      setExtractionError(
        'No Gemini API key is configured. Add a key via "API Key" in the header to run live OCR extraction, or choose a Sample Invoice to test Demo Mode.'
      );
      return;
    }

    setIsExtracting(true);
    try {
      const extracted = await extractInvoiceFromFile(file, {
        apiKey: currentKey.key,
      });
      setOriginalInvoice(cloneInvoice(extracted));
      setInvoice(cloneInvoice(extracted));
      showToast(`Extracted fields from ${file.name} via Gemini 2.5 Flash.`);
    } catch (err) {
      setExtractionError(
        err instanceof Error ? err.message : 'Unable to extract fields from this document.'
      );
    } finally {
      setIsExtracting(false);
    }
  }

  function handleApproveAndSave() {
    const { nextHistory, added } = addToHistory(history, invoice, sourceLabel);
    setHistory(nextHistory);
    showToast(
      `Saved ${added.invoiceNumber ?? 'invoice'} (${added.vendorName ?? 'Unknown vendor'}) to payment ledger. Re-checking it now triggers a duplicate alert.`
    );
  }

  function handleLoadForDuplicateTest(entry: HistoricalInvoice) {
    setExtractionError(null);
    setUploadedFile(null);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    const matchedSample = SAMPLE_INVOICES.find(
      (sample) => sample.data.invoiceNumber === entry.invoiceNumber
    );
    setActiveSample(matchedSample ?? null);
    const data: InvoiceData = {
      vendorName: entry.vendorName,
      invoiceNumber: entry.invoiceNumber,
      invoiceDate: entry.invoiceDate,
      dueDate: entry.dueDate,
      currency: entry.currency,
      lineItems: entry.lineItems.map((item) => ({ ...item })),
      subtotal: entry.subtotal,
      taxAmount: entry.taxAmount,
      totalAmount: entry.totalAmount,
      aiConfidenceNotes: [],
    };
    setOriginalInvoice(cloneInvoice(data));
    setInvoice(cloneInvoice(data));
    setSourceLabel(`Duplicate test from ledger (${entry.invoiceNumber ?? 'entry'})`);
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-slate-50">
      <Header
        samples={SAMPLE_INVOICES}
        activeSampleId={activeSample?.id ?? null}
        onSelectSample={handleSelectSample}
        historyCount={history.length}
        onOpenHistory={() => setIsHistoryOpen(true)}
        apiKeyInfo={apiKeyInfo}
        onOpenApiKey={() => setIsApiKeyOpen(true)}
      />

      {/* Demo mode / quick scenario bar */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 font-semibold text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-slate-500" />
              Scenarios:
            </span>
            {SAMPLE_INVOICES.map((sample) => {
              const isSelected = activeSample?.id === sample.id;
              const dotClass =
                sample.expectedVerdict === 'GREEN'
                  ? 'bg-emerald-500'
                  : sample.expectedVerdict === 'AMBER'
                    ? 'bg-amber-500'
                    : 'bg-rose-500';
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleSelectSample(sample)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium transition ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                  {sample.shortLabel}
                </button>
              );
            })}
          </div>
          <div className="hidden items-center gap-1.5 text-slate-500 xl:flex">
            <Info className="h-3.5 w-3.5" />
            <span>
              Two-layer guard: Gemini OCR extraction &rarr; Deterministic TypeScript validator
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-column Split Workspace */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        {/* Left Panel — Original Document Preview */}
        <div className="min-w-0 lg:col-span-6 lg:sticky lg:top-[76px] lg:self-start lg:max-h-[calc(100vh-100px)] flex flex-col">
          <DocumentPreview
            activeSample={activeSample}
            uploadedFile={uploadedFile}
            filePreviewUrl={filePreviewUrl}
            isExtracting={isExtracting}
            extractionError={extractionError}
            hasApiKey={apiKeyInfo.source !== 'none'}
            onFileSelected={handleFileSelected}
            onClearDocument={handleClearDocument}
            onOpenApiKey={() => setIsApiKeyOpen(true)}
          />
        </div>

        {/* Right Panel — Verdict Banner + Editable Extracted Data */}
        <div className="min-w-0 space-y-5 lg:col-span-6">
          <VerdictBanner validation={validation} />
          <InvoiceEditor
            invoice={invoice}
            validation={validation}
            sourceLabel={sourceLabel}
            onChange={setInvoice}
            onApprove={handleApproveAndSave}
            onResetOriginal={() => setInvoice(cloneInvoice(originalInvoice))}
            hasEdits={hasEdits}
          />
        </div>
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-40 max-w-sm rounded-xl border border-emerald-200 bg-emerald-950 px-4 py-3 text-xs font-medium text-white shadow-xl">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p className="leading-relaxed">{toast}</p>
          </div>
        </div>
      )}

      {/* History Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        history={history}
        onClose={() => setIsHistoryOpen(false)}
        onRemoveEntry={(id) => setHistory((prev) => removeFromHistory(prev, id))}
        onResetSeeded={() => {
          setHistory(resetHistoryToSeeded());
          showToast('Reset payment ledger to the 4 seeded council invoices.');
        }}
        onLoadForDuplicateTest={handleLoadForDuplicateTest}
      />

      {/* API Key Settings Modal */}
      <ApiKeyModal
        isOpen={isApiKeyOpen}
        onClose={() => setIsApiKeyOpen(false)}
        onKeyChanged={() => {
          const updated = getEffectiveApiKey();
          setApiKeyInfo(updated);
          showToast(
            updated.source === 'none'
              ? 'Stored API key cleared. Using Demo Mode.'
              : `Gemini API key saved (${updated.source} storage).`
          );
        }}
      />
    </div>
  );
}
