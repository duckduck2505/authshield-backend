import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Bot, GraduationCap, LogOut, Menu, ShieldCheck, UserRound } from 'lucide-react';
import { DEFAULT_SCREEN_BY_SCOPE, MASTER_SITEMAP_28, type AcrLevel, type ScreenCode, type WorkspaceScope } from '../services/api';
import { ApiError, errorText, request, type Credentials, type Requester, type Row, type Session } from './client';
import { ActionForm, Card, Field, Notice, inputClass, primary, secondary } from './ui';
import { AccountView, Assistant, WorkspaceScreen } from './screens';

const roles: Record<WorkspaceScope, string> = {
  ADMIN: 'Quản trị viên', BOARD: 'Ban giám hiệu', TEACHER: 'Giáo viên', STUDENT: 'Học sinh',
};

type Profile = { user: Row; full_name?: string; active_scope: WorkspaceScope; roles: string[] };
type CredentialUpdate = { access_token: string; acr?: AcrLevel };
type Gate = 'login' | 'password' | 'mfa' | 'workspace';

function GateLayout({ title, children }: {title: string; children: ReactNode}) {
  return <main className="grid min-h-screen place-items-center bg-[#F4F8FD] p-4 sm:p-8">
    <div className="edu-card grid w-full max-w-4xl overflow-hidden md:grid-cols-[2fr_3fr]">
      <aside className="border-b border-blue-100 bg-gradient-to-br from-blue-50 to-sky-100 p-7 sm:p-10 md:border-b-0 md:border-r">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-white"><GraduationCap size={24} /></span>
          <div><p className="font-bold">AuthShield-LMS</p><p className="text-xs font-medium text-blue-700">Cổng quản trị học đường</p></div>
        </div>
        <h1 className="mt-7 text-2xl font-bold">Học tập, giảng dạy và quản lý</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">Đăng nhập bằng tài khoản do nhà trường cấp để mở không gian làm việc của bạn.</p>
      </aside>
      <section className="p-7 sm:p-10"><h2 className="mb-5 text-xl font-bold">{title}</h2>{children}</section>
    </div>
  </main>;
}

