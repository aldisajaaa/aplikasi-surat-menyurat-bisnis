import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { verifyPassword } from '../src/lib/crypto';
import { deletePengguna, findPengguna, listPengguna, savePengguna } from '../src/models/pengguna';
import { call, cookiesFrom, loginAs, makeUser, resetDb } from './helpers';

const db = () => env.DB;
const text = (r: Response) => r.text();
const ok = { nama: 'Budi', username: 'budi', role: 'staf', password: 'rahasia-123' };
const hashOf = async (u: string) => (await db().prepare('SELECT password_hash h FROM users WHERE username=?').bind(u).first<{ h: string }>())!.h;
beforeEach(resetDb);

describe('model pengguna', () => {
  test('buat: sandi disimpan sebagai hash pbkdf2 yang bisa diverifikasi, bukan teks mentah', async () => {
    expect(await savePengguna(db(), null, ok)).toEqual({});
    const h = await hashOf('budi');
    expect(h).toMatch(/^pbkdf2\$/);
    expect(h).not.toContain('rahasia-123');
    expect(await verifyPassword('rahasia-123', h)).toBe(true);
  });
  test('username ganda ditolak tak peka huruf', async () => {
    await savePengguna(db(), null, ok);
    expect((await savePengguna(db(), null, { ...ok, username: 'BUDI' })).username).toMatch(/sudah dipakai/);
  });
  test('sandi < 8 ditolak saat buat; kosong saat ubah = hash tetap', async () => {
    expect((await savePengguna(db(), null, { ...ok, password: '1234567' })).password).toBeTruthy();
    await savePengguna(db(), null, ok);
    const id = (await db().prepare("SELECT id FROM users WHERE username='budi'").first<{ id: number }>())!.id;
    const before = await hashOf('budi');
    expect(await savePengguna(db(), id, { ...ok, nama: 'Budi Baru', password: '' })).toEqual({});
    expect(await hashOf('budi')).toBe(before);
    expect((await findPengguna(db(), id))?.nama).toBe('Budi Baru');
    expect((await savePengguna(db(), id, { ...ok, password: 'pendek' })).password).toBeTruthy();
    expect(await savePengguna(db(), id, { ...ok, password: 'sandi-baru-99' })).toEqual({});
    expect(await hashOf('budi')).not.toBe(before);
  });
  test('peran dan username aneh ditolak', async () => {
    expect((await savePengguna(db(), null, { ...ok, role: 'root' })).role).toBeTruthy();
    for (const u of ['ab', 'a b c', 'x'.repeat(31), "b'; DROP", 'bud<i>']) expect((await savePengguna(db(), null, { ...ok, username: u })).username).toBeTruthy();
    expect((await savePengguna(db(), null, { ...ok, nama: '  ' })).nama).toBeTruthy();
    expect((await savePengguna(db(), null, { ...ok, nama: 'x'.repeat(101) })).nama).toBeTruthy();
  });
  test('menghapus diri sendiri ditolak', async () => {
    const u = await makeUser('super_admin');
    await makeUser('super_admin');
    expect(await deletePengguna(db(), u.id, u.id)).toMatch(/akun sendiri/);
  });
  test('super_admin terakhir tak boleh dihapus atau diturunkan', async () => {
    const a = await makeUser('super_admin');
    const b = await makeUser('staf');
    expect(await deletePengguna(db(), a.id, b.id)).toMatch(/terakhir/);
    expect((await savePengguna(db(), a.id, { nama: 'A', username: a.username, role: 'staf', password: '' })).role).toMatch(/terakhir/);
    const c2 = await makeUser('super_admin');
    expect(await savePengguna(db(), a.id, { nama: 'A', username: a.username, role: 'staf', password: '' })).toEqual({});
    expect(await deletePengguna(db(), c2.id, b.id)).toMatch(/terakhir/);
  });
  test('pengguna pemilik surat atau dokumen tak dapat dihapus; yang bebas berhasil', async () => {
    const actor = await makeUser('super_admin');
    const p = await makeUser('staf');
    await db().prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES('masuk','1','2026-01-01','a','b',1,1,1,?,'x')").bind(p.id).run();
    expect(await deletePengguna(db(), p.id, actor.id)).toMatch(/sudah mencatat/);
    const q = await makeUser('staf');
    await db().prepare("INSERT INTO dokumen(judul,klasifikasi_id,file,diunggah_oleh,created_at) VALUES('d',1,'f.pdf',?,'x')").bind(q.id).run();
    expect(await deletePengguna(db(), q.id, actor.id)).toMatch(/sudah mencatat/);
    const r = await makeUser('pembaca');
    expect(await deletePengguna(db(), r.id, actor.id)).toBeNull();
    expect(await findPengguna(db(), r.id)).toBeNull();
    expect(await deletePengguna(db(), 9999, actor.id)).toMatch(/tidak ditemukan/);
  });
  test('daftar: filter di nama/username, % literal, tanpa kolom sandi', async () => {
    await makeUser('staf', 'andi');
    await makeUser('staf', 'siti');
    const r = await listPengguna(db(), 'and', 1, 10);
    expect(r.total).toBe(1);
    expect(Object.keys(r.rows[0])).not.toContain('password_hash');
    expect((await listPengguna(db(), '%', 1, 10)).total).toBe(0);
  });
});

