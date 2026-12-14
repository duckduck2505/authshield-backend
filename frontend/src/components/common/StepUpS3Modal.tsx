import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Smartphone, Usb, X } from 'lucide-react';

interface StepUpS3ModalProps {
  isOpen: boolean;
  targetAcr: 'S2' | 'S3';
  actionContext: string;
  payloadDigestSha256?: string;
  onClose: () => void;
  onConfirmStepUp: (
    targetAcr: 'S2' | 'S3',
    method: 'TOTP_S2' | 'SMS_OTP_S2' | 'SOFT_HSM_S3' | 'FIDO2_PKI_S3',
    pinOrOtp: string
  ) => void;
}

/**
 * Hộp thoại Nâng cấp Xác thực & Ký số Điện tử Dùng chung (Global Step-Up S2/S3 Modal — UC-02)
 * Edu-Clean Light Design: Nền trắng tinh khiết, viền xanh nhạt, chữ tương phản cao.
 */
export const StepUpS3Modal: React.FC<StepUpS3ModalProps> = ({
  isOpen,
  targetAcr,
  actionContext,
  payloadDigestSha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  onClose,
  onConfirmStepUp,
}) => {
  const [modeAcr, setModeAcr] = useState<'S2' | 'S3'>(targetAcr);
  const [s2Method, setS2Method] = useState<'TOTP_S2' | 'SMS_OTP_S2'>('TOTP_S2');
  const [s3Method, setS3Method] = useState<'SOFT_HSM_S3' | 'FIDO2_PKI_S3'>('SOFT_HSM_S3');
  const [otpOrPin, setOtpOrPin] = useState('888888');
  const [resendCooldown, setResendCooldown] = useState(60);

  if (!isOpen) return null;

  const activeAcr = modeAcr || targetAcr;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#DCE7F5] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md border border-[#DCE7F5] bg-[#EFF6FF] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D4ED8]">
                <ShieldCheck className="h-3.5 w-3.5" />
                UC-02 · Step-Up Authentication
              </span>
              <div className="flex rounded-lg border border-slate-200 bg-[#F4F8FD] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setModeAcr('S2')}
                  className={`rounded-md px-2.5 py-0.5 font-semibold transition ${
                    activeAcr === 'S2'
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cấp S2 (MFA)
                </button>
                <button
                  type="button"
                  onClick={() => setModeAcr('S3')}
                  className={`rounded-md px-2.5 py-0.5 font-semibold transition ${
                    activeAcr === 'S3'
                      ? 'bg-[#0284C7] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cấp S3 (Ký số)
                </button>
              </div>
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900">
              {activeAcr === 'S2'
                ? 'Xác thực Đa yếu tố MFA (ACR = S2)'
                : 'Ký số Điện tử Bảo mật Phần cứng (ACR = S3 · Soft-HSM / FIDO2)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {activeAcr === 'S2' ? (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-slate-700">
              Giao dịch <code className="font-mono font-semibold text-[#0369A1]">{actionContext}</code> yêu cầu xác thực OTP 6 chữ số mức <b>ACR = S2</b>.
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setS2Method('TOTP_S2')}
                className={`rounded-xl border p-3 text-left transition ${
                  s2Method === 'TOTP_S2'
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <Smartphone className="h-4 w-4 text-[#2563EB]" />
                  <span>Ứng dụng Authenticator</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Mã TOTP 6 chữ số (RFC 6238)</div>
              </button>
              <button
                type="button"
                onClick={() => setS2Method('SMS_OTP_S2')}
                className={`rounded-xl border p-3 text-left transition ${
                  s2Method === 'SMS_OTP_S2'
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <Smartphone className="h-4 w-4 text-[#0284C7]" />
                  <span>SMS Brandname / Zalo ZNS</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Gửi tới SĐT 098***456</div>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-semibold text-slate-700">Nhập mã OTP 6 chữ số:</label>
                <button
                  type="button"
                  onClick={() => setResendCooldown(60)}
                  className="font-medium text-[#2563EB] hover:underline"
                >
                  Gửi lại mã ({resendCooldown}s)
                </button>
              </div>
              <input
                type="text"
                maxLength={6}
                value={otpOrPin}
                onChange={(e) => setOtpOrPin(e.target.value)}
                className="edu-input w-full px-3 py-2.5 text-center font-mono text-base font-bold tracking-widest"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => onConfirmStepUp('S2', s2Method, otpOrPin)}
                className="rounded-xl bg-[#2563EB] px-4 py-2 font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
              >
                Xác thực OTP S2
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4 text-xs">
            {/* Transaction Summary & Payload SHA-256 Digest */}
            <div className="rounded-xl border border-[#DCE7F5] bg-[#F4F8FD] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Tóm tắt giao dịch cần ký số S3</span>
                <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-700">
                  FIPS 140-2 Level 3
                </span>
              </div>
              <div className="text-slate-600">
                Ngữ cảnh hành động:{' '}
                <code className="font-mono font-semibold text-[#1D4ED8]">{actionContext}</code>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">
                  Mã băm kiểm chứng (Payload SHA-256 Digest):
                </div>
                <div className="mt-1 truncate rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-emerald-700">
                  {payloadDigestSha256}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setS3Method('SOFT_HSM_S3')}
                className={`rounded-xl border p-3 text-left transition ${
                  s3Method === 'SOFT_HSM_S3'
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <KeyRound className="h-4 w-4 text-[#2563EB]" />
                  <span>Chứng thư số Soft-HSM</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Nhập Mã PIN chứng thư số</div>
              </button>
              <button
                type="button"
                onClick={() => setS3Method('FIDO2_PKI_S3')}
                className={`rounded-xl border p-3 text-left transition ${
                  s3Method === 'FIDO2_PKI_S3'
                    ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <Usb className="h-4 w-4 text-[#0284C7]" />
                  <span>Khóa bảo mật FIDO2</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">Chạm khóa vật lý YubiKey</div>
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">
                Mã PIN Chứng thư số Soft-HSM (6 chữ số):
              </label>
              <input
                type="password"
                value={otpOrPin}
                onChange={(e) => setOtpOrPin(e.target.value)}
                className="edu-input w-full px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => onConfirmStepUp('S3', 'FIDO2_PKI_S3', otpOrPin)}
                className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2 font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Chạm khóa FIDO2
              </button>
              <button
                type="button"
                onClick={() => onConfirmStepUp('S3', s3Method, otpOrPin)}
                className="rounded-xl bg-[#2563EB] px-4 py-2 font-semibold text-white shadow-sm hover:bg-[#1D4ED8]"
              >
                Ký số Soft-HSM (S3)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
