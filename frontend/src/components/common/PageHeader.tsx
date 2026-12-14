import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { ScreenDefinition } from '../../services/api';

interface PageHeaderProps {
  screen: ScreenDefinition;
  zoneLabel: string;
}

/**
 * Clean, job-focused Screen Header replacing multi-colored pill clusters & emoji banners.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({ screen, zoneLabel }) => {
  return (
    <div className="edu-card px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-[#2563EB]">{zoneLabel}</span>
            <span>/</span>
            <span className="font-mono font-semibold text-slate-700">{screen.code}</span>
            <span className="hidden sm:inline text-slate-300">·</span>
            <span className="hidden sm:inline font-mono text-[11px] text-slate-500">
              {screen.useCases}
            </span>
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">
            {screen.title}
          </h2>
        </div>

        <div className="inline-flex items-center gap-2 rounded-lg border border-[#DCE7F5] bg-[#F4F8FD] px-3 py-1.5 text-xs text-slate-700">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#0284C7]" />
          <span>{screen.securityNote}</span>
        </div>
      </div>
    </div>
  );
};
