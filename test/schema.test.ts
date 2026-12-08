import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { ensureSchema, resetSchemaMemo, seedReferensi } from '../src/db/schema';
import { resetDb } from './helpers';

const count = async (sql: string) => (await env.DB.prepare(sql).first<{ c: number }>())!.c;
const addUser = async (name: string) =>
  (await env.DB.prepare("INSERT INTO users(nama,username,password_hash,role) VALUES(?,?,?,'staf') RETURNING id").bind(name, name, 'x').first<{ id: number }>())!.id;

describe('skema D1', () => {
  beforeEach(resetDb);

  test('semua tabel ada', async () => {
    const r = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{ name: string }>();
    const names = r.results.map((x) => x.name);
    for (const t of ['users', 'divisi', 'jenis_surat', 'klasifikasi', 'surat', 'dokumen', 'login_attempts', 'sessions']) expect(names).toContain(t);
  });

  test('ensureSchema dipanggil berulang tidak galat', async () => {
    resetSchemaMemo();
    await ensureSchema(env.DB);
    await ensureSchema(env.DB);
    await Promise.all([ensureSchema(env.DB), ensureSchema(env.DB)]);
  });

  test('seedReferensi dua kali tidak menggandakan', async () => {
    await seedReferensi(env.DB);
    await seedReferensi(env.DB);
    expect(await count('SELECT COUNT(*) c FROM divisi')).toBe(3);
    expect(await count('SELECT COUNT(*) c FROM klasifikasi')).toBe(2);
    expect(await count('SELECT COUNT(*) c FROM jenis_surat')).toBe(4);
    const d = await env.DB.prepare('SELECT nama FROM divisi ORDER BY id').all<{ nama: string }>();
    expect(d.results.map((x) => x.nama)).toEqual(['Sekretariat', 'Bisnis', 'Umum']);
  });

  test('UNIQUE(arah,nomor): ganda ditolak, beda arah boleh', async () => {
    const uid = await addUser('u1');
    const ins = (arah: string, nomor: string) =>
      env.DB.prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES(?,?,'2026-01-01','p','x',1,1,1,?,'x')").bind(arah, nomor, uid).run();
    await ins('masuk', '001');
    await ins('keluar', '001');
    await expect(ins('masuk', '001')).rejects.toThrow();
  });

  test('menghapus user menghapus sesinya (cascade)', async () => {
    const uid = await addUser('u2');
    await env.DB.prepare("INSERT INTO sessions(id,user_id,csrf,expires_at) VALUES('s1',?,'c',9999999999)").bind(uid).run();
    expect(await count('SELECT COUNT(*) c FROM sessions')).toBe(1);
    await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(uid).run();
    expect(await count('SELECT COUNT(*) c FROM sessions')).toBe(0);
  });
});
