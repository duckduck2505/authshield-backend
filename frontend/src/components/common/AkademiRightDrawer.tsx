import React from 'react';
import { Bell, ChevronRight, FileText, Plus, ShieldCheck } from 'lucide-react';
import { ScreenCode } from '../../services/api';

interface ActivityItem {
  name: string;
  time: string;
  msg: string;
}

interface RightDrawerStudent {
  name: string;
  cls: string;
  initials: string;
}

interface AkademiRightDrawerProps {
  students: RightDrawerStudent[];
  messages: ActivityItem[];
  onNavigateScreen: (code: ScreenCode) => void;
}

/**
 * Clean EdTech Light Right Activity Drawer (White surface, subtle ice-blue dividers, zero gaudy colors).
 */
export const AkademiRightDrawer: React.FC<AkademiRightDrawerProps> = ({
  students,
  messages,
  onNavigateScreen,
}) => {
  return (
    <aside className="w-full shrink-0 border-t border-[#DCE7F5] bg-white p-5 xl:w-80 xl:border-l xl:border-t-0 space-y-6">
      {/* Recent Students */}
      <section>
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Học sinh gần đây</h3>
            <p className="text-xs text-slate-500">Danh sách theo dõi học vụ</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateScreen('SCR-ADM-04')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE7F5] bg-[#EFF6FF] text-[#2563EB] transition hover:bg-[#DBEAFE]"
            title="Nhập dữ liệu học sinh (SCR-ADM-04)"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {students.map((st, i) => (
            <div key={i} className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DCE7F5] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]">
                  {st.initials}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-800">{st.name}</div>
                  <div className="text-[11px] text-slate-500">{st.cls}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateScreen('SCR-TCH-06')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 transition hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                title="Mở Sổ liên lạc"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onNavigateScreen('SCR-BRD-02')}
          className="mt-4 w-full rounded-lg border border-[#DCE7F5] bg-[#F4F8FD] py-2 text-xs font-semibold text-[#2563EB] transition hover:bg-[#EFF6FF]"
        >
          Xem tất cả hồ sơ
        </button>
      </section>

      <div className="border-t border-slate-100" />

      {/* Security & Academic Notifications */}
      <section>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Thông báo & Kiểm toán</h3>
          <Bell className="h-4 w-4 text-slate-400" />
        </div>

        <div className="mt-3 space-y-3">
          {messages.map((m, i) => (
            <button
              type="button"
              key={i}
              onClick={() => onNavigateScreen('SCR-ADM-06')}
              className="flex w-full items-start gap-2.5 rounded-xl border border-transparent p-2 text-left transition hover:border-[#DCE7F5] hover:bg-[#F8FBFF]"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#0284C7]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-slate-800">{m.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">{m.time}</span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{m.msg}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* Compact Compliance Info Card */}
      <section className="rounded-xl border border-[#DCE7F5] bg-[#F4F8FD] p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <ShieldCheck className="h-4 w-4 text-[#0284C7]" />
          <span>An toàn thông tin Cấp độ 3</span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
          Mọi thao tác sửa điểm, ký số S3 và chuyển ngữ cảnh kiêm nhiệm được lưu vết HMAC-SHA256 bất biến.
        </p>
      </section>
    </aside>
  );
};
