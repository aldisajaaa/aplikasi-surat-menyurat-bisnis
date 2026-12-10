import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { deleteDokumen, findDokumen, listDokumen, saveDokumen } from '../src/models/dokumen';
import { call, cookiesFrom, fakeFile, loginAs, storedKeys, resetDb } from './helpers';

const E = () => ({ DB: env.DB });
const text = (r: Response) => r.text();
const inp = (o: Partial<{ judul: string; klasifikasi_id: string; keterangan: string }> = {}) => ({ judul: 'Kontrak A', klasifikasi_id: '2', keterangan: 'Catatan', ...o });
const pdf = (n = 'a.pdf') => fakeFile(n);
const total = async () => (await env.DB.prepare('SELECT COUNT(*) c FROM dokumen').first<{ c: number }>())!.c;
const last = async () => (await env.DB.prepare('SELECT * FROM dokumen ORDER BY id DESC').first<Record<string, unknown>>())!;
beforeEach(resetDb);

describe('model dokumen', () => {
  test('simpan valid → baris + objek R2', async () => {
    const u = await loginAs('staf');
    expect(await saveDokumen(E(), null, inp(), u.userId, pdf('Kontrak.pdf'))).toEqual({});
    const r = await last();
    expect(r.nama_asli).toBe('Kontrak.pdf');
    expect(r.klasifikasi_id).toBe(2);
    expect(await storedKeys()).toEqual([r.file]);
  });
  test('tanpa file saat buat ditolak; opsional saat ubah', async () => {
    const u = await loginAs('staf');
    expect((await saveDokumen(E(), null, inp(), u.userId, null)).file).toMatch(/wajib/);
    expect((await saveDokumen(E(), null, inp(), u.userId, new File([], ''))).file).toMatch(/wajib/);
    expect(await total()).toBe(0);
    await saveDokumen(E(), null, inp(), u.userId, pdf());
    const r = await last();
    expect(await saveDokumen(E(), r.id as number, inp({ judul: 'Baru' }), u.userId, null)).toEqual({});
    const n = await last();
    expect(n.judul).toBe('Baru');
    expect(n.file).toBe(r.file);
  });
  test('judul dan klasifikasi divalidasi; batas panjang', async () => {
    const u = await loginAs('staf');
    expect((await saveDokumen(E(), null, inp({ judul: ' ' }), u.userId, pdf())).judul).toBeTruthy();
    expect((await saveDokumen(E(), null, inp({ judul: 'j'.repeat(201) }), u.userId, pdf())).judul).toMatch(/200/);
    expect((await saveDokumen(E(), null, inp({ keterangan: 'k'.repeat(1001) }), u.userId, pdf())).keterangan).toMatch(/1000/);
    for (const k of ['999', 'x', '']) expect((await saveDokumen(E(), null, inp({ klasifikasi_id: k }), u.userId, pdf())).klasifikasi_id).toBeTruthy();
    expect(await total()).toBe(0);
    expect(await storedKeys()).toEqual([]);
  });
  test('file palsu ditolak dan tidak tersimpan', async () => {
    const u = await loginAs('staf');
    expect((await saveDokumen(E(), null, inp(), u.userId, fakeFile('x.pdf', 'teks'))).file).toBeTruthy();
    expect(await total()).toBe(0);
    expect(await storedKeys()).toEqual([]);
  });
  test('ganti file menghapus objek lama; hapus dokumen menghapus objek', async () => {
    const u = await loginAs('staf');
    await saveDokumen(E(), null, inp(), u.userId, pdf());
    const r = await last();
    await saveDokumen(E(), r.id as number, inp(), u.userId, pdf('b.pdf'));
    const n = await last();
    expect(n.file).not.toBe(r.file);
    expect(n.nama_asli).toBe('b.pdf');
    expect(await storedKeys()).toEqual([n.file]);
    expect(await deleteDokumen(E(), n.id as number)).toBeNull();
    expect(await storedKeys()).toEqual([]);
    expect(await deleteDokumen(E(), 9999)).toMatch(/tidak ditemukan/);
  });
  test('ubah dokumen yang tidak ada → galat', async () => {
    expect((await saveDokumen(E(), 999, inp(), 1, null)).judul).toMatch(/tidak ditemukan/);
  });
  test('filter q (judul/keterangan/nama file, % literal) dan klasifikasi', async () => {
    const u = await loginAs('staf');
    await saveDokumen(E(), null, inp({ judul: 'Diskon 50%', klasifikasi_id: '1' }), u.userId, pdf('satu.pdf'));
    await saveDokumen(E(), null, inp({ judul: 'Lain', keterangan: 'rahasia' }), u.userId, pdf('dua.pdf'));
    expect((await listDokumen(env.DB, '%', '', 1, 10)).total).toBe(1);
    expect((await listDokumen(env.DB, 'rahasia', '', 1, 10)).total).toBe(1);
    expect((await listDokumen(env.DB, 'dua.pdf', '', 1, 10)).total).toBe(1);
    expect((await listDokumen(env.DB, '', '1', 1, 10)).total).toBe(1);
    expect((await listDokumen(env.DB, '', 'x', 1, 10)).total).toBe(2);
    expect((await findDokumen(env.DB, (await last()).id as number))?.pengunggah).toContain('Pengguna');
  });
  test('gagal DB tidak meninggalkan objek yatim (INSERT dan UPDATE)', async () => {
    const u = await loginAs('staf');
    await env.DB.prepare("CREATE TRIGGER td BEFORE INSERT ON dokumen BEGIN SELECT RAISE(ABORT, 'boom'); END").run();
    expect((await saveDokumen(E(), null, inp(), u.userId, pdf())).judul).toMatch(/Gagal/);
    expect(await storedKeys()).toEqual([]);
    await env.DB.prepare('DROP TRIGGER td').run();
    await saveDokumen(E(), null, inp(), u.userId, pdf());
    const r = await last();
    await env.DB.prepare("CREATE TRIGGER tu BEFORE UPDATE ON dokumen BEGIN SELECT RAISE(ABORT, 'boom'); END").run();
    expect((await saveDokumen(E(), r.id as number, inp(), u.userId, pdf('b.pdf'))).judul).toMatch(/Gagal/);
    expect(await storedKeys()).toEqual([r.file]);
    await env.DB.prepare('DROP TRIGGER tu').run();
  });
});

