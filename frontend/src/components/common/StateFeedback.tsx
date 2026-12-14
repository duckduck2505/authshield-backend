import React from 'react';
import { AlertCircle, CheckCircle2, Inbox, RotateCcw, ShieldAlert, X } from 'lucide-react';

interface AlertFeedbackBannerProps {
  type: 'success' | 'error';
  title: string;
  detail: string;
  traceId?: string;
  errorCode?: string;
  onDismiss: () => void;
  onRetry?: () => void;
}

/**
 * UI-002 Alert Banner (Success / Error / 403 Forbidden / 423 Locked)
 * Displays clear message, optional traceId & errorCode, and dismiss/retry actions.
 */
export const AlertFeedbackBanner: React.FC<AlertFeedbackBannerProps> = ({
  type,
  title,
  detail,
  traceId,
  errorCode,
  onDismiss,
  onRetry,
}) => {
  const isError = type === 'error';
  return (
    <div
      role="alert"
      className={`mb-5 flex items-start justify-between gap-4 rounded-xl border bg-white px-4 py-3.5 shadow-sm ${
        isError ? 'border-rose-200 border-l-4 border-l-rose-500' : 'border-emerald-200 border-l-4 border-l-emerald-500'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            isError ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
          }`}
        >
          {isError ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
        </div>
        <div className="space-y-1 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`font-semibold ${isError ? 'text-rose-800' : 'text-emerald-800'}`}>
              {title}
            </span>
            {errorCode && (
              <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-medium text-rose-700">
                {errorCode}
              </span>
            )}
            {traceId && (
              <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                traceId: {traceId}
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-slate-600">{detail}</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {isError && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Thử lại
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Đóng thông báo"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FBFF] px-6 py-10 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DCE7F5] bg-white text-sky-600 shadow-sm">
      <Inbox className="h-5 w-5" />
    </div>
    <h4 className="mt-3 text-sm font-semibold text-slate-900">{title}</h4>
    <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#1D4ED8]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="edu-card p-5 space-y-3" aria-busy="true" aria-label="Đang tải dữ liệu">
    <div className="h-4 w-48 animate-pulse rounded bg-slate-200/80" />
    <div className="space-y-2.5 pt-2">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="grid grid-cols-12 gap-3">
          <div className="col-span-2 h-8 animate-pulse rounded-lg bg-slate-100" />
          <div className="col-span-4 h-8 animate-pulse rounded-lg bg-slate-100" />
          <div className="col-span-3 h-8 animate-pulse rounded-lg bg-slate-100" />
          <div className="col-span-3 h-8 animate-pulse rounded-lg bg-slate-100" />
        </div>
      ))}
    </div>
  </div>
);

export const InlineValidationHint: React.FC<{ message: string }> = ({ message }) => (
  <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-rose-600">
    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
    <span>{message}</span>
  </p>
);
