import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { nowWib, rekap } from '../src/models/agenda';
import { call, loginAs, resetDb } from './helpers';

const text = (r: Response) => r.text();
async function seed() {
  const u = await loginAs('staf');
  for (const [a, n, t] of [['masuk', 'M1', '2026-01-01'], ['keluar', 'K1', '2026-01-15'], ['masuk', 'M2', '2026-01-31'], ['masuk', 'M3', '2026-02-01'], ['keluar', 'K0', '2025-12-31']]) {
    await env.DB.prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES(?,?,?,?,?,1,1,1,?,'x')").bind(a, n, t, 'p', 'perihal', u.userId).run();
  }
  return u;
}
const nomor = (r: { rows: { nomor: string }[] }) => r.rows.map((x) => x.nomor);
beforeEach(resetDb);

describe('rekap', () => {
  test('rentang inklusif di kedua ujung, urut tanggal naik', async () => {
    await seed();
    const r = await rekap(env.DB, '2026-01-01', '2026-01-31', 'semua');
    expect(r.error).toBeNull();
    expect(nomor(r)).toEqual(['M1', 'K1', 'M2']);
  });
  test('filter arah', async () => {
    await seed();
    expect(nomor(await rekap(env.DB, '2026-01-01', '2026-02-28', 'masuk'))).toEqual(['M1', 'M2', 'M3']);
    expect(nomor(await rekap(env.DB, '2025-01-01', '2026-02-28', 'keluar'))).toEqual(['K0', 'K1']);
  });
  test('urut nomor bila tanggal sama; satu hari penuh', async () => {
    const u = await seed();
    await env.DB.prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES('keluar','A0','2026-01-01','p','x',1,1,1,?,'x')").bind(u.userId).run();
    expect(nomor(await rekap(env.DB, '2026-01-01', '2026-01-01', 'semua'))).toEqual(['A0', 'M1']);
  });
  test('dari > sampai → galat, rows kosong', async () => {
    await seed();
    const r = await rekap(env.DB, '2026-02-01', '2026-01-01', 'semua');
    expect(r.error).toBeTruthy();
    expect(r.rows).toEqual([]);
  });
  test('tanggal salah / kosong → galat', async () => {
    for (const [a, b] of [['2026-02-30', '2026-03-01'], ['abc', '2026-03-01'], ['2026-01-01', ''], ['', '']]) expect((await rekap(env.DB, a, b, 'semua')).error, `${a}..${b}`).toBeTruthy();
  });
  test('arah tak dikenal → galat', async () => {
    expect((await rekap(env.DB, '2026-01-01', '2026-01-31', 'hack')).error).toBeTruthy();
  });
  test('tanpa data → rows kosong tanpa galat', async () => {
    const r = await rekap(env.DB, '2030-01-01', '2030-01-31', 'semua');
    expect(r.rows).toEqual([]);
    expect(r.error).toBeNull();
  });
});

describe('nowWib', () => {
  test('memakai zona WIB (UTC+7) dan batas bulan', () => {
    const r = nowWib(new Date('2026-01-31T20:30:00Z')); // 01 Feb 03:30 WIB
    expect(r.date).toBe('2026-02-01');
    expect(r.time).toBe('03:30');
    expect(r.monthStart).toBe('2026-02-01');
    expect(r.monthEnd).toBe('2026-02-28');
    expect(nowWib(new Date('2028-02-10T00:00:00Z')).monthEnd).toBe('2028-02-29');
    expect(nowWib(new Date('2026-12-31T17:30:00Z')).monthStart).toBe('2027-01-01');
  });
});

describe('rute /buku-agenda', () => {
  test('semua peran boleh lihat; harus login', async () => {
    for (const role of ['pembaca', 'staf', 'super_admin'] as const) {
      const s = await loginAs(role);
      expect((await call('/buku-agenda', { cookie: s.cookie })).status).toBe(200);
    }
    expect((await call('/buku-agenda')).status).toBe(302);
  });
  test('menampilkan rekap, kepala cetak, dan elemen no-print; periode terbaca di kepala', async () => {
    const s = await seed();
    const h = await text(await call('/buku-agenda?dari=2026-01-01&sampai=2026-01-31&arah=semua', { cookie: s.cookie }));
    expect(h).toContain('print-head');
    expect(h).toContain('no-print');
    expect(h).toContain('window.print()');
    expect(h).toContain('Periode 2026-01-01 s.d. 2026-01-31');
    for (const n of ['M1', 'K1', 'M2']) expect(h).toContain(`<td>${n}</td>`);
    expect(h).not.toContain('<td>M3</td>');
  });
  test('default: bulan berjalan, semua arah, tanpa galat', async () => {
    const s = await loginAs('staf');
    const h = await text(await call('/buku-agenda', { cookie: s.cookie }));
    const { monthStart, monthEnd } = nowWib();
    expect(h).toContain(`value="${monthStart}"`);
    expect(h).toContain(`value="${monthEnd}"`);
    expect(h).not.toContain('alert-danger');
  });
  test('parameter salah → pesan galat (200), bukan 500; tanpa tombol Cetak', async () => {
    const s = await loginAs('staf');
    for (const qs of ['?dari=2026-02-30&sampai=2026-03-01', '?dari=2026-02-01&sampai=2026-01-01', '?arah=hack', '?dari=a&dari=b', '?dari[]=x&sampai[]=y', '?dari=%E0%A4%A']) {
      const r = await call(`/buku-agenda${qs}`, { cookie: s.cookie });
      expect(r.status, qs).toBe(200);
      const h = await text(r);
      if (!qs.includes('[]')) {
        expect(h, qs).toContain('alert-danger');
        expect(h, qs).not.toContain('window.print()');
      }
    }
  });
  test('isi surat ter-escape; sidebar punya 3 submenu agenda', async () => {
    const s = await seed();
    await env.DB.prepare("UPDATE surat SET perihal='<img src=x onerror=1>' WHERE nomor='M1'").run();
    const h = await text(await call('/buku-agenda?dari=2026-01-01&sampai=2026-01-31', { cookie: s.cookie }));
    expect(h).not.toContain('<img src=x');
    expect(h).toContain('&lt;img');
    expect(h).toContain('/buku-agenda?arah=masuk');
    expect(h).toContain('/buku-agenda?arah=keluar');
  });
});
