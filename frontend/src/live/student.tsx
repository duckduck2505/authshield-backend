import { useCallback, useState, type ReactNode } from 'react';
import { asString, download, errorText, upload, type Requester, type Row, type Session } from './client';
import { ActionForm, Card, Collection, Field, Notice, Table, inputClass, secondary, display, type Column } from './ui';
import type { ScreenCode } from '../services/api';

export function DataView<T>({ api, path, title, children }: {
  api: Requester; path: string; title: string; children: (value: T) => ReactNode;
}) {
  const fetchItem = useCallback<Requester>(async <R,>(target: string, options?: Parameters<Requester>[1]) =>
    ({ items: [await api<T>(target, options)] }) as R, [api]);
  return <Collection api={fetchItem}
    path={path} title={title} columns={[]} renderScan={(rows) => children(rows[0] as T)} />;
}

export const scheduleColumns: Column[] = [
  ['class_code', 'Lớp'], ['subject_name', 'Môn học'],
  ['day_of_week', 'Thứ'], ['period_slot', 'Tiết'], ['approval_status', 'Trạng thái'],
];
export const gradeColumns: Column[] = [
  ['subject_name', 'Môn học'], ['semester_name', 'Học kỳ'], ['oral_scores_json', 'Thường xuyên'],
  ['quiz_15m_scores_json', 'Kiểm tra'], ['period_45m_scores_json', 'Giữa kỳ'],
  ['final_exam_score', 'Cuối kỳ'], ['semester_average', 'Trung bình'], ['status', 'Trạng thái'],
];
export const leaveColumns: Column[] = [
  ['from_date', 'Từ ngày'], ['to_date', 'Đến ngày'], ['reason', 'Lý do'], ['status', 'Trạng thái'],
];
export const qaColumns: Column[] = [
  ['question_title', 'Tiêu đề'], ['question_body', 'Nội dung'], ['answer_body', 'Trả lời'], ['status', 'Trạng thái'],
];

export function DownloadFile({ path, session, name }: {path: string; session: Session; name: string}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <div>
    <button className={secondary} disabled={busy} onClick={async () => {
      setError('');
      setBusy(true);
      try { await download(path, session, name); }
      catch (failure) { setError(errorText(failure)); }
      finally { setBusy(false); }
    }}>{busy ? 'Đang tải…' : 'Tải tệp'}</button>
    {error && <span role="alert" className="block text-xs text-rose-800">{error}</span>}
  </div>;
}

