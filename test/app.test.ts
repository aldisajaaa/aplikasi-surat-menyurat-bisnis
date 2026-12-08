import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { call, cookiesFrom, csrfIn, loginAs, makeUser, resetDb } from './helpers';

beforeEach(resetDb);

/** Ambil form login (cookie csrf_pre + token). */
async function loginForm() {
  const res = await call('/login');
  return { cookie: cookiesFrom(res), csrf: csrfIn(await res.text()), res };
}
async function doLogin(username: string, password: string, csrfPage?: { cookie: string; csrf: string }) {
  const f = csrfPage ?? (await loginForm());
  return call('/login', { cookie: f.cookie, csrf: f.csrf, form: { username, password } });
}
const text = (r: Response) => r.text();

describe('akses & aset', () => {
  test('GET / tanpa sesi → 302 /login', async () => {
    const r = await call('/');
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/login');
  });
  test('URL tak dikenal tanpa sesi → /login (bukan bocor 404)', async () => {
    expect((await call('/tidak-ada')).status).toBe(302);
  });
  test('/assets/app.css dapat diakses tanpa login', async () => {
    const r = await call('/assets/app.css');
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('.sidebar');
  });
  test('halaman login 200, memuat form dan cookie csrf_pre HttpOnly', async () => {
    const r = await call('/login');
    expect(r.status).toBe(200);
    const sc = r.headers.getSetCookie().find((c) => c.startsWith('csrf_pre='))!;
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/Secure/i);
    expect(await r.text()).toContain('name="password"');
  });
});

