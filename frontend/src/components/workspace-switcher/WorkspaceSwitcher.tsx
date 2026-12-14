import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  PRESET_ACCOUNTS,
  ScreenCode,
  UserSession,
  WorkspaceScope,
} from '../../services/api';

interface WorkspaceSwitcherProps {
  session: UserSession;
  academicContext: string;
  activeScreen: ScreenCode;
  onChangeAcademicContext: (ctx: string) => void;
  onSwitchWorkspace: (target: WorkspaceScope) => void;
  onSelectPresetAccount: (username: string) => void;
  onOpenStepUpModal: (targetAcr: 'S2' | 'S3', contextLabel: string) => void;
  onOpenAuthZoneScreen: (code: ScreenCode) => void;
}

/**
 * Edu-Clean Light Top Header & Workspace Switcher (UC-04)
 * Clean white/ice-blue surface, restrained 1px hairline borders, zero dark/gaudy clutter.
 */
export const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = ({
  session,
  academicContext,
  activeScreen,
  onChangeAcademicContext,
  onSwitchWorkspace,
  onSelectPresetAccount,
  onOpenStepUpModal,
  onOpenAuthZoneScreen,
}) => {
  const isDualRoleUser = session.roles.length >= 2;

  return (
    <header className="sticky top-0 z-30 border-b border-[#DCE7F5] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1640px] flex-col gap-2.5 px-4 py-2.5 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
        {/* Left Group: Brand + Academic Context Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 pr-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] font-mono text-xs font-bold text-white shadow-sm">
              AS
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-slate-900">
                  AuthShield-LMS
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#DCE7F5] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[10px] font-medium text-[#1D4ED8]">
                  <ShieldCheck className="h-3 w-3" />
                  TCVN 11930 L3
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                <span>{activeScreen}</span>
                <span>/</span>
                <span className="font-semibold text-slate-700">{session.active_scope}</span>
              </div>
            </div>
          </div>

          <div className="hidden h-5 w-px bg-slate-200 sm:block" />

          {/* Global Academic Context Selector */}
          <div className="flex items-center gap-2 rounded-lg border border-[#DCE7F5] bg-[#F8FBFF] px-2.5 py-1.5 text-xs">
            <span className="font-medium text-slate-500">Kỳ học</span>
            <select
              aria-label="Bộ chọn Năm học & Học kỳ Toàn cục"
              value={academicContext}
              onChange={(e) => onChangeAcademicContext(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none"
            >
              <option value="2026-2027-HK1">2026–2027 · Học kỳ I (Mở sổ)</option>
              <option value="2026-2027-HK2">2026–2027 · Học kỳ II (Sắp tới)</option>
              <option value="2025-2026-ALL">2025–2026 · Cả năm (Đã khóa)</option>
            </select>
          </div>
        </div>

        {/* Right Group: Workspace Switcher, ACR Badge & Persona Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {isDualRoleUser ? (
            <div className="flex items-center rounded-lg border border-[#DCE7F5] bg-[#F4F8FD] p-0.5 text-xs">
              <span className="px-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Kiêm nhiệm
              </span>
              <button
                type="button"
                onClick={() => onSwitchWorkspace('BOARD')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  session.active_scope === 'BOARD'
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Góc Quản lý (BOARD)
              </button>
              <button
                type="button"
                onClick={() => onSwitchWorkspace('TEACHER')}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  session.active_scope === 'TEACHER'
                    ? 'bg-[#0D9488] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Góc Giảng dạy (TEACHER)
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
              Role: <span className="font-semibold text-slate-900">{session.roles[0]}</span>
            </div>
          )}

          {/* ACR Security Badge */}
          <div
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              session.current_acr === 'S3'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : session.current_acr === 'S2'
                  ? 'border-sky-200 bg-sky-50 text-sky-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <span className="font-mono text-[11px] font-semibold">
              {session.current_acr === 'S3'
                ? 'ACR:S3 · HSM Active'
                : session.current_acr === 'S2'
                  ? 'ACR:S2 · MFA'
                  : 'ACR:S1 · Basic'}
            </span>
            {session.current_acr === 'S1' && (
              <button
                type="button"
                onClick={() => onOpenStepUpModal('S2', 'STEP_UP_MFA_S2')}
                className="rounded border border-sky-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-100"
              >
                +S2
              </button>
            )}
            {session.current_acr !== 'S3' && (
              <button
                type="button"
                onClick={() => onOpenStepUpModal('S3', 'STEP_UP_HSM_S3')}
                className="rounded border border-[#BFDBFE] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#2563EB] hover:bg-[#EFF6FF]"
              >
                Step-Up S3
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-[#DCE7F5] bg-[#F8FBFF] px-2.5 py-1.5">
            <span className="text-[11px] text-slate-500">Phiên:</span>
            <select
              aria-label="Chọn tài khoản mô phỏng"
              value={session.username}
              onChange={(e) => onSelectPresetAccount(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
            >
              {Object.values(PRESET_ACCOUNTS).map((acc) => (
                <option key={acc.username} value={acc.username}>
                  {acc.full_name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onOpenAuthZoneScreen('SCR-AUTH-01')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cổng SSO
          </button>
        </div>
      </div>
    </header>
  );
};
