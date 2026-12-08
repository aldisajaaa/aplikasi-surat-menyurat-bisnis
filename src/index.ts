import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { HttpError, type AppEnv } from './env';
import { ensureSchema } from './db/schema';
import { getSession } from './lib/auth';
import { errorResponse, safeBack, safeEqual, setFlash } from './lib/http';
import { authRoutes } from './routes/auth';
import { agendaRoutes } from './routes/agenda';
import { dokumenRoutes } from './routes/dokumen';
import { dashboardRoutes } from './routes/dashboard';
import { penggunaRoutes } from './routes/pengguna';
import { referensiRoutes } from './routes/referensi';
import { suratRoutes } from './routes/surat';

const MAX_BODY = 3 * 1024 * 1024; // batas kasar permintaan; lampiran dibatasi 2 MB di tempat lain

const app = new Hono<AppEnv>();

// 1) Skema D1 + data referensi awal (sekali per isolate).
app.use('*', async (c, next) => {
  await ensureSchema(c.env.DB);
  await next();
});

// Aset statis (di produksi dilayani platform lebih dulu; ini jalur cadangan dan untuk tes).
app.get('/assets/*', (c) => c.env.ASSETS.fetch(c.req.raw));

// 2) Tolak badan permintaan yang terlalu besar dengan pesan yang jelas.
app.use('*', async (c, next) => {
  if (c.req.method === 'POST' && Number(c.req.header('content-length') ?? 0) > MAX_BODY) {
    setFlash(c, 'Data yang dikirim terlalu besar. Lampiran maksimal 2 MB; formulir perlu diisi ulang.', 'danger');
    return c.redirect(safeBack(c));
  }
  await next();
});

// 3) Muat sesi (pengguna dibaca dari DB tiap permintaan, jadi perubahan peran/hapus langsung berlaku).
app.use('*', async (c, next) => {
  const token = getCookie(c, 'sid') ?? '';
  const s = token ? await getSession(c.env.DB, token) : null;
  c.set('user', s?.user ?? null);
  c.set('csrf', s?.csrf ?? '');
  c.set('session', s ? token : null);
  await next();
});

// 4) CSRF untuk semua permintaan yang mengubah data.
app.use('*', async (c, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const sent = typeof form._csrf === 'string' ? form._csrf : '';
    const expected = c.get('user') ? c.get('csrf') : (getCookie(c, 'csrf_pre') ?? '');
    if (!sent || !expected || !safeEqual(sent, expected)) throw new HttpError(419, 'Token keamanan tidak valid atau sesi berakhir. Muat ulang halaman lalu coba lagi.');
  }
  await next();
});

// 5) Penjaga: selain /login, wajib login.
app.use('*', async (c, next) => {
  if (!c.get('user') && new URL(c.req.url).pathname !== '/login') return c.redirect('/login');
  await next();
});

app.route('/', authRoutes);
app.route('/', dashboardRoutes);
app.route('/', referensiRoutes);
app.route('/', penggunaRoutes);
app.route('/', suratRoutes('masuk'));
app.route('/', suratRoutes('keluar'));
app.route('/', dokumenRoutes);
app.route('/', agendaRoutes);

app.notFound((c) => errorResponse(c, 404, 'Halaman yang Anda cari tidak ditemukan.'));

app.onError((err, c) => {
  if (err instanceof HttpError) {
    if (err.status === 419 && !c.get('user')) {
      setFlash(c, 'Sesi berakhir. Silakan masuk kembali.', 'danger');
      return c.redirect('/login');
    }
    return errorResponse(c, err.status, err.message);
  }
  console.error(err);
  return errorResponse(c, 500, 'Terjadi kesalahan pada server. Silakan coba lagi; bila berulang, hubungi administrator.');
});

export default app;
