import { useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileUp,
  Loader2,
  Maximize2,
  Minimize2,
  Upload,
  X,
} from 'lucide-react';
import { SampleInvoice } from '../types/invoice';
import { SampleInvoiceCard } from './SampleInvoiceCard';

interface DocumentPreviewProps {
  activeSample: SampleInvoice | null;
  uploadedFile: File | null;
  filePreviewUrl: string | null;
  isExtracting: boolean;
  extractionError: string | null;
  hasApiKey: boolean;
  onFileSelected: (file: File) => void;
  onClearDocument: () => void;
  onOpenApiKey: () => void;
}

export function DocumentPreview({
  activeSample,
  uploadedFile,
  filePreviewUrl,
  isExtracting,
  extractionError,
  hasApiKey,
  onFileSelected,
  onClearDocument,
  onOpenApiKey,
}: DocumentPreviewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const isPdf =
    uploadedFile?.type === 'application/pdf' ||
    uploadedFile?.name.toLowerCase().endsWith('.pdf');

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    event.target.value = '';
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">Original Document</h2>
          <p className="truncate text-xs text-slate-500">
            {uploadedFile
              ? `${uploadedFile.name} (${(uploadedFile.size / 1024).toFixed(0)} KB)`
              : activeSample
                ? activeSample.label
                : 'Upload a PDF, PNG, or JPG invoice'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {uploadedFile && !isPdf && filePreviewUrl && (
            <button
              type="button"
              onClick={() => setZoomed((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title={zoomed ? 'Fit to width' : 'Zoom in'}
            >
              {zoomed ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{zoomed ? 'Fit' : 'Zoom'}</span>
            </button>
          )}
          {uploadedFile && isPdf && filePreviewUrl && (
            <a
              href={filePreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open PDF</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
          </button>
          {(uploadedFile || activeSample) && (
            <button
              type="button"
              onClick={() => {
                setZoomed(false);
                onClearDocument();
              }}
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
              title="Clear document"
              aria-label="Clear document"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={handleInputChange}
        className="hidden"
      />

      {/* Preview Body with Drag-and-Drop Overlay */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative flex-1 overflow-auto bg-slate-100/80 p-4 sm:p-5 ${
          isDragging ? 'ring-2 ring-inset ring-slate-900/40 bg-slate-200/70' : ''
        }`}
      >
        {/* Drag overlay */}
        {isDragging && (
          <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-500 bg-white/90 text-slate-700">
            <FileUp className="h-9 w-9 text-slate-600" />
            <p className="mt-2 text-sm font-semibold">Drop invoice file to extract</p>
            <p className="text-xs text-slate-500">PDF, PNG, JPG, or WEBP (max 15 MB)</p>
          </div>
        )}

        {/* Loading Overlay */}
        {isExtracting && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-white/85 px-6 text-center backdrop-blur-[1px]">
            <Loader2 className="h-8 w-8 animate-spin text-slate-900" />
            <p className="mt-3 text-sm font-semibold text-slate-900">
              Extracting invoice fields with Gemini 2.5 Flash...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Math and duplicate checks run locally once extraction finishes.
            </p>
          </div>
        )}

        {/* Extraction Error Banner */}
        {extractionError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div className="flex-1">
              <p className="font-semibold">Extraction failed</p>
              <p className="mt-0.5 leading-relaxed">{extractionError}</p>
              {!hasApiKey && (
                <button
                  type="button"
                  onClick={onOpenApiKey}
                  className="mt-2 inline-flex rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  Configure API Key
                </button>
              )}
            </div>
          </div>
        )}

        {/* Uploaded File Preview */}
        {uploadedFile && filePreviewUrl ? (
          isPdf ? (
            <object
              data={filePreviewUrl}
              type="application/pdf"
              className="h-[680px] w-full rounded-lg border border-slate-300 bg-white shadow-sm"
            >
              <iframe
                src={filePreviewUrl}
                title={uploadedFile.name}
                className="h-[680px] w-full rounded-lg border border-slate-300 bg-white"
              />
            </object>
          ) : (
            <div className="flex justify-center">
              <img
                src={filePreviewUrl}
                alt={`Uploaded invoice ${uploadedFile.name}`}
                className={`rounded-lg border border-slate-300 bg-white shadow-sm transition ${
                  zoomed ? 'max-w-none w-[150%]' : 'max-h-[760px] w-auto max-w-full object-contain'
                }`}
              />
            </div>
          )
        ) : activeSample ? (
          <SampleInvoiceCard sample={activeSample} />
        ) : (
          <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white/80 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <FileUp className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">
              Drop a supplier invoice here
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Supports PDF, PNG, JPG, and WEBP scans up to 15 MB.{' '}
              {hasApiKey
                ? 'Live Gemini 2.5 Flash extraction is ready.'
                : 'Add a Gemini API key for live uploads, or pick a sample invoice above to test Demo Mode.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
              >
                Choose File
              </button>
              {!hasApiKey && (
                <button
                  type="button"
                  onClick={onOpenApiKey}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Add Gemini API Key
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
