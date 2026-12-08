import { env } from 'cloudflare:workers';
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
