import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { canPreview } from '../src/lib/preview';
import { call, fakeFile, loginAs, resetDb } from './helpers';

const text = (r: Response) => r.text();
const inp = (o: Record<string, string> = {}) => ({ nomor: 'P1', tanggal: '2026-01-15', pihak: 'PT Maju', perihal: 'Uji', klasifikasi_id: '2', divisi_id: '2', jenis_id: '4', ...o });
const PNG = [0x89, 0x50, 0x4e, 0x47];
const ZIP = [0x50, 0x4b, 3, 4];
beforeEach(resetDb);

async function addSurat(base: string, file: File, o: Record<string, string> = {}) {
  const s = await loginAs('staf');
  await call(base, { cookie: s.cookie, csrf: s.csrf, form: inp(o), files: { lampiran: file } });
  const id = (await env.DB.prepare('SELECT id FROM surat ORDER BY id DESC').first<{ id: number }>())!.id;
  return { s, id };
}

describe('canPreview', () => {
  test('hanya pdf/jpg/jpeg/png', () => {
    for (const k of ['a.pdf', 'a.jpg', 'a.jpeg', 'a.png']) expect(canPreview(k)).toBe(true);
    for (const k of ['a.doc', 'a.docx', 'a.xls', 'a.xlsx', 'a.html', '', null, undefined]) expect(canPreview(k as string)).toBe(false);
  });
});

describe('pratinjau lampiran surat', () => {
  for (const [arah, base] of [['masuk', '/surat-masuk'], ['keluar', '/surat-keluar']] as const) {
    test(`${arah}: detail PDF → iframe; PNG → img; DOCX → pesan tanpa iframe`, async () => {
      const a = await addSurat(base, fakeFile('a.pdf'), { nomor: `${arah}1` });
      let h = await text(await call(`${base}/${a.id}`, { cookie: a.s.cookie }));
      expect(h).toContain('<iframe');
      expect(h).toContain(`${base}/${a.id}/lampiran?inline=1`);
      const b = await addSurat(base, fakeFile('g.png', PNG), { nomor: `${arah}2` });
      h = await text(await call(`${base}/${b.id}`, { cookie: b.s.cookie }));
      expect(h).toContain('<img src="');
      expect(h).not.toContain('<iframe');
      const c = await addSurat(base, fakeFile('d.docx', ZIP), { nomor: `${arah}3` });
      h = await text(await call(`${base}/${c.id}`, { cookie: c.s.cookie }));
      expect(h).toContain('Pratinjau tidak tersedia');
      expect(h).not.toContain('<iframe');
      expect(h).not.toContain('inline=1');
    });
  }
  test('surat tanpa lampiran tidak menampilkan kartu pratinjau', async () => {
    const s = await loginAs('staf');
    await call('/surat-masuk', { cookie: s.cookie, csrf: s.csrf, form: inp() });
    const id = (await env.DB.prepare('SELECT id FROM surat').first<{ id: number }>())!.id;
    expect(await text(await call(`/surat-masuk/${id}`, { cookie: s.cookie }))).not.toContain('Pratinjau berkas');
  });
  test('?inline=1: PDF inline + nosniff; PNG inline dengan CSP; DOCX tetap attachment; tanpa inline tetap attachment', async () => {
    const a = await addSurat('/surat-masuk', fakeFile('Rencana é.pdf'), { nomor: 'a' });
    let r = await call(`/surat-masuk/${a.id}/lampiran?inline=1`, { cookie: a.s.cookie });
    expect(r.headers.get('content-disposition')).toMatch(/^inline; filename=/);
    expect(r.headers.get('content-disposition')).toContain("filename*=UTF-8''Rencana%20%C3%A9.pdf");
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('content-type')).toBe('application/pdf');
    r = await call(`/surat-masuk/${a.id}/lampiran`, { cookie: a.s.cookie });
    expect(r.headers.get('content-disposition')).toMatch(/^attachment/);
    const b = await addSurat('/surat-masuk', fakeFile('g.png', PNG), { nomor: 'b' });
    r = await call(`/surat-masuk/${b.id}/lampiran?inline=1`, { cookie: b.s.cookie });
    expect(r.headers.get('content-disposition')).toMatch(/^inline/);
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    const c = await addSurat('/surat-masuk', fakeFile('d.docx', ZIP), { nomor: 'c' });
    r = await call(`/surat-masuk/${c.id}/lampiran?inline=1`, { cookie: c.s.cookie });
    expect(r.headers.get('content-disposition')).toMatch(/^attachment/);
  });
  test('pembaca boleh pratinjau; tanpa login dialihkan; nama berkas HTML ter-escape', async () => {
    const x = '<img src=x onerror=1>.pdf';
    const a = await addSurat('/surat-masuk', fakeFile(x), { nomor: 'e' });
    const pb = await loginAs('pembaca');
    const h = await text(await call(`/surat-masuk/${a.id}`, { cookie: pb.cookie }));
    expect(h).toContain('<iframe');
    expect(h).not.toContain('<img src=x');
    expect(h).toContain('&lt;img');
    expect((await call(`/surat-masuk/${a.id}/lampiran?inline=1`)).status).toBe(302);
  });
});