describe('login', () => {
  test('admin dari secret ADMIN_PASSWORD bisa login; cookie sesi HttpOnly+Secure+SameSite=Lax', async () => {
    const r = await doLogin('admin', 'test-admin-pass');
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/');
    const sid = r.headers.getSetCookie().find((c) => c.startsWith('sid='))!;
    expect(sid).toMatch(/HttpOnly/i);
    expect(sid).toMatch(/Secure/i);
    expect(sid).toMatch(/SameSite=Lax/i);
    const home = await call('/', { cookie: cookiesFrom(r) });
    expect(home.status).toBe(200);
    expect(await text(home)).toContain('Super Admin');
  });
  test('sandi salah → 200 dengan pesan; user tak ada sama pesannya', async () => {
    await makeUser('staf', 'budi', 'benar-123');
    const a = await text(await doLogin('budi', 'salah'));
    const b = await text(await doLogin('nobody', 'salah'));
    expect(a).toContain('Username atau sandi salah.');
    expect(b).toContain('Username atau sandi salah.');
  });
  test('5 gagal lalu sandi benar → terkunci', async () => {
    await makeUser('staf', 'budi', 'benar-123');
    for (let i = 0; i < 5; i++) await doLogin('budi', 'salah');
    const r = await doLogin('budi', 'benar-123');
    expect(r.status).toBe(200);
    expect(await text(r)).toContain('Terlalu banyak percobaan gagal');
  });
  test('login tanpa/dengan _csrf salah → kembali ke /login dengan pesan sesi', async () => {
    const f = await loginForm();
    const r = await call('/login', { cookie: f.cookie, csrf: 'salah', form: { username: 'admin', password: 'test-admin-pass' } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/login');
    const r2 = await call('/login', { cookie: f.cookie, form: { username: 'admin', password: 'test-admin-pass' } });
    expect(r2.status).toBe(302);
    const page = await call('/login', { cookie: cookiesFrom(r2, f.cookie) });
    expect(await text(page)).toContain('Sesi berakhir');
  });
  test('sudah login → GET /login mengarahkan ke /', async () => {
    const s = await loginAs('staf');
    const r = await call('/login', { cookie: s.cookie });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/');
  });
  test('tanpa ADMIN_PASSWORD dan tanpa pengguna: pesan konfigurasi (tidak ada akun bawaan)', async () => {
    // Simulasikan lewat ensureAdmin: aplikasi uji punya secret, jadi kosongkan pengguna dan cek jalur pesan lewat modul.
    const { ensureAdmin } = await import('../src/lib/auth');
    await env.DB.prepare('DELETE FROM users').run();
    expect(await ensureAdmin({ DB: env.DB, UPLOADS: env.UPLOADS, ASSETS: env.ASSETS })).toBe('missing_secret');
    expect((await env.DB.prepare('SELECT COUNT(*) c FROM users').first<{ c: number }>())!.c).toBe(0);
  });
});

describe('CSRF, sesi, logout', () => {
  test('POST terautentikasi tanpa _csrf → 419 di dalam layout', async () => {
    const s = await loginAs('staf');
    const r = await call('/logout', { method: 'POST', cookie: s.cookie, form: {} });
    expect(r.status).toBe(419);
    expect(await text(r)).toContain('class="sidebar"');
  });
  test('POST dengan _csrf salah → 419', async () => {
    const s = await loginAs('staf');
    expect((await call('/logout', { cookie: s.cookie, csrf: 'salah', form: {} })).status).toBe(419);
  });
  test('POST tanpa sesi (sesi habis) → redirect /login dengan flash', async () => {
    const r = await call('/logout', { form: { x: '1' } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/login');
  });
  test('logout menghapus sesi; cookie lama tidak berlaku', async () => {
    const s = await loginAs('staf');
    const r = await call('/logout', { cookie: s.cookie, csrf: s.csrf, form: {} });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/login');
    const after = await call('/', { cookie: s.cookie });
    expect(after.status).toBe(302);
    expect(after.headers.get('location')).toBe('/login');
  });
  test('pengguna dihapus di tengah sesi → redirect login', async () => {
    const s = await loginAs('staf');
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(s.userId).run();
    const r = await call('/', { cookie: s.cookie });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/login');
  });
  test('cookie sesi rusak/acak → redirect login', async () => {
    for (const c of ['sid=palsu', 'sid=', 'sid=' + 'a'.repeat(64), 'sid=%E0%A4%A']) expect((await call('/', { cookie: c })).status).toBe(302);
  });
});

describe('halaman galat', () => {
  test('404 untuk pengguna login: di dalam layout', async () => {
    const s = await loginAs('staf');
    const r = await call('/tidak-ada', { cookie: s.cookie });
    expect(r.status).toBe(404);
    const h = await text(r);
    expect(h).toContain('class="sidebar"');
    expect(h).toContain('404');
  });
  test('flash dari cookie ter-escape dan hanya tampil sekali', async () => {
    const s = await loginAs('staf');
    const flash = encodeURIComponent(JSON.stringify({ msg: '<b>x</b>', type: 'danger' }));
    const r = await call('/', { cookie: `${s.cookie}; flash=${flash}` });
    const h = await text(r);
    expect(h).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(h).not.toContain('<b>x</b>');
    expect(r.headers.getSetCookie().some((c) => c.startsWith('flash=') && /max-age=0|expires=Thu, 01 Jan 1970/i.test(c))).toBe(true);
  });
  test('flash rusak diabaikan, bukan 500', async () => {
    const s = await loginAs('staf');
    expect((await call('/', { cookie: `${s.cookie}; flash=%7Bbukan-json` })).status).toBe(200);
  });
  test('POST > 3 MB → redirect dengan flash ukuran', async () => {
    const s = await loginAs('staf');
    const big = new File([new Uint8Array(4 * 1024 * 1024)], 'besar.pdf');
    const r = await call('/logout', { cookie: s.cookie, csrf: s.csrf, files: { lampiran: big }, headers: { referer: 'http://localhost/?dari=form' } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/?dari=form');
    const next = await call('/?dari=form', { cookie: cookiesFrom(r, s.cookie) });
    expect(await text(next)).toMatch(/terlalu besar/i);
  });
  test('Referer lintas-situs tidak dipakai sebagai tujuan redirect', async () => {
    const s = await loginAs('staf');
    const big = new File([new Uint8Array(4 * 1024 * 1024)], 'besar.pdf');
    const r = await call('/logout', { cookie: s.cookie, csrf: s.csrf, files: { lampiran: big }, headers: { referer: 'https://evil.example/x' } });
    expect(r.headers.get('location')).toBe('/');
  });
  test('galat tak terduga (DB rusak) → 500 ramah tanpa jejak stack', async () => {
    const s = await loginAs('staf');
    await env.DB.prepare('DROP TABLE sessions').run();
    const r = await call('/', { cookie: s.cookie });
    expect(r.status).toBe(500);
    const h = await text(r);
    expect(h).toContain('Terjadi kesalahan pada server');
    expect(h).not.toMatch(/D1_ERROR|SQLITE|at .*\.ts/);
  });
});
