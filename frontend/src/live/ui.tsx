import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, Inbox, LoaderCircle, RefreshCw } from 'lucide-react';
import { asRows, errorText, type Requester, type Row } from './client';

export const inputClass = 'edu-input w-full px-3 py-2.5 text-sm';
export const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60';
export const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-blue-300 disabled:opacity-60';

export const dictionary: Record<string, string> = {
  ACTIVE: 'Đang hoạt động', DRAFT: 'Nháp', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối',
  PRESENT: 'Có mặt', LATE: 'Đi muộn', ABSENT: 'Vắng', EXCUSED_ABSENT: 'Vắng có phép',
  UNEXCUSED_ABSENT: 'Vắng không phép', PENDING: 'Đang chờ', PENDING_APPROVAL: 'Chờ duyệt',
  LOCKED_S3: 'Đã khóa S3', BOARD_FINAL_SIGNED: 'Đã ký duyệt', UNLOCKED_FOR_EDIT: 'Đang mở sửa',
  CLASS_STUDENTS: 'Thành viên lớp', INTERNAL_COUNCIL_ONLY: 'Nội bộ hội đồng',
  UNPAID: 'Chưa thanh toán', PAID: 'Đã thanh toán', OVERDUE: 'Quá hạn',
};

export const display = (value: unknown): string => {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (typeof value === 'string') {
    if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value)) return new Date(value).toLocaleString('vi-VN');
    return dictionary[value] || value;
  }
  if (Array.isArray(value)) return value.map(display).join(', ') || '—';
  return String(value);
};

export type Column = [string, string] | [string, string, (row: Row) => ReactNode];
export function Table({ rows, columns }: {rows: Row[]; columns: Column[]}) {
  if (!rows.length) return <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Inbox size={18} /> Chưa có dữ liệu</div>;
  return <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead><tr className="border-y border-slate-200 bg-slate-50 text-slate-600">{columns.map(([key, title]) =>
        <th className="whitespace-nowrap px-3 py-2.5 font-semibold" key={key}>{title}</th>
      )}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={String(row.id ?? i)} className="border-b border-slate-100">
        {columns.map(([key, , render]) => <td className="px-3 py-3 align-top" key={key}>{render ? render(row) : display(row[key])}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export function Notice({ children, error = false }: {children: ReactNode; error?: boolean}) {
  return <div role={error ? 'alert' : 'status'} className={`flex gap-2 rounded-xl border px-4 py-3 text-sm ${error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-blue-100 bg-blue-50 text-slate-700'}`}>
    <AlertCircle size={18} className="shrink-0" /><span>{children}</span>
  </div>;
}

export function Card({ title, children, action }: {title: string; children: ReactNode; action?: ReactNode}) {
  return <section className="edu-card p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{title}</h2>{action}</div>
    {children}
  </section>;
}

export function Collection({ api, title, path, columns, revision = 0, renderScan }: {
  api: Requester; title: string; path: string; columns: Column[]; revision?: number;
  renderScan?: (rows: Row[]) => ReactNode;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [pending, setPending] = useState(true);
  const [failure, setFailure] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setPending(true);
    setFailure('');
    api<unknown>(path, { signal: abort.signal }).then(
      (data) => { if (!abort.signal.aborted) { setRows(asRows(data)); setPending(false); } },
      (error) => { if (!abort.signal.aborted) { setFailure(errorText(error)); setPending(false); } },
    );
    return () => abort.abort();
  }, [api, path, revision, reload]);
  return <Card title={title} action={<button className={secondary} type="button" onClick={() => setReload(reload + 1)}><RefreshCw size={14} /> Làm mới</button>}>
    {pending ? <div className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle size={16} className="animate-spin" /> Đang tải…</div>
      : failure ? <Notice error>{failure}</Notice>
        : renderScan ? renderScan(rows) : <Table rows={rows} columns={columns} />}
  </Card>;
}

export function Field({ label, children }: {label: string; children: ReactNode}) {
  return <label className="block text-sm font-medium text-slate-700"><span className="mb-1.5 block">{label}</span>{children}</label>;
}

export function ActionForm({ children, onSubmit, label, onSuccess }: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<string>;
  label: string;
  onSuccess?: () => void;
}) {
  const [status, setStatus] = useState<{message: string; error: boolean}>();
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setStatus(undefined);
    setPending(true);
    try {
      const message = await onSubmit(data);
      setStatus({ message, error: false });
      onSuccess?.();
    } catch (error) {
      setStatus({ message: errorText(error), error: true });
    } finally {
      setPending(false);
    }
  }
  return <form onSubmit={submit} className="space-y-3">
    {children}
    {status && <Notice error={status.error}>{status.message}</Notice>}
    <button disabled={pending} className={primary}>{pending ? 'Đang xử lý…' : label}</button>
  </form>;
}
