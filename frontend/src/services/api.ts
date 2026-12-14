/**
 * AuthShield-LMS Contract-First API Service, 28-Screen Master Sitemap & PEP Interceptor
 * Mapped 1:1 to Google Docs Web UI/UX & Screen Specification:
 * - Zone 0 (PUBLIC / AUTH): SCR-AUTH-01 .. SCR-AUTH-04 (4 screens)
 * - Zone 1 (ADMIN):         SCR-ADM-01  .. SCR-ADM-06  (6 screens)
 * - Zone 2 (BOARD):         SCR-BRD-01  .. SCR-BRD-06  (6 screens)
 * - Zone 3 (TEACHER):       SCR-TCH-01  .. SCR-TCH-06  (6 screens)
 * - Zone 4 (STUDENT):       SCR-STU-01  .. SCR-STU-06  (6 screens)
 */

export type WorkspaceScope = 'ADMIN' | 'BOARD' | 'TEACHER' | 'STUDENT';
export type AcrLevel = 'S1' | 'S2' | 'S3';

export type ScreenCode =
  | 'SCR-AUTH-01'
  | 'SCR-AUTH-02'
  | 'SCR-AUTH-03'
  | 'SCR-AUTH-04'
  | 'SCR-ADM-01'
  | 'SCR-ADM-02'
  | 'SCR-ADM-03'
  | 'SCR-ADM-04'
  | 'SCR-ADM-05'
  | 'SCR-ADM-06'
  | 'SCR-BRD-01'
  | 'SCR-BRD-02'
  | 'SCR-BRD-03'
  | 'SCR-BRD-04'
  | 'SCR-BRD-05'
  | 'SCR-BRD-06'
  | 'SCR-TCH-01'
  | 'SCR-TCH-02'
  | 'SCR-TCH-03'
  | 'SCR-TCH-04'
  | 'SCR-TCH-05'
  | 'SCR-TCH-06'
  | 'SCR-STU-01'
  | 'SCR-STU-02'
  | 'SCR-STU-03'
  | 'SCR-STU-04'
  | 'SCR-STU-05'
  | 'SCR-STU-06';

export interface ScreenDefinition {
  code: ScreenCode;
  route: string;
  title: string;
  shortTitle: string;
  zone: 'AUTH' | WorkspaceScope;
  useCases: string;
  tables: string;
  requiredAcr: AcrLevel;
  securityNote: string;
  homeroomOnly?: boolean;
}

