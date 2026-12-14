import { useState } from 'react';
import { ApiError, asString, type Requester, type Row, type Session } from './client';
import { ActionForm, Card, Collection, Field, Notice, inputClass, display, type Column } from './ui';
import { DataView, Student } from './student';
import { Teacher } from './teacher';
import type { AcrLevel, ScreenCode } from '../services/api';

export type UpdateToken = (result: { access_token: string; acr?: AcrLevel }) => void;

export function AccountView({ api, session, profile, updateToken, onPasswordChanged }: {
  api: Requester; session: Session; profile: Row; updateToken: UpdateToken; onPasswordChanged: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const [totp, setTotp] = useState<{ secret: string }>();
  return <>
    <Card title="Thông tin tài khoản">
      <dl className="grid gap-4 sm:grid-cols-3">{[['username', 'Tài khoản'], ['email', 'Email'], ['account_status', 'Trạng thái']].map(([key, title]) =>
        <div key={key}><dt className="text-xs text-slate-500">{title}</dt><dd className="text-sm font-semibold">{display(profile[key])}</dd></div>
      )}</dl>
    </Card>
    <Card title="Đổi mật khẩu">
      <ActionForm label="Đổi mật khẩu" onSubmit={async (data) => {
        await api('/api/auth/password', { body: { old_password: data.get('old'), new_password: data.get('next') } });
        onPasswordChanged();
        return 'Đã đổi mật khẩu.';
      }}>
        <Field label="Mật khẩu hiện tại"><input type="password" className={inputClass} name="old" required autoComplete="current-password" /></Field>
        <Field label="Mật khẩu mới"><input type="password" className={inputClass} name="next" minLength={12} maxLength={128} required autoComplete="new-password" /></Field>
      </ActionForm>
    </Card>
    {session.acr === 'S1' && <Card title="Xác thực S2">
      {totp && <Notice>Khóa thiết lập TOTP: <code className="break-all">{totp.secret}</code></Notice>}
      <div className="mt-3"><ActionForm label={totp ? 'Xác nhận thiết lập TOTP' : 'Xác thực TOTP'} onSubmit={async (data) => {
        const result = await api<{access_token: string; acr: AcrLevel}>(totp ? '/api/auth/mfa/confirm' : '/api/auth/step-up/s2', { body: { code: data.get('code') } });
        updateToken(result);
        setTotp(undefined);
        return 'Đã xác thực S2.';
      }}>
        <Field label="Mã TOTP"><input className={inputClass} name="code" pattern="[0-9]{6}" required autoComplete="one-time-code" inputMode="numeric" /></Field>
      </ActionForm></div>
      {!totp && <div className="mt-4"><ActionForm label="Thiết lập lần đầu" onSubmit={async () => {
        setTotp(await api('/api/auth/mfa/enroll', { method: 'POST' }));
        return 'Đã tạo khóa thiết lập.';
      }}><p className="text-sm text-slate-600">Chỉ dùng khi tài khoản chưa có TOTP.</p></ActionForm></div>}
    </Card>}
    <Collection api={api} title="Phiên đăng nhập" path="/api/auth/sessions" columns={[
      ['active_scope', 'Không gian'], ['channel_type', 'Kênh'], ['created_at', 'Đăng nhập'], ['expires_at', 'Hết hạn'],
      ['revoke', 'Thu hồi', (row) => row.is_current ? 'Phiên hiện tại' : row.is_revoked ? 'Đã thu hồi' :
        <ActionForm label="Thu hồi" onSuccess={() => setRevision((n) => n + 1)} onSubmit={async () => {
          await api(`/api/auth/sessions/${encodeURIComponent(asString(row.id))}`, { method: 'DELETE' });
          return 'Đã thu hồi.';
        }}><span /></ActionForm>],
    ]} revision={revision} />
    <Collection api={api} title="Lịch sử đổi không gian" path="/api/auth/switch-logs" columns={[
      ['from_workspace', 'Từ'], ['to_workspace', 'Sang'], ['switched_at', 'Thời điểm'],
    ]} />
  </>;
}

export function Assistant({ api }: {api: Requester}) {
  const [answer, setAnswer] = useState('');
  return <DataView<{provider: string; enabled: boolean}> api={api} path="/api/v1/ai/status" title="Hỗ trợ học tập và giảng dạy">
    {(status) => !status.enabled ? <Notice>AI đang tắt. Quản trị viên có thể cấu hình nhà cung cấp trên backend.</Notice> : <div className="space-y-4">
      <ActionForm label="Gửi yêu cầu" onSubmit={async (form) => {
        setAnswer('');
        const body = status.provider === 'local' ? { prompt: form.get('prompt') } : { topic: form.get('topic'), task: form.get('task') };
        const response = await api<{answer: string}>('/api/v1/ai/assist', { body });
        setAnswer(response.answer);
        return 'Đã nhận phản hồi.';
      }}>
        {status.provider === 'local' ? <Field label="Câu hỏi"><textarea rows={5} name="prompt" minLength={4} maxLength={2000} className={inputClass} required /></Field> : <>
          <Field label="Chủ đề"><select name="topic" className={inputClass}>
            <option value="math">Toán</option><option value="literature">Ngữ văn</option><option value="english">Tiếng Anh</option><option value="science">Khoa học</option><option value="study_skills">Kỹ năng học tập</option>
          </select></Field>
          <Field label="Dạng hỗ trợ"><select name="task" className={inputClass}>
            <option value="explain">Giải thích</option><option value="practice">Bài luyện tập</option>
          </select></Field>
        </>}
      </ActionForm>
      {answer && <div className="edu-inset whitespace-pre-wrap p-4 text-sm">{answer}</div>}
    </div>}
  </DataView>;
}

export function SignedAction({ api, updateToken, action, payload, submit, onSuccess, label }: {
  api: Requester; updateToken: UpdateToken;
  action: string;
  payload: () => Promise<{payload_digest_sha256: string}>;
  submit: (challengeId: string) => Promise<unknown>;
  onSuccess?: () => void; label: string;
}) {
  const [challenge, setChallenge] = useState<{challenge_id: string; nonce: string; message: string}>();
  const [verified, setVerified] = useState(false);
  if (!challenge) return <ActionForm label={label} onSubmit={async () => {
    const { payload_digest_sha256 } = await payload();
    const response = await api<{challenge_id: string; nonce: string; message: string}>('/api/auth/step-up/challenge', {
      body: { action_context: action, payload_digest_sha256 },
    });
    setChallenge(response);
    setVerified(false);
    return 'Đã tạo yêu cầu ký.';
  }}><span /></ActionForm>;
  return <ActionForm label="Xác nhận chữ ký S3" onSuccess={onSuccess} onSubmit={async (form) => {
    if (!verified) {
      const result = await api<{access_token: string; acr: AcrLevel}>('/api/auth/step-up/s3', {
        body: { challenge_id: challenge.challenge_id, nonce: challenge.nonce, signature: asString(form.get('signature')).trim() },
      });
      updateToken(result);
      setVerified(true);
    }
    await submit(challenge.challenge_id);
    setChallenge(undefined);
    return 'Đã xác nhận thao tác.';
  }}>
    <Field label="Thông điệp cần ký"><textarea className={inputClass} value={challenge.message} readOnly rows={2} /></Field>
    {!verified && <Field label="Chữ ký Ed25519 dạng Base64"><textarea className={inputClass} name="signature" required rows={2} /></Field>}
    <button type="button" className="text-sm text-blue-700" onClick={() => setChallenge(undefined)}>Tạo yêu cầu ký mới</button>
  </ActionForm>;
}

export async function signPayload(input: Row) {
  const canonical = JSON.stringify(Object.fromEntries(Object.entries(input).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return { payload_digest_sha256: Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('') };
}

const adminCatalog: Record<string, [string, Column[]]> = {
  'academic-years': ['Năm học', [['code', 'Mã'], ['name', 'Tên năm học'], ['start_date', 'Bắt đầu'], ['end_date', 'Kết thúc']]],
  semesters: ['Học kỳ', [['name', 'Tên kỳ'], ['semester_no', 'Kỳ'], ['start_date', 'Bắt đầu'], ['grade_entry_deadline', 'Hạn nhập điểm'], ['is_locked', 'Khóa sổ']]],
  'grade-levels': ['Khối lớp', [['code', 'Mã'], ['name', 'Tên khối'], ['level_order', 'Thứ tự']]],
  subjects: ['Môn học', [['moet_subject_code', 'Mã MOET'], ['name', 'Môn học'], ['is_graded_numeric', 'Tính điểm']]],
  'grading-policies': ['Quy chế chấm điểm', [['oral_weight', 'Thường xuyên'], ['quiz_15m_weight', '15 phút'], ['period_45m_weight', 'Giữa kỳ'], ['final_exam_weight', 'Cuối kỳ']]],
  users: ['Tài khoản', [['username', 'Tên đăng nhập'], ['email', 'Email'], ['account_status', 'Trạng thái'], ['must_change_password', 'Phải đổi mật khẩu']]],
};

function RoleGrant({ api, updateToken, user, refresh }: {api: Requester; updateToken: UpdateToken; user: Row; refresh: () => void}) {
  const [role, setRole] = useState('');
  const payload = { user_id: user.id, role_code: role, valid_until: null };
  return <div className="min-w-48 space-y-2">
    <select className={inputClass} aria-label={`Vai trò cho ${display(user.username)}`} value={role} onChange={(event) => setRole(event.target.value)}>
      <option value="">Chọn vai trò</option>
      {[
        ['ROLE_ADMIN', 'Quản trị viên'], ['ROLE_BOARD', 'Ban giám hiệu'], ['ROLE_TEACHER', 'Giáo viên'], ['ROLE_STUDENT', 'Học sinh'],
      ].map(([key, label]) => <option value={key} key={key}>{label}</option>)}
    </select>
    {role && <SignedAction key={role} api={api} updateToken={updateToken} action="ROLE_ASSIGN_S3"
      label="Yêu cầu ký cấp vai trò" payload={() => signPayload(payload)}
      submit={(challengeId) => api('/api/v1/admin/users/roles', { body: { ...payload, challenge_id: challengeId } })} onSuccess={refresh} />}
  </div>;
}

function Admin({ code, api, updateToken }: {code: ScreenCode; api: Requester; updateToken: UpdateToken}) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  const catalog: Record<string, string[]> = {
    'SCR-ADM-01': ['academic-years', 'semesters'],
    'SCR-ADM-02': ['grade-levels', 'subjects', 'grading-policies'],
    'SCR-ADM-03': ['users'],
  };
  if (catalog[code]) return <>
    {catalog[code].map((key) => <Collection key={key} api={api} title={adminCatalog[key][0]} path={`/api/v1/admin/${key}`} columns={[
      ...adminCatalog[key][1],
      ...(key === 'users' ? [['roles', 'Cấp vai trò', (user: Row) => <RoleGrant api={api} updateToken={updateToken} user={user} refresh={refresh} />] as Column] : []),
    ]} revision={revision} />)}
    {code === 'SCR-ADM-03' && <Card title="Tạo tài khoản">
      <ActionForm label="Tạo tài khoản" onSuccess={refresh} onSubmit={async (data) => {
        await api('/api/v1/admin/users', { body: { username: data.get('username'), email: data.get('email'), password: data.get('password') } });
        return 'Đã tạo tài khoản. Tiếp theo, cấp vai trò trong danh sách tài khoản.';
      }}>
        <Field label="Tên đăng nhập"><input name="username" className={inputClass} minLength={3} maxLength={64} required /></Field>
        <Field label="Email"><input name="email" type="email" className={inputClass} required /></Field>
        <Field label="Mật khẩu tạm"><input name="password" type="password" className={inputClass} minLength={12} maxLength={128} required /></Field>
      </ActionForm>
    </Card>}
  </>;
  if (code === 'SCR-ADM-06') return <Collection api={api} path="/api/v1/admin/audit-logs" title="Nhật ký kiểm toán" columns={[
    ['created_at', 'Thời điểm'], ['actor_role', 'Không gian'], ['use_case_code', 'Mã nghiệp vụ'], ['action_type', 'Thao tác'], ['target_table', 'Đối tượng'], ['entry_hmac_hash', 'HMAC', (row) => <code className="text-xs">{asString(row.entry_hmac_hash).slice(0, 16)}…</code>],
  ]} />;
  return <Notice>Chức năng này chưa có kết nối trong cổng Web. Xem OpenAPI để biết các API đã triển khai.</Notice>;
}

function Board({ code, api, updateToken }: {code: ScreenCode; api: Requester; updateToken: UpdateToken}) {
  const [revision, setRevision] = useState(0);
  const base = '/api/v1/board';
  const refresh = () => setRevision((n) => n + 1);
  if (code === 'SCR-BRD-01') return <DataView<Row> api={api} path={base + '/statistics'} title="Tổng quan toàn trường">
    {(payload) => <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[
        ['student_count', 'Học sinh'], ['teacher_count', 'Giáo viên'], ['class_count', 'Lớp học'],
        ['attendance_rate', 'Tỷ lệ chuyên cần'], ['locked_sheet_count', 'Bảng điểm đã khóa'], ['pending_appeal_count', 'Đơn phúc khảo chờ duyệt'],
      ].map(([key, label]) => <div className="edu-inset p-4" key={key}><dt className="text-sm text-slate-500">{label}</dt><dd className="mt-2 text-2xl font-bold text-blue-800">{display(payload[key])}</dd></div>)}
    </dl>}
  </DataView>;
  if (code === 'SCR-BRD-02') return <>
    <Collection api={api} path="/api/v1/admin/students" title="Hồ sơ học sinh" columns={[[ 'student_code', 'Mã' ], [ 'full_name', 'Họ tên' ], [ 'enrollment_status', 'Trạng thái' ]]} />
    <Collection api={api} path="/api/v1/admin/teachers" title="Hồ sơ giáo viên" columns={[[ 'teacher_code', 'Mã' ], [ 'full_name', 'Họ tên' ], [ 'department_name', 'Tổ chuyên môn' ]]} />
  </>;
  if (code === 'SCR-BRD-03') return <Collection api={api} path="/api/v1/admin/teaching-assignments" title="Phân công giảng dạy" columns={[
    ['day_of_week', 'Thứ'], ['period_slot', 'Tiết'], ['approval_status', 'Trạng thái'],
    ['approve', 'Phê duyệt', (row) => row.approval_status !== 'DRAFT' ? '—' :
      <SignedAction api={api} updateToken={updateToken} label="Yêu cầu ký duyệt" action="SCHEDULE_APPROVE_S3" payload={() => signPayload({ teaching_assignment_id: row.id })}
        submit={(challengeId) => api(`${base}/teaching-assignments/${asString(row.id)}/approve`, { body: { challenge_id: challengeId } })} onSuccess={refresh} />],
  ]} revision={revision} />;
  if (code === 'SCR-BRD-04') return <Collection api={api} path={base + '/appeals'} title="Phúc khảo điểm" columns={[
    ['appeal_code', 'Mã đơn'], ['old_score', 'Điểm cũ'], ['proposed_new_score', 'Điểm đề xuất'], ['reason', 'Lý do'], ['status', 'Trạng thái'],
    ['approve', 'Phê duyệt', (row) => row.status !== 'PENDING_APPROVAL' ? '—' :
      <SignedAction api={api} updateToken={updateToken} label="Yêu cầu ký duyệt" action="APPEAL_APPROVE_S3"
        payload={() => signPayload({ appeal_id: row.id, proposed_new_score: Number(row.proposed_new_score).toFixed(2) })}
        submit={(challengeId) => api(`${base}/appeals/${asString(row.id)}/approve`, { body: { challenge_id: challengeId } })} onSuccess={refresh} />],
  ]} revision={revision} />;
  if (code === 'SCR-BRD-05') return <>
    <Collection api={api} path={base + '/grade-sheets'} title="Ký duyệt bảng điểm" columns={[
      ['class_code', 'Lớp'], ['subject_name', 'Môn'], ['semester_name', 'Học kỳ'], ['sheet_status', 'Trạng thái'],
      ['signature', 'Ký duyệt', (row) => row.sheet_status === 'LOCKED_S3' ? <SignedAction api={api} updateToken={updateToken}
        action="GRADE_BOARD_SIGN_S3" label="Yêu cầu ký duyệt bảng điểm"
        payload={() => api(`${base}/grade-sheets/${encodeURIComponent(asString(row.id))}/signing-payload`)}
        submit={(challengeId) => api(`${base}/grade-sheets/${encodeURIComponent(asString(row.id))}/sign`, { body: { challenge_id: challengeId } })} onSuccess={refresh} /> : '—'],
    ]} revision={revision} />
    <Notice>Chưa có giao diện ký phát hành học bạ và văn bằng.</Notice>
  </>;
  return <Notice>Chức năng này chưa có kết nối trong cổng Web. Xem OpenAPI để biết các API đã triển khai.</Notice>;
}

export function WorkspaceScreen({ code, api, session, updateToken }: {code: ScreenCode; api: Requester; session: Session; updateToken: UpdateToken}) {
  switch (session.active_scope) {
    case 'ADMIN': return <Admin api={api} code={code} updateToken={updateToken} />;
    case 'BOARD': return <Board api={api} code={code} updateToken={updateToken} />;
    case 'STUDENT': return <Student api={api} code={code} session={session} />;
    case 'TEACHER': return <Teacher api={api} code={code} session={session} updateToken={updateToken} />;
    default: return <Notice error>Không gian làm việc không hợp lệ.</Notice>;
  }
}
