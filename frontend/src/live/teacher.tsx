import { useState, type ReactNode } from 'react';
import type { ScreenCode } from '../services/api';
import { ApiError, asString, upload, type Requester, type Row, type Session } from './client';
import { ActionForm, Card, Collection, Field, Notice, Table, display, inputClass, secondary } from './ui';
import { DataView, DownloadFile, gradeColumns, leaveColumns, qaColumns, scheduleColumns } from './student';
import { SignedAction, signPayload, type UpdateToken } from './screens';

const base = '/api/v1/teacher';
const field = (form: FormData, key: string) => asString(form.get(key));
const isoDateTime = (form: FormData, key: string) => new Date(field(form, key)).toISOString();
const slotLabel = (row: Row) => `${display(row.class_code)} · ${display(row.subject_name)} · Thứ ${display(row.day_of_week)}, tiết ${display(row.period_slot)}`;
const roster = (id: string) => `${base}/teaching-assignments/${encodeURIComponent(id)}/roster`;

function RowOptions({ rows, label = (row) => display(row.title) }: {rows: Row[]; label?: (row: Row) => string}) {
  return <>{rows.map((row) => <option key={asString(row.id)} value={asString(row.id)}>{label(row)}</option>)}</>;
}

function PickRow({ rows, label, title, children }: {rows: Row[]; label?: (row: Row) => string; title: string; children: (row: Row) => ReactNode}) {
  const [id, setId] = useState('');
  const row = rows.find((item) => item.id === id);
  if (!rows.length) return <Notice>Chưa có dữ liệu để chọn.</Notice>;
  return <div className="space-y-4">
    <Field label={title}><select className={inputClass} value={id} onChange={(event) => setId(event.target.value)}>
      <option value="">Chọn…</option><RowOptions rows={rows} label={label} />
    </select></Field>
    {row && <div key={id}>{children(row)}</div>}
  </div>;
}

function Attendance({ api }: {api: Requester}) {
  const [revision, setRevision] = useState(0);
  return <>
    <Collection api={api} path={base + '/schedule'} title="Lịch dạy" columns={scheduleColumns} />
    <Collection api={api} path={base + '/logbooks'} title="Sổ đầu bài" columns={[
      ['teaching_date', 'Ngày'], ['period_slot', 'Tiết'], ['lesson_topic', 'Bài dạy'], ['teacher_remarks', 'Nhận xét'], ['period_rating', 'Xếp loại'],
    ]} revision={revision} />
    <Collection api={api} path={base + '/schedule'} title="Điểm danh và ghi sổ đầu bài" columns={[]} renderScan={(rows) =>
      <PickRow rows={rows} title="Chọn tiết dạy" label={slotLabel}>{(slot) => <Collection api={api} path={roster(asString(slot.id))} title="Học sinh trong lớp" columns={[]} renderScan={(students) =>
        students.length ? <ActionForm label="Lưu điểm danh" onSuccess={() => setRevision((n) => n + 1)} onSubmit={async (form) => {
          await api(base + '/attendance', { body: {
            teaching_assignment_id: slot.id, teaching_date: form.get('date'), lesson_topic: form.get('topic'),
            teacher_remarks: form.get('remarks'), period_rating: form.get('rating'),
            entries: students.map((row) => ({ student_id: row.id, attendance_status: form.get(`attendance-${row.id}`) })),
          } });
          return 'Đã lưu điểm danh.';
        }}>
          <Field label="Ngày dạy"><input name="date" className={inputClass} type="date" required /></Field>
          <Field label="Bài dạy"><input name="topic" className={inputClass} maxLength={255} required /></Field>
          <Field label="Nhận xét"><textarea name="remarks" className={inputClass} maxLength={5000} /></Field>
          <Field label="Xếp loại tiết"><select name="rating" className={inputClass}>{['A', 'B', 'C', 'D'].map((rating) => <option key={rating}>{rating}</option>)}</select></Field>
          <Table rows={students} columns={[
            ['student_code', 'Mã'], ['full_name', 'Học sinh'],
            ['attendance', 'Điểm danh', (row) => <select aria-label={`Điểm danh ${display(row.full_name)}`} name={`attendance-${row.id}`} className={inputClass}>
              {['PRESENT', 'EXCUSED_ABSENT', 'UNEXCUSED_ABSENT', 'LATE'].map((status) => <option key={status} value={status}>{display(status)}</option>)}
            </select>],
          ]} />
        </ActionForm> : <Notice>Chưa có học sinh trong lớp.</Notice>} />}</PickRow>} />
  </>;
}

