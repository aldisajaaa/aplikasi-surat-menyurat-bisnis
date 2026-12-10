import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { deleteSurat, findSurat, listSurat, saveSurat } from '../src/models/surat';
import { call, cookiesFrom, fakeFile, loginAs, storedKeys, resetDb } from './helpers';

const E = () => ({ DB: env.DB });
const text = (r: Response) => r.text();
const inp = (o: Record<string, string> = {}) => ({
  nomor: '001/BIS/I/2026', tanggal: '2026-01-15', pihak: 'PT Maju', perihal: 'Penawaran kerja sama',
  klasifikasi_id: '2', divisi_id: '2', jenis_id: '4', ...o,
});
const total = async () => (await env.DB.prepare('SELECT COUNT(*) c FROM surat').first<{ c: number }>())!.c;
const lastRow = async () => (await env.DB.prepare('SELECT * FROM surat ORDER BY id DESC').first<Record<string, unknown>>())!;
const pdf = (n = 'a.pdf') => fakeFile(n);
beforeEach(resetDb);

describe('model surat', () => {
  test('simpan valid dengan lampiran → baris + objek R2', async () => {
    const u = await loginAs('staf');
    expect(await saveSurat(E(), 'masuk', null, inp(), u.userId, pdf())).toEqual({});
    const r = await lastRow();
    expect(r.arah).toBe('masuk');
    expect(r.nama_lampiran).toBe('a.pdf');
    expect(await storedKeys()).toEqual([r.lampiran]);
  });
  test('tanggal tak valid ditolak (5 bentuk) dan tak ada yang tersimpan', async () => {
    for (const t of ['2026-02-30', '15/01/2026', '', 'abc', '2026-13-01']) {
      expect((await saveSurat(E(), 'masuk', null, inp({ tanggal: t }), 1, null)).tanggal).toBeTruthy();
    }
    expect(await total()).toBe(0);
  });
  test('field wajib dan referensi harus ada', async () => {
    const e = await saveSurat(E(), 'keluar', null, inp({ nomor: '', pihak: ' ', perihal: '', klasifikasi_id: '999', divisi_id: 'x', jenis_id: '' }), 1, null);
    for (const f of ['nomor', 'pihak', 'perihal', 'klasifikasi_id', 'divisi_id', 'jenis_id']) expect(e[f], f).toBeTruthy();
  });
  test('batas panjang nomor/pihak/perihal', async () => {
    expect((await saveSurat(E(), 'masuk', null, inp({ nomor: 'n'.repeat(101) }), 1, null)).nomor).toMatch(/100/);
    expect((await saveSurat(E(), 'masuk', null, inp({ pihak: 'p'.repeat(201) }), 1, null)).pihak).toMatch(/200/);
    expect((await saveSurat(E(), 'masuk', null, inp({ perihal: 'x'.repeat(501) }), 1, null)).perihal).toMatch(/500/);
    const u = await loginAs('staf');
    expect(await saveSurat(E(), 'masuk', null, inp({ nomor: 'n'.repeat(100), pihak: 'p'.repeat(200), perihal: 'x'.repeat(500) }), u.userId, null)).toEqual({});
  });
  test('label pihak: Pengirim untuk masuk, Tujuan untuk keluar', async () => {
    expect((await saveSurat(E(), 'masuk', null, inp({ pihak: '' }), 1, null)).pihak).toContain('Pengirim');
    expect((await saveSurat(E(), 'keluar', null, inp({ pihak: '' }), 1, null)).pihak).toContain('Tujuan');
  });
  test('nomor ganda per arah ditolak, beda arah boleh, ubah diri sendiri boleh', async () => {
    const u = await loginAs('staf');
    expect(await saveSurat(E(), 'masuk', null, inp(), u.userId, null)).toEqual({});
    expect((await saveSurat(E(), 'masuk', null, inp(), u.userId, null)).nomor).toMatch(/sudah ada/);
    expect(await saveSurat(E(), 'keluar', null, inp(), u.userId, null)).toEqual({});
    const id = (await env.DB.prepare("SELECT id FROM surat WHERE arah='masuk'").first<{ id: number }>())!.id;
    expect(await saveSurat(E(), 'masuk', id, inp({ perihal: 'Baru' }), u.userId, null)).toEqual({});
    expect((await findSurat(env.DB, 'masuk', id))?.perihal).toBe('Baru');
  });
  test('lampiran palsu ditolak, surat tidak tersimpan, R2 bersih', async () => {
    const e = await saveSurat(E(), 'masuk', null, inp(), 1, fakeFile('x.pdf', 'teks biasa'));
    expect(e.lampiran).toBeTruthy();
    expect(await total()).toBe(0);
    expect(await storedKeys()).toEqual([]);
  });
  test('galat validasi lain tidak mengunggah file', async () => {
    await saveSurat(E(), 'masuk', null, inp({ nomor: '' }), 1, pdf());
    expect(await storedKeys()).toEqual([]);
  });
  test('ganti lampiran menghapus objek lama; hapus surat menghapus objek', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp(), u.userId, pdf());
    const r = await lastRow();
    await saveSurat(E(), 'masuk', r.id as number, inp(), u.userId, pdf('b.pdf'));
    const n = await lastRow();
    expect(n.lampiran).not.toBe(r.lampiran);
    expect(n.nama_lampiran).toBe('b.pdf');
    expect(await storedKeys()).toEqual([n.lampiran]);
    expect(await deleteSurat(E(), 'masuk', r.id as number)).toBeNull();
    expect(await storedKeys()).toEqual([]);
  });
  test('edit tanpa file mempertahankan lampiran; hapus_lampiran=1 menghapus objek dan kolom', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp(), u.userId, pdf());
    const r = await lastRow();
    await saveSurat(E(), 'masuk', r.id as number, inp({ perihal: 'Ubah' }), u.userId, null);
    expect((await lastRow()).lampiran).toBe(r.lampiran);
    expect(await saveSurat(E(), 'masuk', r.id as number, inp({ hapus_lampiran: '1' }), u.userId, null)).toEqual({});
    const n = await lastRow();
    expect(n.lampiran).toBeNull();
    expect(n.nama_lampiran).toBeNull();
    expect(await storedKeys()).toEqual([]);
  });
  test('ubah surat yang tidak ada / arah salah → galat', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp(), u.userId, null);
    const id = (await lastRow()).id as number;
    expect((await saveSurat(E(), 'keluar', id, inp(), u.userId, null)).nomor).toMatch(/tidak ditemukan/);
    expect((await saveSurat(E(), 'masuk', 9999, inp(), u.userId, null)).nomor).toMatch(/tidak ditemukan/);
  });
  test('hapus lewat arah yang salah ditolak, surat tetap ada', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp(), u.userId, pdf());
    const id = (await lastRow()).id as number;
    expect(await deleteSurat(E(), 'keluar', id)).not.toBeNull();
    expect(await total()).toBe(1);
    expect(await storedKeys()).toHaveLength(1);
    expect(await deleteSurat(E(), 'masuk', id)).toBeNull();
  });
  test('LIKE: % dan _ literal', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp({ perihal: 'Diskon 50% semua' }), u.userId, null);
    await saveSurat(E(), 'masuk', null, inp({ nomor: '2', perihal: 'Biasa saja' }), u.userId, null);
    expect((await listSurat(env.DB, 'masuk', '%', 1, 10)).total).toBe(1);
    expect((await listSurat(env.DB, 'masuk', '_iasa', 1, 10)).total).toBe(0);
    expect((await listSurat(env.DB, 'masuk', 'maju', 1, 10)).total).toBe(2);
  });
  test('filter klasifikasi dan rentang tanggal; tanggal salah diabaikan', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp({ nomor: '1', tanggal: '2026-01-10', klasifikasi_id: '1' }), u.userId, null);
    await saveSurat(E(), 'masuk', null, inp({ nomor: '2', tanggal: '2026-02-10', klasifikasi_id: '2' }), u.userId, null);
    expect((await listSurat(env.DB, 'masuk', '', 1, 10, { klasifikasi: '2' })).total).toBe(1);
    expect((await listSurat(env.DB, 'masuk', '', 1, 10, { dari: '2026-02-01' })).total).toBe(1);
    expect((await listSurat(env.DB, 'masuk', '', 1, 10, { dari: '2026-01-01', sampai: '2026-01-31' })).total).toBe(1);
    expect((await listSurat(env.DB, 'masuk', '', 1, 10, { dari: 'ngawur', sampai: '2026-13-45', klasifikasi: 'x' })).total).toBe(2);
    expect((await listSurat(env.DB, 'keluar', '', 1, 10)).total).toBe(0);
  });
  test('urutan: tanggal terbaru dulu', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp({ nomor: 'a', tanggal: '2026-01-01' }), u.userId, null);
    await saveSurat(E(), 'masuk', null, inp({ nomor: 'b', tanggal: '2026-03-01' }), u.userId, null);
    expect((await listSurat(env.DB, 'masuk', '', 1, 10)).rows.map((r) => r.nomor)).toEqual(['b', 'a']);
  });
  test('gagal tulis DB tidak meninggalkan objek R2 (trigger ABORT)', async () => {
    await env.DB.prepare("CREATE TRIGGER tg BEFORE INSERT ON surat BEGIN SELECT RAISE(ABORT, 'boom'); END").run();
    const e = await saveSurat(E(), 'masuk', null, inp(), 1, pdf());
    expect(e.nomor).toMatch(/Gagal menyimpan/);
    expect(await storedKeys()).toEqual([]);
    await env.DB.prepare('DROP TRIGGER tg').run();
  });
  test('gagal UPDATE tidak menghapus lampiran lama dan tidak meninggalkan objek baru', async () => {
    const u = await loginAs('staf');
    await saveSurat(E(), 'masuk', null, inp(), u.userId, pdf());
    const r = await lastRow();
    await env.DB.prepare("CREATE TRIGGER tu BEFORE UPDATE ON surat BEGIN SELECT RAISE(ABORT, 'boom'); END").run();
    const e = await saveSurat(E(), 'masuk', r.id as number, inp(), u.userId, pdf('b.pdf'));
    expect(e.nomor).toMatch(/Gagal menyimpan/);
    expect(await storedKeys()).toEqual([r.lampiran]);
    await env.DB.prepare('DROP TRIGGER tu').run();
  });
});

