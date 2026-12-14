import type { AcrLevel, WorkspaceScope } from '../services/api';

export type Row = Record<string, unknown>;
export type Credentials = {
  access_token: string;
  refresh_token: string;
  active_scope: WorkspaceScope;
  acr: AcrLevel;
  roles: string[];
  must_change_password?: boolean;
  mfa_enrolled?: boolean;
  mfa_required?: boolean;
};
export type Session = Pick<Credentials, 'access_token' | 'active_scope' | 'refresh_token' | 'acr'>;
export type Requester = <T>(path: string, options?: Options) => Promise<T>;
type Options = { method?: string; body?: unknown; signal?: AbortSignal };
type Environment = { VITE_API_ORIGIN?: string };
const origin = (import.meta as ImportMeta & { env: Environment }).env.VITE_API_ORIGIN || '';

export class ApiError extends Error {
  constructor(readonly status: number, readonly detail: string) {
    super(detail);
  }
}

async function getResponse(path: string, options: Options = {}, session?: Session) {
  const headers = new Headers();
  if (session) {
    headers.set('Authorization', `Bearer ${session.access_token}`);
    headers.set('X-Workspace-Context', session.active_scope);
  }
  const multipart = options.body instanceof FormData;
  if (options.body !== undefined && !multipart) headers.set('Content-Type', 'application/json');
  let response: Response;
  try {
    response = await fetch(origin + path, {
      method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
      body: multipart ? options.body as FormData : JSON.stringify(options.body),
      headers,
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, 'Không kết nối được API. Kiểm tra backend đang chạy.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const errors = data.errors ?? data.detail;
    const detail = Array.isArray(errors)
      ? errors.map((x: { loc?: string[]; msg: string }) => `${x.loc?.slice(1).join('.') || 'Dữ liệu'}: ${x.msg}`).join(' • ')
      : typeof data.detail === 'string' ? data.detail : data.title || `HTTP ${response.status}`;
    throw new ApiError(response.status, detail);
  }
  return response;
}

export async function request<T>(path: string, options?: Options, session?: Session): Promise<T> {
  const response = await getResponse(path, options, session);
  return response.status === 204 ? undefined as T : response.json();
}

export async function download(path: string, session: Session, name: string) {
  const response = await getResponse(path, {}, session);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  const disposition = response.headers.get('content-disposition') ?? '';
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plainName = disposition.match(/filename="([^"]+)"/i)?.[1];
  link.download = plainName || name;
  if (encodedName) {
    try { link.download = decodeURIComponent(encodedName); }
    catch { /* Keep the fallback name for malformed headers. */ }
  }
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorText(error: unknown) {
  if (!(error instanceof ApiError)) return 'Có lỗi khi xử lý yêu cầu.';
  if (error.detail === 'Invalid credentials') return 'Tên đăng nhập hoặc mật khẩu không đúng.';
  if (error.detail === 'Invalid OTP' || error.detail === 'Invalid or replayed OTP') return 'Mã TOTP sai, hết hạn hoặc đã dùng.';
  if (error.detail.startsWith('STEP_UP_REQUIRED')) return `Cần xác thực ${error.detail.split(':')[1]} để tiếp tục.`;
  if (error.status === 423) return `Đã khóa (423): ${error.detail}`;
  return error.detail;
}

export const asString = (value: unknown) => value == null ? '' : String(value);
export const asRows = (response: unknown): Row[] => {
  if (Array.isArray(response)) return response;
  if (response && typeof response === 'object' && 'items' in response && Array.isArray(response.items)) return response.items;
  return [];
};

export async function upload(api: Requester, file: File) {
  const body = new FormData();
  body.append('file', file);
  return api<{id: string; filename: string; sha256: string}>('/api/v1/files', { body });
}