export const MASTER_SITEMAP_28: ScreenDefinition[] = [
  // PHÂN KHU 0: CỔNG XÁC THỰC TẬP TRUNG (4 TRANG)
  {
    code: 'SCR-AUTH-01',
    route: '/auth/login',
    title: 'Đăng nhập Tập trung SSO, Liên kết VNeID & Cảnh báo Khóa Lũy Tiến',
    shortTitle: 'Đăng nhập SSO & VNeID',
    zone: 'AUTH',
    useCases: 'UC-01',
    tables: 'users, auth_sessions',
    requiredAcr: 'S1',
    securityNote: 'Hiển thị đồng hồ đếm ngược khi bị khóa lũy tiến HTTP 423 Locked',
  },
  {
    code: 'SCR-AUTH-02',
    route: '/auth/mfa-challenge',
    title: 'Xác thực Đa yếu tố MFA S2 & Chọn Góc làm việc Mặc định',
    shortTitle: 'Xác thực MFA S2 & Switcher',
    zone: 'AUTH',
    useCases: 'UC-02, UC-04',
    tables: 'step_up_challenges, auth_sessions',
    requiredAcr: 'S2',
    securityNote: 'Nâng cấp acr = S2 (TOTP/SMS); chọn Góc làm việc ban đầu cho Người kiêm nhiệm',
  },
  {
    code: 'SCR-AUTH-03',
    route: '/auth/self-service',
    title: 'Cổng Tự Phục Vụ, Đổi Mật Khẩu Tạm Thời & Thiết Lập MFA/Chứng Thư Số',
    shortTitle: 'Tự phục vụ & Chứng thư số',
    zone: 'AUTH',
    useCases: 'UC-03, UC-ADM-07',
    tables: 'users',
    requiredAcr: 'S2',
    securityNote: 'Cưỡng chế đổi MK khi must_change_password = TRUE; đăng ký FIDO2 & Soft-HSM',
  },
  {
    code: 'SCR-AUTH-04',
    route: '/auth/sessions',
    title: 'Quản Lý Thiết Bị Tin Cậy, Thu Hồi Phiên & Lịch Sử Workspace Switcher',
    shortTitle: 'Thiết bị & Lịch sử Switcher',
    zone: 'AUTH',
    useCases: 'UC-03, UC-04',
    tables: 'auth_sessions, workspace_switch_logs',
    requiredAcr: 'S2',
    securityNote: 'Thu hồi phiên từ xa qua Redis Blacklist; tra cứu lịch sử BOARD <-> TEACHER',
  },

  // PHÂN KHU 1: QUẢN TRỊ VIÊN HỆ THỐNG - ADMIN (6 TRANG)
  {
    code: 'SCR-ADM-01',
    route: '/admin/academic-years',
    title: 'Cấu Hình Năm Học, Học Kỳ & Thiết Lập Mốc Thời Hạn Khóa Sổ',
    shortTitle: 'Năm học & Mốc khóa sổ',
    zone: 'ADMIN',
    useCases: 'UC-05, UC-ADM-01, UC-ADM-04',
    tables: 'academic_years, semesters',
    requiredAcr: 'S2',
    securityNote: 'acr = S2; ghi vết WORM Audit khi chỉnh mốc khóa sổ',
  },
  {
    code: 'SCR-ADM-02',
    route: '/admin/curriculum-grading',
    title: 'Thiết Lập Khối Lớp, Môn Học Chuẩn MOET & Cấu Hình Quy Chế Tính Điểm',
    shortTitle: 'Khối lớp, Môn & Biểu điểm',
    zone: 'ADMIN',
    useCases: 'UC-05, UC-ADM-02, UC-ADM-03',
    tables: 'grade_levels, classes, subjects, grading_policies',
    requiredAcr: 'S2',
    securityNote: 'Cấu hình trọng số 1-1-2-3 & phạt nộp muộn 10%',
  },
  {
    code: 'SCR-ADM-03',
    route: '/admin/users-roles',
    title: 'Quản Trị Tài Khoản, Mở Khóa Lũy Tiến & Gán Vai Trò / Kiêm Nhiệm',
    shortTitle: 'Tài khoản & Gán Role (S3)',
    zone: 'ADMIN',
    useCases: 'UC-06, UC-ADM-05..08',
    tables: 'users, roles, user_roles, teacher_profiles',
    requiredAcr: 'S3',
    securityNote: 'Bắt buộc acr = S3 (Ký HSM) khi lưu phân quyền; không tạo Role rác',
  },
  {
    code: 'SCR-ADM-04',
    route: '/admin/batch-operations',
    title: 'Trung Tâm Nhập/Xuất Excel Hàng Loạt & Tự Động Xếp Lớp / Luân Chuyển',
    shortTitle: 'Nhập/Xuất Excel & Xếp lớp',
    zone: 'ADMIN',
    useCases: 'UC-07, UC-ADM-09..10, UC-ADM-12',
    tables: 'batch_import_export_jobs, class_enrollments',
    requiredAcr: 'S2',
    securityNote: 'Kiểm tra Validation Preview & mã băm SHA-256 tệp Excel',
  },
  {
    code: 'SCR-ADM-05',
    route: '/admin/backups',
    title: 'Quản Lý Sao Lưu (Backup), Phục Hồi CSDL & Giám Sát Hạ Tầng',
    shortTitle: 'Sao lưu & Phục hồi CSDL',
    zone: 'ADMIN',
    useCases: 'UC-ADM-11',
    tables: 'batch_import_export_jobs',
    requiredAcr: 'S3',
    securityNote: 'acr = S2 khi Backup; bắt buộc Step-Up S3 khi Phục hồi (Restore)',
  },
  {
    code: 'SCR-ADM-06',
    route: '/admin/audit-and-integrations',
    title: 'Tra Cứu Nhật Ký Kiểm Toán Bất Biến (WORM) & Cấu Hình Cổng Ngoại Vi',
    shortTitle: 'Nhật ký WORM & Ngoại vi',
    zone: 'ADMIN',
    useCases: 'UC-08, UC-ADM-13..16',
    tables: 'audit_logs, external_integrations',
    requiredAcr: 'S3',
    securityNote: 'SoD-03 Read-only WORM Chain Verifier; acr = S3 cấu hình ngoại vi',
  },

  // PHÂN KHU 2: BAN LÃNH ĐẠO - BOARD (6 TRANG)
  {
    code: 'SCR-BRD-01',
    route: '/board/dashboard',
    title: 'Dashboard Giám Sát Điều Hành Toàn Trường (Sĩ Số, Chuyên Cần, Phổ Điểm)',
    shortTitle: 'Dashboard Điều hành',
    zone: 'BOARD',
    useCases: 'UC-09, UC-BRD-01..03',
    tables: 'period_attendances, exam_grade_sheets, exam_grades',
    requiredAcr: 'S2',
    securityNote: 'Tầm nhìn toàn trường; giám sát tiến độ khóa sổ S3 các khối lớp',
  },
  {
    code: 'SCR-BRD-02',
    route: '/board/profiles-directory',
    title: 'Tra Cứu Toàn Diện Hồ Sơ Học Sinh 360° & Đánh Giá Nhân Sự Giáo Viên',
    shortTitle: 'Hồ sơ HS & Đánh giá GV',
    zone: 'BOARD',
    useCases: 'UC-BRD-04, UC-BRD-09',
    tables: 'student_profiles, teacher_profiles',
    requiredAcr: 'S2',
    securityNote: 'Tra cứu 360 độ học sinh & xếp loại viên chức giáo viên',
  },
  {
    code: 'SCR-BRD-03',
    route: '/board/approvals-schedule-budget',
    title: 'Phê Duyệt Thời Khóa Biểu Toàn Trường & Duyệt Dự Trù Cơ Sở Vật Chất',
    shortTitle: 'Duyệt TKB (S3) & Dự trù CSVC',
    zone: 'BOARD',
    useCases: 'UC-10, UC-BRD-05, UC-BRD-10',
    tables: 'teaching_assignments, facility_budget_requests',
    requiredAcr: 'S3',
    securityNote: 'Ký số S3 duyệt TKB làm nguồn dữ liệu gốc cho bộ lọc Anti-IDOR',
  },
  {
    code: 'SCR-BRD-04',
    route: '/board/grade-appeals',
    title: 'Trung Tâm Phê Duyệt Mở Khóa Sửa Điểm (Checker - Mở Cửa Sổ 24 Giờ)',
    shortTitle: 'Duyệt Mở khóa Điểm (Checker)',
    zone: 'BOARD',
    useCases: 'UC-11, UC-BRD-06',
    tables: 'grade_appeals, exam_grades, audit_logs',
    requiredAcr: 'S3',
    securityNote: 'Chốt chặn SoD-02 (maker_id != checker_id) + Step-Up S3 + Mở khóa 24h',
  },
  {
    code: 'SCR-BRD-05',
    route: '/board/digital-signatures',
    title: 'Ký Số Điện Tử Bảng Điểm Khóa, Học Bạ Điện Tử & Văn Bằng Tốt Nghiệp',
    shortTitle: 'Ký số Học bạ & Văn bằng (S3)',
    zone: 'BOARD',
    useCases: 'UC-12, UC-BRD-07..08',
    tables: 'exam_grade_sheets, digital_transcripts_diplomas',
    requiredAcr: 'S3',
    securityNote: 'Ký số Soft-HSM / PKI S3; bất biến vĩnh viễn sau khi ký',
  },
  {
    code: 'SCR-BRD-06',
    route: '/board/governance-and-moet',
    title: 'Giám Sát Học Phí, Ban Hành Thông Báo, Xử Lý Phản Ánh & Liên Thông MOET',
    shortTitle: 'Học phí, Thông báo & MOET',
    zone: 'BOARD',
    useCases: 'UC-13, UC-BRD-11..14',
    tables: 'tuition_invoices, school_announcements_feedbacks, moet_sync_reports',
    requiredAcr: 'S2',
    securityNote: 'Xuất gói XML/JSON chuẩn hóa đồng bộ CSDL Ngành Bộ/Sở GD&ĐT',
  },

  // PHÂN KHU 3: GIÁO VIÊN - TEACHER (6 TRANG)
  {
    code: 'SCR-TCH-01',
    route: '/teacher/schedule-and-logbook',
    title: 'Lịch Dạy Cá Nhân, Điểm Danh Tiết Học & Ghi Sổ Đầu Bài Điện Tử',
    shortTitle: 'Lịch dạy, Điểm danh & Sổ đầu bài',
    zone: 'TEACHER',
    useCases: 'UC-14, UC-TCH-01, UC-TCH-03',
    tables: 'teaching_assignments, class_logbooks, period_attendances',
    requiredAcr: 'S2',
    securityNote: 'Anti-IDOR: Chỉ hiển thị các tiết và lớp giáo viên được phân công',
  },
  {
    code: 'SCR-TCH-02',
    route: '/teacher/gradebook',
    title: 'Sổ Điểm Bộ Môn, Nhập Điểm Thành Phần & Ký Số S3 Khóa Bảng Điểm',
    shortTitle: 'Sổ điểm Bộ môn & Ký khóa S3',
    zone: 'TEACHER',
    useCases: 'UC-16, UC-TCH-02, UC-TCH-07',
    tables: 'exam_grade_sheets, exam_grades, grading_policies',
    requiredAcr: 'S3',
    securityNote: 'Anti-IDOR chặn lớp không dạy (12A2 -> 403); Ký số S3 khóa cứng bảng điểm',
  },
  {
    code: 'SCR-TCH-03',
    route: '/teacher/grade-appeals',
    title: 'Quản Lý Đơn Đề Nghị Mở Khóa Sửa Điểm (Maker Workflow - Hình 8)',
    shortTitle: 'Đơn xin Sửa điểm (Maker)',
    zone: 'TEACHER',
    useCases: 'UC-18, UC-TCH-08',
    tables: 'grade_appeals, exam_grades',
    requiredAcr: 'S2',
    securityNote: 'Đính kèm bài thi gốc lên MinIO/S3, sinh mã GA-2026-xxx & ghi vết WORM',
  },
  {
    code: 'SCR-TCH-04',
    route: '/teacher/lms-assignments',
    title: 'Kho Học Liệu Số, Giao Bài Tập Về Nhà & Chấm Bài Tập LMS',
    shortTitle: 'Học liệu, Giao & Chấm bài LMS',
    zone: 'TEACHER',
    useCases: 'UC-15, UC-TCH-04..06, UC-TCH-10',
    tables: 'learning_materials, assignments, assignment_submissions',
    requiredAcr: 'S2',
    securityNote: 'Ẩn hoàn toàn tài liệu Nội bộ Hội đồng đối với GV Thỉnh giảng (UC-TCH-10)',
  },
  {
    code: 'SCR-TCH-05',
    route: '/teacher/homeroom',
    title: 'Không Gian Đặc Quyền GV Chủ Nhiệm (Điểm Toàn Lớp, Hồ Sơ, Hạnh Kiểm, Đơn Nghỉ)',
    shortTitle: 'Không gian GV Chủ nhiệm',
    zone: 'TEACHER',
    useCases: 'UC-17, UC-TCH-11..14',
    tables: 'classes, exam_grades, conduct_And_contact_books, student_leave_requests',
    requiredAcr: 'S2',
    securityNote: 'Anti-IDOR Homeroom Check: Chỉ mở cho classes.homeroom_teacher_id',
    homeroomOnly: true,
  },
  {
    code: 'SCR-TCH-06',
    route: '/teacher/contact-books-and-qa',
    title: 'Xuất Sổ Liên Lạc Điện Tử Gửi Phụ Huynh & Hộp Thư Hỏi Đáp Học Tập',
    shortTitle: 'Sổ liên lạc & Hỏi đáp Q&A',
    zone: 'TEACHER',
    useCases: 'UC-17, UC-TCH-15, UC-STU-09',
    tables: 'conduct_And_contact_books, teacher_student_qa',
    requiredAcr: 'S2',
    securityNote: 'Phát hành Sổ liên lạc PDF hàng loạt qua SMS Brandname / Zalo ZNS',
  },

  // PHÂN KHU 4: HỌC SINH - STUDENT (6 TRANG)
  {
    code: 'SCR-STU-01',
    route: '/student/dashboard',
    title: 'Dashboard Học Tập Cá Nhân, Hồ Sơ Lý Lịch, Thời Khóa Biểu & Lịch Thi',
    shortTitle: 'Dashboard, Hồ sơ & TKB',
    zone: 'STUDENT',
    useCases: 'UC-19, UC-STU-01..02',
    tables: 'student_profiles, class_enrollments, teaching_assignments',
    requiredAcr: 'S1',
    securityNote: 'Gateway Anti-IDOR Guard: Cưỡng chế tuyệt đối student_id == token.sub',
  },
  {
    code: 'SCR-STU-02',
    route: '/student/grades-and-conduct',
    title: 'Tra Cứu Bảng Điểm Các Môn, Tổng Kết Học Kỳ & Đánh Giá Hạnh Kiểm',
    shortTitle: 'Bảng điểm & Hạnh kiểm',
    zone: 'STUDENT',
    useCases: 'UC-19, UC-STU-03, UC-STU-05',
    tables: 'exam_grades, conduct_And_contact_books, digital_transcripts_diplomas',
    requiredAcr: 'S1',
    securityNote: 'Không có ô chọn student_id; chặn mọi truy vấn chéo sang học sinh khác',
  },
  {
    code: 'SCR-STU-03',
    route: '/student/attendance-and-leave',
    title: 'Tra Cứu Lịch Sử Điểm Danh Từng Tiết & Gửi Đơn Xin Nghỉ Học Điện Tử',
    shortTitle: 'Điểm danh & Đơn xin nghỉ',
    zone: 'STUDENT',
    useCases: 'UC-19, UC-22, UC-STU-04, UC-STU-10',
    tables: 'period_attendances, student_leave_requests',
    requiredAcr: 'S1',
    securityNote: 'Gửi đơn xin nghỉ kèm giấy xác nhận y tế trực tiếp tới GV Chủ nhiệm',
  },
  {
    code: 'SCR-STU-04',
    route: '/student/lms-homework',
    title: 'Kho Học Liệu Số & Nộp Bài Tập Về Nhà (Kiểm Soát Lượt Nộp & Phạt Muộn)',
    shortTitle: 'Học liệu & Nộp bài tập',
    zone: 'STUDENT',
    useCases: 'UC-20, UC-STU-06..07',
    tables: 'learning_materials, assignments, assignment_submissions',
    requiredAcr: 'S1',
    securityNote: 'Khóa nút nộp khi attempts >= max_attempts; tự động trừ 10% phạt muộn + SHA-256',
  },
  {
    code: 'SCR-STU-05',
    route: '/student/quizzes-and-qa',
    title: 'Làm Bài Kiểm Tra Trực Tuyến & Đặt Câu Hỏi Trao Đổi Với Giáo Viên',
    shortTitle: 'Kiểm tra Online & Hỏi đáp',
    zone: 'STUDENT',
    useCases: 'UC-20, UC-22, UC-STU-08..09',
    tables: 'assignments, teacher_student_qa',
    requiredAcr: 'S1',
    securityNote: 'Đồng hồ đếm ngược tự động thu bài khi hết giờ',
  },
  {
    code: 'SCR-STU-06',
    route: '/student/tuition-payments',
    title: 'Theo Dõi Công Nợ Học Phí, Thanh Toán VNPAY/MoMo & Tải Biên Lai Điện Tử',
    shortTitle: 'Học phí VNPAY & Biên lai',
    zone: 'STUDENT',
    useCases: 'UC-21, UC-STU-11..13',
    tables: 'tuition_invoices, tuition_payments',
    requiredAcr: 'S2',
    securityNote: 'Bắt buộc Step-Up ACR = S2 khi bấm Thanh toán; đối soát Webhook HMAC-SHA256',
  },
];