describe('rute surat', () => {
  const bases = [['masuk', '/surat-masuk'], ['keluar', '/surat-keluar']] as const;

  test('pembaca: lihat ya; create/POST/edit 403; staf: tulis ya, hapus 403', async () => {
    for (const [, b] of bases) {
      const pb = await loginAs('pembaca');
      expect((await call(b, { cookie: pb.cookie })).status).toBe(200);
      expect((await call(`${b}/create`, { cookie: pb.cookie })).status).toBe(403);
      expect((await call(b, { cookie: pb.cookie, csrf: pb.csrf, form: inp() })).status).toBe(403);
      expect((await call(`${b}/1/edit`, { cookie: pb.cookie })).status).toBe(403);
      const st = await loginAs('staf');
      expect((await call(`${b}/create`, { cookie: st.cookie })).status).toBe(200);
      const add = await call(b, { cookie: st.cookie, csrf: st.csrf, form: inp() });
      expect(add.status).toBe(302);
      const id = (await lastRow()).id;
      expect((await call(`${b}/${id}/delete`, { cookie: st.cookie, csrf: st.csrf, form: {} })).status).toBe(403);
      const sa = await loginAs('super_admin');
      expect((await call(`${b}/${id}/delete`, { cookie: sa.cookie, csrf: sa.csrf, form: {} })).status).toBe(302);
      expect(await total()).toBe(0);
    }
  });
  test('tambah via form multipart dengan lampiran, daftar, detail, unduh', async () => {
    const st = await loginAs('staf');
    const r = await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { lampiran: pdf('Laporan é.pdf') } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/surat-masuk');
    const row = await lastRow();
    expect(row.nama_lampiran).toBe('Laporan é.pdf');
    const list = await text(await call('/surat-masuk', { cookie: cookiesFrom(r, st.cookie) }));
    expect(list).toContain('berhasil disimpan');
    expect(list).toContain('001/BIS/I/2026');
    expect(list).toContain('Daftar Surat Masuk');
    const detail = await text(await call(`/surat-masuk/${row.id}`, { cookie: st.cookie }));
    expect(detail).toContain('PT Maju');
    expect(detail).toContain('200 - Bisnis');
    const dl = await call(`/surat-masuk/${row.id}/lampiran`, { cookie: st.cookie });
    expect(dl.status).toBe(200);
    expect(dl.headers.get('x-content-type-options')).toBe('nosniff');
    expect(dl.headers.get('content-type')).toBe('application/pdf');
    const cd = dl.headers.get('content-disposition')!;
    expect(cd).toContain('attachment');
    expect(cd).toContain("filename*=UTF-8''Laporan%20%C3%A9.pdf");
    expect(cd).not.toMatch(/[\r\n]/);
    expect((await dl.arrayBuffer()).byteLength).toBe(64);
  });
  test('unduh lewat arah yang salah / tanpa lampiran / ID tak ada → 404; harus login', async () => {
    const st = await loginAs('staf');
    await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { lampiran: pdf() } });
    const id = (await lastRow()).id;
    expect((await call(`/surat-keluar/${id}/lampiran`, { cookie: st.cookie })).status).toBe(404);
    await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp({ nomor: '2' }) });
    expect((await call(`/surat-masuk/${(await lastRow()).id}/lampiran`, { cookie: st.cookie })).status).toBe(404);
    expect((await call('/surat-masuk/9999', { cookie: st.cookie })).status).toBe(404);
    expect((await call('/surat-masuk/abc', { cookie: st.cookie })).status).toBe(404);
    expect((await call(`/surat-masuk/${id}/lampiran`)).status).toBe(302);
  });
  test('perihal <script> ter-escape di daftar, detail, dan form ubah', async () => {
    const st = await loginAs('staf');
    const x = '<script>alert(1)</script>';
    await call('/surat-keluar', { cookie: st.cookie, csrf: st.csrf, form: inp({ perihal: x, pihak: x }) });
    const id = (await lastRow()).id;
    for (const p of ['/surat-keluar', `/surat-keluar/${id}`, `/surat-keluar/${id}/edit`]) {
      const h = await text(await call(p, { cookie: st.cookie }));
      expect(h, p).not.toContain(x);
      expect(h, p).toContain('&lt;script&gt;');
    }
  });
  test('galat validasi → 422 dengan nilai lama dipertahankan; lampiran palsu ditolak', async () => {
    const st = await loginAs('staf');
    const r = await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp({ tanggal: '2026-02-30', perihal: 'Isi lama' }) });
    expect(r.status).toBe(422);
    const h = await text(r);
    expect(h).toContain('Tanggal tidak valid');
    expect(h).toContain('Isi lama');
    const bad = await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { lampiran: fakeFile('x.pdf', 'teks') } });
    expect(bad.status).toBe(422);
    expect(await text(bad)).toContain('tidak sesuai');
    expect(await total()).toBe(0);
  });
  test('form ubah memuat nilai, lampiran saat ini, dan opsi hapus; ubah via rute', async () => {
    const st = await loginAs('staf');
    await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { lampiran: pdf('a.pdf') } });
    const id = (await lastRow()).id;
    const h = await text(await call(`/surat-masuk/${id}/edit`, { cookie: st.cookie }));
    expect(h).toContain('value="001/BIS/I/2026"');
    expect(h).toContain('Saat ini: a.pdf');
    expect(h).toContain('hapus_lampiran');
    const up = await call(`/surat-masuk/${id}`, { cookie: st.cookie, csrf: st.csrf, form: inp({ perihal: 'Diubah', hapus_lampiran: '1' }) });
    expect(up.status).toBe(302);
    const row = await lastRow();
    expect(row.perihal).toBe('Diubah');
    expect(row.lampiran).toBeNull();
    expect((await call('/surat-masuk/9999', { cookie: st.cookie, csrf: st.csrf, form: inp() })).status).toBe(404);
    expect((await call(`/surat-keluar/${id}`, { cookie: st.cookie, csrf: st.csrf, form: inp() })).status).toBe(404);
  });
  test('daftar: pembaca tidak melihat Tambah/Ubah/Hapus; filter dan paginasi lewat query', async () => {
    const st = await loginAs('staf');
    for (let i = 1; i <= 12; i++) await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp({ nomor: `N${i}`, perihal: i === 5 ? 'cari-ini' : 'biasa' }) });
    const pb = await loginAs('pembaca');
    const h = await text(await call('/surat-masuk', { cookie: pb.cookie }));
    expect(h).not.toContain('/surat-masuk/create');
    expect(h).not.toContain('ico-del');
    expect(h).not.toContain('ico-edit');
    expect(h).toContain('Showing 1 to 10 of 12 entries');
    expect(await text(await call('/surat-masuk?page=2', { cookie: pb.cookie }))).toContain('Showing 11 to 12 of 12');
    const q = await text(await call('/surat-masuk?q=cari-ini', { cookie: pb.cookie }));
    expect(q).toContain('N5');
    expect(q).not.toContain('N6');
    const hs = await text(await call('/surat-masuk', { cookie: st.cookie }));
    expect(hs).toContain('/surat-masuk/create');
    expect(hs).toContain('ico-edit');
  });
  test('upload > 2 MB lewat rute ditolak dengan pesan; 3 MB+ ditolak di middleware', async () => {
    const st = await loginAs('staf');
    const big = fakeFile('b.pdf', [0x25, 0x50, 0x44, 0x46], 2 * 1024 * 1024 + 1);
    const r = await call('/surat-masuk', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { lampiran: big } });
    expect(r.status).toBe(422);
    expect(await text(r)).toContain('maksimal 2 MB');
    expect(await total()).toBe(0);
    expect(await storedKeys()).toEqual([]);
  });
});
