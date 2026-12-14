import React, { useState } from 'react';
import { ScreenCode, UserSession } from '../../services/api';

interface StudentWorkspaceProps {
  activeScreen: ScreenCode;
  session: UserSession;
  attemptsUsed: number;
  maxAttempts: number;
  tuitionPaid: boolean;
  onSubmitAssignment: () => void;
  onPayTuitionVnpay: () => void;
  onTestStudentIdorViolation: () => void;
  onRequireStepUpS2: (actionContext: string, onVerified: () => void) => void;
  onNotify: (title: string, detail: string) => void;
}

/**
 * PHÂN KHU 4: KHÔNG GIAN HỌC SINH (STUDENT WORKSPACE — active_scope = 'STUDENT' — 6 TRANG: SCR-STU-01..06)
 * Cưỡng chế Anti-IDOR Guard Tuyệt đối: Không có ô chọn student_id; toàn bộ API tự động lấy student_id = token.sub.
 * - SCR-STU-01: Dashboard Học tập Cá nhân, Hồ sơ Lý lịch, Thời khóa biểu & Lịch thi
 * - SCR-STU-02: Tra cứu Bảng điểm Các môn, Tổng kết Học kỳ & Đánh giá Hạnh kiểm
 * - SCR-STU-03: Tra cứu Lịch sử Điểm danh Từng tiết & Gửi Đơn xin nghỉ học Điện tử
 * - SCR-STU-04: Kho Học liệu Số & Nộp Bài tập Về nhà (Kiểm soát Lượt nộp & Phạt nộp muộn — Hình 9)
 * - SCR-STU-05: Làm Bài kiểm tra Trực tuyến & Hỏi đáp Trao đổi với Giáo viên
 * - SCR-STU-06: Theo dõi Công nợ Học phí, Thanh toán VNPAY/MoMo (Step-Up S2) & Tải Biên lai Điện tử
 */
