import React, { useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  Building2,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelRight,
  Settings,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_SCREEN_BY_SCOPE,
  GradeAppealItem,
  MASTER_SITEMAP_28,
  PRESET_ACCOUNTS,
  ProblemDetail,
  ScreenCode,
  StudentGradeRow,
  UserSession,
  WorkspaceScope,
  WormAuditEntry,
  calculateGradeLocal,
  callMockerApi,
} from './services/api';
import { StepUpS3Modal } from './components/common/StepUpS3Modal';
import { AkademiHeroDashboard } from './components/common/AkademiHeroDashboard';
import { AkademiRightDrawer } from './components/common/AkademiRightDrawer';
import { AlertFeedbackBanner } from './components/common/StateFeedback';
import { PageHeader } from './components/common/PageHeader';
import { UserProfileView } from './components/common/UserProfileView';
import { LoginPage } from './workspaces/auth/LoginPage';
import { AuthPortalZone } from './workspaces/auth/AuthPortalZone';
import { AdminWorkspace } from './workspaces/admin/AdminWorkspace';
import { BoardWorkspace } from './workspaces/board/BoardWorkspace';
import { TeacherWorkspace } from './workspaces/teacher/TeacherWorkspace';
import { StudentWorkspace } from './workspaces/student/StudentWorkspace';

const INITIAL_STUDENTS: StudentGradeRow[] = [
  {
    student_id: '44444444-5555-6666-7777-888888888804',
    student_code: 'HS001',
    full_name: 'Nguyễn Hải An',
    tx1: 8.5,
    tx2: 8.0,
    exempt_tx2: false,
    midterm: 8.5,
    final_exam: 9.0,
    average_score: 8.6,
    academic_rank: 'GIOI',
    conduct_grade: 'TỐT',
    attendance_present: '44/45 tiết',
    status: 'DRAFT',
  },
  {
    student_id: '44444444-5555-6666-7777-888888888805',
    student_code: 'HS002',
    full_name: 'Trần Minh Châu',
    tx1: 7.5,
    tx2: 7.0,
    exempt_tx2: false,
    midterm: 6.5,
    final_exam: 6.5,
    average_score: 6.7,
    academic_rank: 'KHA',
    conduct_grade: 'TỐT',
    attendance_present: '45/45 tiết',
    status: 'LOCKED_S3',
  },
  {
    student_id: '44444444-5555-6666-7777-888888888806',
    student_code: 'HS003',
    full_name: 'Lê Quốc Bảo',
    tx1: 8.0,
    tx2: 0.0,
    exempt_tx2: true,
    midterm: 8.0,
    final_exam: 8.0,
    average_score: 8.0,
    academic_rank: 'GIOI',
    conduct_grade: 'KHÁ',
    attendance_present: '43/45 tiết',
    status: 'DRAFT',
  },
  {
    student_id: '44444444-5555-6666-7777-888888888807',
    student_code: 'HS004',
    full_name: 'Phạm Hoàng Long',
    tx1: 4.5,
    tx2: 4.0,
    exempt_tx2: false,
    midterm: 4.5,
    final_exam: 4.5,
    average_score: 4.4,
    academic_rank: 'YEU',
    conduct_grade: 'ĐẠT',
    attendance_present: '40/45 tiết',
    status: 'DRAFT',
  },
];

const INITIAL_APPEALS: GradeAppealItem[] = [
  {
    appeal_code: 'GA-2026-089',
    grade_sheet_id: 'GS-2026-HK1-12A1-MATH',
    class_id: '12A1',
    student_code: 'HS002',
    student_name: 'Trần Minh Châu',
    score_component: 'FINAL_EXAM',
    old_score: 6.5,
    proposed_new_score: 8.0,
    reason: 'Chấm sót câu 4b hình học không gian (có biên bản chấm phúc khảo đính kèm)',
    evidence_file_uri: 's3://authshield-evidence/appeals/GA-2026-089-exam-paper.pdf',
    maker_id: '8f14e45f-ceea-467a-a830-15b3a7490101',
    maker_username: 'gv_kiem_pho_ht_01',
    maker_s3_sig: 'SIG-MAKER-S2-7721A9',
    checker_id: null,
    checker_s3_sig: null,
    status: 'PENDING_APPROVAL',
    unlock_window_hours: 24,
    unlock_expires_at: null,
    created_at: '2026-11-23T14:20:00+07:00',
  },
];