function Lms({ api, session }: {api: Requester; session: Session}) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  return <>
    <Collection api={api} path={base + '/materials'} title="Học liệu" columns={[
      ['title', 'Tiêu đề'], ['class_code', 'Lớp'], ['subject_name', 'Môn'], ['visibility_scope', 'Phạm vi'],
      ['file_id', 'Tệp', (row) => <DownloadFile path={`/api/v1/materials/${encodeURIComponent(asString(row.id))}/download`} session={session} name={asString(row.title)} />],
    ]} revision={revision} />
    <Collection api={api} path={base + '/assignments'} title="Bài tập và bài nộp" columns={[]} revision={revision} renderScan={(rows) =>
      <PickRow rows={rows} label={(row) => `${display(row.title)} · ${display(row.class_code)}`} title="Bài tập">
        {(assignment) => <Submissions api={api} session={session} assignment={assignment} />}
      </PickRow>} />
    <Collection api={api} path={base + '/schedule'} title="Giao bài và đăng học liệu" columns={[]} renderScan={(slots) => slots.length ? <>
      <div className="grid gap-4 xl:grid-cols-2">
        <ActionForm label="Đăng học liệu" onSuccess={refresh} onSubmit={async (form) => {
          const file = await upload(api, form.get('file') as File);
          await api(base + '/materials', { body: { teaching_assignment_id: form.get('slot'), title: form.get('title'), file_id: file.id, visibility_scope: form.get('visibility') } });
          return 'Đã đăng học liệu.';
        }}>
          <Field label="Tiết dạy"><select required name="slot" className={inputClass}><RowOptions rows={slots} label={slotLabel} /></select></Field>
          <Field label="Tiêu đề học liệu"><input name="title" className={inputClass} maxLength={255} required /></Field>
          <Field label="Phạm vi"><select name="visibility" className={inputClass}><option value="CLASS_STUDENTS">Thành viên lớp</option><option value="INTERNAL_COUNCIL_ONLY">Nội bộ hội đồng</option></select></Field>
          <Field label="Tệp học liệu"><input name="file" className={inputClass} type="file" required /></Field>
        </ActionForm>
        <ActionForm label="Giao bài tập" onSuccess={refresh} onSubmit={async (form) => {
          await api(base + '/assignments', { body: {
            teaching_assignment_id: form.get('slot'), title: form.get('title'), instructions: form.get('instructions'),
            deadline: isoDateTime(form, 'deadline'), late_close_at: isoDateTime(form, 'close'), max_attempts: Number(form.get('attempts')),
            penalty_rate: field(form, 'penalty') || null,
          } });
          return 'Đã giao bài tập.';
        }}>
          <Field label="Tiết dạy"><select required name="slot" className={inputClass}><RowOptions rows={slots} label={slotLabel} /></select></Field>
          <Field label="Tên bài tập"><input name="title" className={inputClass} maxLength={255} required /></Field>
          <Field label="Hướng dẫn"><textarea name="instructions" className={inputClass} maxLength={12000} required /></Field>
          <Field label="Hạn nộp"><input name="deadline" type="datetime-local" className={inputClass} required /></Field>
          <Field label="Đóng cổng nộp muộn"><input name="close" type="datetime-local" className={inputClass} required /></Field>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Số lượt"><input name="attempts" type="number" min={1} max={20} defaultValue={3} className={inputClass} required /></Field>
            <Field label="Trừ muộn (%)"><input name="penalty" type="number" min={0} max={100} step="0.01" placeholder="Theo quy chế" className={inputClass} /></Field></div>
        </ActionForm>
      </div>
    </> : <Notice>Cần ít nhất một phân công giảng dạy đã duyệt.</Notice>} />
  </>;
}

function Submissions({ api, session, assignment }: {api: Requester; session: Session; assignment: Row}) {
  const [revision, setRevision] = useState(0);
  return <Collection api={api} path={`${base}/assignments/${encodeURIComponent(asString(assignment.id))}/submissions`} title={asString(assignment.title)} revision={revision} columns={[
    ['student_name', 'Học sinh'], ['attempt_number', 'Lượt'], ['submitted_at', 'Nộp lúc'], ['penalty_percent', 'Phạt (%)'],
    ['final_score', 'Điểm sau phạt'],
    ['file', 'Bài nộp', (row) => <DownloadFile session={session} name="bai-nop" path={`${base}/submissions/${encodeURIComponent(asString(row.id))}/file`} />],
    ['grade', 'Chấm điểm', (row) => <ActionForm label="Lưu điểm" onSuccess={() => setRevision((n) => n + 1)} onSubmit={async (form) => {
      const result = await api<Row>(`${base}/submissions/${encodeURIComponent(asString(row.id))}/grade`, {
        method: 'PATCH', body: { raw_score: form.get('score'), teacher_feedback: form.get('feedback') },
      });
      return `Điểm sau phạt: ${display(result.final_score)}.`;
    }}>
      <Field label="Điểm gốc"><input name="score" type="number" min={0} max={10} step="0.01" defaultValue={asString(row.raw_score)} className={inputClass} required /></Field>
      <Field label="Nhận xét"><textarea name="feedback" className={inputClass} defaultValue={asString(row.teacher_feedback)} maxLength={8000} /></Field>
    </ActionForm>],
  ]} />;
}