export const DEFAULT_SCREEN_BY_SCOPE: Record<WorkspaceScope, ScreenCode> = {
  ADMIN: 'SCR-ADM-01',
  BOARD: 'SCR-BRD-01',
  TEACHER: 'SCR-TCH-02',
  STUDENT: 'SCR-STU-01',
};

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  error_code: string;
  traceId: string;
}

export interface UserSession {
  user_id: string;
  username: string;
  full_name: string;
  email: string;
  phone_number?: string;
  vneid_identifier: string;
  roles: string[];
  active_scope: WorkspaceScope;
  current_acr: AcrLevel;
  assigned_classes: string[];
  homeroom_class: string | null;
  teacher_type: 'REGULAR' | 'VISITING' | null;
  contract_end_date: string | null;
  can_view_internal_council_docs: boolean;
  must_change_password?: boolean;
  hsm_key_alias?: string | null;
  failed_login_count?: number;
  account_status?: 'ACTIVE' | 'TEMP_LOCKED' | 'PERM_LOCKED';
  access_token: string;
  s3_signature?: string;
  login_portal?: 'STAFF_STUDENT' | 'PARENTS';
  linked_student_code?: string;
}

export interface StudentGradeRow {
  student_id: string;
  student_code: string;
  full_name: string;
  tx1: number;
  tx2: number;
  exempt_tx2: boolean;
  midterm: number;
  final_exam: number;
  average_score: number;
  academic_rank: 'GIOI' | 'KHA' | 'TRUNG_BINH' | 'YEU';
  conduct_grade: string;
  attendance_present: string;
  status: 'DRAFT' | 'LOCKED_S3' | 'UNLOCKED_FOR_EDIT';
}

