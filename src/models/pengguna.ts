import type { Role } from '../env';
import { hashPassword } from '../lib/crypto';
import { paginate, type Page } from '../lib/paginate';
import { likeEscape } from '../lib/validate';

export const ROLES: Record<Role, string> = { super_admin: 'Super Admin', staf: 'Staf', pembaca: 'Pembaca' };
export type PenggunaRow = { id: number; nama: string; username: string; role: Role };

export function listPengguna(db: D1Database, q: string, page: unknown, per: number): Promise<Page<PenggunaRow>> {
  const w = q !== '' ? " WHERE nama LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\'" : '';
  const e = `%${likeEscape(q)}%`;
  return paginate<PenggunaRow>(db, `SELECT COUNT(*) FROM users${w}`, `SELECT id,nama,username,role FROM users${w} ORDER BY id`, q !== '' ? [e, e] : [], page, per);
}

export function findPengguna(db: D1Database, id: number): Promise<PenggunaRow | null> {
  return db.prepare('SELECT id,nama,username,role FROM users WHERE id = ?').bind(id).first<PenggunaRow>();
}

async function otherSuperAdmins(db: D1Database, exceptId: number): Promise<number> {
  const r = await db.prepare("SELECT COUNT(*) FROM users WHERE role='super_admin' AND id != ?").bind(exceptId).raw<number[]>();
  return Number(r[0]?.[0] ?? 0);
}

export async function savePengguna(
  db: D1Database,
  id: number | null,
  input: { nama: string; username: string; role: string; password: string },
): Promise<Record<string, string>> {
  const nama = input.nama.trim();
  const user = input.username.trim();
  const { role, password: pass } = input;
  const err: Record<string, string> = {};
  if (nama === '' || [...nama].length > 100) err.nama = 'Nama wajib diisi (maks. 100 karakter).';
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(user)) err.username = 'Username 3-30 karakter: huruf, angka, titik, garis bawah, atau strip.';
  if (!Object.prototype.hasOwnProperty.call(ROLES, role)) err.role = 'Peran tidak valid.';
  if ((id === null || pass !== '') && [...pass].length < 8) err.password = 'Sandi minimal 8 karakter.';
  if (!err.username) {
    const n = await db.prepare('SELECT COUNT(*) FROM users WHERE username = ? COLLATE NOCASE AND id != ?').bind(user, id ?? 0).raw<number[]>();
    if (Number(n[0]?.[0] ?? 0) > 0) err.username = 'Username sudah dipakai.';
  }
  if (id !== null && !err.role && role !== 'super_admin') {
    const cur = await findPengguna(db, id);
    if (cur?.role === 'super_admin' && (await otherSuperAdmins(db, id)) === 0) err.role = 'Super Admin terakhir tidak boleh diturunkan perannya.';
  }
  if (Object.keys(err).length > 0) return err;

  try {
    if (id === null) {
      await db.prepare('INSERT INTO users(nama,username,password_hash,role) VALUES(?,?,?,?)').bind(nama, user, await hashPassword(pass), role).run();
    } else if (pass !== '') {
      await db.prepare('UPDATE users SET nama=?,username=?,role=?,password_hash=? WHERE id=?').bind(nama, user, role, await hashPassword(pass), id).run();
    } else {
      await db.prepare('UPDATE users SET nama=?,username=?,role=? WHERE id=?').bind(nama, user, role, id).run();
    }
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return { username: 'Username sudah dipakai.' };
    throw e;
  }
  return {};
}

/** Pesan galat bila ditolak; null bila terhapus. */
export async function deletePengguna(db: D1Database, id: number, actorId: number): Promise<string | null> {
  if (id === actorId) return 'Anda tidak dapat menghapus akun sendiri.';
  const cur = await findPengguna(db, id);
  if (!cur) return 'Pengguna tidak ditemukan.';
  if (cur.role === 'super_admin' && (await otherSuperAdmins(db, id)) === 0) return 'Super Admin terakhir tidak boleh dihapus.';
  for (const sql of ['SELECT COUNT(*) FROM surat WHERE dibuat_oleh = ?', 'SELECT COUNT(*) FROM dokumen WHERE diunggah_oleh = ?']) {
    const n = await db.prepare(sql).bind(id).raw<number[]>();
    if (Number(n[0]?.[0] ?? 0) > 0) return 'Pengguna sudah mencatat surat/dokumen, tidak dapat dihapus.';
  }
  await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  return null;
}
