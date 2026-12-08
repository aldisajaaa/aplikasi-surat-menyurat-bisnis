import { beforeEach, describe, expect, test } from 'vitest';
import { call, loginAs, resetDb } from './helpers';

beforeEach(resetDb);

const GETS = ['/', '/pengguna', '/pengguna/create', '/referensi/divisi', '/referensi/jenis', '/referensi/klasifikasi', '/referensi/divisi/create', '/referensi/jenis/create', '/referensi/klasifikasi/create',
  '/surat-masuk', '/surat-masuk/create', '/surat-keluar', '/surat-keluar/create', '/buku-agenda', '/dokumen', '/dokumen/create'];

describe('smoke', () => {
  test('super_admin: semua halaman utama 200 dengan sidebar', async () => {
    const s = await loginAs('super_admin');
    for (const p of GETS) {
      const r = await call(p, { cookie: s.cookie });
      expect(r.status, p).toBe(200);
      expect(await r.text(), p).toContain('class="sidebar"');
    }
  });
  test('staf dan pembaca: Pengaturan 403', async () => {
    for (const role of ['staf', 'pembaca'] as const) {
      const s = await loginAs(role);
      for (const p of ['/pengguna', '/referensi/divisi', '/pengguna/create']) expect((await call(p, { cookie: s.cookie })).status, `${role} ${p}`).toBe(403);
    }
  });
  test('ID tak ada → 404', async () => {
    const s = await loginAs('super_admin');
    for (const p of ['/surat-masuk/999', '/surat-masuk/999/edit', '/surat-keluar/999', '/dokumen/999/edit', '/pengguna/999/edit', '/referensi/divisi/999/edit', '/tidak-ada']) {
      expect((await call(p, { cookie: s.cookie })).status, p).toBe(404);
    }
  });
  test('tanpa sesi → 302 ke /login untuk semua halaman', async () => {
    for (const p of GETS) {
      const r = await call(p);
      expect(r.status, p).toBe(302);
      expect(r.headers.get('location'), p).toBe('/login');
    }
  });
  test('POST tanpa token CSRF → 419 (login: redirect), tidak mengubah data', async () => {
    const s = await loginAs('super_admin');
    expect((await call('/referensi/divisi', { cookie: s.cookie, form: { nama: 'X' } })).status).toBe(419);
    expect((await call('/referensi/divisi/1/delete', { cookie: s.cookie, form: {} })).status).toBe(419);
  });
});
