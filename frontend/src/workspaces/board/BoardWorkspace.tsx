import React, { useState } from 'react';
import {
  GradeAppealItem,
  ScreenCode,
  UserSession,
} from '../../services/api';

interface BoardWorkspaceProps {
  activeScreen: ScreenCode;
  session: UserSession;
  appeals: GradeAppealItem[];
  onApproveAppealChecker: (appealCode: string, simulateSelfApprovalSod02: boolean) => void;
  onRequireStepUpS3: (actionContext: string, onVerified: () => void) => void;
  onNotify: (title: string, detail: string) => void;
}

/**
 * PHÂN KHU 2: KHÔNG GIAN BAN LÃNH ĐẠO (BOARD WORKSPACE — active_scope = 'BOARD' — 6 TRANG: SCR-BRD-01..06)
 * - SCR-BRD-01: Dashboard Giám sát Điều hành Toàn trường
 * - SCR-BRD-02: Tra cứu Toàn diện Hồ sơ Học sinh 360° & Đánh giá Nhân sự Giáo viên
 * - SCR-BRD-03: Phê duyệt Thời khóa biểu Toàn trường (S3) & Dự trù Cơ sở vật chất (S2)
 * - SCR-BRD-04: Trung tâm Phê duyệt Mở khóa Sửa điểm (Maker-Checker SoD-02 — Mở cửa sổ 24 giờ)
 * - SCR-BRD-05: Ký số Điện tử Bảng điểm Khóa, Học bạ Điện tử & Văn bằng Tốt nghiệp (S3/HSM)
 * - SCR-BRD-06: Giám sát Học phí, Ban hành Thông báo, Xử lý Phản ánh & Xuất Báo cáo Bộ/Sở GD&ĐT
 */
