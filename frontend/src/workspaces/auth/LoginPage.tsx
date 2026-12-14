import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  GraduationCap,
  Layers,
  Lock,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { PRESET_ACCOUNTS, UserSession } from '../../services/api';

interface LoginPageProps {
  onLoginSuccess: (account: UserSession) => void;
}

/**
 * Trang Đăng Nhập Tập Trung (2 Cổng: Cán bộ / GV / HS | Phụ huynh)
 * Phong cách Edu-Clean Light: Trắng tinh khiết + Xanh băng nhạt, trẻ trung & khoa học.
 */
export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [portalTab, setPortalTab] = useState<'STAFF_STUDENT' | 'PARENTS'>('STAFF_STUDENT');

  // Staff & Student form state
  const [username, setUsername] = useState<string>('gv_kiem_pho_ht_01');
  const [password, setPassword] = useState<string>('AuthShield@2026');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Parents form state
  const [parentPhone, setParentPhone] = useState<string>('0912345678');
  const [parentOtp, setParentOtp] = useState<string>('682419');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedCount, setFailedCount] = useState<number>(0);

  const staffStudentAccounts = Object.values(PRESET_ACCOUNTS).filter(
    (acc) => acc.login_portal !== 'PARENTS'
  );
  const parentAccount = PRESET_ACCOUNTS.ph_nguyen_van_hai;

  const handleStaffStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const acc = PRESET_ACCOUNTS[username.trim()];
    if (!acc || acc.login_portal === 'PARENTS') {
      setFailedCount((c) => c + 1);
      setErrorMsg('Tên đăng nhập không tồn tại trong hệ thống Cán bộ, Giáo viên & Học sinh.');
      return;
    }
    if (password === 'wrong_lockout' || failedCount >= 5) {
      setErrorMsg(
        'HTTP 423 Locked (UC-01): Tài khoản bị khóa lũy tiến 15 phút do nhập sai mật khẩu vượt ngưỡng.'
      );
      return;
    }
    if (!password.trim()) {
      setErrorMsg('Vui lòng nhập mật khẩu SSO.');
      return;
    }
    onLoginSuccess({ ...acc });
  };

  const handleParentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!parentPhone.trim() || parentOtp.trim().length < 6) {
      setErrorMsg('Vui lòng nhập Số điện thoại phụ huynh đã đăng ký và mã OTP 6 chữ số.');
      return;
    }
    onLoginSuccess({ ...parentAccount });
  };

  return (
    <div className="min-h-screen bg-[#F4F8FD] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-card border border-[#DCE7F5] grid grid-cols-1 lg:grid-cols-12">
        {/* Left Brand Panel: Soft Light Academic Blue Gradient */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#EFF6FF] via-[#F4F8FD] to-[#E0F2FE] border-b lg:border-b-0 lg:border-r border-[#DCE7F5] p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight text-[#0F172A]">
                  AuthShield-LMS
                </div>
                <div className="text-xs font-medium text-[#0284C7]">
                  Hệ thống Học đường & Xác thực Đa tầng
                </div>
              </div>
            </div>

            <h1 className="mt-8 text-2xl font-bold leading-snug tracking-tight text-[#0F172A]">
              Cổng Quản Trị Học Đường & Định Danh Tập Trung
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#475569]">
              Không gian làm việc phân tách rõ ràng theo 4 nhóm vai trò cốt lõi. Mỗi tài khoản chỉ nhìn thấy chức năng và dữ liệu thuộc đúng phạm vi được cấp phép.
            </p>

            <div className="mt-6 space-y-3 text-xs">
              <div className="flex items-start gap-3 rounded-xl border border-[#DCE7F5] bg-white/85 px-3.5 py-3 shadow-sm">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <div>
                  <div className="font-semibold text-slate-900">Xác thực đa cấp ACR S1 / S2 / S3</div>
                  <div className="mt-0.5 text-slate-500">Hỗ trợ MFA TOTP, SMS Brandname và ký số Soft-HSM / FIDO2</div>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-[#DCE7F5] bg-white/85 px-3.5 py-3 shadow-sm">
                <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="font-semibold text-slate-900">Workspace Switcher cho Người kiêm nhiệm</div>
                  <div className="mt-0.5 text-slate-500">Chuyển đổi Góc Quản lý và Góc Giảng dạy trên cùng một tài khoản</div>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-[#DCE7F5] bg-white/85 px-3.5 py-3 shadow-sm">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                <div>
                  <div className="font-semibold text-slate-900">Kết nối Gia đình & Nhà trường</div>
                  <div className="mt-0.5 text-slate-500">Cổng Phụ huynh tra cứu sổ điểm, chuyên cần và học phí minh bạch</div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-[#DCE7F5] pt-4 flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>OIDC PKCE S256 · TCVN 11930 L3</span>
            <span>Phiên bản 2.1</span>
          </div>
        </div>

        {/* Right Login Form Panel */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center bg-white">
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">Đăng nhập hệ thống</h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Chọn đúng cổng đăng nhập dành cho <span className="font-semibold text-slate-700">Cán bộ / Giáo viên / Học sinh</span> hoặc <span className="font-semibold text-slate-700">Phụ huynh</span>
            </p>
          </div>

          {/* 2-Direction Tab Selector */}
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-[#F4F8FD] p-1 border border-[#DCE7F5]">
            <button
              type="button"
              onClick={() => {
                setPortalTab('STAFF_STUDENT');
                setErrorMsg(null);
              }}
              className={`rounded-lg py-2.5 px-3 text-xs sm:text-sm font-semibold transition-all duration-150 ${
                portalTab === 'STAFF_STUDENT'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              Cán bộ · Giáo viên · Học sinh
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalTab('PARENTS');
                setErrorMsg(null);
              }}
              className={`rounded-lg py-2.5 px-3 text-xs sm:text-sm font-semibold transition-all duration-150 ${
                portalTab === 'PARENTS'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              Cổng Phụ huynh
            </button>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {portalTab === 'STAFF_STUDENT' ? (
            <form onSubmit={handleStaffStudentSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tài khoản đăng nhập SSO
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ví dụ: gv_kiem_pho_ht_01"
                    className="edu-input w-full px-3.5 py-2.5 text-sm font-medium"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mật khẩu xác thực
                  </label>
                  <button
                    type="button"
                    onClick={() => setPassword('wrong_lockout')}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline"
                  >
                    Mô phỏng sai mật khẩu (HTTP 423)
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="edu-input w-full pl-10 pr-10 py-2.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 rounded p-0.5 text-slate-400 hover:text-slate-700"
                    aria-label="Hiện/Ẩn mật khẩu"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Quick Demo Account Selector */}
              <div className="rounded-xl border border-[#DCE7F5] bg-[#F8FBFF] p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0284C7] mb-2">
                  Chọn nhanh tài khoản theo vai trò
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {staffStudentAccounts.map((acc) => {
                    const selected = username === acc.username;
                    return (
                      <button
                        type="button"
                        key={acc.username}
                        onClick={() => {
                          setUsername(acc.username);
                          setPassword('AuthShield@2026');
                          setErrorMsg(null);
                        }}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition-all ${
                          selected
                            ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A] shadow-sm'
                            : 'border-[#E2E8F0] bg-white text-slate-700 hover:border-[#93C5FD]'
                        }`}
                      >
                        <div className="font-semibold truncate">{acc.full_name}</div>
                        <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-slate-500">
                          <span>{acc.username}</span>
                          <span className="font-semibold text-[#2563EB]">{acc.active_scope}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                <span>Đăng nhập Cổng Học đường</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleParentSubmit} className="mt-5 space-y-4">
              <div className="rounded-xl border border-[#DCE7F5] bg-[#F4F8FD] p-3.5 text-xs text-slate-700">
                <div className="font-semibold text-[#0F172A]">
                  Tài khoản Phụ huynh liên kết: {parentAccount.full_name}
                </div>
                <div className="mt-1 text-slate-500">
                  Phạm vi dữ liệu được lọc tự động theo mã học sinh <span className="font-mono font-semibold text-[#2563EB]">{parentAccount.linked_student_code}</span> (Sổ điểm, Điểm danh, Học phí).
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Số điện thoại Phụ huynh đã đăng ký
                </label>
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className="edu-input w-full pl-10 pr-3.5 py-2.5 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mã OTP SMS Brandname (6 chữ số)
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={parentOtp}
                  onChange={(e) => setParentOtp(e.target.value)}
                  className="edu-input w-full px-3.5 py-2.5 text-center font-mono text-base font-semibold tracking-widest"
                />
              </div>

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
              >
                <span>Đăng nhập Cổng Phụ huynh</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
