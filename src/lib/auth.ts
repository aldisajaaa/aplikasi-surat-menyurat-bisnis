import type { Env, Role, User } from '../env';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from './crypto';

export type Aksi = 'lihat' | 'tulis' | 'hapus' | 'pengaturan';

const PERMS: Record<Role, Aksi[]> = {
  super_admin: ['lihat', 'tulis', 'hapus', 'pengaturan'],
  staf: ['lihat', 'tulis'],
  pembaca: ['lihat'],
};

export const SESSION_SECONDS = 8 * 3600;
export const MAX_ATTEMPTS = 5;
export const LOCK_SECONDS = 900;

const nowSec = () => Math.floor(Date.now() / 1000);

export function can(role: Role | null | undefined, aksi: Aksi): boolean {
  return !!role && (PERMS[role] ?? []).includes(aksi);
}

/** Terkunci bila ≥5 percobaan gagal dalam 15 menit terakhir untuk username tsb (tak peka huruf besar). */
export async function isLocked(db: D1Database, username: string, now = nowSec()): Promise<boolean> {
  const r = await db
    .prepare('SELECT COUNT(*) c FROM login_attempts WHERE username = ? AND at > ?')
    .bind(username.toLowerCase(), now - LOCK_SECONDS)
    .first<{ c: number }>();
  return (r?.c ?? 0) >= MAX_ATTEMPTS;
}

// Hash dummy agar waktu respons user tak dikenal mirip user dikenal.
const DUMMY = 'pbkdf2$100000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000';

export async function attemptLogin(
  db: D1Database,
  username: string,
  password: string,
  now = nowSec(),
): Promise<{ ok: true; userId: number } | { ok: false; locked: boolean }> {
  // Username tak sah (lebih panjang dari aturan pembuatan pengguna) tidak perlu menyentuh DB.
  if (username.length > 30) return { ok: false, locked: false };
  if (await isLocked(db, username, now)) return { ok: false, locked: true };
  const u = await db
    .prepare('SELECT id, password_hash FROM users WHERE username = ? COLLATE NOCASE')
    .bind(username)
    .first<{ id: number; password_hash: string }>();
  const ok = await verifyPassword(password, u?.password_hash ?? DUMMY);
  if (!u || !ok) {
    await db.batch([
      db.prepare('DELETE FROM login_attempts WHERE at <= ?').bind(now - LOCK_SECONDS),
      db.prepare('INSERT INTO login_attempts(username, at) VALUES(?, ?)').bind(username.toLowerCase(), now),
    ]);
    return { ok: false, locked: await isLocked(db, username, now) };
  }
  await db.prepare('DELETE FROM login_attempts WHERE username = ?').bind(username.toLowerCase()).run();
  return { ok: true, userId: u.id };
}

export async function createSession(db: D1Database, userId: number, now = nowSec()): Promise<{ token: string; csrf: string }> {
  const token = randomToken();
  const csrf = randomToken();
  await db
    .prepare('INSERT INTO sessions(id, user_id, csrf, expires_at) VALUES(?,?,?,?)')
    .bind(await sha256Hex(token), userId, csrf, now + SESSION_SECONDS)
    .run();
  return { token, csrf };
}

/** Sesi + pengguna terbaru dari DB (peran/hapus langsung berlaku). */
export async function getSession(db: D1Database, token: string, now = nowSec()): Promise<{ user: User; csrf: string } | null> {
  if (!token) return null;
  const id = await sha256Hex(token);
  const r = await db
    .prepare('SELECT s.csrf, s.expires_at, u.id, u.nama, u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?')
    .bind(id)
    .first<{ csrf: string; expires_at: number; id: number; nama: string; username: string; role: Role }>();
  if (!r) return null;
  if (r.expires_at <= now) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
    return null;
  }
  return { user: { id: r.id, nama: r.nama, username: r.username, role: r.role }, csrf: r.csrf };
}

export async function destroySession(db: D1Database, token: string): Promise<void> {
  if (!token) return;
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256Hex(token)).run();
}

/**
 * Buat admin awal dari secret ADMIN_PASSWORD, hanya bila belum ada pengguna.
 * Tidak pernah ada sandi bawaan.
 */
export async function ensureAdmin(env: Env): Promise<'ok' | 'missing_secret' | 'weak_secret'> {
  const n = (await env.DB.prepare('SELECT COUNT(*) c FROM users').first<{ c: number }>())?.c ?? 0;
  if (n > 0) return 'ok';
  const pw = env.ADMIN_PASSWORD ?? '';
  if (pw === '') return 'missing_secret';
  if (pw.length < 8) return 'weak_secret';
  await env.DB
    .prepare("INSERT OR IGNORE INTO users(nama, username, password_hash, role) VALUES('Super Admin', 'admin', ?, 'super_admin')")
    .bind(await hashPassword(pw))
    .run();
  return 'ok';
}