function ScoreSheet({ api, updateToken, sheet, slots, refresh }: {
  api: Requester; updateToken: UpdateToken; sheet: Row; slots: Row[]; refresh: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const id = encodeURIComponent(asString(sheet.id));
  const slot = slots.find((row) => row.class_id === sheet.class_id && row.subject_id === sheet.subject_id && row.semester_id === sheet.semester_id);
  return <Collection api={async <T,>(path: string, options?: Parameters<Requester>[1]) => {
    const response = await api<{grades: Row[]}>(path, options);
    return { items: response.grades } as T;
  }} title="Điểm thành phần" path={`/api/v1/grades/sheets/${id}`} revision={revision} columns={[]} renderScan={(grades) => <>
    <Table rows={grades} columns={gradeColumns.slice(2).concat([['id', 'Mã điểm']])} />
    {sheet.sheet_status === 'DRAFT' && slot && <Collection api={api} path={roster(asString(slot.id))} title="Nhập hoặc cập nhật điểm" columns={[]} renderScan={(students) =>
      <PickRow rows={students} title="Học sinh" label={(row) => asString(row.full_name)}>
        {(student) => {
          const grade = grades.find((row) => row.student_id === student.id);
          return <ActionForm label="Cập nhật điểm" onSuccess={() => setRevision((n) => n + 1)} onSubmit={async (form) => {
            const scores = (name: string) => field(form, name).split(',').map((value) => value.trim()).filter(Boolean);
            await api(`${base}/grade-sheets/${id}/grades`, { method: 'PUT', body: {
              student_id: student.id, oral_scores_json: scores('oral_scores_json'), quiz_15m_scores_json: scores('quiz_15m_scores_json'),
              period_45m_scores_json: scores('period_45m_scores_json'), final_exam_score: field(form, 'final') || null,
            } });
            return 'Đã lưu điểm.';
          }}>
            <p className="text-sm text-slate-600">Ngăn điểm bằng dấu phẩy. Dùng dấu chấm cho số thập phân.</p>
            {[
              ['oral_scores_json', 'Thường xuyên'], ['quiz_15m_scores_json', 'Kiểm tra 15 phút'], ['period_45m_scores_json', 'Giữa kỳ'],
            ].map(([key, label]) => <Field label={label} key={key}><input name={key} className={inputClass} defaultValue={Array.isArray(grade?.[key]) ? (grade?.[key] as number[]).join(',') : ''} /></Field>)}
            <Field label="Cuối kỳ"><input name="final" className={inputClass} type="number" min={0} max={10} step="0.01" defaultValue={asString(grade?.final_exam_score)} /></Field>
          </ActionForm>;
        }}
      </PickRow>} />}
    {['DRAFT', 'UNLOCKED_FOR_EDIT'].includes(asString(sheet.sheet_status)) && grades.length > 0 && <div className="mt-3">
      <SignedAction api={api} updateToken={updateToken} action="GRADE_LOCK_S3" label="Yêu cầu ký khóa bảng điểm"
        payload={() => api(`${base}/grade-sheets/${id}/signing-payload`)}
        submit={(challengeId) => api(`${base}/grade-sheets/${id}/lock-s3`, { body: { challenge_id: challengeId } })} onSuccess={refresh} />
    </div>}
  </>} />;
}

function Gradebooks({ api, updateToken }: {api: Requester; updateToken: UpdateToken}) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  return <Collection api={api} path={base + '/schedule'} title="Sổ điểm bộ môn" columns={[]} renderScan={(slots) => <>
    <Collection api={api} path={base + '/grade-sheets'} title="Bảng điểm" columns={[]} revision={revision} renderScan={(sheets) =>
      <PickRow rows={sheets} title="Bảng điểm" label={(row) => `${display(row.class_code)} · ${display(row.subject_name)} · ${display(row.sheet_status)}`}>
        {(sheet) => <ScoreSheet api={api} updateToken={updateToken} sheet={sheet} slots={slots} refresh={refresh} />}
      </PickRow>} />
    {slots.length > 0 && <div className="mt-4"><ActionForm label="Tạo bảng điểm" onSuccess={refresh} onSubmit={async (form) => {
      const slot = slots.find((row) => row.id === form.get('slot'));
      if (!slot) throw new ApiError(422, 'Chọn tiết dạy.');
      await api(base + '/grade-sheets', { body: { semester_id: slot.semester_id, class_id: slot.class_id, subject_id: slot.subject_id } });
      return 'Đã tạo bảng điểm.';
    }}><Field label="Phân công giảng dạy"><select name="slot" className={inputClass} required><RowOptions rows={slots} label={slotLabel} /></select></Field></ActionForm></div>}
  </>} />;
}

