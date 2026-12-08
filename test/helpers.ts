import { env } from 'cloudflare:workers';
import type { Role } from '../src/env';
import { hashPassword } from '../src/lib/crypto';
import { ensureSchema, resetSchemaMemo, seedReferensi } from '../src/db/schema';

const TABLES_DELETE_ORDER = ['sessions', 'login_attempts', 'surat', 'dokumen', 'users', 'klasifikasi', 'jenis_surat', 'divisi'];

/** Kosongkan semua tabel, buat skema bila perlu, isi ulang data referensi. */
export async function resetDb(): Promise<void> {
  resetSchemaMemo();
  await ensureSchema(env.DB);
  for (const t of TABLES_DELETE_ORDER) await env.DB.prepare(`DELETE FROM ${t}`).run();
  await env.DB.prepare('DELETE FROM sqlite_sequence').run(); // ID kembali mulai dari 1
  await seedReferensi(env.DB);
}

let userSeq = 0;
/** Buat pengguna langsung di DB (iterasi PBKDF2 rendah agar tes cepat). */
export async function makeUser(role: Role, username?: string, password = 'sandi-tes-123'): Promise<{ id: number; username: string; password: string }> {
  const uname = username ?? `u${++userSeq}_${role}`;
  const hash = await hashPassword(password, 1000);
  const row = await env.DB.prepare('INSERT INTO users(nama,username,password_hash,role) VALUES(?,?,?,?) RETURNING id')
    .bind(`Pengguna ${uname}`, uname, hash, role).first<{ id: number }>();
  return { id: row!.id, username: uname, password };
}