export interface GradeAppealItem {
  appeal_code: string;
  grade_sheet_id: string;
  class_id: string;
  subject_name?: string;
  student_code: string;
  student_name: string;
  score_component: string;
  old_score: number;
  proposed_new_score: number;
  reason: string;
  evidence_file_uri: string;
  maker_id: string;
  maker_username: string;
  maker_s3_sig: string;
  checker_id: string | null;
  checker_s3_sig: string | null;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'COMPLETED_EDIT' | 'EXPIRED_WINDOW';
  unlock_window_hours: number;
  unlock_expires_at: string | null;
  created_at: string;
}

export interface WormAuditEntry {
  id: number;
  actor_user_id: string;
  actor_role: string;
  acr_level: AcrLevel;
  subsystem_code: string;
  use_case_code: string;
  action_type: string;
  target_table: string;
  target_record_id: string;
  before_state?: Record<string, unknown>;
  after_state: Record<string, unknown>;
  prev_hmac_hash: string;
  entry_hmac_hash: string;
  client_ip?: string;
  created_at: string;
}

const MOCKER_BASE_URL = 'http://127.0.0.1:18080';

export const PRESET_ACCOUNTS: Record<string, UserSession> = {
  gv_kiem_pho_ht_01: {
    user_id: '8f14e45f-ceea-467a-a830-15b3a7490101',
    username: 'gv_kiem_pho_ht_01',
    full_name: 'TS. Nguyễn Văn Minh (Phó HT kiêm GV Toán)',
    email: 'minh.nv@authshield.edu.vn',
    phone_number: '098***456',
    vneid_identifier: 'VNEID-001085019283',
    roles: ['ROLE_BOARD', 'ROLE_TEACHER'],
    active_scope: 'TEACHER',
    current_acr: 'S2',
    assigned_classes: ['12A1', '10A1'],
    homeroom_class: '12A1',
    teacher_type: 'REGULAR',
    contract_end_date: null,
    can_view_internal_council_docs: true,
    must_change_password: false,
    hsm_key_alias: 'HSM-PKI-MINHNV-2026',
    failed_login_count: 0,
    account_status: 'ACTIVE',
    access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.gv_kiem_pho_ht_01.TEACHER.S2',
  },
  hieu_truong_01: {
    user_id: '22222222-3333-4444-5555-666666666602',
    username: 'hieu_truong_01',
    full_name: 'NGƯT. Trần Quốc Tuấn (Hiệu Trưởng - Checker S3)',
    email: 'hieutruong@authshield.edu.vn',
    phone_number: '090***111',
    vneid_identifier: 'VNEID-001075009988',
    roles: ['ROLE_BOARD'],
    active_scope: 'BOARD',
    current_acr: 'S2',
    assigned_classes: [],
    homeroom_class: null,
    teacher_type: null,
    contract_end_date: null,
    can_view_internal_council_docs: true,
    must_change_password: false,
    hsm_key_alias: 'HSM-PKI-PRINCIPAL-S3',
    failed_login_count: 0,
    account_status: 'ACTIVE',
    access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.hieu_truong_01.BOARD.S2',
  },
  gv_thinh_giang_01: {
    user_id: '33333333-4444-5555-6666-777777777703',
    username: 'gv_thinh_giang_01',
    full_name: 'ThS. Phạm Thu Hương (GV Thỉnh giảng Tiếng Anh)',
    email: 'huong.pt@visiting.edu.vn',
    phone_number: '097***234',
    vneid_identifier: 'VNEID-001092004455',
    roles: ['ROLE_TEACHER'],
    active_scope: 'TEACHER',
    current_acr: 'S2',
    assigned_classes: ['12A1'],
    homeroom_class: null,
    teacher_type: 'VISITING',
    contract_end_date: '2027-05-30',
    can_view_internal_council_docs: false,
    must_change_password: true,
    hsm_key_alias: 'HSM-PKI-VISITING-01',
    failed_login_count: 3,
    account_status: 'ACTIVE',
    access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.gv_thinh_giang_01.TEACHER.S2',
  },
  admin_root: {
    user_id: '11111111-2222-3333-4444-555555555501',
    username: 'admin_root',
    full_name: 'Kỹ sư Lê Hoàng Nam (Quản trị viên Hệ thống)',
    email: 'admin@authshield.edu.vn',
    phone_number: '091***889',
    vneid_identifier: 'VNEID-001090001122',
    roles: ['ROLE_ADMIN'],
    active_scope: 'ADMIN',
    current_acr: 'S2',
    assigned_classes: [],
    homeroom_class: null,
    teacher_type: null,
    contract_end_date: null,
    can_view_internal_council_docs: true,
    must_change_password: false,
    hsm_key_alias: 'HSM-PKI-ADMIN-ROOT',
    failed_login_count: 0,
    account_status: 'ACTIVE',
    access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.admin_root.ADMIN.S2',
  },
  hs_nguyen_an_12a1: {
    user_id: '44444444-5555-6666-7777-888888888804',
    username: 'hs_nguyen_an_12a1',
    full_name: 'Nguyễn Hải An (Học sinh lớp 12A1 - Mã HS001)',
    email: 'an.nh.12a1@student.authshield.edu.vn',
    phone_number: '093***789',
    vneid_identifier: 'VNEID-001208007766',
    roles: ['ROLE_STUDENT'],
    active_scope: 'STUDENT',
    current_acr: 'S1',
    assigned_classes: ['12A1'],
    homeroom_class: '12A1',
    teacher_type: null,
    contract_end_date: null,
    can_view_internal_council_docs: false,
    must_change_password: false,
    hsm_key_alias: null,
    failed_login_count: 0,
    account_status: 'ACTIVE',
    access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.hs_nguyen_an_12a1.STUDENT.S1',
    login_portal: 'STAFF_STUDENT',
  },
  ph_nguyen_van_hai: {
    user_id: '55555555-6666-7777-8888-999999999905',
    username: 'ph_nguyen_van_hai',
    full_name: 'Ông Nguyễn Văn Hải (Phụ huynh HS Nguyễn Hải An - 12A1)',
    email: 'hai.nv.parent@gmail.com',
    phone_number: '0912345678',
    vneid_identifier: 'VNEID-001078005544',
    roles: ['ROLE_STUDENT'],
    active_scope: 'STUDENT',
    current_acr: 'S2',
    assigned_classes: ['12A1'],
    homeroom_class: '12A1',
    teacher_type: null,
    contract_end_date: null,
    can_view_internal_council_docs: false,
    must_change_password: false,
    hsm_key_alias: null,
    failed_login_count: 0,
    account_status: 'ACTIVE',
    access_token: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.ph_nguyen_van_hai.PARENTS.S2',
    login_portal: 'PARENTS',
    linked_student_code: 'HS001',
  },
};

