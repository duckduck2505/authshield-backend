import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  MoreHorizontal,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ScreenCode } from '../../services/api';
import { StatusPill } from './StatusPill';

interface AkademiHeroDashboardProps {
  onNavigateScreen: (code: ScreenCode) => void;
  onNotify: (title: string, detail: string) => void;
}

/**
 * Bảng Điều Khiển Tổng Quan Toàn Trường (Edu-Clean Light System)
 * - Nền trắng tinh khiết + xanh dương nhạt dịu mắt, font Be Vietnam Pro + JetBrains Mono
 * - Không sử dụng khung màu lòe loẹt; dữ liệu 100% chuẩn học đường Việt Nam
 */
export const AkademiHeroDashboard: React.FC<AkademiHeroDashboardProps> = ({
  onNavigateScreen,
  onNotify,
}) => {
  const [overviewPeriod, setOverviewPeriod] = useState<'Tuần' | 'Tháng' | 'Kỳ' | 'Năm'>('Tuần');
  const [selectedDay, setSelectedDay] = useState<number>(15);
  const [teacherPage, setTeacherPage] = useState<number>(1);

  const teachers = [
    { name: 'TS. Nguyễn Văn Minh', subject: 'Toán · 12A1, 10A1', role: 'Phó HT kiêm GV', status: 'Đạt chuẩn', code: 'SCR-TCH-02' as ScreenCode },
    { name: 'ThS. Lê Thị Lan', subject: 'Ngữ văn · 12A2', role: 'GV Chủ nhiệm', status: 'Đạt chuẩn', code: 'SCR-TCH-01' as ScreenCode },
    { name: 'ThS. Phạm Thu Hương', subject: 'Tiếng Anh · 12A1', role: 'GV Thỉnh giảng', status: 'Đang dạy', code: 'SCR-TCH-04' as ScreenCode },
    { name: 'ThS. Hoàng Văn Sơn', subject: 'Vật lý · 11A1', role: 'GV Chủ nhiệm', status: 'Đạt chuẩn', code: 'SCR-TCH-05' as ScreenCode },
    { name: 'CN. Vũ Minh Tuấn', subject: 'Tin học · 10A1, 10A2', role: 'GV Bộ môn', status: 'Chờ khóa S3', code: 'SCR-BRD-02' as ScreenCode },
    { name: 'ThS. Đặng Thu Hà', subject: 'Hóa học · 12A1', role: 'GV Bộ môn', status: 'Đạt chuẩn', code: 'SCR-TCH-03' as ScreenCode },
  ];

  const unpaidStudents = [
    {
      name: 'Nguyễn Hải An',
      id: 'HS001',
      cls: 'Lớp 12A1',
      fees: '1.500.000 VNĐ',
      rank: 'Giỏi (8.6)',
      status: 'Chưa thanh toán',
    },
    {
      name: 'Trần Minh Châu',
      id: 'HS002',
      cls: 'Lớp 12A1',
      fees: '1.500.000 VNĐ',
      rank: 'Khá (6.7)',
      status: 'Đã hoàn thành',
    },
    {
      name: 'Lê Quốc Bảo',
      id: 'HS003',
      cls: 'Lớp 12A1',
      fees: '750.000 VNĐ',
      rank: 'Giỏi (8.0)',
      status: 'Miễn giảm 50%',
    },
  ];

  const barHeights = [68, 80, 65, 92, 55, 95, 75, 70, 88, 60, 74, 82];
  const months = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];

  const calendarDays = [
    [30, 1, 2, 3, 4, 5, 6],
    [7, 8, 9, 10, 11, 12, 13],
    [14, 15, 16, 17, 18, 19, 20],
    [21, 22, 23, 24, 25, 26, 27],
    [28, 29, 30, 31, 1, 2, 3],
  ];

  return (
    <div className="space-y-6">
      {/* 1. TOP 4 KPI STRIP */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Học sinh toàn trường',
            value: '1.240',
            sub: 'Chuyên cần hôm nay: 98.4%',
            target: 'SCR-BRD-02' as ScreenCode,
            icon: <GraduationCap className="h-5 w-5 text-[#2563EB]" />,
          },
          {
            label: 'Đội ngũ Giáo viên',
            value: '84',
            sub: 'Biên chế & Thỉnh giảng',
            target: 'SCR-TCH-02' as ScreenCode,
            icon: <Users className="h-5 w-5 text-[#0284C7]" />,
          },
          {
            label: 'Yêu cầu Phúc khảo',
            value: '12',
            sub: 'Maker-Checker · 24h Window',
            target: 'SCR-BRD-04' as ScreenCode,
            icon: <ClipboardCheck className="h-5 w-5 text-[#0D9488]" />,
          },
          {
            label: 'Nhật ký Kiểm toán WORM',
            value: '32.450',
            sub: 'Chuỗi băm HMAC hợp lệ 100%',
            target: 'SCR-ADM-06' as ScreenCode,
            icon: <ShieldCheck className="h-5 w-5 text-[#2563EB]" />,
          },
        ].map((item, idx) => (
          <button
            type="button"
            key={idx}
            onClick={() => onNavigateScreen(item.target)}
            className="edu-card flex items-center gap-4 p-4 text-left transition hover:border-[#93C5FD] hover:shadow-card-hover"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#DCE7F5] bg-[#EFF6FF]">
              {item.icon}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">{item.label}</div>
              <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-slate-900">
                {item.value}
              </div>
              <div className="mt-0.5 truncate text-[11px] font-medium text-[#0284C7]">
                {item.sub}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* 2. CHARTS ROW */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Left Chart: Academic Progress */}
        <div className="edu-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Hiệu suất Giảng dạy & Chuyên cần
              </h3>
              <p className="text-xs text-slate-500">So sánh tỷ lệ hoàn thành tiết học theo tuần</p>
            </div>
            <div className="flex items-center gap-5 text-xs">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                  <span className="text-slate-500">Tuần này</span>
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">98.4%</div>
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" />
                  <span className="text-slate-500">Tuần trước</span>
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">96.8%</div>
              </div>
            </div>
          </div>

          <div className="mt-5">
            <svg viewBox="0 0 520 190" className="h-48 w-full overflow-visible">
              <defs>
                <linearGradient id="eduBlueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="eduSkyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {[30, 65, 100, 135, 165].map((y, i) => (
                <g key={i}>
                  <line x1="40" y1={y} x2="505" y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x="5" y={y + 4} fill="#64748B" fontSize="10">
                    {['100%', '95%', '90%', '85%', '80%'][i]}
                  </text>
                </g>
              ))}

              {/* Sky Wave (Last Week) */}
              <path
                d="M 45 55 C 85 55, 105 130, 145 130 C 185 130, 205 70, 245 70 C 285 70, 305 140, 345 140 C 385 140, 405 50, 445 50 C 475 50, 485 110, 505 115 L 505 170 L 45 170 Z"
                fill="url(#eduSkyGrad)"
              />
              <path
                d="M 45 55 C 85 55, 105 130, 145 130 C 185 130, 205 70, 245 70 C 285 70, 305 140, 345 140 C 385 140, 405 50, 445 50 C 475 50, 485 110, 505 115"
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Cobalt Blue Wave (This Week) */}
              <path
                d="M 45 140 C 85 130, 105 65, 145 65 C 185 65, 205 95, 245 95 C 285 95, 305 60, 345 60 C 385 60, 405 120, 445 120 C 475 120, 485 50, 505 50 L 505 170 L 45 170 Z"
                fill="url(#eduBlueGrad)"
              />
              <path
                d="M 45 140 C 85 130, 105 65, 145 65 C 185 65, 205 95, 245 95 C 285 95, 305 60, 345 60 C 385 60, 405 120, 445 120 C 475 120, 485 50, 505 50"
                fill="none"
                stroke="#2563EB"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4', 'Tuần 5', 'Tuần 6'].map((w, i) => (
                <text key={w} x={55 + i * 84} y="186" fill="#64748B" fontSize="10">
                  {w}
                </text>
              ))}
            </svg>
          </div>
        </div>

        {/* Right Chart: Overview */}
        <div className="edu-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Tổng quan Tiến độ Khóa sổ & Thu học phí
              </h3>
              <p className="text-xs text-slate-500">Thống kê 12 tháng năm học 2026–2027</p>
            </div>
            <div className="flex rounded-lg border border-[#DCE7F5] bg-[#F4F8FD] p-0.5 text-xs">
              {(['Tuần', 'Tháng', 'Kỳ', 'Năm'] as const).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setOverviewPeriod(p)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition ${
                    overviewPeriod === p
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <svg viewBox="0 0 520 190" className="h-48 w-full overflow-visible">
              <defs>
                <linearGradient id="eduTealGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[25, 60, 95, 130, 165].map((y, i) => (
                <g key={i}>
                  <line x1="32" y1={y} x2="505" y2={y} stroke="#E2E8F0" strokeWidth="1" />
                  <text x="4" y={y + 4} fill="#64748B" fontSize="10">
                    {['100', '75', '50', '25', '0'][i]}
                  </text>
                </g>
              ))}

              <path
                d="M 52 105 L 90 65 L 128 115 L 166 55 L 204 100 L 242 85 L 280 120 L 318 110 L 356 60 L 394 125 L 432 85 L 470 110 L 470 165 L 52 165 Z"
                fill="url(#eduTealGrad)"
              />
              <path
                d="M 52 105 L 90 65 L 128 115 L 166 55 L 204 100 L 242 85 L 280 120 L 318 110 L 356 60 L 394 125 L 432 85 L 470 110"
                fill="none"
                stroke="#0D9488"
                strokeWidth="2"
              />

              {barHeights.map((h, i) => {
                const x = 49 + i * 38;
                const barH = (h / 100) * 140;
                const y = 165 - barH;
                return (
                  <g key={i}>
                    <rect x={x} y={y} width="7" height={barH} rx="3.5" fill="#2563EB" />
                    <text x={x - 3} y="184" fill="#64748B" fontSize="10">
                      {months[i]}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-5 text-[11px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                <span>Sổ điểm đã khóa S3 (%)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0D9488]" />
                <span>Tỷ lệ hoàn thành học phí (%)</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. CALENDAR + TEACHER DETAILS */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="edu-card p-5 sm:p-6 xl:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Lịch Học vụ & Khóa sổ</h3>
            <Calendar className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="mt-4 flex items-center justify-between text-xs font-semibold text-slate-700">
            <button
              type="button"
              onClick={() => onNotify('Lịch học vụ', 'Đã chuyển sang tháng trước.')}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span>Tháng 12 · 2026</span>
            <button
              type="button"
              onClick={() => onNotify('Lịch học vụ', 'Đã chuyển sang tháng kế tiếp.')}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs">
            {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((d) => (
              <div key={d} className="py-1 text-[11px] font-semibold text-slate-400">
                {d}
              </div>
            ))}
            {calendarDays.flat().map((day, idx) => {
              const isHighlighted = day === selectedDay && idx < 25;
              const isMutedMonth = (idx === 0 && day === 30) || idx >= 31;
              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => setSelectedDay(day)}
                  className={`mx-auto flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-medium transition ${
                    isHighlighted
                      ? 'bg-[#2563EB] font-semibold text-white shadow-sm'
                      : isMutedMonth
                        ? 'text-slate-300'
                        : 'text-slate-700 hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Teacher Table */}
        <div className="edu-card p-5 sm:p-6 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Đội ngũ Giảng dạy & Phạm vi Phân công
              </h3>
              <p className="text-xs text-slate-500">Nhấp vào dòng để chuyển tới màn hình nghiệp vụ tương ứng</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateScreen('SCR-BRD-02')}
              className="text-xs font-semibold text-[#2563EB] hover:underline"
            >
              Xem hồ sơ nhân sự →
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2.5 font-semibold">Họ và tên</th>
                  <th className="pb-2.5 font-semibold">Môn & Lớp phân công</th>
                  <th className="pb-2.5 font-semibold">Chức danh</th>
                  <th className="pb-2.5 text-right font-semibold">Tiến độ nhập điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t, i) => (
                  <tr
                    key={i}
                    onClick={() => onNavigateScreen(t.code)}
                    className="cursor-pointer transition hover:bg-[#F8FBFF]"
                  >
                    <td className="py-3 font-semibold text-slate-900">{t.name}</td>
                    <td className="py-3 text-slate-600">{t.subject}</td>
                    <td className="py-3 text-slate-500">{t.role}</td>
                    <td className="py-3 text-right">
                      <StatusPill
                        tone={t.status === 'Đạt chuẩn' ? 'success' : t.status === 'Chờ khóa S3' ? 'warning' : 'primary'}
                        dot
                      >
                        {t.status}
                      </StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>Hiển thị 6 trong số 84 giáo viên</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3].map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setTeacherPage(p)}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono font-semibold transition ${
                    teacherPage === p
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. TUITION & FEE TABLE */}
      <div className="edu-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-sm font-semibold text-slate-900">
              Theo dõi Học phí & Kết quả Học tập Học kỳ I
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateScreen('SCR-BRD-06')}
            className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-1.5 text-xs font-semibold text-[#1D4ED8] transition hover:bg-[#DBEAFE]"
          >
            Báo cáo Tài chính Học đường
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F4F8FD] text-slate-600 border-y border-[#DCE7F5]">
                <th className="px-4 py-3 font-semibold">Học sinh</th>
                <th className="px-4 py-3 font-semibold">Mã HS</th>
                <th className="px-4 py-3 font-semibold">Lớp</th>
                <th className="px-4 py-3 font-semibold">Mức học phí</th>
                <th className="px-4 py-3 font-semibold">Xếp loại</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unpaidStudents.map((stu, idx) => (
                <tr key={idx} className="hover:bg-[#F8FBFF]">
                  <td className="px-4 py-3 font-semibold text-slate-900">{stu.name}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{stu.id}</td>
                  <td className="px-4 py-3 text-slate-600">{stu.cls}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-900">{stu.fees}</td>
                  <td className="px-4 py-3 text-slate-600">{stu.rank}</td>
                  <td className="px-4 py-3">
                    <StatusPill
                      tone={
                        stu.status === 'Đã hoàn thành'
                          ? 'success'
                          : stu.status === 'Miễn giảm 50%'
                            ? 'primary'
                            : 'warning'
                      }
                      dot
                    >
                      {stu.status}
                    </StatusPill>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onNotify(
                            'Kết xuất Biên lai điện tử',
                            `Đã tạo bản in PDF phiếu thu cho học sinh ${stu.name}.`
                          )
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                        title="In biên lai"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateScreen('SCR-BRD-06')}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                        title="Chi tiết"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