const INITIAL_WORM_LOGS: WormAuditEntry[] = [
  {
    id: 2,
    actor_user_id: '8f14e45f-ceea-467a-a830-15b3a7490101',
    actor_role: 'TEACHER',
    acr_level: 'S2',
    subsystem_code: 'PH4_EXAM',
    use_case_code: 'UC-TCH-08',
    action_type: 'CREATE_APPEAL_MAKER',
    target_table: 'grade_appeals',
    target_record_id: 'GA-2026-089',
    before_state: { pii_masked: true, old_score: 6.5 },
    after_state: { old_score: 6.5, proposed_new_score: 8.0, status: 'PENDING_APPROVAL' },
    prev_hmac_hash: '6f4b98d1a02c781239481029384710293847102938471029384710293847a1b2',
    entry_hmac_hash: '9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d',
    created_at: '2026-11-23T14:20:05Z',
  },
  {
    id: 1,
    actor_user_id: '11111111-2222-3333-4444-555555555501',
    actor_role: 'ADMIN',
    acr_level: 'S3',
    subsystem_code: 'PH1_AUTH',
    use_case_code: 'UC-ADM-08',
    action_type: 'ASSIGN_DUAL_ROLE',
    target_table: 'user_roles',
    target_record_id: 'gv_kiem_pho_ht_01',
    before_state: { pii_masked: true, roles: [] },
    after_state: { roles: ['ROLE_BOARD', 'ROLE_TEACHER'], no_role_duplication: true },
    prev_hmac_hash: '0000000000000000000000000000000000000000000000000000000000000000',
    entry_hmac_hash: '6f4b98d1a02c781239481029384710293847102938471029384710293847a1b2',
    created_at: '2026-11-23T08:00:00Z',
  },
];

