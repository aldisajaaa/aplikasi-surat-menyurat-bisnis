import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { nowWib } from '../src/models/agenda';
import { dashboardStats } from '../src/models/dashboard';
import { call, loginAs, resetDb } from './helpers';

beforeEach(resetDb);
async function ins(arah: string, nomor: string, tanggal: string, uid: number) {
  await env.DB.prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES(?,?,?,?,?,1,1,1,?,'x')").bind(arah, nomor, tanggal, 'p', `perihal ${nomor}`, uid).run();
}

describe('dashboardStats', () => {
  test('kosong → semua nol, terbaru kosong', async () => {
    expect(await dashboardStats(env.DB)).toEqual({ masuk_bulan: 0, keluar_bulan: 0, total_masuk: 0, total_keluar: 0, total_dokumen: 0, terbaru: [] });
  });
  test('statistik bulan ini (WIB), total, dokumen, dan 5 terbaru', async () => {
    const u = await loginAs('staf');
    const now = new Date('2026-03-15T05:00:00Z');
    await ins('masuk', 'M1', '2026-03-01', u.userId);
    await ins('masuk', 'M2', '2026-03-31', u.userId);
    await ins('masuk', 'M0', '2026-02-28', u.userId);
    await ins('keluar', 'K1', '2026-03-10', u.userId);
    await ins('keluar', 'K0', '2026-04-01', u.userId);
    await ins('keluar', 'K2', '2026-03-10', u.userId);
    await env.DB.prepare("INSERT INTO dokumen(judul,klasifikasi_id,file,diunggah_oleh,created_at) VALUES('d',1,'f.pdf',?,'x')").bind(u.userId).run();
    const s = await dashboardStats(env.DB, now);
    expect([s.masuk_bulan, s.keluar_bulan, s.total_masuk, s.total_keluar, s.total_dokumen]).toEqual([2, 2, 3, 3, 1]);
    expect(s.terbaru.map((r) => r.nomor)).toEqual(['K0', 'M2', 'K2', 'K1', 'M1']);
  });
});

describe('rute /', () => {
  test('semua peran melihat dashboard dengan sidebar dan kartu statistik', async () => {
    for (const role of ['pembaca', 'staf', 'super_admin'] as const) {
      const s = await loginAs(role);
      const h = await (await call('/', { cookie: s.cookie })).text();
      expect(h).toContain('class="sidebar"');
      expect(h).toContain('Surat Masuk (bulan ini)');
      expect(h).toContain('Belum ada surat.');
    }
  });
  test('menampilkan surat terbaru dengan tautan detail dan escape', async () => {
    const s = await loginAs('staf');
    const { date } = nowWib();
    await ins('keluar', '<b>9</b>', date, s.userId);
    const id = (await env.DB.prepare('SELECT id FROM surat').first<{ id: number }>())!.id;
    const h = await (await call('/', { cookie: s.cookie })).text();
    expect(h).toContain(`href="/surat-keluar/${id}"`);
    expect(h).toContain('&lt;b&gt;9&lt;/b&gt;');
    expect(h).not.toContain('<b>9</b>');
    expect(h).not.toContain('Belum ada surat.');
  });
  test('tidak ada peringatan sandi bawaan (tak ada sandi bawaan)', async () => {
    const s = await loginAs('super_admin');
    expect(await (await call('/', { cookie: s.cookie })).text()).not.toMatch(/sandi bawaan/);
  });
});
