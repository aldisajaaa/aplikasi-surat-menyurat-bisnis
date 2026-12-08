import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { deleteReferensi, findReferensi, listReferensi, saveReferensi } from '../src/models/referensi';
import { call, cookiesFrom, loginAs, resetDb } from './helpers';

const db = () => env.DB;
const text = (r: Response) => r.text();
beforeEach(resetDb);

async function buatSurat(divisiId: number, klasifikasiId = 1, jenisId = 1) {
  const u = await loginAs('staf');
  await db()
    .prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES('masuk','1','2026-01-01','a','b',?,?,?,?,'x')")
    .bind(klasifikasiId, divisiId, jenisId, u.userId)
    .run();
  return u;
}
const count = async (t: string) => (await db().prepare(`SELECT COUNT(*) c FROM ${t}`).first<{ c: number }>())!.c;

describe('model referensi', () => {
  test('nama kosong ditolak', async () => {
    expect(Object.keys(await saveReferensi(db(), 'divisi', null, { nama: '  ' }))).toEqual(['nama']);
  });
  test('nama lebih dari 150 karakter ditolak', async () => {
    expect((await saveReferensi(db(), 'divisi', null, { nama: 'x'.repeat(151) })).nama).toMatch(/150/);
    expect(await saveReferensi(db(), 'divisi', null, { nama: 'x'.repeat(150) })).toEqual({});
  });
  test('nama ganda ditolak tak peka huruf besar (create dan update)', async () => {
    expect((await saveReferensi(db(), 'divisi', null, { nama: 'bisnis' })).nama).toMatch(/sudah ada/);
    expect(await saveReferensi(db(), 'divisi', null, { nama: 'Keuangan' })).toEqual({});
    const id = (await db().prepare("SELECT id FROM divisi WHERE nama='Keuangan'").first<{ id: number }>())!.id;
    expect((await saveReferensi(db(), 'divisi', id, { nama: 'UMUM' })).nama).toBeTruthy();
    expect(await saveReferensi(db(), 'divisi', id, { nama: 'KEUANGAN' })).toEqual({});
  });
  test('klasifikasi butuh kode unik dan nama', async () => {
    expect((await saveReferensi(db(), 'klasifikasi', null, { kode: '', nama: 'X' })).kode).toBeTruthy();
    expect((await saveReferensi(db(), 'klasifikasi', null, { kode: '100', nama: 'Dobel' })).kode).toMatch(/sudah ada/);
    expect(await saveReferensi(db(), 'klasifikasi', null, { kode: '300', nama: 'Keuangan' })).toEqual({});
    expect((await saveReferensi(db(), 'klasifikasi', null, { kode: '301', nama: '' })).nama).toBeTruthy();
  });
  test('update mengubah nilai', async () => {
    expect(await saveReferensi(db(), 'jenis', 1, { nama: 'Undangan Rapat' })).toEqual({});
    expect((await findReferensi(db(), 'jenis', 1))?.nama).toBe('Undangan Rapat');
  });
  test('findReferensi mengembalikan null bila tak ada', async () => {
    expect(await findReferensi(db(), 'divisi', 999)).toBeNull();
  });
  test('hapus yang dipakai surat ditolak, yang bebas berhasil', async () => {
    await buatSurat(2);
    expect(await deleteReferensi(db(), 'divisi', 2)).toMatch(/masih dipakai/);
    expect(await count('divisi')).toBe(3);
    expect(await deleteReferensi(db(), 'divisi', 3)).toBeNull();
    expect(await count('divisi')).toBe(2);
    expect(await deleteReferensi(db(), 'klasifikasi', 1)).not.toBeNull();
    expect(await deleteReferensi(db(), 'jenis', 1)).not.toBeNull();
  });
  test('klasifikasi yang dipakai dokumen tak dapat dihapus', async () => {
    const u = await loginAs('staf');
    await db().prepare("INSERT INTO dokumen(judul,klasifikasi_id,file,diunggah_oleh,created_at) VALUES('d',2,'f.pdf',?,'x')").bind(u.userId).run();
    expect(await deleteReferensi(db(), 'klasifikasi', 2)).not.toBeNull();
  });
  test('filter q: tak peka huruf besar, % dan _ literal', async () => {
    await saveReferensi(db(), 'divisi', null, { nama: '100% Mandiri' });
    await saveReferensi(db(), 'divisi', null, { nama: 'Abc_d' });
    expect((await listReferensi(db(), 'divisi', 'bisnis', 1, 10)).total).toBe(1);
    expect((await listReferensi(db(), 'divisi', '%', 1, 10)).rows.map((r) => r.nama)).toEqual(['100% Mandiri']);
    expect((await listReferensi(db(), 'divisi', '_', 1, 10)).rows.map((r) => r.nama)).toEqual(['Abc_d']);
    expect((await listReferensi(db(), 'klasifikasi', 'bisnis', 1, 10)).total).toBe(1); // cari di nama
    expect((await listReferensi(db(), 'klasifikasi', '200', 1, 10)).total).toBe(1); // cari di kode
  });
  test('paginasi', async () => {
    for (let i = 0; i < 12; i++) await saveReferensi(db(), 'divisi', null, { nama: `Tambahan ${i}` });
    const p2 = await listReferensi(db(), 'divisi', '', 2, 10);
    expect(p2.total).toBe(15);
    expect(p2.rows.length).toBe(5);
    expect(p2.from).toBe(11);
  });
});