export const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'AKADEMI_DASHBOARD' | 'SCREEN_DETAIL' | 'USER_PROFILE'>('SCREEN_DETAIL');
  const [showRightPanel, setShowRightPanel] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState<boolean>(false);

  const [session, setSession] = useState<UserSession>(PRESET_ACCOUNTS.gv_kiem_pho_ht_01);
  const [academicContext, setAcademicContext] = useState<string>('2026-2027-HK1');
  const [activeScreen, setActiveScreen] = useState<ScreenCode>('SCR-TCH-02');
  const [expandedZone, setExpandedZone] = useState<'AUTH' | WorkspaceScope | null>('TEACHER');

  const [selectedClassId, setSelectedClassId] = useState<string>('12A1');
  const [students, setStudents] = useState<StudentGradeRow[]>(INITIAL_STUDENTS);
  const [sheetLockedS3, setSheetLockedS3] = useState<boolean>(false);
  const [appeals, setAppeals] = useState<GradeAppealItem[]>(INITIAL_APPEALS);
  const [wormLogs, setWormLogs] = useState<WormAuditEntry[]>(INITIAL_WORM_LOGS);
  const [attemptsUsed, setAttemptsUsed] = useState<number>(1);
  const [tuitionPaid, setTuitionPaid] = useState<boolean>(false);

  const [stepUpModalOpen, setStepUpModalOpen] = useState<boolean>(false);
  const [stepUpTargetAcr, setStepUpTargetAcr] = useState<'S2' | 'S3'>('S3');
  const [stepUpContext, setStepUpContext] = useState<string>('GRADE_LOCK_S3');
  const [pendingStepUpCallback, setPendingStepUpCallback] = useState<(() => void) | null>(null);

  const [alertBanner, setAlertBanner] = useState<{
    type: 'success' | 'error';
    title: string;
    detail: string;
    traceId?: string;
    errorCode?: string;
  } | null>(null);

  const currentScreenDef =
    MASTER_SITEMAP_28.find((s) => s.code === activeScreen) || MASTER_SITEMAP_28[0];

  const pushWormLog = (
    useCaseCode: string,
    subsystemCode: string,
    actionType: string,
    targetTable: string,
    targetId: string,
    afterState: Record<string, unknown>
  ) => {
    setWormLogs((prev) => {
      const prevHash = prev[0]?.entry_hmac_hash || '0'.repeat(64);
      const nextId = (prev[0]?.id || 0) + 1;
      const randomHex = Array.from({ length: 64 }, () =>
        Math.floor(Math.random() * 16).toString(16)
      ).join('');
      const entry: WormAuditEntry = {
        id: nextId,
        actor_user_id: session.user_id,
        actor_role: session.active_scope,
        acr_level: session.current_acr,
        subsystem_code: subsystemCode,
        use_case_code: useCaseCode,
        action_type: actionType,
        target_table: targetTable,
        target_record_id: targetId,
        before_state: { pii_masked: true, compliance: 'ND-13/2023/ND-CP' },
        after_state: afterState,
        prev_hmac_hash: prevHash,
        entry_hmac_hash: randomHex,
        created_at: new Date().toISOString(),
      };
      return [entry, ...prev];
    });
  };

  const showProblemAlert = (problem: ProblemDetail) => {
    setAlertBanner({
      type: 'error',
      title: `HTTP ${problem.status} · ${problem.title}`,
      detail: problem.detail,
      traceId: problem.traceId,
      errorCode: problem.error_code,
    });
  };

  const notifySuccess = (title: string, detail: string) => {
    setAlertBanner({ type: 'success', title, detail });
  };

  const isParentPortal = session.login_portal === 'PARENTS';
  const canSeeAkademiDashboard =
    session.active_scope === 'BOARD' || session.active_scope === 'ADMIN';

  const getAllowedWorkspaceScreens = (sess: UserSession) => {
    if (sess.active_scope === 'STUDENT' && sess.login_portal === 'PARENTS') {
      return MASTER_SITEMAP_28.filter((s) =>
        (['SCR-STU-01', 'SCR-STU-02', 'SCR-STU-03', 'SCR-STU-06'] as ScreenCode[]).includes(s.code)
      );
    }
    if (sess.active_scope === 'TEACHER' && !sess.homeroom_class) {
      return MASTER_SITEMAP_28.filter(
        (s) => s.zone === 'TEACHER' && s.code !== 'SCR-TCH-05'
      );
    }
    return MASTER_SITEMAP_28.filter((s) => s.zone === sess.active_scope);
  };

  const allowedWorkspaceScreens = getAllowedWorkspaceScreens(session);
  const allowedSelfServiceScreens = MASTER_SITEMAP_28.filter(
    (s) => s.code === 'SCR-AUTH-03' || s.code === 'SCR-AUTH-04'
  );
  const allowedScreenCodes = new Set<ScreenCode>([
    ...allowedWorkspaceScreens.map((s) => s.code),
    ...allowedSelfServiceScreens.map((s) => s.code),
  ]);

  const handleLoginSuccess = (acc: UserSession) => {
    setSession({ ...acc });
    setIsAuthenticated(true);
    setSelectedClassId('12A1');
    setExpandedZone(acc.active_scope);
    setMobileMenuOpen(false);

    if (acc.active_scope === 'BOARD') {
      setViewMode('AKADEMI_DASHBOARD');
      setActiveScreen('SCR-BRD-01');
    } else if (acc.active_scope === 'ADMIN') {
      setViewMode('SCREEN_DETAIL');
      setActiveScreen('SCR-ADM-01');
    } else if (acc.active_scope === 'TEACHER') {
      setViewMode('SCREEN_DETAIL');
      setActiveScreen('SCR-TCH-02');
    } else if (acc.login_portal === 'PARENTS') {
      setViewMode('SCREEN_DETAIL');
      setActiveScreen('SCR-STU-02');
    } else {
      setViewMode('SCREEN_DETAIL');
      setActiveScreen('SCR-STU-01');
    }

    const portalLabel =
      acc.login_portal === 'PARENTS'
        ? 'Cổng Phụ huynh'
        : 'Cổng Cán bộ, Giáo viên & Học sinh';
    notifySuccess(
      `Đăng nhập thành công: ${acc.full_name}`,
      `${portalLabel} · Danh mục chức năng được lọc theo quyền [${acc.active_scope}].`
    );
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setAlertBanner(null);
    setViewMode('SCREEN_DETAIL');
    setMobileMenuOpen(false);
  };

  const handleSelectPresetAccount = (username: string) => {
    const acc = PRESET_ACCOUNTS[username];
    if (!acc) return;
    handleLoginSuccess(acc);
  };

  const handleSwitchWorkspace = async (target: WorkspaceScope, targetScreen?: ScreenCode) => {
    const roleMap: Record<WorkspaceScope, string> = {
      ADMIN: 'ROLE_ADMIN',
      BOARD: 'ROLE_BOARD',
      TEACHER: 'ROLE_TEACHER',
      STUDENT: 'ROLE_STUDENT',
    };
    const reqRole = roleMap[target];
    if (!session.roles.includes(reqRole)) {
      showProblemAlert({
        type: 'https://authshield.edu.vn/errors/workspace_role_missing',
        title: 'Workspace Switch Denied (PEP Guard)',
        status: 403,
        detail: `Tài khoản '${session.username}' chỉ sở hữu [${session.roles.join(', ')}], không có quyền chuyển sang góc '${target}' (${reqRole}).`,
        error_code: 'WORKSPACE_ROLE_MISSING',
        traceId: `tr-${Math.random().toString(16).slice(2, 14)}`,
      });
      return;
    }

    await callMockerApi('/api/auth/switch-context', session, {
      method: 'POST',
      body: JSON.stringify({ username: session.username, target_workspace: target }),
    });

    const oldScope = session.active_scope;
    const nextScreen = targetScreen || DEFAULT_SCREEN_BY_SCOPE[target];
    setSession((prev) => ({
      ...prev,
      active_scope: target,
      access_token: `eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.${prev.username}.${target}.${prev.current_acr}`,
    }));
    setExpandedZone(target);
    setActiveScreen(nextScreen);
    setViewMode(target === 'BOARD' ? 'AKADEMI_DASHBOARD' : 'SCREEN_DETAIL');
    pushWormLog('UC-04', 'PH1_AUTH', 'WORKSPACE_SWITCH', 'workspace_switch_logs', session.username, {
      from_workspace: oldScope,
      to_workspace: target,
    });
    notifySuccess(
      `Đã chuyển góc làm việc: ${oldScope} → ${target} (${nextScreen})`,
      `Menu điều hướng đã cập nhật theo phạm vi quyền ${target}.`
    );
  };

  const navigateToScreen = (code: ScreenCode) => {
    const scr = MASTER_SITEMAP_28.find((s) => s.code === code);
    if (!scr) return;
    if (!allowedScreenCodes.has(code)) {
      showProblemAlert({
        type: 'https://authshield.edu.vn/errors/rbac_menu_forbidden',
        title: 'Truy cập bị từ chối (RBAC Menu Guard)',
        status: 403,
        detail: `Tài khoản '${session.full_name}' (${session.active_scope}) không có quyền truy cập màn hình ${code} (${scr.shortTitle}).`,
        error_code: 'RBAC_SCREEN_FORBIDDEN',
        traceId: `tr-${Math.random().toString(16).slice(2, 14)}`,
      });
      return;
    }
    setViewMode('SCREEN_DETAIL');
    setExpandedZone(scr.zone);
    setActiveScreen(scr.code);
    setMobileMenuOpen(false);
  };

  const handleTriggerLockoutDemo = async () => {
    const res = await callMockerApi('/api/auth/login', session, {
      method: 'POST',
      body: JSON.stringify({ username: session.username, password: 'wrong_lockout' }),
    });
    if (!res.ok && res.problem) {
      pushWormLog('UC-01', 'PH1_AUTH', 'PROGRESSIVE_LOCKOUT_423', 'users', session.username, {
        locked_duration: '15 minutes',
      });
      showProblemAlert(res.problem);
    }
  };

  const openStepUpModal = (
    targetAcr: 'S2' | 'S3',
    contextLabel: string,
    onVerified?: () => void
  ) => {
    setStepUpTargetAcr(targetAcr);
    setStepUpContext(contextLabel);
    setPendingStepUpCallback(() => onVerified || null);
    setStepUpModalOpen(true);
  };

  const handleConfirmStepUp = async (
    targetAcr: 'S2' | 'S3',
    method: 'TOTP_S2' | 'SMS_OTP_S2' | 'SOFT_HSM_S3' | 'FIDO2_PKI_S3',
    pinOrOtp: string
  ) => {
    await callMockerApi('/api/auth/step-up/s3', session, {
      method: 'POST',
      body: JSON.stringify({
        username: session.username,
        target_acr: targetAcr,
        method,
        pin_or_passkey: pinOrOtp,
        action_context: stepUpContext,
      }),
    });
    const sig = `${targetAcr}-${method}-${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
    setSession((prev) => ({ ...prev, current_acr: targetAcr, s3_signature: sig }));
    setStepUpModalOpen(false);
    pushWormLog('UC-02', 'PH1_AUTH', `STEP_UP_${targetAcr}_VERIFIED`, 'step_up_challenges', session.username, {
      method,
      action_context: stepUpContext,
      signature: sig,
    });
    notifySuccess(
      `Đã nâng cấp phiên lên ACR=${targetAcr} (${method})`,
      `Chứng thực giao dịch: ${sig}.`
    );
    if (pendingStepUpCallback) {
      pendingStepUpCallback();
      setPendingStepUpCallback(null);
    }
  };

  const handleSelectTeacherClass = async (classId: string) => {
    if (!session.assigned_classes.includes(classId)) {
      const res = await callMockerApi(`/api/v1/classes/${classId}/grades`, session, {
        method: 'PUT',
        body: JSON.stringify({
          student_code: 'HS001',
          class_id: classId,
          tx1: 8,
          tx2: 8,
          midterm: 8,
          final_exam: 8,
        }),
      });
      if (!res.ok && res.problem) {
        pushWormLog(
          'ANTI_IDOR_BLOCK',
          'PH3_TEACHING',
          'ACCESS_DENIED_403',
          'exam_grade_sheets',
          classId,
          { attempted_class: classId, assigned_classes: session.assigned_classes }
        );
        showProblemAlert(res.problem);
      }
      return;
    }
    setSelectedClassId(classId);
  };

  const handleUpdateStudentGrade = (
    studentCode: string,
    tx1: number,
    tx2: number,
    exemptTx2: boolean,
    midterm: number,
    finalExam: number
  ) => {
    setStudents((prev) =>
      prev.map((s) => {
        if (s.student_code !== studentCode) return s;
        const calc = calculateGradeLocal(tx1, tx2, exemptTx2, midterm, finalExam);
        return {
          ...s,
          tx1,
          tx2,
          exempt_tx2: exemptTx2,
          midterm,
          final_exam: finalExam,
          average_score: calc.average_score,
          academic_rank: calc.academic_rank,
        };
      })
    );
  };

  const handleLockGradeSheetS3 = () => {
    if (session.current_acr !== 'S3') {
      openStepUpModal('S3', 'GRADE_LOCK_S3 (SCR-TCH-02 / UC-TCH-07)', () => {
        setSheetLockedS3(true);
        setStudents((prev) => prev.map((s) => ({ ...s, status: 'LOCKED_S3' })));
      });
      return;
    }
    setSheetLockedS3(true);
    setStudents((prev) => prev.map((s) => ({ ...s, status: 'LOCKED_S3' })));
    pushWormLog('UC-TCH-07', 'PH4_EXAM', 'LOCK_GRADE_SHEET_S3', 'exam_grade_sheets', 'GS-2026-HK1-12A1-MATH', {
      class_id: '12A1',
      signature: session.s3_signature,
    });
    notifySuccess(
      'Đã ký số S3 khóa cứng bảng điểm Lớp 12A1',
      'Mọi chỉnh sửa sau thời điểm này bắt buộc phải đi qua quy trình Phúc khảo Maker-Checker 24h.'
    );
  };

  const handleCreateMakerAppeal = (
    studentCode: string,
    oldScore: number,
    newScore: number,
    reason: string
  ) => {
    const stu = students.find((s) => s.student_code === studentCode);
    const code = `GA-2026-${Math.floor(100 + Math.random() * 900)}`;
    const newAppeal: GradeAppealItem = {
      appeal_code: code,
      grade_sheet_id: 'GS-2026-HK1-12A1-MATH',
      class_id: '12A1',
      student_code: studentCode,
      student_name: stu?.full_name || studentCode,
      score_component: 'FINAL_EXAM',
      old_score: oldScore,
      proposed_new_score: newScore,
      reason,
      evidence_file_uri: `s3://authshield-evidence/appeals/${code}.pdf`,
      maker_id: session.user_id,
      maker_username: session.username,
      maker_s3_sig: `SIG-MAKER-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
      checker_id: null,
      checker_s3_sig: null,
      status: 'PENDING_APPROVAL',
      unlock_window_hours: 24,
      unlock_expires_at: null,
      created_at: new Date().toISOString(),
    };
    setAppeals((prev) => [newAppeal, ...prev]);
    pushWormLog('UC-TCH-08', 'PH4_EXAM', 'CREATE_APPEAL_MAKER', 'grade_appeals', code, {
      student_code: studentCode,
      proposed_new_score: newScore,
    });
    notifySuccess(
      `Đã tạo đơn đề nghị mở khóa sửa điểm ${code} (Maker)`,
      'Chuyển sang Ban Giám hiệu (SCR-BRD-04) để phê duyệt mở khóa 24 giờ.'
    );
  };

  const handleApproveAppealChecker = async (appealCode: string, simulateSelfApprovalSod02: boolean) => {
    if (session.current_acr !== 'S3') {
      openStepUpModal('S3', `APPEAL_APPROVE_S3 (${appealCode})`);
      return;
    }

    const checkerId = simulateSelfApprovalSod02
      ? '8f14e45f-ceea-467a-a830-15b3a7490101'
      : '22222222-3333-4444-5555-666666666602';

    const res = await callMockerApi('/api/v1/board/appeals/approve', session, {
      method: 'POST',
      body: JSON.stringify({
        appeal_id: appealCode,
        decision: 'APPROVED',
        checker_id: checkerId,
      }),
    });

    if (!res.ok && res.problem) {
      pushWormLog('SOD_02_BLOCK', 'PH4_EXAM', 'ACCESS_DENIED_403', 'grade_appeals', appealCode, {
        reason: 'maker_id == checker_id blocked by SoD-02',
      });
      showProblemAlert(res.problem);
      return;
    }

    const checkerSig = `SIG-CHECKER-S3-${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
    setAppeals((prev) =>
      prev.map((a) =>
        a.appeal_code === appealCode
          ? {
              ...a,
              status: 'APPROVED',
              checker_id: checkerId,
              checker_s3_sig: checkerSig,
              unlock_expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
            }
          : a
      )
    );
    setSheetLockedS3(false);
    setStudents((prev) =>
      prev.map((s) => (s.student_code === 'HS002' ? { ...s, status: 'UNLOCKED_FOR_EDIT' } : s))
    );
    pushWormLog('UC-BRD-06', 'PH4_EXAM', 'UNLOCK_MAKER_CHECKER_24H', 'grade_appeals', appealCode, {
      checker_sig: checkerSig,
      window_hours: 24,
    });
    notifySuccess(
      `Đã phê duyệt đơn ${appealCode} & Mở khóa sửa điểm 24 giờ`,
      `Đã kiểm chứng phân tách nhiệm vụ SoD-02 (Maker ≠ Checker) và lưu chữ ký kép WORM.`
    );
  };

  const recentStudentsList = [
    { name: 'Nguyễn Hải An', cls: 'HS001 · Lớp 12A1', initials: 'HA' },
    { name: 'Trần Minh Châu', cls: 'HS002 · Lớp 12A1', initials: 'MC' },
    { name: 'Lê Quốc Bảo', cls: 'HS003 · Lớp 12A1', initials: 'QB' },
    { name: 'Phạm Hoàng Long', cls: 'HS004 · Lớp 12A1', initials: 'HL' },
    { name: 'Hoàng Minh Tuấn', cls: 'HS005 · Lớp 10A1', initials: 'MT' },
  ];

  const messagesList = [
    { name: 'Nguyễn Hải An', time: '12:45', msg: 'Đã nộp bài tập Tích phân #45 (SHA-256)' },
    { name: 'TS. Nguyễn Văn Minh', time: '12:30', msg: 'Đơn phúc khảo GA-2026-089 chờ duyệt S3' },
    { name: 'Đồng bộ CSDL Ngành', time: '11:15', msg: 'Đã đồng bộ 1,240 học bạ điện tử' },
    { name: 'VNPAY Webhook', time: '10:50', msg: 'Gạch nợ học phí HK1 mã EREC-8812' },
  ];

  const roleSidebarMeta: Record<
    WorkspaceScope,
    { label: string; badge: string; icon: React.ReactNode }
  > = {
    ADMIN: {
      label: 'Quản trị & WORM',
      badge: 'Quản trị Hệ thống',
      icon: <Settings className="h-4 w-4" />,
    },
    BOARD: {
      label: 'Ban Giám hiệu',
      badge: 'Ban Giám hiệu',
      icon: <Building2 className="h-4 w-4" />,
    },
    TEACHER: {
      label: 'Giảng dạy',
      badge: 'Giáo viên',
      icon: <BookOpenCheck className="h-4 w-4" />,
    },
    STUDENT: isParentPortal
      ? {
          label: 'Phụ huynh',
          badge: 'Phụ huynh Học sinh',
          icon: <Users className="h-4 w-4" />,
        }
      : {
          label: 'Học sinh',
          badge: 'Học sinh',
          icon: <GraduationCap className="h-4 w-4" />,
        },
  };
  const activeRoleMeta = roleSidebarMeta[session.active_scope];

  if (!isAuthenticated) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        {/* Clean Brand Logo */}
        <div className="flex items-center justify-between px-2 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-slate-900">
                AuthShield-LMS
              </div>
              <div className="text-[11px] font-medium text-[#0284C7]">Cổng Học Đường Số</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Đóng menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active User Card */}
        <button
          type="button"
          onClick={() => {
            setViewMode('USER_PROFILE');
            setMobileMenuOpen(false);
          }}
          className="mt-4 mb-5 w-full rounded-xl border border-[#DCE7F5] bg-[#F4F8FD] p-3 text-left transition hover:border-[#93C5FD] hover:bg-[#EFF6FF]"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2563EB] text-xs font-bold text-white">
              {session.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-900">
                {session.full_name.split('(')[0].trim()}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                <span className="rounded border border-[#BFDBFE] bg-white px-1.5 py-0.5 font-medium text-[#1D4ED8]">
                  {activeRoleMeta.badge}
                </span>
                <span className="font-mono font-semibold text-slate-500">
                  {session.current_acr}
                </span>
              </div>
            </div>
          </div>
        </button>

        {/* Role-Filtered Navigation */}
        <nav className="space-y-1.5 text-xs">
          {canSeeAkademiDashboard && (
            <button
              type="button"
              onClick={() => {
                setViewMode('AKADEMI_DASHBOARD');
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 font-semibold transition ${
                viewMode === 'AKADEMI_DASHBOARD'
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <LayoutDashboard className="h-4 w-4" />
                <span>Tổng quan Điều hành</span>
              </span>
            </button>
          )}

          {/* Active Workspace Menu */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() =>
                setExpandedZone(
                  expandedZone === session.active_scope ? null : session.active_scope
                )
              }
              className="flex w-full items-center justify-between rounded-xl px-3.5 py-2 font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span className="flex items-center gap-2.5">
                <span className="text-[#2563EB]">{activeRoleMeta.icon}</span>
                <span>
                  {activeRoleMeta.label} ({allowedWorkspaceScreens.length})
                </span>
              </span>
              {expandedZone === session.active_scope ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            <div className="mt-1 ml-3.5 space-y-0.5 border-l border-slate-200 pl-2.5">
              {allowedWorkspaceScreens.map((scr) => {
                const isCurrent = viewMode === 'SCREEN_DETAIL' && activeScreen === scr.code;
                return (
                  <button
                    type="button"
                    key={scr.code}
                    onClick={() => navigateToScreen(scr.code)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12px] transition ${
                      isCurrent
                        ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{scr.shortTitle}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                      {scr.code.split('-')[2]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Self-Service Security Menu */}
          <div className="pt-3">
            <div className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Tài khoản & Bảo mật
            </div>
            <div className="ml-3.5 space-y-0.5 border-l border-slate-200 pl-2.5">
              {allowedSelfServiceScreens.map((scr) => {
                const isCurrent = viewMode === 'SCREEN_DETAIL' && activeScreen === scr.code;
                return (
                  <button
                    type="button"
                    key={scr.code}
                    onClick={() => navigateToScreen(scr.code)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[12px] transition ${
                      isCurrent
                        ? 'bg-[#EFF6FF] font-semibold text-[#1D4ED8]'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="truncate">{scr.shortTitle}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                      {scr.code.split('-')[2]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      {/* Sidebar Footer */}
      <div className="mt-6 border-t border-slate-100 pt-3 px-2 text-[11px] text-slate-400">
        <div className="font-semibold text-slate-600">AuthShield-LMS</div>
        <div>Chuẩn An toàn TCVN 11930 L3</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F8FD] text-[#0F172A]">
      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-[#DCE7F5] bg-white select-none">
          <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer Overlay */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white shadow-xl border-r border-[#DCE7F5] overflow-y-auto">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Center Main Canvas */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Clean Sticky Top Bar */}
          <header className="sticky top-0 z-20 border-b border-[#DCE7F5] bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
                  aria-label="Mở menu điều hướng"
                >
                  <Menu className="h-4 w-4" />
                </button>

                <div className="min-w-0">
                  <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-slate-900">
                    {viewMode === 'USER_PROFILE'
                      ? 'Hồ sơ cá nhân'
                      : viewMode === 'AKADEMI_DASHBOARD' && canSeeAkademiDashboard
                        ? 'Tổng quan Điều hành Trường học'
                        : `${currentScreenDef.code} · ${currentScreenDef.shortTitle}`}
                  </h1>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span>Cổng: <b className="text-slate-700">{isParentPortal ? 'Phụ huynh' : 'Cán bộ / GV / HS'}</b></span>
                    <span>·</span>
                    <span>Vai trò: <b className="text-[#2563EB]">{activeRoleMeta.badge}</b></span>
                    <span>·</span>
                    <span className="font-mono">ACR: <b className="text-slate-800">{session.current_acr}</b></span>
                  </div>
                </div>
              </div>

              {/* Top Bar Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Academic Context Selector */}
                <select
                  aria-label="Chọn Năm học và Học kỳ"
                  value={academicContext}
                  onChange={(e) => setAcademicContext(e.target.value)}
                  className="hidden sm:block rounded-lg border border-[#DCE7F5] bg-[#F8FBFF] px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="2026-2027-HK1">Năm học 2026–2027 · HK I</option>
                  <option value="2026-2027-HK2">Năm học 2026–2027 · HK II</option>
                  <option value="2025-2026-ALL">Năm học 2025–2026 · Đã khóa</option>
                </select>

                {/* Workspace Switcher (UC-04 — Dual-Role Only) */}
                {session.roles.length >= 2 && (
                  <div className="flex items-center rounded-lg border border-[#DCE7F5] bg-[#F4F8FD] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleSwitchWorkspace('BOARD')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        session.active_scope === 'BOARD'
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Quản lý
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchWorkspace('TEACHER')}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        session.active_scope === 'TEACHER'
                          ? 'bg-[#0D9488] text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Giảng dạy
                    </button>
                  </div>
                )}

                {/* Step-Up S3 Trigger */}
                <button
                  type="button"
                  onClick={() => openStepUpModal('S3', 'STEP_UP_HSM_S3')}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    session.current_acr === 'S3'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span className="font-mono">ACR:{session.current_acr}</span>
                </button>

                {/* Right Activity Panel Toggle */}
                <button
                  type="button"
                  onClick={() => setShowRightPanel(!showRightPanel)}
                  className={`hidden xl:flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                    showRightPanel
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                  title="Ẩn/Hiện ngăn Hoạt động bên phải"
                >
                  <PanelRight className="h-4 w-4" />
                </button>

                {/* Notifications & Avatar Menu */}
                <div className="relative flex items-center gap-1.5 pl-1 select-none">
                  <button
                    type="button"
                    onClick={() =>
                      notifySuccess(
                        'Trạng thái bảo mật phiên',
                        'Phiên làm việc ổn định, chưa ghi nhận cảnh báo bất thường.'
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition"
                    title="Thông báo hệ thống"
                  >
                    <Bell className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] transition"
                    title="Tài khoản & Đăng xuất"
                  >
                    {session.full_name.slice(0, 2).toUpperCase()}
                  </button>

                  {profileMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setProfileMenuOpen(false)}
                      />
                      <div className="absolute right-0 top-10 z-40 w-56 overflow-hidden rounded-xl border border-[#DCE7F5] bg-white py-1.5 text-slate-800 shadow-lg">
                        <div className="px-3.5 py-2 border-b border-slate-100">
                          <div className="truncate text-xs font-semibold text-slate-900">
                            {session.username}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            AuthShield-LMS Hà Nội
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            setViewMode('USER_PROFILE');
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-[#F4F8FD]"
                        >
                          <User className="h-4 w-4 text-[#2563EB]" />
                          <span>Hồ sơ cá nhân</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            handleLogout();
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>Đăng xuất</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 p-4 sm:p-6">
            {/* Compact Mode Switch Bar when Dashboard is available */}
            {canSeeAkademiDashboard && viewMode !== 'USER_PROFILE' && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-[#DCE7F5] bg-white p-1 text-xs shadow-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('AKADEMI_DASHBOARD')}
                    className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
                      viewMode === 'AKADEMI_DASHBOARD'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bảng điều khiển Tổng quan
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('SCREEN_DETAIL')}
                    className={`rounded-lg px-3.5 py-1.5 font-semibold transition ${
                      viewMode === 'SCREEN_DETAIL'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Nghiệp vụ chi tiết ({activeScreen})
                  </button>
                </div>
              </div>
            )}

            {/* Alert Feedback Banner */}
            {alertBanner && (
              <AlertFeedbackBanner
                type={alertBanner.type}
                title={alertBanner.title}
                detail={alertBanner.detail}
                traceId={alertBanner.traceId}
                errorCode={alertBanner.errorCode}
                onDismiss={() => setAlertBanner(null)}
              />
            )}

            {viewMode === 'USER_PROFILE' ? (
              <UserProfileView
                session={session}
                onBackHome={() =>
                  setViewMode(canSeeAkademiDashboard ? 'AKADEMI_DASHBOARD' : 'SCREEN_DETAIL')
                }
              />
            ) : viewMode === 'AKADEMI_DASHBOARD' ? (
              <AkademiHeroDashboard
                onNavigateScreen={(code) => navigateToScreen(code)}
                onNotify={notifySuccess}
              />
            ) : (
              <div className="space-y-5">
                <PageHeader screen={currentScreenDef} zoneLabel={activeRoleMeta.badge} />

                {currentScreenDef.zone === 'AUTH' && (
                  <AuthPortalZone
                    activeScreen={activeScreen}
                    session={session}
                    onSelectScreen={(code) => setActiveScreen(code)}
                    onLoginSuccess={(u) => handleSelectPresetAccount(u)}
                    onSwitchWorkspace={(ws) => handleSwitchWorkspace(ws)}
                    onTriggerLockout423={handleTriggerLockoutDemo}
                    onOpenStepUpModal={(acr, ctx) => openStepUpModal(acr, ctx)}
                    onNotify={notifySuccess}
                  />
                )}

                {currentScreenDef.zone === 'ADMIN' && (
                  <AdminWorkspace
                    activeScreen={activeScreen}
                    session={session}
                    wormLogs={wormLogs}
                    onRequireStepUpS3={(ctx, cb) => openStepUpModal('S3', ctx, cb)}
                    onNotify={notifySuccess}
                  />
                )}

                {currentScreenDef.zone === 'BOARD' && (
                  <BoardWorkspace
                    activeScreen={activeScreen}
                    session={session}
                    appeals={appeals}
                    onApproveAppealChecker={handleApproveAppealChecker}
                    onRequireStepUpS3={(ctx, cb) => openStepUpModal('S3', ctx, cb)}
                    onNotify={notifySuccess}
                  />
                )}

                {currentScreenDef.zone === 'TEACHER' && (
                  <TeacherWorkspace
                    activeScreen={activeScreen}
                    session={session}
                    selectedClassId={selectedClassId}
                    students={students}
                    appeals={appeals}
                    sheetLockedS3={sheetLockedS3}
                    onSelectClass={handleSelectTeacherClass}
                    onUpdateStudentGrade={handleUpdateStudentGrade}
                    onLockGradeSheetS3={handleLockGradeSheetS3}
                    onCreateMakerAppeal={handleCreateMakerAppeal}
                    onNotify={notifySuccess}
                  />
                )}

                {currentScreenDef.zone === 'STUDENT' && (
                  <StudentWorkspace
                    activeScreen={activeScreen}
                    session={session}
                    attemptsUsed={attemptsUsed}
                    maxAttempts={3}
                    tuitionPaid={tuitionPaid}
                    onSubmitAssignment={() => {
                      if (attemptsUsed >= 3) {
                        showProblemAlert({
                          type: 'https://authshield.edu.vn/errors/max_attempts_exceeded',
                          title: 'Max Attempts Exceeded (SCR-STU-04)',
                          status: 400,
                          detail: 'Đã hết số lượt nộp bài cho phép (3/3 lượt)!',
                          error_code: 'MAX_ATTEMPTS_EXCEEDED',
                          traceId: `tr-${Math.random().toString(16).slice(2, 14)}`,
                        });
                        return;
                      }
                      const next = attemptsUsed + 1;
                      setAttemptsUsed(next);
                      notifySuccess(
                        `Nộp bài lần ${next}/3 thành công (Nộp muộn 30 phút, trừ 10% điểm)`,
                        'Tệp bài làm đã lưu vào MinIO/S3 kèm mã băm SHA-256. Điểm gốc 9.0 → Sau trừ phạt: 8.1.'
                      );
                    }}
                    onPayTuitionVnpay={() => {
                      setTuitionPaid(true);
                      pushWormLog(
                        'UC-STU-12',
                        'PH5_LMS_FIN',
                        'TUITION_PAYMENT_VNPAY_HMAC',
                        'tuition_payments',
                        'INV-2026-HK1-HS001',
                        { amount_paid: 1500000, e_receipt: 'EREC-VNPAY-2026-8812' }
                      );
                      notifySuccess(
                        'Thanh toán học phí 1,500,000 VNĐ thành công qua VNPAY',
                        'Đã đối soát chữ ký Webhook HMAC-SHA256 và phát hành Biên lai điện tử EREC-VNPAY-2026-8812.'
                      );
                    }}
                    onTestStudentIdorViolation={async () => {
                      const res = await callMockerApi('/api/v1/student/portal?studentCode=HS002', session);
                      if (!res.ok && res.problem) {
                        pushWormLog(
                          'UC-STU-01',
                          'PH5_LMS_FIN',
                          'ACCESS_DENIED_403',
                          'student_profiles',
                          'HS002',
                          { reason: 'Gateway Anti-IDOR student_id != token.sub' }
                        );
                        showProblemAlert(res.problem);
                      }
                    }}
                    onRequireStepUpS2={(ctx, cb) => openStepUpModal('S2', ctx, cb)}
                    onNotify={notifySuccess}
                  />
                )}
              </div>
            )}
          </main>
        </div>

        {/* Clean Right Activity Drawer */}
        {showRightPanel && (
          <AkademiRightDrawer
            students={recentStudentsList}
            messages={messagesList}
            onNavigateScreen={(code) => navigateToScreen(code)}
          />
        )}
      </div>

      {/* Global Step-Up S2 / S3 Modal */}
      <StepUpS3Modal
        isOpen={stepUpModalOpen}
        targetAcr={stepUpTargetAcr}
        actionContext={stepUpContext}
        onClose={() => setStepUpModalOpen(false)}
        onConfirmStepUp={handleConfirmStepUp}
      />
    </div>
  );
};

export default App;