function AppealCreateForm({ api, updateToken, refresh }: {api: Requester; updateToken: UpdateToken; refresh: () => void}) {
  return <Collection api={api} title="Tạo đơn sửa điểm cuối kỳ" path={base + '/grade-sheets'} columns={[]} renderScan={(rows) =>
    <PickRow rows={rows.filter((row) => ['LOCKED_S3', 'BOARD_FINAL_SIGNED'].includes(asString(row.sheet_status)))} title="Bảng điểm đã khóa"
      label={(row) => `${display(row.class_code)} · ${display(row.subject_name)}`}>
      {(sheet) => <DataView<{grades: Row[]}> api={api} path={`/api/v1/grades/sheets/${encodeURIComponent(asString(sheet.id))}`} title="Chọn điểm cần sửa">
        {(data) => <PickRow rows={data.grades.filter((grade) => grade.final_exam_score != null)} title="Điểm cuối kỳ"
          label={(row) => `${display(row.student_name ?? row.full_name ?? row.student_code ?? row.student_id)} · ${display(row.final_exam_score)}`}>
          {(grade) => <AppealDraft api={api} updateToken={updateToken} grade={grade} refresh={refresh} />}
        </PickRow>}
      </DataView>}
    </PickRow>} />;
}

function AppealDraft({ api, updateToken, grade, refresh }: {api: Requester; updateToken: UpdateToken; grade: Row; refresh: () => void}) {
  const [draft, setDraft] = useState<Row>();
  return draft ? <div className="space-y-3">
    <p className="text-sm">Điểm đề xuất {display(draft.proposed_new_score)} · {display(draft.reason)}</p>
    <SignedAction api={api} updateToken={updateToken} label="Yêu cầu ký đơn" action="APPEAL_CREATE_S3" payload={() => signPayload(draft)}
      submit={(challengeId) => api('/api/v1/grades/appeal/create', { body: { ...draft, challenge_id: challengeId } })}
      onSuccess={() => { setDraft(undefined); refresh(); }} />
    <button className={secondary} onClick={() => setDraft(undefined)}>Hủy bản nháp</button>
  </div> : <ActionForm label="Chuẩn bị đơn" onSubmit={async (form) => {
    const file = await upload(api, form.get('file') as File);
    setDraft({
      exam_grade_id: grade.id,
      score_component: 'FINAL_EXAM',
      proposed_new_score: Number(form.get('proposed')).toFixed(2),
      reason: form.get('reason'),
      evidence_file_id: file.id,
    });
    return 'Đơn đã sẵn sàng để ký.';
  }}>
    <Field label="Điểm đề xuất"><input name="proposed" type="number" min={0} max={10} step="0.01" className={inputClass} required /></Field>
    <Field label="Lý do sửa (từ 10 ký tự)"><textarea name="reason" minLength={10} maxLength={5000} className={inputClass} required /></Field>
    <Field label="Tệp minh chứng"><input name="file" type="file" className={inputClass} required /></Field>
  </ActionForm>;
}

function TeacherAppeals({ api, updateToken }: {api: Requester; updateToken: UpdateToken}) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  return <>
    <Collection api={api} title="Đề nghị sửa điểm đã gửi" path={base + '/appeals'} revision={revision} columns={[
      ['appeal_code', 'Mã đơn'], ['old_score', 'Điểm cũ'], ['proposed_new_score', 'Điểm đề xuất'], ['status', 'Trạng thái'],
      ['apply', 'Áp dụng', (row) => row.status === 'APPROVED' ? <ActionForm label="Áp dụng điểm đã duyệt" onSuccess={refresh} onSubmit={async () => {
        await api(`${base}/appeals/${encodeURIComponent(asString(row.id))}/apply`, { method: 'POST' });
        return 'Đã cập nhật điểm.';
      }}><span /></ActionForm> : '—'],
    ]} />
    <AppealCreateForm api={api} updateToken={updateToken} refresh={refresh} />
  </>;
}

