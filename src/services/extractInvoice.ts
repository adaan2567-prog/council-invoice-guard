import { InvoiceData, LineItem } from '../types/invoice';

const SUPPORTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const DEFAULT_MODEL = 'gemini-2.5-flash';

/**
 * Strict OpenAPI-compatible responseSchema for Gemini Structured Outputs.
 * Mirrors `InvoiceData` exactly.
 */
const INVOICE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    vendorName: { type: 'STRING', nullable: true },
    invoiceNumber: { type: 'STRING', nullable: true },
    invoiceDate: {
      type: 'STRING',
      nullable: true,
      description: 'YYYY-MM-DD only if unambiguous; otherwise raw string or null and explain in aiConfidenceNotes.',
    },
    dueDate: {
      type: 'STRING',
      nullable: true,
      description: 'YYYY-MM-DD only if unambiguous; otherwise raw string or null and explain in aiConfidenceNotes.',
    },
    currency: {
      type: 'STRING',
      nullable: true,
      description: '3-letter ISO currency code such as AUD, USD, GBP, NZD, EUR if identifiable.',
    },
    lineItems: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          description: { type: 'STRING' },
          quantity: { type: 'NUMBER', nullable: true },
          unitPrice: { type: 'NUMBER', nullable: true },
          lineTotal: { type: 'NUMBER', nullable: true },
        },
        required: ['description', 'quantity', 'unitPrice', 'lineTotal'],
      },
    },
    subtotal: { type: 'NUMBER', nullable: true },
    taxAmount: { type: 'NUMBER', nullable: true },
    totalAmount: { type: 'NUMBER', nullable: true },
    aiConfidenceNotes: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description:
        'List any visual/OCR issues: blurry or cropped text, ambiguous DD/MM vs MM/DD dates, handwritten edits, stamps obscuring figures, or missing fields.',
    },
  },
  required: [
    'vendorName',
    'invoiceNumber',
    'invoiceDate',
    'dueDate',
    'currency',
    'lineItems',
    'subtotal',
    'taxAmount',
    'totalAmount',
    'aiConfidenceNotes',
  ],
};

const EXTRACTION_PROMPT = `You are a high-precision document OCR extractor for a city council accounts payable team.
Extract the invoice fields STRICTLY AS PRINTED on the attached document.

Critical rules:
1. Do NOT fix, round, or recalculate arithmetic errors. Copy the exact printed numbers for lineTotal, subtotal, taxAmount, and totalAmount even if they do not add up. Our deterministic engine verifies math separately.
2. Never invent or guess missing values. Use null if a field is missing, cut off, or illegible.
3. For invoiceDate and dueDate: convert to YYYY-MM-DD ONLY if the day/month order is unambiguous (e.g., "12 Dec 2026" or day > 12). If ambiguous (e.g., "03/07/2026"), keep the raw printed string and add an explanation in aiConfidenceNotes.
4. For aiConfidenceNotes: flag blurry/low-res text, stains, stamps overlapping numbers, handwritten corrections, crossed-out values, missing invoice numbers, or ambiguous dates. Return an empty array [] if the document is crisp and unambiguous.
5. For currency: infer standard 3-letter ISO code (e.g., AUD, USD, GBP, EUR, NZD) if clearly indicated by text/ABN/address/symbol; otherwise return null.`;

function normalizeMimeType(file: File): string {
  if (file.type === 'image/jpg') return 'image/jpeg';
  if (file.type) return file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  return '';
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      if (commaIndex === -1) {
        reject(new Error('Could not encode file contents as base64.'));
        return;
      }
      resolve(result.slice(commaIndex + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function toNullableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.replace(/[^0-9.-]/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toNullableString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeExtractedInvoice(raw: unknown): InvoiceData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Gemini returned an unexpected JSON structure.');
  }
  const obj = raw as Record<string, unknown>;
  const rawItems = Array.isArray(obj.lineItems) ? obj.lineItems : [];

  const lineItems: LineItem[] = rawItems.map((entry) => {
    const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    return {
      description: typeof item.description === 'string' ? item.description.trim() : '',
      quantity: toNullableNumber(item.quantity),
      unitPrice: toNullableNumber(item.unitPrice),
      lineTotal: toNullableNumber(item.lineTotal),
    };
  });

  const aiConfidenceNotes = Array.isArray(obj.aiConfidenceNotes)
    ? obj.aiConfidenceNotes
        .filter((note): note is string => typeof note === 'string')
        .map((note) => note.trim())
        .filter((note) => note.length > 0)
    : [];

  return {
    vendorName: toNullableString(obj.vendorName),
    invoiceNumber: toNullableString(obj.invoiceNumber),
    invoiceDate: toNullableString(obj.invoiceDate),
    dueDate: toNullableString(obj.dueDate),
    currency: toNullableString(obj.currency),
    lineItems,
    subtotal: toNullableNumber(obj.subtotal),
    taxAmount: toNullableNumber(obj.taxAmount),
    totalAmount: toNullableNumber(obj.totalAmount),
    aiConfidenceNotes,
  };
}

export interface ExtractInvoiceOptions {
  apiKey: string;
  model?: string;
  signal?: AbortSignal;
}

/**
 * AI Extraction Layer: sends an uploaded PDF/PNG/JPG to Gemini 2.5 Flash
 * with Structured Outputs and returns normalized InvoiceData.
 */
export async function extractInvoiceFromFile(
  file: File,
  options: ExtractInvoiceOptions
): Promise<InvoiceData> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      'No Gemini API key configured. Click "API Key" in the header to add one, or use "Load Sample" for Demo Mode.'
    );
  }

  const mimeType = normalizeMimeType(file);
  if (!SUPPORTED_MIME_TYPES.has(mimeType)) {
    throw new Error(
      `Unsupported file format (${file.type || file.name}). Please upload a PDF, PNG, JPG, or WEBP invoice.`
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('File is larger than 15 MB. Please upload a smaller PDF or image scan.');
  }

  const base64Data = await fileToBase64(file);
  const model = options.model ?? DEFAULT_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: options.signal,
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: EXTRACTION_PROMPT },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: INVOICE_RESPONSE_SCHEMA,
        },
      }),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Extraction cancelled.');
    }
    throw new Error('Network error contacting Gemini API. Check your connection and try again.');
  }

  if (!response.ok) {
    let detail = '';
    try {
      const errorBody = await response.json();
      detail = errorBody?.error?.message ?? '';
    } catch {
      // Ignore parse failure
    }
    if (response.status === 400 && detail.toLowerCase().includes('api key')) {
      throw new Error('The Gemini API key appears invalid. Double-check it in Settings / API Key.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('Gemini API rejected the key (unauthorized/forbidden). Verify key permissions.');
    }
    if (response.status === 429) {
      throw new Error('Gemini API rate limit exceeded. Wait a moment and retry, or try a Sample Invoice.');
    }
    throw new Error(detail || `Gemini extraction failed (HTTP ${response.status}).`);
  }

  const payload = await response.json();
  const textPart: string | undefined = payload?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part?.text)
    .find((text: string | undefined) => typeof text === 'string' && text.trim().length > 0);

  if (!textPart) {
    const finishReason = payload?.candidates?.[0]?.finishReason;
    throw new Error(
      finishReason
        ? `Gemini returned no extracted text (reason: ${finishReason}).`
        : 'Gemini returned an empty response. Try a clearer scan or a different sample.'
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textPart);
  } catch {
    throw new Error('Gemini returned malformed JSON that could not be parsed.');
  }

  return sanitizeExtractedInvoice(parsed);
}
