import React from 'react';

export type PillTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

interface StatusPillProps {
  tone?: PillTone;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<PillTone, string> = {
  neutral: 'border-slate-200 bg-slate-50 text-slate-700',
  primary: 'border-sky-200 bg-sky-50 text-sky-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  danger: 'border-rose-200 bg-rose-50 text-rose-700',
};

const DOT_CLASSES: Record<PillTone, string> = {
  neutral: 'bg-slate-400',
  primary: 'bg-sky-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
};

/**
 * Restrained enterprise status indicator with 1px hairline border and subtle tint.
 * Avoids gaudy solid saturated pills across frames.
 */
export const StatusPill: React.FC<StatusPillProps> = ({
  tone = 'neutral',
  dot = false,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`} />}
      {children}
    </span>
  );
};