export function LiveApp() {
  const [credentials, setCredentials] = useState<Credentials>();
  const [gate, setGate] = useState<Gate>('login');
  const [profile, setProfile] = useState<Profile>();
  const [screen, setScreen] = useState<ScreenCode | 'account' | 'assistant'>('account');
  const [totp, setTotp] = useState<{secret: string; otpauth_uri: string}>();
  const [status, setStatus] = useState('');
  const [loginError, setLoginError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const credentialRef = useRef<Credentials>();
  const refreshRef = useRef<Promise<Credentials>>();

  const install = useCallback((session?: Credentials) => {
    credentialRef.current = session;
    setCredentials(session);
  }, []);

  const clear = useCallback(() => {
    install(undefined);
    setGate('login');
    setProfile(undefined);
    setTotp(undefined);
    setMobileOpen(false);
  }, [install]);

  const api = useCallback<Requester>(async <T,>(path: string, options?: Parameters<Requester>[1]) => {
    const session = credentialRef.current;
    if (!session) throw new ApiError(401, 'Phiên đăng nhập đã hết.');
    try {
      return await request<T>(path, options, session);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || path.startsWith('/api/auth/step-up/') || path === '/api/auth/password') throw error;
      const currentSession = credentialRef.current;
      if (!currentSession || currentSession.active_scope !== session.active_scope) throw error;
      if (currentSession.access_token !== session.access_token) return request<T>(path, options, currentSession);
      if (!refreshRef.current) {
        refreshRef.current = request<Credentials>('/api/auth/refresh', { body: { refresh_token: session.refresh_token } })
          .then((updated) => {
            if (credentialRef.current !== session) throw new ApiError(401, 'Phiên đăng nhập đã thay đổi.');
            const next = { ...session, ...updated };
            install(next);
            return next;
          }).catch((failure) => {
            if (credentialRef.current === session) {
              clear();
              setStatus('Phiên hết hạn. Vui lòng đăng nhập lại.');
            }
            throw failure;
          }).finally(() => { refreshRef.current = undefined; });
      }
      return request<T>(path, options, await refreshRef.current);
    }
  }, [clear, install]);

  useEffect(() => {
    if (gate !== 'workspace' || !credentials?.active_scope) return;
    const abort = new AbortController();
    api<Profile>('/api/auth/me', { signal: abort.signal })
      .then((data) => { if (!abort.signal.aborted) setProfile(data); })
      .catch((error) => { if (!abort.signal.aborted) setStatus(errorText(error)); });
    return () => abort.abort();
  }, [api, gate, credentials?.active_scope]);

  function enter(session: Credentials) {
    install(session);
    if (session.must_change_password) setGate('password');
    else if (session.mfa_required && session.acr === 'S1') setGate('mfa');
    else {
      setGate('workspace');
      setScreen(DEFAULT_SCREEN_BY_SCOPE[session.active_scope]);
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setLoginError('');
    setStatus('');
    try {
      const data = new FormData(event.currentTarget);
      const result = await request<Credentials>('/api/auth/login', {
        body: { username: String(data.get('username')).trim(), password: data.get('password') },
      });
      enter(result);
    } catch (error) {
      setLoginError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    const active = credentialRef.current;
    if (!active) { clear(); return; }
    try {
      await api('/api/auth/logout', { method: 'POST' });
      clear();
      setStatus('');
    } catch (error) {
      setStatus(errorText(error));
    }
  }

  async function switchScope(target: WorkspaceScope) {
    if (!credentials || busy || target === credentials.active_scope) return;
    setBusy(true);
    setStatus('');
    try {
      const result = await api<{ access_token: string; active_scope: WorkspaceScope; acr?: AcrLevel }>('/api/auth/switch-context', { body: { target_workspace: target } });
      const active = credentialRef.current;
      if (active) {
        setProfile(undefined);
        install({ ...active, ...result });
        setScreen(DEFAULT_SCREEN_BY_SCOPE[target]);
        setMobileOpen(false);
      }
    } catch (error) {
      setStatus(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  function updateToken(result: CredentialUpdate) {
    const active = credentialRef.current;
    if (active) install({ ...active, ...result });
  }

  if (!credentials || gate === 'login') return <GateLayout title="Đăng nhập hệ thống">
    <form onSubmit={login} className="space-y-4">
      <Field label="Tài khoản"><input className={inputClass} name="username" autoComplete="username" required maxLength={64} autoFocus /></Field>
      <Field label="Mật khẩu"><input type="password" className={inputClass} name="password" autoComplete="current-password" maxLength={256} required /></Field>
      {(loginError || status) && <Notice error={Boolean(loginError)}>{loginError || status}</Notice>}
      <button className={primary} disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}<ArrowRight size={16} /></button>
    </form>
  </GateLayout>;

  if (gate === 'password') return <GateLayout title="Đổi mật khẩu tạm">
    <ActionForm label="Đổi mật khẩu" onSubmit={async (data) => {
      await api('/api/auth/password', { body: { old_password: data.get('old'), new_password: data.get('next') } });
      clear();
      setStatus('Đã đổi mật khẩu. Đăng nhập lại bằng mật khẩu mới.');
      return 'Đã đổi mật khẩu';
    }}>
      <Field label="Mật khẩu hiện tại"><input name="old" type="password" autoComplete="current-password" className={inputClass} required /></Field>
      <Field label="Mật khẩu mới (từ 12 ký tự)"><input name="next" type="password" autoComplete="new-password" minLength={12} maxLength={128} className={inputClass} required /></Field>
    </ActionForm>
    <button className={`${secondary} mt-4`} onClick={logout}>Đăng xuất</button>
  </GateLayout>;

  if (gate === 'mfa') return <GateLayout title="Xác thực hai yếu tố">
    {!credentials.mfa_enrolled && !totp ? <ActionForm label="Bắt đầu thiết lập TOTP" onSubmit={async () => {
      setTotp(await api('/api/auth/mfa/enroll', { method: 'POST' }));
      return 'Đã tạo khóa thiết lập.';
    }}><p className="text-sm text-slate-600">Thêm tài khoản AuthShield-LMS vào ứng dụng xác thực.</p></ActionForm> :
    <ActionForm label="Xác thực S2" onSubmit={async (data) => {
      const path = totp ? '/api/auth/mfa/confirm' : '/api/auth/step-up/s2';
      const result = await request<CredentialUpdate>(path, { body: { code: data.get('code') } }, credentialRef.current);
      enter({ ...credentials, ...result, acr: 'S2', mfa_enrolled: true });
      setTotp(undefined);
      return 'Đã xác thực.';
    }}>
      {totp && <div className="rounded-xl bg-blue-50 p-3 text-sm">Nhập khóa này vào ứng dụng xác thực theo chế độ TOTP, chu kỳ 30 giây.<div className="mt-2 break-all font-mono">{totp.secret}</div></div>}
      <Field label="Mã TOTP 6 chữ số"><input className={inputClass} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required autoFocus /></Field>
    </ActionForm>}
    {status && <div className="mt-4"><Notice error>{status}</Notice></div>}
    <button className={`${secondary} mt-4`} onClick={logout}>Đăng xuất</button>
  </GateLayout>;

  const scope = credentials.active_scope;
  const switchable = (Object.keys(roles) as WorkspaceScope[]).filter((key) => (profile?.roles ?? credentials.roles).includes(`ROLE_${key}`));
  const screens = MASTER_SITEMAP_28.filter((item) => item.zone === scope);
  const allowAi = scope !== 'ADMIN';
  const title = screen === 'account' ? 'Tài khoản và bảo mật' : screen === 'assistant' ? 'Trợ lý AI' : screens.find((item) => item.code === screen)?.shortTitle ?? 'Tổng quan';
  return <div className="min-h-screen">
    <header className="sticky top-0 z-10 border-b border-[#DCE7F5] bg-white">
      <div className="mx-auto flex min-h-16 max-w-[1600px] flex-wrap items-center justify-between gap-2 px-4 py-2 lg:px-6">
        <div className="flex items-center gap-3">
          <button className={`${secondary} lg:hidden`} aria-label="Menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}><Menu size={18} /></button>
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-blue-600 text-white"><GraduationCap size={22} /></span>
          <strong>AuthShield-LMS</strong>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {switchable.length > 1 && <select aria-label="Không gian làm việc" className="edu-input max-w-40 px-2 py-2 text-sm" value={scope} disabled={busy} onChange={(event) => switchScope(event.target.value as WorkspaceScope)}>
            {switchable.map((key) => <option key={key} value={key}>{roles[key]}</option>)}
          </select>}
          <span className="hidden items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 sm:inline-flex"><ShieldCheck size={15} />{credentials.acr}</span>
          <button className={secondary} onClick={logout}><LogOut size={16} /> Đăng xuất</button>
        </div>
      </div>
    </header>
    <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className={`${mobileOpen ? 'block' : 'hidden'} border-b border-[#DCE7F5] bg-white px-3 py-4 lg:block lg:min-h-[calc(100vh-64px)] lg:border-b-0 lg:border-r`}>
        <div className="mx-2 mb-4 rounded-xl bg-[#F4F8FD] px-3 py-3">
          <p className="truncate text-sm font-bold">{profile?.full_name || String(profile?.user?.username || roles[scope])}</p>
          <p className="text-xs text-slate-500">{roles[scope]}</p>
        </div>
        <nav aria-label="Chức năng" className="space-y-1">
          {[...screens.map(({ code, shortTitle }) => ({ code, title: shortTitle, icon: null })),
            ...(allowAi ? [{ code: 'assistant' as const, title: 'Trợ lý AI', icon: <Bot size={16} /> }] : []),
            { code: 'account' as const, title: 'Tài khoản và bảo mật', icon: <UserRound size={16} /> },
          ].map((item) => <button key={item.code} type="button" aria-current={screen === item.code ? 'page' : undefined}
            onClick={() => { setScreen(item.code); setStatus(''); setMobileOpen(false); }}
            className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium ${screen === item.code ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-50'}`}>
            {item.icon}{item.title}
          </button>)}
        </nav>
      </aside>
      <main className="min-w-0 space-y-4 p-4 sm:p-6" key={scope}>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {status && <Notice error>{status}</Notice>}
        {screen === 'account' ? <AccountView api={api} session={credentials} profile={profile?.user ?? {}} updateToken={updateToken} onPasswordChanged={() => { clear(); setStatus('Đã đổi mật khẩu. Đăng nhập lại.'); }} />
          : screen === 'assistant' ? <Assistant api={api} />
            : <WorkspaceScreen key={screen} code={screen} api={api} session={credentials as Session} updateToken={updateToken} />}
      </main>
    </div>
  </div>;
}