describe('rute /referensi', () => {
  test('staf dan pembaca ditolak 403', async () => {
    for (const role of ['staf', 'pembaca'] as const) {
      const s = await loginAs(role);
      expect((await call('/referensi/divisi', { cookie: s.cookie })).status).toBe(403);
      expect((await call('/referensi/divisi/create', { cookie: s.cookie })).status).toBe(403);
      expect((await call('/referensi/divisi', { cookie: s.cookie, csrf: s.csrf, form: { nama: 'X' } })).status).toBe(403);
      expect((await call('/referensi/divisi/1/delete', { cookie: s.cookie, csrf: s.csrf, form: {} })).status).toBe(403);
    }
    expect(await count('divisi')).toBe(3);
  });
  test('super_admin melihat daftar dengan judul dan data', async () => {
    const s = await loginAs('super_admin');
    const h = await text(await call('/referensi/divisi', { cookie: s.cookie }));
    expect(h).toContain('Daftar Divisi');
    expect(h).toContain('Sekretariat');
    expect(h).toContain('Nama Kategori');
    const k = await text(await call('/referensi/klasifikasi', { cookie: s.cookie }));
    expect(k).toContain('Kode');
    expect(k).toContain('Bisnis');
  });
  test('tipe tak dikenal → 404; ID tak ada → 404', async () => {
    const s = await loginAs('super_admin');
    expect((await call('/referensi/ngawur', { cookie: s.cookie })).status).toBe(404);
    expect((await call('/referensi/divisi/999/edit', { cookie: s.cookie })).status).toBe(404);
    expect((await call('/referensi/divisi/999', { cookie: s.cookie, csrf: s.csrf, form: { nama: 'X' } })).status).toBe(404);
    expect((await call('/referensi/divisi/abc/edit', { cookie: s.cookie })).status).toBe(404);
  });
  test('form tambah dan ubah tampil', async () => {
    const s = await loginAs('super_admin');
    expect(await text(await call('/referensi/divisi/create', { cookie: s.cookie }))).toContain('name="nama"');
    expect(await text(await call('/referensi/divisi/1/edit', { cookie: s.cookie }))).toContain('value="Sekretariat"');
  });
  test('simpan baru → redirect + flash; galat validasi menampilkan form dengan pesan', async () => {
    const s = await loginAs('super_admin');
    const r = await call('/referensi/divisi', { cookie: s.cookie, csrf: s.csrf, form: { nama: 'Keuangan' } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/referensi/divisi');
    const list = await text(await call('/referensi/divisi', { cookie: cookiesFrom(r, s.cookie) }));
    expect(list).toContain('berhasil disimpan');
    expect(list).toContain('Keuangan');
    const bad = await call('/referensi/divisi', { cookie: s.cookie, csrf: s.csrf, form: { nama: '' } });
    expect(bad.status).toBe(422);
    expect(await text(bad)).toContain('wajib diisi');
    const dup = await call('/referensi/divisi', { cookie: s.cookie, csrf: s.csrf, form: { nama: 'umum' } });
    const dupHtml = await text(dup);
    expect(dupHtml).toContain('sudah ada');
    expect(dupHtml).toContain('value="umum"');
  });
  test('ubah dan hapus lewat rute; hapus yang dipakai menampilkan pesan', async () => {
    const s = await loginAs('super_admin');
    const up = await call('/referensi/divisi/3', { cookie: s.cookie, csrf: s.csrf, form: { nama: 'Umum Baru' } });
    expect(up.status).toBe(302);
    expect((await findReferensi(db(), 'divisi', 3))?.nama).toBe('Umum Baru');
    await buatSurat(2);
    const del = await call('/referensi/divisi/2/delete', { cookie: s.cookie, csrf: s.csrf, form: {} });
    expect(del.status).toBe(302);
    expect(await text(await call('/referensi/divisi', { cookie: cookiesFrom(del, s.cookie) }))).toContain('masih dipakai');
    expect(await count('divisi')).toBe(3);
    const ok = await call('/referensi/divisi/3/delete', { cookie: s.cookie, csrf: s.csrf, form: {} });
    expect(ok.status).toBe(302);
    expect(await count('divisi')).toBe(2);
  });
  test('pengguna di-demote ke staf langsung kehilangan akses', async () => {
    const s = await loginAs('super_admin');
    expect((await call('/referensi/divisi', { cookie: s.cookie })).status).toBe(200);
    await db().prepare("UPDATE users SET role='staf' WHERE id=?").bind(s.userId).run();
    expect((await call('/referensi/divisi', { cookie: s.cookie })).status).toBe(403);
  });
  test('nilai nama berisi HTML di-escape', async () => {
    const s = await loginAs('super_admin');
    await call('/referensi/divisi', { cookie: s.cookie, csrf: s.csrf, form: { nama: '<script>alert(1)</script>' } });
    const h = await text(await call('/referensi/divisi', { cookie: s.cookie }));
    expect(h).not.toContain('<script>alert(1)</script>');
    expect(h).toContain('&lt;script&gt;');
  });
});
