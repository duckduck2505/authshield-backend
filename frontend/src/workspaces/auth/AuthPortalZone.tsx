import React, { useState } from 'react';
import {
  PRESET_ACCOUNTS,
  ScreenCode,
  UserSession,
  WorkspaceScope,
} from '../../services/api';

interface AuthPortalZoneProps {
  activeScreen: ScreenCode;
  session: UserSession;
  onSelectScreen: (code: ScreenCode) => void;
  onLoginSuccess: (username: string) => void;
  onSwitchWorkspace: (target: WorkspaceScope) => void;
  onTriggerLockout423: () => void;
  onOpenStepUpModal: (targetAcr: 'S2' | 'S3', contextLabel: string) => void;
  onNotify: (title: string, detail: string) => void;
}

export const AuthPortalZone: React.FC<AuthPortalZoneProps> = ({
  activeScreen,
  session,
  onSelectScreen,
  onLoginSuccess,
  onSwitchWorkspace,
  onTriggerLockout423,
  onOpenStepUpModal,
  onNotify,
}) => {
  const [loginUser, setLoginUser] = useState(session.username);
  const [loginPass, setLoginPass] = useState('AuthShield@2026');
  const [showPass, setShowPass] = useState(false);
  const [failedCount, setFailedCount] = useState(0);
  const [lockoutBanner, setLockoutBanner] = useState(false);

  // SCR-AUTH-02 state
  const [mfaTab, setMfaTab] = useState<'TOTP' | 'SMS'>('TOTP');
  const [otpInput, setOtpInput] = useState('682419');

  // SCR-AUTH-03 state
  const [tempPasswordChanged, setTempPasswordChanged] = useState(false);

  // SCR-AUTH-04 filters
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'WEB_PORTAL' | 'MOBILE_APP'>('ALL');
  const [revokedFilter, setRevokedFilter] = useState<'ALL' | 'ACTIVE' | 'REVOKED'>('ALL');
  const [sessionsList, setSessionsList] = useState([
    {
      session_id: 'SES-WEB-9981',
      channel_type: 'WEB_PORTAL',
      device_label: 'Chrome 130 · Windows 11 Pro (Thiết bị hiện tại)',
      client_ip: '10.24.18.105',
      active_scope: session.active_scope,
      current_acr: session.current_acr,
      is_revoked: false,
      created_at: '25/11/2026 07:30:00',
    },
    {
      session_id: 'SES-MOB-4412',
      channel_type: 'MOBILE_APP',
      device_label: 'Flutter Android App · Pixel 8 Pro',
      client_ip: '10.24.19.44',
      active_scope: 'BOARD',
      current_acr: 'S3',
      is_revoked: false,
      created_at: '25/11/2026 08:15:00',
    },
    {
      session_id: 'SES-WEB-3102',
      channel_type: 'WEB_PORTAL',
      device_label: 'Safari 17 · macOS Sonoma',
      client_ip: '10.24.22.19',
      active_scope: 'TEACHER',
      current_acr: 'S2',
      is_revoked: true,
      created_at: '24/11/2026 19:40:00',
    },
  ]);

  const filteredSessions = sessionsList.filter((s) => {
    if (channelFilter !== 'ALL' && s.channel_type !== channelFilter) return false;
    if (revokedFilter === 'ACTIVE' && s.is_revoked) return false;
    if (revokedFilter === 'REVOKED' && !s.is_revoked) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Zone 0 Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 akademi-card p-3">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-extrabold text-[#B45309]">
            PHÂN KHU 0 · CỔNG XÁC THỰC TẬP TRUNG (4 TRANG)
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['SCR-AUTH-01', 'SCR-AUTH-02', 'SCR-AUTH-03', 'SCR-AUTH-04'] as ScreenCode[]).map(
            (code) => (
              <button
                key={code}
                onClick={() => onSelectScreen(code)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  activeScreen === code
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] text-[#334155] hover:border-amber-500/50'
                }`}
              >
                {code}
              </button>
            )
          )}
        </div>
      </div>

      {/* 1. SCR-AUTH-01: Đăng nhập Tập trung SSO, Liên kết VNeID & Cảnh báo Khóa Lũy Tiến */}
      {activeScreen === 'SCR-AUTH-01' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="akademi-card p-6">
            <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-xs font-bold text-[#B45309]">
              SCR-AUTH-01 · Route: /auth/login · UC-01 · Bảng: users, auth_sessions
            </span>
            <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
              Cổng Đăng Nhập Tập Trung SSO (OIDC + PKCE S256)
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Kiểm soát mật khẩu Argon2id, bật CAPTCHA khi nhập sai &gt;= 2 lần, và kích hoạt Khóa lũy tiến (HTTP 423 Locked) khi sai &gt;= 5 lần.
            </p>

            {lockoutBanner && (
              <div className="mt-4 rounded-xl border border-rose-500 bg-[#DC2626]/15 p-4 text-xs text-rose-100">
                <div className="flex items-center justify-between font-bold text-[#DC2626]">
                  <span>🚨 HTTP 423 LOCKED — TÀI KHOẢN ĐANG BỊ KHÓA LŨY TIẾN</span>
                  <span className="rounded border border-rose-200 bg-white px-2 py-0.5 font-mono text-sm font-semibold text-rose-700">
                    ⏱️ 14:58s
                  </span>
                </div>
                <p className="mt-1.5">
                  Tài khoản <b>{loginUser}</b> đã nhập sai mật khẩu vượt ngưỡng (<code className="font-mono">failed_login_count = 5</code>). Thời gian khóa lũy tiến: <b>5m → 15m → 60m → 24 giờ</b>. Vui lòng chờ hết giờ hoặc liên hệ Quản trị viên (`SCR-ADM-03`) để mở khóa.
                </p>
              </div>
            )}

            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-bold text-[#334155]">
                  Tên đăng nhập (Mã CBGV / Mã HS / Email):
                </label>
                <select
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2.5 font-mono text-[#0F172A]"
                >
                  {Object.values(PRESET_ACCOUNTS).map((u) => (
                    <option key={u.username} value={u.username}>
                      {u.username} — {u.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-[#334155]">Mật khẩu SSO:</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 font-mono text-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="rounded-xl border border-[#CBD5E1] bg-[#DCE7F5] text-[#2563EB] px-3 text-xs text-[#334155]"
                  >
                    {showPass ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
              </div>

              {failedCount >= 2 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                  <div className="font-bold text-[#B45309]">
                    🛡️ Tiện ích CAPTCHA Chống Bot (Kích hoạt do đăng nhập sai {failedCount} lần):
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    <span className="rounded-lg bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 font-mono text-sm font-black tracking-widest text-[#047857]">
                      AS-2026-V21
                    </span>
                    <span className="text-[#334155]">Đã xác nhận phiên người dùng thật</span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setFailedCount(0);
                    setLockoutBanner(false);
                    onLoginSuccess(loginUser);
                  }}
                  className="rounded-xl bg-sky-600 px-4 py-2.5 font-bold text-white hover:bg-sky-500"
                >
                  🔐 Đăng Nhập SSO (OIDC PKCE)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoginSuccess(loginUser);
                    onNotify(
                      'Đăng nhập Định danh Quốc gia VNeID (Mức độ 2)',
                      `Đã xác thực công dân qua trục NDXP (${PRESET_ACCOUNTS[loginUser]?.vneid_identifier}).`
                    );
                  }}
                  className="rounded-xl border border-red-500/50 bg-red-600/20 px-4 py-2.5 font-bold text-red-200 hover:bg-red-600/30"
                >
                  🇻🇳 Đăng Nhập Qua VNeID (Mức 2)
                </button>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFailedCount((c) => c + 1)}
                  className="rounded-lg border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-1.5 text-[#334155] hover:border-amber-500"
                >
                  Mô phỏng nhập sai MK ({failedCount} lần → Bật CAPTCHA ở lần 2)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFailedCount(5);
                    setLockoutBanner(true);
                    onTriggerLockout423();
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-[#DC2626]"
                >
                  Mô phỏng Sai &gt;= 5 lần (HTTP 423 Khóa Lũy Tiến)
                </button>
              </div>
            </div>
          </div>

          <div className="akademi-card p-6 text-xs space-y-3">
            <h3 className="text-sm font-bold uppercase text-amber-400">
              Đặc tả Kỹ thuật SCR-AUTH-01 (Bộ lọc: Không áp dụng - Trang Public SSO)
            </h3>
            <div className="akademi-inset p-4 space-y-2 text-[#334155]">
              <div>• <b>Luồng OIDC PKCE (S256)</b>: Sinh `code_verifier` & `code_challenge`, chống đánh cắp Authorization Code.</div>
              <div>• <b>Liên kết VNeID Mức độ 2</b>: Đối chiếu trường `users.vneid_identifier` qua Trục Tích hợp Quốc gia (`NDXP`).</div>
              <div>• <b>Khóa Lũy Tiến (`Progressive Lockout`)</b>: Cập nhật `users.failed_login_count` &amp; `users.locked_until` (`5m → 15m → 60m → 24h`), đồng thời ghi vết vào `worm_audit_db.audit_logs`.</div>
            </div>
          </div>
        </div>
      )}

      {/* 2. SCR-AUTH-02: Xác thực Đa yếu tố MFA S2 & Chọn Góc làm việc Mặc định */}
      {activeScreen === 'SCR-AUTH-02' && (
        <div className="akademi-card p-6 space-y-5">
          <div>
            <span className="rounded-full bg-sky-50 border border-sky-200 px-3 py-0.5 text-xs font-bold text-[#2563EB]">
              SCR-AUTH-02 · Route: /auth/mfa-challenge · UC-02, UC-04 · Bảng: step_up_challenges, auth_sessions
            </span>
            <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
              Xác Thực Đa Yếu Tố MFA (ACR = S2) & Chọn Góc Làm Việc Mặc Định
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="akademi-inset p-4 space-y-3 text-xs">
              <div className="font-bold text-[#2563EB]">1. Chọn phương thức xác thực MFA (acr = S2):</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setMfaTab('TOTP')}
                  className={`rounded-xl border p-3 text-left font-bold ${
                    mfaTab === 'TOTP'
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                      : 'border-[#DCE7F5] bg-[#EFF6FF] text-[#0F172A] text-[#64748B]'
                  }`}
                >
                  📱 Ứng dụng Authenticator (TOTP 6 số)
                </button>
                <button
                  onClick={() => setMfaTab('SMS')}
                  className={`rounded-xl border p-3 text-left font-bold ${
                    mfaTab === 'SMS'
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                      : 'border-[#DCE7F5] bg-[#EFF6FF] text-[#0F172A] text-[#64748B]'
                  }`}
                >
                  💬 Tin nhắn SMS Brandname / Zalo ZNS (098***456)
                </button>
              </div>
              <div>
                <label className="text-[#64748B]">Mã OTP 6 chữ số:</label>
                <input
                  type="text"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white text-slate-900 px-3 py-2 text-center font-mono text-base font-bold tracking-widest"
                />
              </div>
              <button
                onClick={() => onOpenStepUpModal('S3', 'STEP_UP_S3_FROM_AUTH02')}
                className="w-full rounded-xl bg-amber-500 py-2 font-extrabold text-slate-950 hover:bg-amber-400"
              >
                🟡 Mở Hộp Thoại Ký Số Step-Up S3 (Soft-HSM / PKI FIDO2)
              </button>
            </div>

            <div className="akademi-inset p-4 space-y-3 text-xs">
              <div className="font-bold text-[#2563EB]">
                2. Khung chọn Góc làm việc Mặc định (Dành cho Người kiêm nhiệm ROLE_BOARD + ROLE_TEACHER):
              </div>
              <p className="text-[#64748B]">
                Tài khoản <b>{session.full_name}</b> sở hữu đồng thời 2 vai trò. Sau khi nhập đúng OTP, chọn ngay không gian làm việc:
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  onClick={() => onSwitchWorkspace('BOARD')}
                  className="rounded-2xl border border-purple-500/50 bg-[#2563EB]/10 p-4 text-left transition hover:bg-purple-900/50"
                >
                  <div className="text-base font-black text-[#2563EB]">
                    🟣 Vào Góc Quản Lý Toàn Trường (BOARD)
                  </div>
                  <p className="mt-1 text-[#334155]">
                    Mở Dashboard Giám sát toàn trường, Phê duyệt mở khóa sửa điểm (Checker S3) & Ký số Học bạ.
                  </p>
                </button>
                <button
                  onClick={() => onSwitchWorkspace('TEACHER')}
                  className="rounded-2xl border border-emerald-500/50 bg-[#0284C7]/15 p-4 text-left transition hover:bg-emerald-900/50"
                >
                  <div className="text-base font-black text-[#047857]">
                    🟢 Vào Góc Giảng Dạy Cá Nhân (TEACHER)
                  </div>
                  <p className="mt-1 text-[#334155]">
                    Thu hẹp phạm vi về Sổ điểm cá nhân lớp 12A1, Điểm danh tiết học & Quản lý lớp chủ nhiệm.
                  </p>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. SCR-AUTH-03: Cổng Tự Phục Vụ, Đổi Mật Khẩu Tạm Thời & Thiết Lập MFA/Chứng Thư Số */}
      {activeScreen === 'SCR-AUTH-03' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="akademi-card p-6 space-y-4 text-xs">
            <span className="rounded-full bg-emerald-500/20 px-3 py-0.5 font-bold text-[#047857]">
              SCR-AUTH-03 · Route: /auth/self-service · UC-03, UC-ADM-07 · Bảng: users
            </span>
            <h2 className="text-lg font-bold text-[#0F172A]">
              Form Bắt Buộc Đổi Mật Khẩu Lần Đầu (must_change_password = TRUE)
            </h2>
            <p className="text-[#64748B]">
              Khi Admin cấp lại mật khẩu tạm thời (`UC-ADM-07`), người dùng bắt buộc đổi mật khẩu mới đạt chuẩn Argon2id trước khi thao tác nghiệp vụ.
            </p>
            <div className="space-y-2.5">
              <input
                type="password"
                defaultValue="Temp@2026"
                placeholder="Mật khẩu tạm thời do Admin cấp"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 text-[#0F172A]"
              />
              <input
                type="password"
                defaultValue="NewStrongPass#2026"
                placeholder="Mật khẩu mới (Tối thiểu 12 ký tự, chữ hoa, số, ký tự đặc biệt)"
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 text-[#0F172A]"
              />
              <button
                onClick={() => {
                  setTempPasswordChanged(true);
                  onNotify(
                    'UC-03 · Đã cập nhật mật khẩu Argon2id thành công',
                    'Đã tắt cờ users.must_change_password = FALSE.'
                  );
                }}
                className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white hover:bg-emerald-500"
              >
                {tempPasswordChanged ? '✅ Đã Đổi Mật Khẩu Thành Công' : '🔄 Cập Nhật Mật Khẩu Mới'}
              </button>
            </div>
          </div>

          <div className="akademi-card p-6 space-y-4 text-xs">
            <h3 className="text-base font-bold text-[#B45309]">
              Khung Thiết Lập Bảo Mật Cá Nhân (TOTP S2, FIDO2 Passkey & Chứng Thư Số Soft-HSM)
            </h3>
            <div className="akademi-inset p-3.5 space-y-2">
              <div className="font-bold text-[#0F172A]">1. Mã QR Đăng ký TOTP S2 (AES-256-GCM Encrypted):</div>
              <div className="font-mono text-[#2563EB]">
                otpauth://totp/AuthShield-LMS:{session.username}?secret=JBSWY3DPEHPK3PXP&issuer=AuthShield
              </div>
            </div>
            <div className="akademi-inset p-3.5 space-y-2">
              <div className="font-bold text-[#0F172A]">2. Thông tin Chứng thư số Soft-HSM / PKI (acr = S3):</div>
              <div className="text-[#334155]">
                HSM Key Alias: <code className="font-mono text-[#B45309]">{session.hsm_key_alias || 'Chưa cấp HSM (Học sinh)'}</code> · Chuẩn FIPS 140-2 Level 3 · Hiệu lực đến: <b>31/12/2028</b>
              </div>
              <button
                onClick={() =>
                  onNotify(
                    'Đã đăng ký Khóa bảo mật FIDO2 / Passkey',
                    'Khóa công khai FIDO2 đã được lưu vào cột users.fido2_public_key.'
                  )
                }
                className="rounded-xl bg-[#2563EB] px-4 py-2 font-bold text-white hover:bg-[#1D4ED8]"
              >
                🔑 Đăng Ký Khóa Bảo Mật FIDO2 / Passkey Mới
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. SCR-AUTH-04: Quản Lý Thiết Bị Tin Cậy & Thu Hồi Phiên Đăng Nhập */}
      {activeScreen === 'SCR-AUTH-04' && (
        <div className="akademi-card p-6 space-y-5 text-xs">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <span className="rounded-full bg-purple-500/20 px-3 py-0.5 font-bold text-[#2563EB]">
                SCR-AUTH-04 · Route: /auth/sessions · UC-03, UC-04 · Bảng: auth_sessions, workspace_switch_logs
              </span>
              <h2 className="mt-2 text-xl font-bold text-[#0F172A]">
                Quản Lý Thiết Bị Tin Cậy, Thu Hồi Phiên Từ Xa & Nhật Ký Workspace Switcher
              </h2>
            </div>

            {/* Bộ lọc (Filters) chuẩn đặc tả SCR-AUTH-04 */}
            <div className="flex flex-wrap gap-2">
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as 'ALL' | 'WEB_PORTAL' | 'MOBILE_APP')}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 text-[#0F172A]"
              >
                <option value="ALL">Kênh truy cập: Tất cả</option>
                <option value="WEB_PORTAL">Web Portal (React 18)</option>
                <option value="MOBILE_APP">Mobile App (iOS/Android)</option>
              </select>
              <select
                value={revokedFilter}
                onChange={(e) => setRevokedFilter(e.target.value as 'ALL' | 'ACTIVE' | 'REVOKED')}
                className="rounded-xl border border-[#CBD5E1] bg-[#F4F8FD] text-[#0F172A] px-3 py-2 text-[#0F172A]"
              >
                <option value="ALL">Trạng thái phiên: Tất cả</option>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="REVOKED">Đã thu hồi (is_revoked)</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[#DCE7F5] text-[#64748B]">
                  <th className="pb-2">Mã Phiên</th>
                  <th className="pb-2">Thiết bị / Trình duyệt</th>
                  <th className="pb-2">Địa chỉ IP</th>
                  <th className="pb-2">Góc làm việc (active_scope)</th>
                  <th className="pb-2">Cấp độ ACR</th>
                  <th className="pb-2">Thời điểm đăng nhập</th>
                  <th className="pb-2">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredSessions.map((s) => (
                  <tr key={s.session_id}>
                    <td className="py-3 font-mono font-bold text-[#2563EB]">{s.session_id}</td>
                    <td className="py-3 text-[#0F172A]">{s.device_label}</td>
                    <td className="py-3 font-mono text-[#64748B]">{s.client_ip}</td>
                    <td className="py-3">
                      <span className="rounded bg-[#DCE7F5] text-[#2563EB] px-2 py-0.5 font-mono text-[#047857]">
                        {s.active_scope}
                      </span>
                    </td>
                    <td className="py-3 font-bold text-[#B45309]">{s.current_acr}</td>
                    <td className="py-3 text-[#64748B]">{s.created_at}</td>
                    <td className="py-3">
                      {s.is_revoked ? (
                        <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[#DC2626]">
                          Đã thu hồi (Redis Blacklist)
                        </span>
                      ) : (
                        <button
                          onClick={() => {
                            setSessionsList((prev) =>
                              prev.map((item) =>
                                item.session_id === s.session_id ? { ...item, is_revoked: true } : item
                              )
                            );
                            onNotify(
                              `Đã thu hồi phiên ${s.session_id}`,
                              'JTI của Access Token đã được đẩy vào Redis Cluster Blacklist tức thời.'
                            );
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-500"
                        >
                          Thu hồi phiên (Đăng xuất từ xa)
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