export const StudentWorkspace: React.FC<StudentWorkspaceProps> = ({
  activeScreen,
  session,
  attemptsUsed,
  maxAttempts,
  tuitionPaid,
  onSubmitAssignment,
  onPayTuitionVnpay,
  onTestStudentIdorViolation,
  onRequireStepUpS2,
  onNotify,
}) => {
  // SCR-STU-01 filters
  const [scheduleMode, setScheduleMode] = useState<'WEEKLY_TKB' | 'EXAM_SCHEDULE'>('WEEKLY_TKB');

  // SCR-STU-02 filters
  const [stu02SemFilter, setStu02SemFilter] = useState('HK1');
  const [stu02GroupFilter, setStu02GroupFilter] = useState('ALL');

  // SCR-STU-03 filters & form
  const [attStatusFilter, setAttStatusFilter] = useState('ALL');
  const [leaveReason, setLeaveReason] = useState('Tham dự kỳ thi Olympic Toán học cấp Thành phố');

  // SCR-STU-04 filters
  const [hwSubjectFilter, setHwSubjectFilter] = useState('ALL');
  const [hwStatusFilter, setHwStatusFilter] = useState('ALL');

  // SCR-STU-05 state
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [questionText, setQuestionText] = useState('');

  // SCR-STU-06 filters
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');

  return (
    <div className="space-y-6">
      {/* Student Anti-IDOR Guard Banner */}
      <div className="akademi-card px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800">
              PHÂN KHU 4 · STUDENT WORKSPACE ({activeScreen})
            </span>
            <span className="text-[#334155]">
              <b>Gateway Anti-IDOR Guard</b>: Không có ô chọn `student_id`; cưỡng chế <code className="font-mono text-[#2563EB]">student_id == token.sub (HS001 - Nguyễn Hải An)</code>.
            </span>
          </div>
          <button
            onClick={onTestStudentIdorViolation}
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1 font-bold text-[#B91C1C] hover:bg-rose-100"
          >
            🕵️ Thử Sửa URL Xem Điểm HS002 (Test Chặn 403 Anti-IDOR)
          </button>
        </div>
      </div>

      {/* 23. SCR-STU-01: Dashboard Học Tập Cá Nhân, Hồ Sơ Lý Lịch, Thời Khóa Biểu & Lịch Thi */}
      {activeScreen === 'SCR-STU-01' && (
        <div className="space-y-5 text-xs">
          <div className="akademi-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DCE7F5] bg-[#EFF6FF] text-lg font-bold text-[#2563EB]">
                HA
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Nguyễn Hải An · Mã HS: HS001 · Lớp 12A1
                </h2>
                <p className="text-[#64748B]">
                  Mã định danh Bộ GD&ĐT (`moet_student_id`): <b className="text-[#2563EB]">MOET-HS-2026-001</b> · GV Chủ nhiệm: <b>TS. Nguyễn Văn Minh</b>
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setScheduleMode('WEEKLY_TKB')}
                className={`rounded-xl px-3 py-1.5 font-bold ${
                  scheduleMode === 'WEEKLY_TKB' ? 'bg-[#2563EB] text-white' : 'bg-[#F4F8FD] text-slate-600 hover:text-slate-900'
                }`}
              >
                Thời khóa biểu tuần
              </button>
              <button
                onClick={() => setScheduleMode('EXAM_SCHEDULE')}
                className={`rounded-xl px-3 py-1.5 font-bold ${
                  scheduleMode === 'EXAM_SCHEDULE' ? 'bg-[#2563EB] text-white' : 'bg-[#F4F8FD] text-slate-600 hover:text-slate-900'
                }`}
              >
                Lịch thi học kỳ
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">Điểm TB Học kỳ tạm tính</div>
              <div className="mt-1 text-2xl font-black text-[#047857]">8.6 (GIỎI)</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">Tỷ lệ Chuyên cần</div>
              <div className="mt-1 text-2xl font-black text-[#2563EB]">97.8% (44/45 tiết)</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">Bài tập sắp đến hạn</div>
              <div className="mt-1 text-2xl font-black text-[#B45309]">1 Bài tập (#45)</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">Trạng thái Học phí HK1</div>
              <div className="mt-1 text-xl font-black text-[#DC2626]">
                {tuitionPaid ? 'ĐÃ HOÀN TẤT' : 'Còn nợ 1,500,000đ'}
              </div>
            </div>
          </div>

          <div className="akademi-card p-5">
            <h3 className="text-sm font-bold uppercase text-[#2563EB]">
              {scheduleMode === 'WEEKLY_TKB'
                ? 'Bảng Thời Khóa Biểu Hàng Tuần Lớp 12A1 (UC-STU-02)'
                : 'Lịch Thi Học Kỳ I Năm Học 2026 - 2027'}
            </h3>
            <div className="mt-3 akademi-inset p-4 font-mono text-[#334155]">
              {scheduleMode === 'WEEKLY_TKB'
                ? 'Thứ 2: Tiết 1-2 Toán học (P.301) · Tiết 3-4 Ngữ văn | Thứ 3: Tiết 1-2 Tiếng Anh · Tiết 3-4 Vật lý'
                : '15/12/2026 07:30: Thi HK1 Toán học (Phòng thi P.301 - Số báo danh 01) | 16/12/2026 07:30: Ngữ văn'}
            </div>
          </div>
        </div>
      )}

      {/* 24. SCR-STU-02: Tra Cứu Bảng Điểm Các Môn, Tổng Kết Học Kỳ & Đánh Giá Hạnh Kiểm */}
      {activeScreen === 'SCR-STU-02' && (
        <div className="akademi-card p-5 text-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase text-[#2563EB]">
              SCR-STU-02 · Bảng Điểm Cá Nhân Toàn Diện & Hạnh Kiểm (UC-STU-03, UC-STU-05)
            </h3>
            <div className="flex gap-2">
              <select
                value={stu02SemFilter}
                onChange={(e) => setStu02SemFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="HK1">Học kỳ I (2026-2027)</option>
                <option value="HK2">Học kỳ II</option>
                <option value="ALL">Cả năm</option>
              </select>
              <select
                value={stu02GroupFilter}
                onChange={(e) => setStu02GroupFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="ALL">Nhóm môn: Tất cả</option>
                <option value="NUMERIC">Môn tính điểm số</option>
                <option value="COMMENT">Môn đánh giá nhận xét</option>
              </select>
            </div>
          </div>

          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#DCE7F5] text-[#64748B]">
                <th className="pb-2">Môn học</th>
                <th className="pb-2">Điểm Miệng</th>
                <th className="pb-2">Điểm 15 phút</th>
                <th className="pb-2">Điểm 1 Tiết</th>
                <th className="pb-2">Điểm Thi HK</th>
                <th className="pb-2">ĐTB Môn</th>
                <th className="pb-2">Trạng thái xác thực</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              <tr>
                <td className="py-2.5 font-bold text-[#0F172A]">Toán học</td>
                <td className="py-2.5 font-mono">8.5</td>
                <td className="py-2.5 font-mono">8.0</td>
                <td className="py-2.5 font-mono">8.5</td>
                <td className="py-2.5 font-mono">9.0</td>
                <td className="py-2.5 font-mono font-bold text-[#047857]">8.6</td>
                <td className="py-2.5 text-[#047857]">🔒 Đã ký số S3 khóa sổ</td>
              </tr>
              <tr>
                <td className="py-2.5 font-bold text-[#0F172A]">Ngữ văn</td>
                <td className="py-2.5 font-mono">8.0</td>
                <td className="py-2.5 font-mono">8.0</td>
                <td className="py-2.5 font-mono">8.5</td>
                <td className="py-2.5 font-mono">8.0</td>
                <td className="py-2.5 font-mono font-bold text-[#047857]">8.2</td>
                <td className="py-2.5 text-[#047857]">🔒 Đã ký số S3 khóa sổ</td>
              </tr>
            </tbody>
          </table>

          <div className="akademi-inset border-[#0284C7]/40 p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-[#0F172A]">
                Tổng kết Học lực: <span className="text-[#047857]">GIỎI (8.6)</span> · Hạnh kiểm:{' '}
                <span className="text-[#2563EB]">TỐT</span>
              </div>
              <div className="text-[#64748B]">
                Nhận xét GVCN: Học sinh chăm ngoan, có tư duy Toán học xuất sắc, tích cực tham gia phong trào lớp.
              </div>
            </div>
            <button
              onClick={() =>
                onNotify(
                  'UC-STU-05 · Đã tải Học bạ Điện tử đã ký số S3 (PDF)',
                  'Số hiệu: HB-MOET-2026-12A1-001 · SHA-256 Verified.'
                )
              }
              className="rounded-xl bg-[#0284C7] px-4 py-2 font-bold text-white"
            >
              📥 Tải Sổ Liên Lạc / Học Bạ Điện Tử Đã Ký Số S3 (PDF)
            </button>
          </div>
        </div>
      )}

      {/* 25. SCR-STU-03: Tra Cứu Lịch Sử Điểm Danh Từng Tiết & Gửi Đơn Xin Nghỉ Học Điện Tử */}
      {activeScreen === 'SCR-STU-03' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
          <div className="akademi-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                SCR-STU-03 · Lịch Sử Điểm Danh Chi Tiết Từng Tiết (UC-STU-04)
              </h3>
              <select
                value={attStatusFilter}
                onChange={(e) => setAttStatusFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-2.5 py-1 text-[#0F172A]"
              >
                <option value="ALL">Trạng thái: Tất cả</option>
                <option value="PRESENT">Có mặt</option>
                <option value="EXCUSED_ABSENT">Nghỉ có phép</option>
              </select>
            </div>
            <div className="akademi-inset p-3.5 space-y-2">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-900">25/11/2026 · Tiết 2 Toán học (TS. Nguyễn Văn Minh)</span>
                <span className="font-bold text-[#047857]">🟢 Có mặt (PRESENT)</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-900">20/11/2026 · Tiết 1 Tiếng Anh (ThS. Phạm Thu Hương)</span>
                <span className="font-bold text-[#B45309]">🟡 Nghỉ có phép (EXCUSED_ABSENT)</span>
              </div>
            </div>
          </div>

          <div className="akademi-card p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase text-[#047857]">
              Form Gửi Đơn Xin Nghỉ Học Điện Tử Tới GV Chủ Nhiệm (UC-STU-10)
            </h3>
            <input
              type="text"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 text-[#0F172A]"
            />
            <button
              onClick={() =>
                onNotify(
                  'UC-STU-10 · Đã gửi đơn xin nghỉ học tới GV Chủ nhiệm',
                  'Đơn đã chuyển vào hàng đợi SCR-TCH-05 của TS. Nguyễn Văn Minh.'
                )
              }
              className="w-full rounded-xl bg-[#0284C7] py-2.5 font-bold text-white"
            >
              📤 Gửi Đơn Xin Nghỉ Học Kèm Minh Chứng
            </button>
          </div>
        </div>
      )}

      {/* 26. SCR-STU-04: Kho Học Liệu Số & Nộp Bài Tập Về Nhà (Kiểm Soát Lượt Nộp & Phạt Muộn — Hình 9) */}
      {activeScreen === 'SCR-STU-04' && (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="text-sm font-bold uppercase text-[#2563EB]">
              SCR-STU-04 · Kho Học Liệu & Cổng Nộp Bài Tập An Toàn (Hình 9 — Kiểm Soát Lượt Nộp & Phạt Muộn)
            </h3>
            <div className="flex gap-2">
              <select
                value={hwSubjectFilter}
                onChange={(e) => setHwSubjectFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="ALL">Môn học: Tất cả</option>
                <option value="MATH">Toán học</option>
              </select>
              <select
                value={hwStatusFilter}
                onChange={(e) => setHwStatusFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="ALL">Trạng thái: Tất cả</option>
                <option value="LATE">Đã nộp muộn (-10%)</option>
              </select>
            </div>
          </div>

          <div className="akademi-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-[#0F172A]">
                  Bài tập #45: Chuyên đề Tích phân & Ứng dụng hình học (Môn Toán học)
                </span>
                <div className="text-[#64748B]">
                  Hạn nộp chuẩn (Deadline): <b className="text-rose-400">23:59:59 10/11</b> · Giờ máy chủ: <b className="text-[#B45309]">00:30:00 11/11 (Trễ 30 phút)</b>
                </div>
              </div>
              <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 font-bold text-[#B45309]">
                Số lượt đã nộp: {attemptsUsed} / {maxAttempts} (max_attempts)
              </span>
            </div>

            <div className="rounded-xl border border-amber-500/40 bg-[#0EA5E9]/20 p-3.5 text-[#B45309]">
              ⚠️ <b>Cảnh báo nộp trễ</b>: Bạn đang nộp trễ 30 phút so với Deadline. Hệ thống tự động ghi nhận <code className="font-mono">is_late = TRUE</code> và áp dụng <b>trừ 10% tổng điểm</b> theo quy chế.
            </div>

            <div className="akademi-inset p-3.5 font-mono text-[11px] text-[#334155]">
              Biên nhận lần nộp gần nhất: Lần #{attemptsUsed} · Mã băm toàn vẹn SHA-256: <span className="text-[#047857]">9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08</span> · Điểm gốc: 9.0 → Sau trừ phạt 10%: <b className="text-[#2563EB]">8.1</b>
            </div>

            <button
              disabled={attemptsUsed >= maxAttempts}
              onClick={onSubmitAssignment}
              className="w-full rounded-xl bg-sky-600 py-2.5 font-bold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {attemptsUsed >= maxAttempts
                ? '🔒 Đã hết số lượt nộp bài cho phép (3/3 lượt — Disabled)'
                : `📤 Tải Tệp Bài Làm Lên MinIO/S3 (Lượt ${attemptsUsed + 1}/${maxAttempts})`}
            </button>
          </div>
        </div>
      )}

      {/* 27. SCR-STU-05: Làm Bài Kiểm Tra Trực Tuyến & Hỏi Đáp Trao Đổi Với Giáo Viên */}
      {activeScreen === 'SCR-STU-05' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs">
          <div className="akademi-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase text-[#B45309]">
                Khu vực 1 · Làm Bài Kiểm Tra Trực Tuyến (UC-STU-08)
              </h3>
              <span className="rounded bg-rose-500/20 px-2.5 py-0.5 font-mono font-bold text-[#DC2626]">
                ⏱️ Còn 14:22s
              </span>
            </div>
            <div className="akademi-inset p-4 space-y-2">
              <div className="font-bold text-[#0F172A]">
                Câu 1: Họ nguyên hàm của hàm số f(x) = cos(x) + 2x là:
              </div>
              <div className="space-y-1 text-[#334155]">
                <label className="flex items-center gap-2">
                  <input type="radio" name="q1" defaultChecked /> A. sin(x) + x² + C
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="q1" /> B. -sin(x) + x² + C
                </label>
              </div>
            </div>
            <button
              disabled={quizSubmitted}
              onClick={() => {
                setQuizSubmitted(true);
                onNotify('UC-STU-08 · Đã nộp bài kiểm tra trực tuyến', 'Hệ thống đã lưu bài làm kèm timestamp máy chủ.');
              }}
              className="w-full rounded-xl bg-amber-500 py-2 font-extrabold text-slate-950 disabled:opacity-45"
            >
              {quizSubmitted ? '✅ Đã Nộp Bài Kiểm Tra' : 'Nộp Bài Kiểm Tra Trực Tuyến'}
            </button>
          </div>

          <div className="akademi-card p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase text-[#2563EB]">
              Khu vực 2 · Đặt Câu Hỏi Trao Đổi Với Giáo Viên Bộ Môn (UC-STU-09)
            </h3>
            <input
              type="text"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Nhập câu hỏi gửi TS. Nguyễn Văn Minh..."
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 text-[#0F172A]"
            />
            <button
              onClick={() => {
                setQuestionText('');
                onNotify('UC-STU-09 · Đã gửi câu hỏi tới Giáo viên bộ môn', 'Hiển thị tại màn hình SCR-TCH-06 của Giáo viên.');
              }}
              className="w-full rounded-xl bg-[#2563EB] py-2 font-bold text-white"
            >
              Gửi Câu Hỏi Mới
            </button>
          </div>
        </div>
      )}

      {/* 28. SCR-STU-06: Theo Dõi Công Nợ Học Phí, Thanh Toán VNPAY/MoMo & Tải Biên Lai Điện Tử */}
      {activeScreen === 'SCR-STU-06' && (
        <div className="space-y-5 text-xs">
          {/* 3 Thẻ Tổng hợp Tài chính Cá nhân */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">1. Tổng học phí Học kỳ I</div>
              <div className="mt-1 text-2xl font-black text-[#0F172A]">4,500,000 VNĐ</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">2. Đã thanh toán</div>
              <div className="mt-1 text-2xl font-black text-[#047857]">
                {tuitionPaid ? '4,500,000 VNĐ' : '3,000,000 VNĐ'}
              </div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">3. Công nợ còn lại (Hạn: 05/12/2026)</div>
              <div className="mt-1 text-2xl font-black text-[#B45309]">
                {tuitionPaid ? '0 VNĐ (PAID)' : '1,500,000 VNĐ'}
              </div>
            </div>
          </div>

          <div className="akademi-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold uppercase text-[#047857]">
                SCR-STU-06 · Cổng Thanh Toán Học Phí Trực Tuyến (Bắt Buộc Step-Up ACR = S2) & Biên Lai Điện Tử
              </h3>
              <select
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="ALL">Trạng thái: Tất cả</option>
                <option value="UNPAID">Chưa thanh toán (UNPAID)</option>
                <option value="PAID">Đã hoàn tất (PAID)</option>
              </select>
            </div>

            <div className="akademi-inset p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#0F172A]">
                  Hóa đơn INV-2026-HK1-HS001 · Học kỳ I (2026 - 2027)
                </div>
                <div className="text-[#64748B]">
                  Cổng hỗ trợ: <b>VNPAY QR / Ví MoMo / Thẻ Napas</b> · Đối soát Webhook <code className="font-mono text-[#2563EB]">HMAC-SHA256</code> tức thời.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={tuitionPaid}
                  onClick={() => {
                    if (session.current_acr === 'S1') {
                      onRequireStepUpS2('TUITION_PAY_S2 (INV-2026-HK1-HS001)', () => {
                        onPayTuitionVnpay();
                      });
                      return;
                    }
                    onPayTuitionVnpay();
                  }}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500 disabled:opacity-45"
                >
                  {tuitionPaid
                    ? '✅ Đã Gạch Nợ Thành Công (PAID)'
                    : '💳 Thanh Toán Ngay Qua VNPAY / MoMo (Yêu Cầu Step-Up S2)'}
                </button>
                <button
                  onClick={() =>
                    onNotify(
                      'UC-STU-13 · Đã tải Biên lai điện tử (PDF)',
                      'Số biên lai: EREC-VNPAY-2026-8812 · Ký điện tử HMAC-SHA256.'
                    )
                  }
                  className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 font-bold text-[#2563EB]"
                >
                  📄 Tải Biên Lai Điện Tử (EREC-VNPAY-2026-8812)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
