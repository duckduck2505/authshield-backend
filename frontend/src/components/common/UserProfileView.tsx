import React, { useState } from 'react';
import {
  Calendar,
  CreditCard,
  FileText,
  MapPin,
  Phone,
  Shield,
  User,
} from 'lucide-react';
import { UserSession } from '../../services/api';
import { StatusPill } from './StatusPill';

interface UserProfileViewProps {
  session: UserSession;
  onBackHome: () => void;
}

interface ProfileDetailMeta {
  code: string;
  dob: string;
  gender: string;
  address: string;
  telephone: string;
  identityNumber: string;
  dateIssue: string;
  placeIssue: string;
  program: string;
  campus: string;
  badges: [string, string, string];
  decisions: { code: string; date: string; title: string; status: string }[];
}

const PROFILE_META_BY_USER: Record<string, ProfileDetailMeta> = {
  hs_nguyen_an_12a1: {
    code: 'HS001',
    dob: '14/09/2009',
    gender: 'Nam',
    address: 'Số 33 Nhân Hòa, Nhân Chính, Thanh Xuân, Thành phố Hà Nội',
    telephone: '0376621227',
    identityNumber: '001209028345',
    dateIssue: '10/05/2024',
    placeIssue: 'Cục cảnh sát quản lý hành chính về trật tự xã hội',
    program: 'Lớp 12A1 · Ban Khoa học Tự nhiên',
    campus: 'AuthShield-LMS Hà Nội',
    badges: ['Đang học', 'Chính quy', 'Học kỳ I'],
    decisions: [
      { code: 'QĐ-2026-014', date: '05/09/2026', title: 'Quyết định biên chế Lớp 12A1 năm học 2026–2027', status: 'Hiệu lực' },
      { code: 'QĐ-2026-088', date: '15/10/2026', title: 'Cấp học bổng Khuyến khích học tập Học kỳ I', status: 'Đã ký S3' },
    ],
  },
  ph_nguyen_van_hai: {
    code: 'PH001',
    dob: '22/03/1979',
    gender: 'Nam',
    address: 'Số 33 Nhân Hòa, Nhân Chính, Thanh Xuân, Thành phố Hà Nội',
    telephone: '0912345678',
    identityNumber: '001079019822',
    dateIssue: '18/06/2021',
    placeIssue: 'Cục cảnh sát quản lý hành chính về trật tự xã hội',
    program: 'Phụ huynh HS Nguyễn Hải An (HS001 · Lớp 12A1)',
    campus: 'AuthShield-LMS Hà Nội',
    badges: ['Phụ huynh', 'Giám hộ', 'HK1-2026'],
    decisions: [
      { code: 'LK-2026-HS001', date: '01/09/2026', title: 'Xác thực liên kết giám hộ hợp pháp với học sinh HS001 (VNeID L2)', status: 'Đã duyệt' },
    ],
  },
  gv_kiem_pho_ht_01: {
    code: 'GV-BGH-01',
    dob: '12/08/1982',
    gender: 'Nam',
    address: 'Tầng 8, Tòa nhà Học vụ, Cầu Giấy, Thành phố Hà Nội',
    telephone: '0988112233',
    identityNumber: '001082044519',
    dateIssue: '12/04/2021',
    placeIssue: 'Cục cảnh sát quản lý hành chính về trật tự xã hội',
    program: 'Phó Hiệu Trưởng kiêm GV Bộ môn Toán (12A1, 10A1)',
    campus: 'AuthShield-LMS Hà Nội',
    badges: ['Kiêm nhiệm', 'Biên chế', 'ACR-S2'],
    decisions: [
      { code: 'QĐ-2025-102', date: '01/08/2025', title: 'Quyết định bổ nhiệm Phó Hiệu Trưởng phụ trách Chuyên môn', status: 'Hiệu lực' },
      { code: 'PC-2026-019', date: '28/08/2026', title: 'Phân công giảng dạy môn Toán lớp 12A1, 10A1 (No-Duplication)', status: 'Đã ký S3' },
    ],
  },
  gv_thinh_giang_01: {
    code: 'GV-TA-08',
    dob: '05/11/1988',
    gender: 'Nữ',
    address: 'Số 18 Hoàng Quốc Việt, Cầu Giấy, Thành phố Hà Nội',
    telephone: '0977334455',
    identityNumber: '001088031209',
    dateIssue: '20/05/2021',
    placeIssue: 'Cục cảnh sát quản lý hành chính về trật tự xã hội',
    program: 'Giáo viên Thỉnh giảng Tiếng Anh · Lớp 12A1',
    campus: 'AuthShield-LMS Hà Nội',
    badges: ['Thỉnh giảng', 'Hợp đồng', 'HK1-2026'],
    decisions: [
      { code: 'PC-2026-042', date: '28/08/2026', title: 'Phân công giảng dạy Tiếng Anh lớp 12A1 (Hợp đồng thỉnh giảng)', status: 'Hiệu lực' },
    ],
  },
  hieu_truong_01: {
    code: 'BGH-001',
    dob: '19/04/1975',
    gender: 'Nam',
    address: 'Số 12 Lý Thường Kiệt, Hoàn Kiếm, Thành phố Hà Nội',
    telephone: '0904556677',
    identityNumber: '001175009911',
    dateIssue: '08/03/2021',
    placeIssue: 'Cục cảnh sát quản lý hành chính về trật tự xã hội',
    program: 'Hiệu Trưởng · Chủ tịch Hội đồng Khoa học & Ký số S3',
    campus: 'AuthShield-LMS Hà Nội',
    badges: ['Ban Giám hiệu', 'Checker', 'Ký số S3'],
    decisions: [
      { code: 'QĐ-SO-2024-09', date: '15/07/2024', title: 'Quyết định bổ nhiệm Hiệu Trưởng & Cấp chứng thư số HSM S3', status: 'Hiệu lực' },
    ],
  },
  admin_root: {
    code: 'ADM-001',
    dob: '27/02/1990',
    gender: 'Nam',
    address: 'Trung tâm Dữ liệu & An toàn Thông tin, Nam Từ Liêm, Hà Nội',
    telephone: '0966889900',
    identityNumber: '001090051122',
    dateIssue: '14/07/2021',
    placeIssue: 'Cục cảnh sát quản lý hành chính về trật tự xã hội',
    program: 'Quản trị Hệ thống & Kiểm toán WORM (SoD-01/03)',
    campus: 'AuthShield-LMS Hà Nội',
    badges: ['Admin', 'Kỹ thuật', 'SoD-01'],
    decisions: [
      { code: 'QĐ-IT-2026-01', date: '02/01/2026', title: 'Ủy quyền quản trị hạ tầng Zero Trust (cấm can thiệp điểm số)', status: 'Hiệu lực' },
    ],
  },
};