export function calculateGradeLocal(tx1: number, tx2: number, exemptTx2: boolean, midterm: number, finalExam: number) {
  const total = exemptTx2 ? tx1 + 2 * midterm + 3 * finalExam : tx1 + tx2 + 2 * midterm + 3 * finalExam;
  const denom = exemptTx2 ? 6 : 7;
  const avg = Math.round((total / denom + Number.EPSILON) * 10) / 10;
  const comps = exemptTx2 ? [tx1, midterm, finalExam] : [tx1, tx2, midterm, finalExam];
  const minScore = Math.min(...comps);
  let rank: 'GIOI' | 'KHA' | 'TRUNG_BINH' | 'YEU' = 'YEU';
  if (avg >= 8.0 && minScore >= 6.5) rank = 'GIOI';
  else if (avg >= 6.5 && minScore >= 5.0) rank = 'KHA';
  else if (avg >= 5.0 && minScore >= 3.5) rank = 'TRUNG_BINH';
  return { average_score: avg, academic_rank: rank };
}

export async function callMockerApi<T>(
  path: string,
  session: UserSession,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data?: T; problem?: ProblemDetail; fromLiveMocker: boolean }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
    'X-Workspace-Context': session.active_scope,
    'X-Auth-ACR': session.current_acr,
    'X-Assigned-Classes': session.assigned_classes.join(','),
    ...(session.s3_signature ? { 'X-StepUp-Signature': session.s3_signature } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  try {
    const resp = await fetch(`${MOCKER_BASE_URL}${path}`, {
      ...options,
      headers,
    });
    const json = await resp.json();
    if (!resp.ok) {
      return { ok: false, status: resp.status, problem: json as ProblemDetail, fromLiveMocker: true };
    }
    return { ok: true, status: resp.status, data: json as T, fromLiveMocker: true };
  } catch {
    return simulateContractFallback<T>(path, session, options);
  }
}