function Homeroom({ api, session }: {api: Requester; session: Session}) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((n) => n + 1);
  return <>
    <Collection api={api} path={base + '/leave-requests'} title="Đơn xin nghỉ" revision={revision} columns={[
      ['student_name', 'Học sinh'], ...leaveColumns,
      ['attachment', 'Minh chứng', (row) => row.attachment_uri ? <DownloadFile session={session} name="minh-chung" path={`${base}/leave-requests/${encodeURIComponent(asString(row.id))}/attachment`} /> : '—'],
      ['review', 'Xử lý', (row) => row.status === 'PENDING' ? <ActionForm label="Lưu quyết định" onSuccess={refresh} onSubmit={async (form) => {
        await api(`${base}/leave-requests/${encodeURIComponent(asString(row.id))}`, { method: 'PATCH', body: { status: form.get('decision') } });
        return 'Đã lưu quyết định.';
      }}>
        <select name="decision" aria-label="Quyết định" className={inputClass}><option value="APPROVED">Duyệt</option><option value="REJECTED">Từ chối</option></select>
      </ActionForm> : '—'],
    ]} />
    <DataView<{teacher_profile_id?: string; homeroom_class?: string}> api={api} path="/api/auth/me" title="Hồ sơ lớp chủ nhiệm">
      {(account) => <Collection api={api} path="/api/v1/classes" title="Lớp chủ nhiệm" columns={[]} renderScan={(rows) =>
        <PickRow rows={rows.filter((row) => row.class_code === account.homeroom_class || (account.teacher_profile_id && row.homeroom_teacher_id === account.teacher_profile_id))} title="Lớp" label={(row) => asString(row.class_name)}>
          {(row) => <DataView<{students: Row[]; grades: Row[]; conduct: Row[]}> api={api} path={`${base}/homeroom/${encodeURIComponent(asString(row.id))}`} title={asString(row.class_name)}>
            {(records) => <div className="space-y-4">
              <Table rows={records.students} columns={[[ 'roll_number', 'Số thứ tự' ], [ 'student_code', 'Mã' ], [ 'full_name', 'Họ tên' ]]} />
              <Table rows={records.grades.map((grade) => ({ ...grade, student_name: records.students.find((student) => student.id === grade.student_id)?.full_name }))} columns={[[ 'student_name', 'Học sinh' ], ...gradeColumns]} />
              <Table rows={records.conduct.map((conduct) => ({ ...conduct, student_name: records.students.find((student) => student.id === conduct.student_id)?.full_name }))} columns={[[ 'student_name', 'Học sinh' ], [ 'conduct_grade', 'Rèn luyện' ], [ 'homeroom_comment', 'Nhận xét' ]]} />
            </div>}
          </DataView>}
        </PickRow>} />}
    </DataView>
  </>;
}

function Questions({ api }: {api: Requester}) {
  const [revision, setRevision] = useState(0);
  return <Collection api={api} title="Hỏi đáp học tập" path={base + '/qa'} revision={revision} columns={[
    ...qaColumns,
    ['respond', 'Trả lời', (row) => row.status === 'CLOSED' ? '—' : <ActionForm label="Gửi trả lời" onSuccess={() => setRevision((n) => n + 1)} onSubmit={async (data) => {
      await api(`${base}/qa/${encodeURIComponent(asString(row.id))}/answer`, { method: 'PUT', body: { answer_body: data.get('answer') } });
      return 'Đã gửi trả lời.';
    }}>
      <Field label="Câu trả lời"><textarea name="answer" className={inputClass} defaultValue={asString(row.answer_body)} maxLength={10000} required /></Field>
    </ActionForm>],
  ]} />;
}

export function Teacher({ api, code, session, updateToken }: {api: Requester; code: ScreenCode; session: Session; updateToken: UpdateToken}) {
  switch (code) {
    case 'SCR-TCH-01': return <Attendance api={api} />;
    case 'SCR-TCH-02': return <Gradebooks api={api} updateToken={updateToken} />;
    case 'SCR-TCH-03': return <TeacherAppeals api={api} updateToken={updateToken} />;
    case 'SCR-TCH-04': return <Lms api={api} session={session} />;
    case 'SCR-TCH-05': return <Homeroom api={api} session={session} />;
    default: return <Questions api={api} />;
  }
}
