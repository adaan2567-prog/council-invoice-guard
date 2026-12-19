import { HistoricalInvoice, InvoiceData, KeyStorageMode } from '../types/invoice';
import { SEEDED_HISTORY } from '../data/sampleInvoices';

const HISTORY_STORAGE_KEY = 'council-invoice-guard:history:v1';
const API_KEY_SESSION_KEY = 'council-invoice-guard:gemini-key:session';
const API_KEY_LOCAL_KEY = 'council-invoice-guard:gemini-key:local';

export function loadHistory(): HistoricalInvoice[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(SEEDED_HISTORY));
      return SEEDED_HISTORY;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return SEEDED_HISTORY;
    }
    return parsed as HistoricalInvoice[];
  } catch {
    return SEEDED_HISTORY;
  }
}

export function saveHistory(items: HistoricalInvoice[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully in demo environments.
  }
}

export function addToHistory(
  current: HistoricalInvoice[],
  invoice: InvoiceData,
  sourceLabel: string,
  approvedBy = 'AP Reviewer (Current Session)'
): { nextHistory: HistoricalInvoice[]; added: HistoricalInvoice } {
  const newEntry: HistoricalInvoice = {
    ...invoice,
    lineItems: invoice.lineItems.map((item) => ({ ...item })),
    aiConfidenceNotes: [...invoice.aiConfidenceNotes],
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    approvedAt: new Date().toISOString(),
    approvedBy,
    sourceLabel,
  };
  const nextHistory = [newEntry, ...current];
  saveHistory(nextHistory);
  return { nextHistory, added: newEntry };
}

export function removeFromHistory(
  current: HistoricalInvoice[],
  id: string
): HistoricalInvoice[] {
  const nextHistory = current.filter((item) => item.id !== id);
  saveHistory(nextHistory);
  return nextHistory;
}

export function resetHistoryToSeeded(): HistoricalInvoice[] {
  saveHistory(SEEDED_HISTORY);
  return [...SEEDED_HISTORY];
}

// -----------------------------------------------------------------------------
// API Key Management (supports env var + sessionStorage + localStorage)
// -----------------------------------------------------------------------------

export interface StoredApiKeyInfo {
  key: string;
  source: 'env' | 'session' | 'local' | 'none';
}

export function getEnvApiKey(): string {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof envKey === 'string' ? envKey.trim() : '';
}

export function loadUserApiKey(): { key: string; mode: KeyStorageMode | null } {
  try {
    const sessionKey = sessionStorage.getItem(API_KEY_SESSION_KEY)?.trim();
    if (sessionKey) return { key: sessionKey, mode: 'session' };

    const localKey = localStorage.getItem(API_KEY_LOCAL_KEY)?.trim();
    if (localKey) return { key: localKey, mode: 'local' };
  } catch {
    // Ignore restricted storage environments.
  }
  return { key: '', mode: null };
}

export function getEffectiveApiKey(): StoredApiKeyInfo {
  const userKey = loadUserApiKey();
  if (userKey.key && userKey.mode) {
    return { key: userKey.key, source: userKey.mode };
  }
  const envKey = getEnvApiKey();
  if (envKey) {
    return { key: envKey, source: 'env' };
  }
  return { key: '', source: 'none' };
}

export function saveUserApiKey(key: string, mode: KeyStorageMode): void {
  const trimmed = key.trim();
  try {
    sessionStorage.removeItem(API_KEY_SESSION_KEY);
    localStorage.removeItem(API_KEY_LOCAL_KEY);
    if (!trimmed) return;
    if (mode === 'session') {
      sessionStorage.setItem(API_KEY_SESSION_KEY, trimmed);
    } else {
      localStorage.setItem(API_KEY_LOCAL_KEY, trimmed);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function clearUserApiKey(): void {
  try {
    sessionStorage.removeItem(API_KEY_SESSION_KEY);
    localStorage.removeItem(API_KEY_LOCAL_KEY);
  } catch {
    // Ignore storage errors.
  }
}