function makeFallbackProblem(status: number, title: string, detail: string, error_code: string): ProblemDetail {
  const rand = Math.random().toString(16).substring(2, 14);
  return {
    type: `https://authshield.edu.vn/errors/${error_code.toLowerCase()}`,
    title,
    status,
    detail,
    error_code,
    traceId: `tr-${rand}`,
  };
}

function simulateContractFallback<T>(
  path: string,
  session: UserSession,
  options: RequestInit
): { ok: boolean; status: number; data?: T; problem?: ProblemDetail; fromLiveMocker: boolean } {
  const body = options.body ? JSON.parse(String(options.body)) : {};

  if (path === '/api/auth/login' && body.password === 'wrong_lockout') {
    return {
      ok: false,
      status: 423,
      problem: makeFallbackProblem(
        423,
        'Account Temporarily Locked (SCR-AUTH-01 Progressive Lockout)',
        `Tài khoản '${body.username}' đã nhập sai mật khẩu quá ngưỡng và bị khóa lũy tiến 15 phút (HTTP 423 Locked).`,
        'ACCOUNT_PROGRESSIVE_LOCKED'
      ),
      fromLiveMocker: false,
    };
  }

  if (path.startsWith('/api/v1/classes/') && path.endsWith('/grades')) {
    const classId = path.split('/')[4];
    if (session.active_scope === 'ADMIN') {
      return {
        ok: false,
        status: 403,
        problem: makeFallbackProblem(
          403,
          'SoD-01 Admin Grade Isolation',
          'SOD_01_VIOLATION: Quản trị viên hệ thống (ADMIN) bị cách ly hoàn toàn khỏi dữ liệu điểm số!',
          'SOD_01_ADMIN_ISOLATION'
        ),
        fromLiveMocker: false,
      };
    }
    if (!session.assigned_classes.includes(classId)) {
      return {
        ok: false,
        status: 403,
        problem: makeFallbackProblem(
          403,
          'Anti-IDOR Data Scope Blocked',
          `Chặn Anti-IDOR (Hình 7 Bước 26): Giáo viên '${session.full_name}' không được phân công giảng dạy lớp '${classId}'!`,
          'UNIT_SCOPE_FORBIDDEN'
        ),
        fromLiveMocker: false,
      };
    }
  }

  if (path === '/api/v1/board/appeals/approve') {
    if (session.current_acr !== 'S3') {
      return {
        ok: false,
        status: 403,
        problem: makeFallbackProblem(
          403,
          'Step-Up S3 Required',
          'Phê duyệt mở khóa sửa điểm (SCR-BRD-04 / UC-BRD-06) bắt buộc xác thực chữ ký số mức ACR=S3 (Soft-HSM / FIDO2).',
          'STEP_UP_S3_REQUIRED'
        ),
        fromLiveMocker: false,
      };
    }
    if (body.checker_id === '8f14e45f-ceea-467a-a830-15b3a7490101') {
      return {
        ok: false,
        status: 403,
        problem: makeFallbackProblem(
          403,
          'SoD-02 Maker-Checker Violation',
          'Vi phạm nguyên tắc Phân tách nhiệm vụ SoD-02 (CHECK maker_id != checker_id): Người tạo đơn (Maker) không được tự phê duyệt (Checker) đơn của chính mình!',
          'SOD_02_MAKER_EQUALS_CHECKER'
        ),
        fromLiveMocker: false,
      };
    }
  }

  if (path.includes('studentCode=HS002')) {
    return {
      ok: false,
      status: 403,
      problem: makeFallbackProblem(
        403,
        'Student Anti-IDOR Guard',
        "Gateway Anti-IDOR Guard: Học sinh 'HS001' bị chặn truy cập hồ sơ/điểm của học sinh khác ('HS002')!",
        'STUDENT_IDOR_FORBIDDEN'
      ),
      fromLiveMocker: false,
    };
  }

  return { ok: true, status: 200, data: body as T, fromLiveMocker: false };
}