export function Student({ api, code, session }: {api: Requester; code: ScreenCode; session: Session}) {
  const [revision, setRevision] = useState(0);
  const change = () => setRevision((n) => n + 1);
  const base = '/api/v1/student';

  if (code === 'SCR-STU-01') return <DataView<{profile: Row; classes: Row[]; schedule: Row[]}> path={base + '/dashboard'} title="Hồ sơ và lịch học" api={api}>
    {(data) => <div className="space-y-4">
      <dl className="grid gap-3 sm:grid-cols-3">
        {([['full_name', 'Họ tên'], ['student_code', 'Mã học sinh'], ['enrollment_status', 'Trạng thái']] as const).map(([key, label]) => <div className="edu-inset p-3" key={key}>
          <dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{display(data.profile?.[key])}</dd>
        </div>)}
      </dl>
      <Table rows={data.classes ?? []} columns={[[ 'class_code', 'Mã lớp' ], [ 'class_name', 'Tên lớp' ], [ 'room_number', 'Phòng học' ]]} />
      <Table rows={data.schedule ?? []} columns={scheduleColumns} />
    </div>}
  </DataView>;
  if (code === 'SCR-STU-02') return <>
    <Collection api={api} path={base + '/grades'} title="Điểm theo môn" columns={gradeColumns} />
    <Collection api={api} path={base + '/conduct'} title="Kết quả rèn luyện" columns={[
      ['semester_name', 'Học kỳ'], ['conduct_grade', 'Xếp loại'], ['homeroom_comment', 'Nhận xét'],
    ]} />
  </>;
  if (code === 'SCR-STU-03') return <>
    <Collection api={api} path={base + '/attendance'} title="Điểm danh theo tiết" columns={[
      ['teaching_date', 'Ngày'], ['period_slot', 'Tiết'], ['subject_name', 'Môn'], ['attendance_status', 'Trạng thái'], ['note', 'Ghi chú'],
    ]} />
    <Collection api={api} path={base + '/leave-requests'} title="Đơn xin nghỉ đã gửi" columns={leaveColumns} revision={revision} />
    <DataView<{classes: Row[]}> api={api} path={base + '/dashboard'} title="Gửi đơn xin nghỉ">
      {(data) => data.classes?.length ? <ActionForm label="Gửi đơn" onSuccess={change} onSubmit={async (form) => {
        const attachment = form.get('attachment');
        const file = attachment instanceof File && attachment.size ? await upload(api, attachment) : null;
        await api(base + '/leave-requests', { body: {
          class_id: form.get('class_id'), from_date: form.get('from_date'), to_date: form.get('to_date'),
          reason: form.get('reason'), file_id: file?.id ?? null,
        } });
        return 'Đã gửi đơn xin nghỉ.';
      }}>
        <Field label="Lớp"><select required name="class_id" className={inputClass}>{data.classes.map((row) => <option value={asString(row.id)} key={asString(row.id)}>{display(row.class_name ?? row.class_code)}</option>)}</select></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Từ ngày"><input className={inputClass} name="from_date" type="date" required /></Field>
          <Field label="Đến ngày"><input className={inputClass} name="to_date" type="date" required /></Field></div>
        <Field label="Lý do"><textarea className={inputClass} name="reason" required minLength={3} maxLength={3000} /></Field>
        <Field label="Minh chứng (tùy chọn)"><input className={inputClass} name="attachment" type="file" /></Field>
      </ActionForm> : <Notice>Bạn chưa được xếp lớp.</Notice>}
    </DataView>
  </>;
  if (code === 'SCR-STU-04') return <>
    <Collection api={api} path={base + '/materials'} title="Học liệu" columns={[
      ['title', 'Tài liệu'], ['subject_name', 'Môn'], ['created_at', 'Ngày đăng'],
      ['file_id', 'Tệp', (row) => row.file_id ? <DownloadFile path={`/api/v1/materials/${encodeURIComponent(asString(row.id))}/download`} session={session} name={asString(row.title)} /> : '—'],
    ]} />
    <Collection api={api} path={base + '/assignments'} title="Bài tập" revision={revision} columns={[]} renderScan={(rows) => rows.length ?
      <div className="grid gap-3 xl:grid-cols-2">{rows.map((row) => <section className="edu-inset p-4" key={asString(row.id)}>
        <h3 className="font-semibold">{display(row.title)}</h3>
        <p className="mt-1 text-sm text-slate-600">{display(row.subject_name)} · Hạn nộp {display(row.deadline)}</p>
        <p className="my-3 whitespace-pre-wrap text-sm">{display(row.instructions)}</p>
        <p className="mb-3 text-xs text-slate-600">Đã nộp {display(row.attempts ?? 0)}/{display(row.max_attempts)} lượt</p>
        {Array.isArray(row.submissions) && row.submissions.length > 0 && <Table rows={row.submissions} columns={[
          ['attempt_number', 'Lượt'], ['submitted_at', 'Nộp lúc'], ['is_late', 'Muộn'], ['penalty_percent', 'Phạt (%)'], ['final_score', 'Điểm'], ['teacher_feedback', 'Nhận xét'],
        ]} />}
        {row.assignment_type === 'ONLINE_QUIZ' ? <p className="py-2 text-sm text-slate-600">Bài kiểm tra trực tuyến.</p>
          : typeof row.late_close_at === 'string' && Date.parse(row.late_close_at) < Date.now() ? <p className="py-2 text-sm text-slate-600">Đã đóng cổng nộp bài.</p>
            : Number(row.attempts ?? 0) >= Number(row.max_attempts) ? <p className="py-2 text-sm text-slate-600">Đã hết lượt nộp.</p>
              : <div className="mt-3"><ActionForm label="Nộp bài" onSuccess={change} onSubmit={async (form) => {
                const file = await upload(api, form.get('file') as File);
                const response = await api<Row>(`${base}/assignments/${encodeURIComponent(asString(row.id))}/submit`, { body: { file_id: file.id } });
                return response.is_late ? `Đã nộp muộn. Mức phạt ${response.penalty_percent}%.` : 'Đã nộp bài.';
              }}><Field label="Tệp bài làm"><input name="file" type="file" className={inputClass} required /></Field></ActionForm></div>}
      </section>)}</div> : <Notice>Chưa có bài tập được giao.</Notice>} />
  </>;
  if (code === 'SCR-STU-05') return <>
    <Collection api={api} path={base + '/qa'} title="Hỏi đáp với giáo viên" columns={qaColumns} revision={revision} />
    <DataView<{classes: Row[]; schedule: Row[]}> api={api} path={base + '/dashboard'} title="Gửi câu hỏi">
      {(data) => {
        const lessons = [...new Map((data.schedule ?? []).map((row) => [JSON.stringify([row.class_id, row.subject_id]), row])).values()];
        return lessons.length ? <ActionForm label="Gửi câu hỏi" onSuccess={change} onSubmit={async (form) => {
          const [class_id, subject_id] = JSON.parse(asString(form.get('lesson')));
          await api(base + '/qa', { body: { class_id, subject_id, question_title: form.get('title'), question_body: form.get('body') } });
          return 'Đã gửi câu hỏi.';
        }}>
          <Field label="Lớp và môn"><select required name="lesson" className={inputClass}>
            {lessons.map((row) => { const key = JSON.stringify([row.class_id, row.subject_id]); return <option key={key} value={key}>{display(row.class_code)} · {display(row.subject_name)}</option>; })}
          </select></Field>
          <Field label="Tiêu đề"><input name="title" className={inputClass} maxLength={255} required /></Field>
          <Field label="Câu hỏi"><textarea name="body" className={inputClass} maxLength={5000} required /></Field>
        </ActionForm> : <Notice>Chưa có môn học để gửi câu hỏi.</Notice>;
      }}
    </DataView>
    <Notice>Chưa có giao diện làm bài kiểm tra trực tuyến.</Notice>
  </>;
  return <>
    <Collection api={api} path={base + '/tuition'} title="Hóa đơn học phí" columns={[
      ['invoice_code', 'Mã hóa đơn'], ['total_amount', 'Tổng tiền'], ['paid_amount', 'Đã trả'],
      ['remaining_debt', 'Còn lại'], ['due_date', 'Hạn thanh toán'], ['status', 'Trạng thái'],
    ]} />
    <Card title="Thanh toán trực tuyến"><p className="text-sm text-slate-600">Cần cấu hình kết nối cổng thanh toán để mở chức năng thu học phí trực tuyến.</p></Card>
  </>;
}
