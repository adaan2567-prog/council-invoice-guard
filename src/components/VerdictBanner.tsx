import {
  AlertTriangle,
  CalendarClock,
  Calculator,
  CheckCircle2,
  CopyX,
  FileWarning,
  ScanSearch,
  ShieldAlert,
} from 'lucide-react';
import { FlagCategory, ValidationResult, VerdictLevel } from '../types/invoice';

interface VerdictBannerProps {
  validation: ValidationResult;
}

const VERDICT_STYLES: Record<
  VerdictLevel,
  {
    container: string;
    iconBg: string;
    title: string;
    summary: string;
    badge: string;
    divider: string;
  }
> = {
  GREEN: {
    container: 'border-emerald-300 bg-emerald-50/90',
    iconBg: 'bg-emerald-600 text-white',
    title: 'text-emerald-950',
    summary: 'text-emerald-800',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    divider: 'border-emerald-200',
  },
  AMBER: {
    container: 'border-amber-300 bg-amber-50/90',
    iconBg: 'bg-amber-500 text-white',
    title: 'text-amber-950',
    summary: 'text-amber-900',
    badge: 'bg-amber-100 text-amber-900 border-amber-200',
    divider: 'border-amber-200',
  },
  RED: {
    container: 'border-rose-300 bg-rose-50/90',
    iconBg: 'bg-rose-600 text-white',
    title: 'text-rose-950',
    summary: 'text-rose-800',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    divider: 'border-rose-200',
  },
};

const CATEGORY_META: Record<FlagCategory, { label: string; Icon: typeof AlertTriangle }> = {
  duplicate: { label: 'Duplicate', Icon: CopyX },
  'fuzzy-duplicate': { label: 'Possible Duplicate', Icon: CopyX },
  math: { label: 'Math Check', Icon: Calculator },
  date: { label: 'Date Check', Icon: CalendarClock },
  required: { label: 'Required Field', Icon: FileWarning },
  'ai-confidence': { label: 'OCR / Confidence', Icon: ScanSearch },
};

export function VerdictBanner({ validation }: VerdictBannerProps) {
  const styles = VERDICT_STYLES[validation.verdict];
  const errorCount = validation.flags.filter((f) => f.severity === 'error').length;
  const warningCount = validation.flags.filter((f) => f.severity === 'warning').length;

  const VerdictIcon =
    validation.verdict === 'GREEN'
      ? CheckCircle2
      : validation.verdict === 'AMBER'
        ? AlertTriangle
        : ShieldAlert;

  return (
    <section
      className={`rounded-xl border p-4 shadow-sm transition-colors sm:p-5 ${styles.container}`}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${styles.iconBg}`}>
            <VerdictIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`text-base font-bold tracking-tight sm:text-lg ${styles.title}`}>
                {validation.label}
              </h2>
              <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${styles.badge}`}>
                {validation.verdict}
              </span>
            </div>
            <p className={`mt-0.5 text-sm ${styles.summary}`}>{validation.summary}</p>
          </div>
        </div>

        {(errorCount > 0 || warningCount > 0) && (
          <div className="flex items-center gap-2 text-xs font-semibold">
            {errorCount > 0 && (
              <span className="rounded-full bg-rose-600 px-2.5 py-1 text-white tabular-nums">
                {errorCount} {errorCount === 1 ? 'error' : 'errors'}
              </span>
            )}
            {warningCount > 0 && (
              <span className="rounded-full bg-amber-500 px-2.5 py-1 text-white tabular-nums">
                {warningCount} {warningCount === 1 ? 'warning' : 'warnings'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Individual plain-English flag list */}
      {validation.flags.length > 0 && (
        <ul className={`mt-4 space-y-2 border-t pt-3.5 ${styles.divider}`}>
          {validation.flags.map((flag) => {
            const meta = CATEGORY_META[flag.category];
            const CategoryIcon = meta.Icon;
            const isError = flag.severity === 'error';

            return (
              <li
                key={flag.id}
                className={`flex items-start gap-2.5 rounded-lg border bg-white/90 px-3 py-2.5 text-sm shadow-sm ${
                  isError ? 'border-rose-200' : 'border-amber-200'
                }`}
              >
                <CategoryIcon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isError ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{flag.title}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        isError
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{flag.message}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
