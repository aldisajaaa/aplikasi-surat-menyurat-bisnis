import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../env';
import { attemptLogin, createSession, destroySession, ensureAdmin, SESSION_SECONDS } from '../lib/auth';
import { randomToken } from '../lib/crypto';
import { COOKIE_BASE, htmlResponse, str, takeFlash, type Ctx } from '../lib/http';
import { LoginPage } from '../views/login';

export const authRoutes = new Hono<AppEnv>();

const NOTICE: Record<string, string> = {
  missing_secret:
    'Aplikasi belum dikonfigurasi: secret ADMIN_PASSWORD belum diisi di Cloudflare. Isi secret tersebut (minimal 8 karakter), lalu muat ulang halaman ini; akun admin dibuat otomatis.',
  weak_secret: 'ADMIN_PASSWORD terlalu pendek (minimal 8 karakter). Ganti secret tersebut, lalu muat ulang halaman ini.',
};

function preToken(c: Ctx): string {
  let pre = getCookie(c, 'csrf_pre');
  if (!pre || !/^[a-f0-9]{64}$/.test(pre)) {
    pre = randomToken();
    setCookie(c, 'csrf_pre', pre, { ...COOKIE_BASE, maxAge: 3600 });
  }
  return pre;
}

authRoutes.get('/login', async (c) => {
  if (c.get('user')) return c.redirect('/');
  const status = await ensureAdmin(c.env);
  const csrf = preToken(c);
  return htmlResponse(c, <LoginPage csrf={csrf} error={takeFlash(c)?.msg} notice={NOTICE[status]} />);
});

authRoutes.post('/login', async (c) => {
  const status = await ensureAdmin(c.env);
  const form = await c.req.parseBody();
  const username = str(form.username).trim();
  const password = str(form.password);
  const render = (error: string) => htmlResponse(c, <LoginPage csrf={preToken(c)} error={error} notice={NOTICE[status]} username={username} />);

  if (username === '' || password === '') return render('Username atau sandi salah.');
  const r = await attemptLogin(c.env.DB, username, password);
  if (!r.ok) return render(r.locked ? 'Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.' : 'Username atau sandi salah.');

  const { token } = await createSession(c.env.DB, r.userId);
  setCookie(c, 'sid', token, { ...COOKIE_BASE, maxAge: SESSION_SECONDS });
  deleteCookie(c, 'csrf_pre', { path: '/' });
  return c.redirect('/');
});

authRoutes.post('/logout', async (c) => {
  const token = c.get('session');
  if (token) await destroySession(c.env.DB, token);
  deleteCookie(c, 'sid', { path: '/' });
  return c.redirect('/login');
});