describe('rute /dokumen', () => {
  test('pembaca: lihat ya, tulis 403; staf: tulis ya, hapus 403; super_admin hapus', async () => {
    const pb = await loginAs('pembaca');
    expect((await call('/dokumen', { cookie: pb.cookie })).status).toBe(200);
    expect((await call('/dokumen/create', { cookie: pb.cookie })).status).toBe(403);
    expect((await call('/dokumen', { cookie: pb.cookie, csrf: pb.csrf, form: inp(), files: { file: pdf() } })).status).toBe(403);
    expect(await total()).toBe(0);
    const st = await loginAs('staf');
    const add = await call('/dokumen', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { file: pdf() } });
    expect(add.status).toBe(302);
    const id = (await last()).id;
    expect((await call(`/dokumen/${id}/delete`, { cookie: st.cookie, csrf: st.csrf, form: {} })).status).toBe(403);
    const sa = await loginAs('super_admin');
    expect((await call(`/dokumen/${id}/delete`, { cookie: sa.cookie, csrf: sa.csrf, form: {} })).status).toBe(302);
    expect(await total()).toBe(0);
    expect(await storedKeys()).toEqual([]);
  });
  test('tambah, daftar (judul HTML ter-escape), unduh dengan header aman', async () => {
    const st = await loginAs('staf');
    const x = '<script>alert(1)</script>';
    const r = await call('/dokumen', { cookie: st.cookie, csrf: st.csrf, form: inp({ judul: x, keterangan: x }), files: { file: pdf('Rencana é.pdf') } });
    expect(r.status).toBe(302);
    const h = await text(await call('/dokumen', { cookie: cookiesFrom(r, st.cookie) }));
    expect(h).toContain('berhasil disimpan');
    expect(h).not.toContain(x);
    expect(h).toContain('&lt;script&gt;');
    expect(h).toContain('Daftar Dokumen');
    const id = (await last()).id;
    const dl = await call(`/dokumen/${id}/unduh`, { cookie: st.cookie });
    expect(dl.status).toBe(200);
    expect(dl.headers.get('x-content-type-options')).toBe('nosniff');
    expect(dl.headers.get('content-disposition')).toContain("filename*=UTF-8''Rencana%20%C3%A9.pdf");
    expect((await call('/dokumen/9999/unduh', { cookie: st.cookie })).status).toBe(404);
    expect((await call(`/dokumen/${id}/unduh`)).status).toBe(302);
  });
  test('galat → 422 dengan nilai lama; file wajib saat buat', async () => {
    const st = await loginAs('staf');
    const r = await call('/dokumen', { cookie: st.cookie, csrf: st.csrf, form: inp({ judul: 'Judul tersimpan' }) });
    expect(r.status).toBe(422);
    const h = await text(r);
    expect(h).toContain('File dokumen wajib diunggah');
    expect(h).toContain('value="Judul tersimpan"');
  });
  test('form ubah memuat nilai; ubah via rute; ID tak ada → 404', async () => {
    const st = await loginAs('staf');
    await call('/dokumen', { cookie: st.cookie, csrf: st.csrf, form: inp(), files: { file: pdf('a.pdf') } });
    const id = (await last()).id;
    const h = await text(await call(`/dokumen/${id}/edit`, { cookie: st.cookie }));
    expect(h).toContain('value="Kontrak A"');
    expect(h).toContain('Saat ini: a.pdf');
    expect((await call(`/dokumen/${id}`, { cookie: st.cookie, csrf: st.csrf, form: inp({ judul: 'Diubah' }) })).status).toBe(302);
    expect((await last()).judul).toBe('Diubah');
    expect((await call('/dokumen/9999/edit', { cookie: st.cookie })).status).toBe(404);
    expect((await call('/dokumen/9999', { cookie: st.cookie, csrf: st.csrf, form: inp() })).status).toBe(404);
  });
  test('menu Dokumen ada di sidebar; pembaca tanpa tombol Tambah', async () => {
    const pb = await loginAs('pembaca');
    const h = await text(await call('/dokumen', { cookie: pb.cookie }));
    expect(h).toContain('href="/dokumen"');
    expect(h).not.toContain('/dokumen/create');
  });
});