export const UserProfileView: React.FC<UserProfileViewProps> = ({
  session,
  onBackHome,
}) => {
  const [showDecisions, setShowDecisions] = useState(false);
  const meta = PROFILE_META_BY_USER[session.username] || PROFILE_META_BY_USER.hs_nguyen_an_12a1;
  const displayName = session.full_name.split('(')[0].trim();

  return (
    <div className="space-y-5">
      {/* Clean Breadcrumb */}
      <div className="flex items-center gap-2 text-xs">
        <button
          type="button"
          onClick={onBackHome}
          className="font-medium text-[#2563EB] hover:underline"
        >
          Trang chính
        </button>
        <span className="text-slate-400">/</span>
        <span className="font-semibold text-slate-700">{meta.campus}</span>
      </div>

      {/* Main Profile Card */}
      <div className="edu-card p-6 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          {/* Left Identity Summary */}
          <div className="lg:col-span-5 flex flex-col sm:flex-row items-center sm:items-start gap-5 lg:border-r lg:border-slate-200 lg:pr-6">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-[#DCE7F5] bg-[#EFF6FF] text-2xl font-bold text-[#2563EB]">
              {displayName.slice(0, 2).toUpperCase()}
            </div>

            <div className="text-center sm:text-left min-w-0">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">{displayName}</h2>
              <div className="mt-1 font-mono text-sm font-semibold text-[#2563EB]">
                {meta.code}
              </div>

              <div className="mt-3 flex flex-wrap justify-center sm:justify-start gap-1.5">
                <StatusPill tone="primary">{meta.badges[0]}</StatusPill>
                <StatusPill tone="success">{meta.badges[1]}</StatusPill>
                <StatusPill tone="neutral">{meta.badges[2]}</StatusPill>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-600">{meta.program}</p>
            </div>
          </div>

          {/* Right Info Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            <div className="divide-y divide-slate-100">
              <div className="flex items-start gap-3 py-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Ngày sinh</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">{meta.dob}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 py-3">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Giới tính</div>
                  <div className="mt-0.5 text-xs text-slate-500">{meta.gender}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 py-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Địa chỉ liên hệ</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{meta.address}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 py-3">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Số điện thoại</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">{meta.telephone}</div>
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="flex items-start gap-3 py-3">
                <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Số CCCD / Định danh</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">{meta.identityNumber}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 py-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Ngày cấp</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">{meta.dateIssue}</div>
                </div>
              </div>

              <div className="flex items-start gap-3 py-3">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7]" />
                <div>
                  <div className="text-xs font-semibold text-slate-900">Nơi cấp</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{meta.placeIssue}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Decisions Section */}
      <div>
        <button
          type="button"
          onClick={() => setShowDecisions((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#BFDBFE] bg-white px-4 py-2 text-xs font-semibold text-[#2563EB] transition hover:bg-[#EFF6FF]"
        >
          <FileText className="h-4 w-4" />
          <span>{showDecisions ? 'Ẩn Quyết định liên quan' : 'Xem Quyết định & Phân công liên quan'}</span>
        </button>

        {showDecisions && (
          <div className="mt-3 overflow-hidden edu-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F8FD] text-slate-600 border-b border-[#DCE7F5]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Số Quyết định</th>
                    <th className="px-4 py-2.5 font-semibold">Ngày ký</th>
                    <th className="px-4 py-2.5 font-semibold">Nội dung</th>
                    <th className="px-4 py-2.5 font-semibold">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {meta.decisions.map((d) => (
                    <tr key={d.code} className="hover:bg-[#F8FBFF]">
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#2563EB]">{d.code}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{d.date}</td>
                      <td className="px-4 py-2.5 text-slate-700">{d.title}</td>
                      <td className="px-4 py-2.5">
                        <StatusPill tone="success">{d.status}</StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