describe('pratinjau dokumen', () => {
  async function addDok(file: File) {
    const s = await loginAs('staf');
    await call('/dokumen', { cookie: s.cookie, csrf: s.csrf, form: { judul: '<b>Kontrak</b>', klasifikasi_id: '2', keterangan: 'Catatan' }, files: { file } });
    const id = (await env.DB.prepare('SELECT id FROM dokumen ORDER BY id DESC').first<{ id: number }>())!.id;
    return { s, id };
  }
  test('halaman detail memuat info, tautan dari daftar, dan pratinjau; judul ter-escape', async () => {
    const d = await addDok(fakeFile('k.pdf'));
    const list = await text(await call('/dokumen', { cookie: d.s.cookie }));
    expect(list).toContain(`href="/dokumen/${d.id}"`);
    const h = await text(await call(`/dokumen/${d.id}`, { cookie: d.s.cookie }));
    expect(h).toContain('<iframe');
    expect(h).toContain(`/dokumen/${d.id}/unduh?inline=1`);
    expect(h).toContain('200 - Bisnis');
    expect(h).not.toContain('<b>Kontrak</b>');
    expect(h).toContain('&lt;b&gt;Kontrak');
  });
  test('inline PDF/PNG; XLSX tetap unduh; 404 untuk ID tak ada/tak valid; /dokumen/create tidak tertimpa', async () => {
    const d = await addDok(fakeFile('k.pdf'));
    expect((await call(`/dokumen/${d.id}/unduh?inline=1`, { cookie: d.s.cookie })).headers.get('content-disposition')).toMatch(/^inline/);
    const x = await addDok(fakeFile('k.xlsx', ZIP));
    expect((await call(`/dokumen/${x.id}/unduh?inline=1`, { cookie: x.s.cookie })).headers.get('content-disposition')).toMatch(/^attachment/);
    expect(await text(await call(`/dokumen/${x.id}`, { cookie: x.s.cookie }))).toContain('Pratinjau tidak tersedia');
    expect((await call('/dokumen/9999', { cookie: d.s.cookie })).status).toBe(404);
    expect((await call('/dokumen/abc', { cookie: d.s.cookie })).status).toBe(404);
    expect((await call('/dokumen/create', { cookie: d.s.cookie })).status).toBe(200);
  });
});

describe('pratinjau cetak Buku Agenda', () => {
  test('tombol Pratinjau Cetak ada; ?pratinjau=1 membungkus tabel dalam kertas; tanpa itu tidak', async () => {
    const s = await loginAs('pembaca');
    const normal = await text(await call('/buku-agenda?dari=2026-01-01&sampai=2026-01-31', { cookie: s.cookie }));
    expect(normal).toContain('name="pratinjau"');
    expect(normal).not.toContain('class="paper"');
    const prev = await text(await call('/buku-agenda?dari=2026-01-01&sampai=2026-01-31&pratinjau=1', { cookie: s.cookie }));
    expect(prev).toContain('class="paper-stage"');
    expect(prev).toContain('class="paper"');
    expect(prev).toContain('print-head');
  });
  test('periode salah → galat tanpa kertas dan tanpa tombol cetak', async () => {
    const s = await loginAs('pembaca');
    const h = await text(await call('/buku-agenda?dari=x&sampai=y&pratinjau=1', { cookie: s.cookie }));
    expect(h).toContain('alert-danger');
    expect(h).not.toContain('class="paper"');
    expect(h).not.toContain('Pratinjau Cetak');
  });
});