export const BoardWorkspace: React.FC<BoardWorkspaceProps> = ({
  activeScreen,
  session,
  appeals,
  onApproveAppealChecker,
  onRequireStepUpS3,
  onNotify,
}) => {
  // SCR-BRD-01 filters
  const [brd01GradeFilter, setBrd01GradeFilter] = useState('ALL');
  const [brd01SubjectFilter, setBrd01SubjectFilter] = useState('ALL');
  const [brd01SheetStatusFilter, setBrd01SheetStatusFilter] = useState('ALL');

  // SCR-BRD-02 tabs & filters
  const [brd02Tab, setBrd02Tab] = useState<'STUDENTS' | 'TEACHERS'>('STUDENTS');
  const [brd02Search, setBrd02Search] = useState('');

  // SCR-BRD-03 filters
  const [brd03TypeFilter, setBrd03TypeFilter] = useState<'ALL' | 'SCHEDULE' | 'BUDGET'>('ALL');

  // SCR-BRD-04 filters
  const [appealStatusFilter, setAppealStatusFilter] = useState<string>('ALL');
  const [appealSearch, setAppealSearch] = useState<string>('');

  // SCR-BRD-05 tabs & filters
  const [brd05Tab, setBrd05Tab] = useState<'GRADE_SHEETS' | 'TRANSCRIPTS'>('GRADE_SHEETS');
  const [docTypeFilter, setDocTypeFilter] = useState('ALL');

  // SCR-BRD-06 filters
  const [brd06SectionFilter, setBrd06SectionFilter] = useState<'ALL' | 'FINANCE' | 'ANNOUNCEMENTS' | 'MOET'>('ALL');

  const filteredAppeals = appeals.filter((ap) => {
    if (appealStatusFilter !== 'ALL' && ap.status !== appealStatusFilter) return false;
    if (
      appealSearch &&
      !`${ap.appeal_code} ${ap.student_name} ${ap.maker_username}`
        .toLowerCase()
        .includes(appealSearch.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Executive Zone Banner */}
      <div className="akademi-card px-5 py-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 font-semibold text-[#1D4ED8]">
              PHÂN KHU 2 · BOARD WORKSPACE ({activeScreen})
            </span>
            <span className="text-[#334155]">
              Ngữ cảnh điều hành toàn trường (<code className="font-mono text-[#2563EB]">X-Workspace-Context: BOARD</code>).
            </span>
          </div>
          <span className="rounded-full border border-[#DCE7F5] bg-[#F4F8FD] px-2.5 py-0.5 font-mono text-[11px] text-[#0284C7]">
            Checker S3 · SoD-02 Enforced
          </span>
        </div>
      </div>

      {/* 11. SCR-BRD-01: Dashboard Giám Sát Điều Hành Toàn Trường */}
      {activeScreen === 'SCR-BRD-01' && (
        <div className="space-y-5 text-xs">
          {/* 4 Executive KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">1. Sĩ số & Chuyên cần hôm nay (UC-BRD-01)</div>
              <div className="mt-1.5 text-2xl font-black text-[#047857]">98.4% Có mặt</div>
              <div className="mt-1 text-[#64748B]">1,240 HS · 18 Nghỉ có phép · 4 Không phép</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">2. Tiến độ Ký khóa S3 Toàn trường (UC-BRD-03)</div>
              <div className="mt-1.5 text-2xl font-black text-[#2563EB]">86 / 90 Lớp-Môn</div>
              <div className="mt-1 text-[#64748B]">95.5% Đã ký khóa S3 · Còn 4 sổ DRAFT</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">3. Đơn Phúc khảo Chờ duyệt (UC-BRD-06)</div>
              <div className="mt-1.5 text-2xl font-black text-rose-400">
                {appeals.filter((a) => a.status === 'PENDING_APPROVAL').length} Đơn chờ Checker
              </div>
              <div className="mt-1 text-[#DC2626]">Yêu cầu thẩm định & ký mở khóa 24h</div>
            </div>
            <div className="akademi-card p-4">
              <div className="text-[#64748B]">4. Tỷ lệ Thu Học phí Học kỳ (UC-BRD-11)</div>
              <div className="mt-1.5 text-2xl font-black text-[#2563EB]">94.2% Hoàn thành</div>
              <div className="mt-1 text-[#64748B]">Đối soát tự động VNPAY / MoMo</div>
            </div>
          </div>

          {/* Bộ lọc (Filters) SCR-BRD-01 */}
          <div className="akademi-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                SCR-BRD-01 · Biểu Đồ Phổ Điểm & Giám Sát Tiến Độ Vào Điểm Các Khối Lớp
              </h3>
              <div className="flex flex-wrap gap-2">
                <select
                  value={brd01GradeFilter}
                  onChange={(e) => setBrd01GradeFilter(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
                >
                  <option value="ALL">Khối lớp: Tất cả</option>
                  <option value="K10">Khối 10</option>
                  <option value="K11">Khối 11</option>
                  <option value="K12">Khối 12</option>
                </select>
                <select
                  value={brd01SubjectFilter}
                  onChange={(e) => setBrd01SubjectFilter(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
                >
                  <option value="ALL">Tổ bộ môn: Tất cả</option>
                  <option value="MATH">Toán học</option>
                  <option value="LIT">Ngữ văn</option>
                  <option value="ENG">Tiếng Anh</option>
                </select>
                <select
                  value={brd01SheetStatusFilter}
                  onChange={(e) => setBrd01SheetStatusFilter(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
                >
                  <option value="ALL">Trạng thái Sổ điểm: Tất cả</option>
                  <option value="DRAFT">Chưa khóa (DRAFT)</option>
                  <option value="LOCKED_S3">Đã ký khóa S3 (LOCKED_S3)</option>
                  <option value="UNLOCKED">Đang mở khóa sửa điểm 24h</option>
                </select>
              </div>
            </div>

            {/* Grade Distribution Visual Bars */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {[
                { label: 'Học lực GIỎI (≥ 8.0)', pct: '42.5%', color: 'bg-emerald-500' },
                { label: 'Học lực KHÁ (6.5 - 7.9)', pct: '38.0%', color: 'bg-sky-500' },
                { label: 'Học lực TRUNG BÌNH (5.0 - 6.4)', pct: '16.5%', color: 'bg-amber-500' },
                { label: 'Học lực YẾU (< 5.0)', pct: '3.0%', color: 'bg-rose-500' },
              ].map((b, i) => (
                <div key={i} className="akademi-inset p-3.5">
                  <div className="flex justify-between font-bold text-[#0F172A]">
                    <span>{b.label}</span>
                    <span>{b.pct}</span>
                  </div>
                  <div className="mt-2 h-2.5 w-full rounded-full bg-[#DCE7F5] text-[#2563EB]">
                    <div className={`h-2.5 rounded-full ${b.color}`} style={{ width: b.pct }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="akademi-inset border-[#0284C7]/40 p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[#B45309]">
                  ⚠️ Lớp 12A1 — Môn Toán học (GV: TS. Nguyễn Văn Minh) đang ở trạng thái DRAFT
                </div>
                <div className="text-[#64748B]">
                  Sắp đến hạn khóa sổ (20/12/2026). Cần hoàn tất nhập điểm và ký khóa S3.
                </div>
              </div>
              <button
                onClick={() =>
                  onNotify(
                    'UC-BRD-03 · Đã gửi nhắc nhở khẩn cho Giáo viên',
                    'Đã đẩy thông báo qua Zalo ZNS & Web Portal tới TS. Nguyễn Văn Minh.'
                  )
                }
                className="rounded-xl bg-amber-500 px-3.5 py-2 font-extrabold text-slate-950 hover:bg-amber-400"
              >
                🔔 Gửi Nhắc Nhở Khẩn Cho Giáo Viên
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12. SCR-BRD-02: Tra Cứu Toàn Diện Hồ Sơ Học Sinh & Đánh Giá Nhân Sự Giáo Viên */}
      {activeScreen === 'SCR-BRD-02' && (
        <div className="akademi-card p-5 text-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                SCR-BRD-02 · Tra Cứu Hồ Sơ Học Sinh 360° & Đánh Giá Viên Chức Giáo Viên (UC-BRD-04, UC-BRD-09)
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setBrd02Tab('STUDENTS')}
                className={`rounded-xl px-3.5 py-1.5 font-bold ${
                  brd02Tab === 'STUDENTS' ? 'bg-[#2563EB] text-white' : 'bg-[#F4F8FD] text-slate-600 hover:text-slate-900'
                }`}
              >
                Tab 1: Hồ sơ Học sinh Toàn trường (360°)
              </button>
              <button
                onClick={() => setBrd02Tab('TEACHERS')}
                className={`rounded-xl px-3.5 py-1.5 font-bold ${
                  brd02Tab === 'TEACHERS' ? 'bg-[#2563EB] text-white' : 'bg-[#F4F8FD] text-slate-600 hover:text-slate-900'
                }`}
              >
                Tab 2: Hồ sơ & Đánh giá Giáo viên
              </button>
              <input
                type="text"
                value={brd02Search}
                onChange={(e) => setBrd02Search(e.target.value)}
                placeholder="Tìm Mã HS, Mã GV, Mã MOET, Họ tên..."
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              />
            </div>
          </div>

          {brd02Tab === 'STUDENTS' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[
                {
                  code: 'HS001',
                  moet: 'MOET-HS-2026-001',
                  name: 'Nguyễn Hải An',
                  cls: '12A1',
                  gpa: 8.6,
                  conduct: 'TỐT',
                  tuition: 'Còn nợ 1,500,000đ',
                },
                {
                  code: 'HS002',
                  moet: 'MOET-HS-2026-002',
                  name: 'Trần Minh Châu',
                  cls: '12A1',
                  gpa: 6.7,
                  conduct: 'TỐT',
                  tuition: 'Đã hoàn tất (PAID)',
                },
              ].map((s) => (
                <div key={s.code} className="akademi-inset p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#0F172A]">
                      {s.name} ({s.code} · Lớp {s.cls})
                    </span>
                    <span className="font-mono text-[#2563EB]">{s.moet}</span>
                  </div>
                  <div className="text-[#334155]">
                    ĐTB Học kỳ: <b className="text-[#047857]">{s.gpa}</b> · Hạnh kiểm: <b>{s.conduct}</b> · Học phí:{' '}
                    <b>{s.tuition}</b>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {[
                {
                  code: 'GV-001',
                  name: 'TS. Nguyễn Văn Minh',
                  dept: 'Tổ Toán - Tin',
                  type: 'Cơ hữu (REGULAR)',
                  rating: 'HOÀN THÀNH XUẤT SẮC NHIỆM VỤ',
                },
                {
                  code: 'GV-002',
                  name: 'ThS. Phạm Thu Hương',
                  dept: 'Tổ Ngoại ngữ',
                  type: 'Thỉnh giảng (VISITING - HĐ đến 30/05/2027)',
                  rating: 'HOÀN THÀNH TỐT NHIỆM VỤ',
                },
              ].map((t) => (
                <div
                  key={t.code}
                  className="flex flex-wrap items-center justify-between gap-2 akademi-inset p-4"
                >
                  <div>
                    <div className="font-bold text-[#0F172A]">
                      {t.name} ({t.code} · {t.dept})
                    </div>
                    <div className="text-[#64748B]">
                      Loại hình: {t.type} · Xếp loại viên chức: <b className="text-[#047857]">{t.rating}</b>
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onNotify(
                        `UC-BRD-09 · Đã lưu kết quả đánh giá viên chức cho ${t.name}`,
                        'Đã cập nhật teacher_profiles.annual_evaluation_rating.'
                      )
                    }
                    className="rounded-xl bg-[#2563EB] px-3 py-1.5 font-bold text-white"
                  >
                    Cập nhật đánh giá viên chức
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 13. SCR-BRD-03: Phê Duyệt Thời Khóa Biểu Toàn Trường & Duyệt Dự Trù Cơ Sở Vật Chất */}
      {activeScreen === 'SCR-BRD-03' && (
        <div className="space-y-5 text-xs">
          <div className="flex justify-end">
            <select
              value={brd03TypeFilter}
              onChange={(e) => setBrd03TypeFilter(e.target.value as 'ALL' | 'SCHEDULE' | 'BUDGET')}
              className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
            >
              <option value="ALL">Loại phê duyệt: Tất cả</option>
              <option value="SCHEDULE">Thời khóa biểu & Phân công chuyên môn (acr = S3)</option>
              <option value="BUDGET">Dự trù Cơ sở vật chất (acr = S2)</option>
            </select>
          </div>

          {(brd03TypeFilter === 'ALL' || brd03TypeFilter === 'SCHEDULE') && (
            <div className="akademi-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                    Khu vực 1 · Phê Duyệt Bảng Phân Công Chuyên Môn & Thời Khóa Biểu (UC-BRD-05 · acr = S3)
                  </h3>
                  <p className="text-[#64748B]">
                    Ngay khi duyệt, bảng <code className="font-mono text-[#2563EB]">teaching_assignments</code> chính thức trở thành nguồn dữ liệu gốc cho bộ lọc <b>Anti-IDOR Guard</b> của Giáo viên.
                  </p>
                </div>
                <button
                  onClick={() =>
                    onRequireStepUpS3('APPROVE_TEACHING_ASSIGNMENTS_S3 (UC-BRD-05)', () =>
                      onNotify(
                        'UC-BRD-05 · Đã ký số S3 phê duyệt Thời khóa biểu & Phân công chuyên môn',
                        'Đã kích hoạt chốt chặn Anti-IDOR theo teaching_assignments toàn trường.'
                      )
                    )
                  }
                  className="rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  🟡 Phê Duyệt & Áp Dụng Phân Công (Ký Số S3)
                </button>
              </div>
              <div className="akademi-inset p-3.5 font-mono text-[#334155]">
                • Lớp 12A1 — Môn Toán học: TS. Nguyễn Văn Minh (Thứ 2 Tiết 1-2, Thứ 5 Tiết 3-4) — [APPROVED]
                <br />• Lớp 12A2 — Môn Toán học: ThS. Lê Thị Lan (Thứ 3 Tiết 1-2) — [APPROVED]
              </div>
            </div>
          )}

          {(brd03TypeFilter === 'ALL' || brd03TypeFilter === 'BUDGET') && (
            <div className="akademi-card p-5 space-y-3">
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                Khu vực 2 · Phê Duyệt Dự Trù Cơ Sở Vật Chất (UC-BRD-10 · facility_budget_requests)
              </h3>
              <div className="akademi-inset p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#0F172A]">
                    FB-2026-01 · Tổ Toán - Tin: Nâng cấp 35 máy tính phòng Lab AI & Khảo thí trực tuyến
                  </div>
                  <div className="text-[#64748B]">
                    Chi phí dự kiến: <b className="text-[#B45309]">420,000,000 VNĐ</b> · Người đề xuất: TS. Nguyễn Văn Minh
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      onNotify('UC-BRD-10 · Đã phê duyệt dự trù CSVC FB-2026-01', 'Trạng thái chuyển sang APPROVED.')
                    }
                    className="rounded-xl bg-[#0284C7] px-3.5 py-1.5 font-bold text-white"
                  >
                    Phê duyệt (acr = S2)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 14. SCR-BRD-04: Trung Tâm Phê Duyệt Mở Khóa Sửa Điểm (Maker-Checker SoD-02 — Hình 8) */}
      {activeScreen === 'SCR-BRD-04' && (
        <div className="akademi-card p-5 text-xs space-y-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                SCR-BRD-04 · Trung Tâm Phê Duyệt Mở Khóa Sửa Điểm (Maker-Checker SoD-02 — Hình 8)
              </h3>
              <p className="text-[#64748B]">
                Chốt chặn <b>SoD-02</b>: Nếu tài khoản đang đăng nhập trùng với Người tạo đơn (<code className="font-mono text-[#B45309]">session.user_id == appeal.maker_id</code>), nút Phê duyệt bị khóa cứng (`Disabled`).
              </p>
            </div>

            {/* Bộ lọc (Filters) SCR-BRD-04 */}
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={appealSearch}
                onChange={(e) => setAppealSearch(e.target.value)}
                placeholder="Tìm mã đơn GA-2026-..., GV, HS..."
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              />
              <select
                value={appealStatusFilter}
                onChange={(e) => setAppealStatusFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="ALL">Trạng thái đơn: Tất cả</option>
                <option value="PENDING_APPROVAL">Chờ thẩm định (PENDING_APPROVAL)</option>
                <option value="APPROVED">Đã duyệt - Đang mở cửa sổ 24h (APPROVED)</option>
                <option value="REJECTED">Đã từ chối (REJECTED)</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {filteredAppeals.map((ap) => {
              const isSelfMaker = session.user_id === ap.maker_id;
              return (
                <div
                  key={ap.appeal_code}
                  className="akademi-inset p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-purple-500/20 px-2.5 py-0.5 font-mono font-bold text-[#2563EB]">
                        {ap.appeal_code}
                      </span>
                      <span className="font-bold text-[#0F172A]">
                        HS: {ap.student_name} ({ap.student_code}) · Lớp {ap.class_id} (Toán học)
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          ap.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 border border-amber-200 text-[#B45309]'
                        }`}
                      >
                        {ap.status === 'APPROVED'
                          ? '⏳ ĐANG MỞ CỬA SỔ SỬA ĐIỂM 24H (Còn 23:59:12s)'
                          : 'CHỜ CHECKER THẨM ĐỊNH'}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-[#2563EB]">
                      Minh chứng MinIO/S3: {ap.evidence_file_uri}
                    </span>
                  </div>

                  <div className="text-[#334155]">
                    Cột điểm: <b>{ap.score_component}</b> · Điểm cũ:{' '}
                    <b className="text-rose-400">{ap.old_score}</b> → Điểm đề xuất:{' '}
                    <b className="text-[#047857]">{ap.proposed_new_score}</b> · Lý do: <i>{ap.reason}</i>
                  </div>

                  {isSelfMaker && (
                    <div className="rounded-xl border border-rose-500/50 bg-[#DC2626]/15 p-3 text-[#B91C1C]">
                      🚫 <b>Chốt chặn SoD-02 trên Giao diện</b>: Tài khoản hiện tại (<b>{session.username}</b>) chính là Người tạo đơn (`maker_id`). Nút <b>"Phê duyệt & Mở khóa"</b> đã bị khóa cứng (`Disabled`). Vui lòng chuyển sang tài khoản <b>Hiệu Trưởng (`hieu_truong_01`)</b> để duyệt hoặc bấm nút Test API Chặn SoD-02 bên dưới.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE7F5] pt-3">
                    <div className="font-mono text-[11px] text-[#64748B]">
                      Maker: {ap.maker_username} ({ap.maker_s3_sig})
                      {ap.checker_s3_sig && ` · Checker S3: ${ap.checker_s3_sig}`}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => onApproveAppealChecker(ap.appeal_code, true)}
                        className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-[#DC2626] hover:bg-rose-500/20"
                      >
                        Test Gọi API Tự Duyệt (Chặn 403 SoD-02)
                      </button>
                      <button
                        disabled={isSelfMaker}
                        onClick={() => onApproveAppealChecker(ap.appeal_code, false)}
                        className="rounded-xl bg-emerald-600 px-4 py-1.5 font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        ✅ Phê Duyệt & Mở Khóa 24 Giờ (Checker Step-Up S3)
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 15. SCR-BRD-05: Ký Số Điện Tử Bảng Điểm Khóa, Học Bạ Điện Tử & Văn Bằng Tốt Nghiệp */}
      {activeScreen === 'SCR-BRD-05' && (
        <div className="akademi-card p-5 text-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                SCR-BRD-05 · Ký Số Điện Tử Bảng Điểm Khóa, Học Bạ & Văn Bằng Tốt Nghiệp (S3/HSM)
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setBrd05Tab('GRADE_SHEETS')}
                className={`rounded-xl px-3.5 py-1.5 font-bold ${
                  brd05Tab === 'GRADE_SHEETS' ? 'bg-[#2563EB] text-white' : 'bg-[#F4F8FD] text-slate-600 hover:text-slate-900'
                }`}
              >
                Tab 1: Ký chốt sổ Bảng điểm Lớp-Môn
              </button>
              <button
                onClick={() => setBrd05Tab('TRANSCRIPTS')}
                className={`rounded-xl px-3.5 py-1.5 font-bold ${
                  brd05Tab === 'TRANSCRIPTS' ? 'bg-[#2563EB] text-white' : 'bg-[#F4F8FD] text-slate-600 hover:text-slate-900'
                }`}
              >
                Tab 2: Ký số Học bạ Điện tử & Văn bằng
              </button>
              <select
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
              >
                <option value="ALL">Loại văn bản: Tất cả</option>
                <option value="TRANSCRIPT">Học bạ điện tử cuối năm</option>
                <option value="DIPLOMA">Giấy chứng nhận tốt nghiệp</option>
              </select>
            </div>
          </div>

          {brd05Tab === 'GRADE_SHEETS' ? (
            <div className="akademi-inset p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[#0F172A]">
                  GS-2026-HK1-12A2-MATH · Lớp 12A2 — Môn Toán học (Đã khóa bởi GV: SIG-S3-HSM-998811)
                </div>
                <div className="text-[#64748B]">
                  Chờ Hiệu trưởng / Phó Hiệu trưởng ký số `board_s3_sig` chốt sổ (`BOARD_FINAL_SIGNED`).
                </div>
              </div>
              <button
                onClick={() =>
                  onRequireStepUpS3('BOARD_FINAL_SIGN_SHEET_S3 (GS-2026-HK1-12A2-MATH)', () =>
                    onNotify(
                      'UC-BRD-07 · Đã ký số S3 chốt bảng điểm Lớp 12A2',
                      'Trạng thái chuyển sang BOARD_FINAL_SIGNED.'
                    )
                  )
                }
                className="rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-slate-950"
              >
                🟡 Ký Số Chốt Bảng Điểm (Soft-HSM S3)
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {[
                {
                  serial: 'HB-MOET-2026-12A1-001',
                  student: 'Nguyễn Hải An (HS001)',
                  gpa: 8.6,
                  rank: 'GIỎI',
                  sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
                  signed: true,
                },
                {
                  serial: 'HB-MOET-2026-12A1-002',
                  student: 'Trần Minh Châu (HS002)',
                  gpa: 7.4,
                  rank: 'KHÁ',
                  sha256: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
                  signed: false,
                },
              ].map((hb) => (
                <div
                  key={hb.serial}
                  className="flex flex-wrap items-center justify-between gap-2 akademi-inset p-4"
                >
                  <div>
                    <div className="font-bold text-[#0F172A]">
                      {hb.serial} · Học sinh: {hb.student} · GPA: {hb.gpa} ({hb.rank})
                    </div>
                    <div className="font-mono text-[11px] text-[#64748B]">
                      document_sha256: {hb.sha256}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      onRequireStepUpS3(`SIGN_TRANSCRIPT_S3 (${hb.serial})`, () =>
                        onNotify(
                          `UC-BRD-07..08 · Đã ký số S3 Học bạ ${hb.serial}`,
                          'Tệp PDF Học bạ đã nhúng chữ ký số PKI/Soft-HSM của Hiệu trưởng.'
                        )
                      )
                    }
                    className="rounded-xl bg-[#2563EB] px-3.5 py-2 font-bold text-white hover:bg-[#1D4ED8]"
                  >
                    {hb.signed ? '✅ Đã Ký Số S3 (Ký Lại / Xem PDF)' : '✍️ Ký Số Soft-HSM / PKI (acr = S3)'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 16. SCR-BRD-06: Giám Sát Thu Chi Học Phí, Ban Hành Thông Báo, Xử Lý Phản Ánh & Liên Thông MOET */}
      {activeScreen === 'SCR-BRD-06' && (
        <div className="space-y-5 text-xs">
          <div className="flex justify-end">
            <select
              value={brd06SectionFilter}
              onChange={(e) =>
                setBrd06SectionFilter(e.target.value as 'ALL' | 'FINANCE' | 'ANNOUNCEMENTS' | 'MOET')
              }
              className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#0F172A]"
            >
              <option value="ALL">Phân mục hiển thị: Tất cả 3 Khu vực</option>
              <option value="FINANCE">Khu vực 1: Báo cáo Thu chi Học phí</option>
              <option value="ANNOUNCEMENTS">Khu vực 2: Thông báo & Chỉ đạo Phản ánh</option>
              <option value="MOET">Khu vực 3: Xuất Báo cáo Liên thông MOET</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="akademi-card p-5 space-y-2.5">
              <h3 className="text-sm font-bold uppercase text-[#047857]">
                1. Báo Cáo Thu Chi Học Phí (UC-BRD-11)
              </h3>
              <div className="akademi-inset p-3.5 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Tổng thu VNPAY / MoMo / Napas:</span>
                  <span className="font-bold text-[#047857]">5.24 Tỷ VNĐ (94.2%)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Công nợ tồn đọng:</span>
                  <span className="font-bold text-[#B45309]">320 Triệu VNĐ (72 HS)</span>
                </div>
              </div>
            </div>

            <div className="akademi-card p-5 space-y-2.5">
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                2. Thông Báo & Chỉ Đạo Phản Ánh (UC-BRD-12..13)
              </h3>
              <div className="akademi-inset p-3.5 space-y-2">
                <div className="font-bold text-[#0F172A]">
                  Phản ánh FDB-02: Đèn chiếu sáng khu tự học thư viện tầng 2
                </div>
                <div className="text-[#64748B]">
                  Chỉ đạo (`resolution_directive`): Giao Ban CSVC lắp đặt bổ sung trước 30/11/2026.
                </div>
                <button
                  onClick={() =>
                    onNotify('UC-BRD-12 · Đã ban hành thông báo toàn trường', 'Đã đẩy xuống Web, Mobile App & SMS.')
                  }
                  className="rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-[#0F172A]"
                >
                  📢 Ban Hành Thông Báo Mới
                </button>
              </div>
            </div>

            <div className="akademi-card p-5 space-y-2.5">
              <h3 className="text-sm font-bold uppercase text-[#2563EB]">
                3. Đồng Bộ CSDL Ngành Bộ GD&ĐT (UC-BRD-14)
              </h3>
              <div className="akademi-inset p-3.5 space-y-2">
                <div className="text-[#334155]">
                  Gói dữ liệu: Danh sách HS, Đội ngũ GV, Phổ điểm & Học bạ điện tử S3.
                </div>
                <button
                  onClick={() =>
                    onNotify(
                      'UC-BRD-14 · Đã đồng bộ gói XML/JSON lên CSDL Ngành Bộ GD&ĐT',
                      'MOET Response Code: 200_SYNC_OK · SHA-256 Verified.'
                    )
                  }
                  className="w-full rounded-xl bg-[#2563EB] py-2 font-bold text-white hover:bg-[#1D4ED8]"
                >
                  🚀 Kiểm Tra Chuẩn XML/JSON & Gửi Liên Thông MOET
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