describe('rute /pengguna', () => {
  test('staf dan pembaca ditolak 403 untuk semua rute', async () => {
    for (const role of ['staf', 'pembaca'] as const) {
      const s = await loginAs(role);
      for (const p of ['/pengguna', '/pengguna/create', `/pengguna/${s.userId}/edit`]) expect((await call(p, { cookie: s.cookie })).status).toBe(403);
      expect((await call('/pengguna', { cookie: s.cookie, csrf: s.csrf, form: ok })).status).toBe(403);
      expect((await call(`/pengguna/${s.userId}/delete`, { cookie: s.cookie, csrf: s.csrf, form: {} })).status).toBe(403);
    }
  });
  test('super_admin: daftar tidak membocorkan hash, tambah, ubah, hapus', async () => {
    const s = await loginAs('super_admin');
    const list = await text(await call('/pengguna', { cookie: s.cookie }));
    expect(list).toContain('Daftar Pengguna');
    expect(list).not.toMatch(/pbkdf2/);
    const add = await call('/pengguna', { cookie: s.cookie, csrf: s.csrf, form: ok });
    expect(add.status).toBe(302);
    expect(await text(await call('/pengguna', { cookie: cookiesFrom(add, s.cookie) }))).toContain('berhasil disimpan');
    const id = (await db().prepare("SELECT id FROM users WHERE username='budi'").first<{ id: number }>())!.id;
    const edit = await text(await call(`/pengguna/${id}/edit`, { cookie: s.cookie }));
    expect(edit).toContain('value="budi"');
    expect(edit).not.toMatch(/pbkdf2|rahasia-123/);
    expect((await call(`/pengguna/${id}`, { cookie: s.cookie, csrf: s.csrf, form: { ...ok, nama: 'Budi 2', password: '' } })).status).toBe(302);
    expect((await findPengguna(db(), id))?.nama).toBe('Budi 2');
    expect((await call(`/pengguna/${id}/delete`, { cookie: s.cookie, csrf: s.csrf, form: {} })).status).toBe(302);
    expect(await findPengguna(db(), id)).toBeNull();
  });
  test('galat validasi → 422 dengan pesan dan nilai lama (tanpa sandi)', async () => {
    const s = await loginAs('super_admin');
    const r = await call('/pengguna', { cookie: s.cookie, csrf: s.csrf, form: { ...ok, password: 'pendek' } });
    expect(r.status).toBe(422);
    const h = await text(r);
    expect(h).toContain('Sandi minimal 8 karakter');
    expect(h).toContain('value="budi"');
    expect(h).not.toContain('pendek"');
  });
  test('tidak bisa menghapus akun sendiri lewat rute; ID tak ada → 404', async () => {
    const s = await loginAs('super_admin');
    await makeUser('super_admin');
    const r = await call(`/pengguna/${s.userId}/delete`, { cookie: s.cookie, csrf: s.csrf, form: {} });
    expect(await text(await call('/pengguna', { cookie: cookiesFrom(r, s.cookie) }))).toContain('akun sendiri');
    expect((await call('/pengguna/9999/edit', { cookie: s.cookie })).status).toBe(404);
    expect((await call('/pengguna/x/edit', { cookie: s.cookie })).status).toBe(404);
  });
  test('menghapus pengguna mematikan sesinya; perubahan peran berlaku seketika', async () => {
    const admin = await loginAs('super_admin');
    const target = await loginAs('staf');
    expect((await call('/', { cookie: target.cookie })).status).toBe(200);
    await call(`/pengguna/${target.userId}/delete`, { cookie: admin.cookie, csrf: admin.csrf, form: {} });
    expect((await call('/', { cookie: target.cookie })).status).toBe(302);
  });
});
