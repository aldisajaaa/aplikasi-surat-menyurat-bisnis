import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Env } from '../src/env';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from '../src/lib/crypto';
import { attemptLogin, can, createSession, destroySession, ensureAdmin, getSession, isLocked, type Aksi } from '../src/lib/auth';
import { makeUser, resetDb } from './helpers';

const envWith = (pw?: string): Env => ({ DB: env.DB, UPLOADS: env.UPLOADS, ASSETS: env.ASSETS, ADMIN_PASSWORD: pw });
const count = async (sql: string) => (await env.DB.prepare(sql).first<{ c: number }>())!.c;

describe('crypto', () => {
  test('hashPassword: format, salt acak, bukan sandi mentah', async () => {
    const a = await hashPassword('rahasia123');
    const b = await hashPassword('rahasia123');
    expect(a).toMatch(/^pbkdf2\$100000\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain('rahasia123');
  });
  test('verifyPassword: benar, salah, format rusak', async () => {
    const h = await hashPassword('rahasia123', 1000);
    expect(await verifyPassword('rahasia123', h)).toBe(true);
    expect(await verifyPassword('salah', h)).toBe(false);
    for (const bad of ['', 'abc', 'pbkdf2$x$y$z', 'pbkdf2$100000$zz$zz', 'bcrypt$1$2$3']) expect(await verifyPassword('rahasia123', bad)).toBe(false);
  });
  test('randomToken dan sha256Hex', async () => {
    expect(randomToken()).toMatch(/^[a-f0-9]{64}$/);
    expect(randomToken()).not.toBe(randomToken());
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('can()', () => {
  const matrix: Record<string, Record<Aksi, boolean>> = {
    super_admin: { lihat: true, tulis: true, hapus: true, pengaturan: true },
    staf: { lihat: true, tulis: true, hapus: false, pengaturan: false },
    pembaca: { lihat: true, tulis: false, hapus: false, pengaturan: false },
  };
  for (const [role, acts] of Object.entries(matrix))
    for (const [aksi, exp] of Object.entries(acts)) test(`${role}/${aksi} = ${exp}`, () => expect(can(role as never, aksi as Aksi)).toBe(exp));
  test('tanpa peran = tidak boleh apa pun', () => {
    expect(can(undefined, 'lihat')).toBe(false);
    expect(can(null, 'lihat')).toBe(false);
  });
});

describe('login & kunci', () => {
  beforeEach(resetDb);

  test('sandi benar/salah/user tak ada', async () => {
    const u = await makeUser('staf', 'budi');
    expect(await attemptLogin(env.DB, 'budi', 'salah')).toEqual({ ok: false, locked: false });
    expect(await attemptLogin(env.DB, 'nobody', 'x')).toEqual({ ok: false, locked: false });
    expect(await attemptLogin(env.DB, 'budi', u.password)).toEqual({ ok: true, userId: u.id });
  });

  test('5 gagal → terkunci walau sandi benar; tak peka huruf besar; user lain bebas; kunci berakhir; sukses mereset', async () => {
    const u = await makeUser('staf', 'budi');
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) await attemptLogin(env.DB, 'budi', 'salah', t0);
    expect(await isLocked(env.DB, 'budi', t0)).toBe(false);
    expect((await attemptLogin(env.DB, 'budi', u.password, t0)).ok).toBe(true); // sukses mereset hitungan
    for (let i = 0; i < 5; i++) await attemptLogin(env.DB, 'budi', 'salah', t0);
    expect(await isLocked(env.DB, 'budi', t0)).toBe(true);
    expect(await isLocked(env.DB, 'BUDI', t0)).toBe(true);
    expect(await attemptLogin(env.DB, 'budi', u.password, t0)).toEqual({ ok: false, locked: true });
    expect(await isLocked(env.DB, 'orang_lain', t0)).toBe(false);
    expect(await isLocked(env.DB, 'budi', t0 + 901)).toBe(false);
    expect((await attemptLogin(env.DB, 'budi', u.password, t0 + 901)).ok).toBe(true);
  });

  test('login tak peka huruf besar pada username', async () => {
    const u = await makeUser('staf', 'Budi');
    expect((await attemptLogin(env.DB, 'budi', u.password)).ok).toBe(true);
  });
});

describe('sesi', () => {
  beforeEach(resetDb);

  test('createSession menyimpan hash token, bukan token', async () => {
    const u = await makeUser('staf');
    const { token, csrf } = await createSession(env.DB, u.id);
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(csrf).toMatch(/^[a-f0-9]{64}$/);
    const row = await env.DB.prepare('SELECT id FROM sessions').first<{ id: string }>();
    expect(row!.id).toBe(await sha256Hex(token));
    expect(row!.id).not.toBe(token);
  });

  test('getSession: valid → user terbaru; token palsu/kosong → null', async () => {
    const u = await makeUser('staf');
    const { token, csrf } = await createSession(env.DB, u.id);
    const s = await getSession(env.DB, token);
    expect(s!.user).toEqual({ id: u.id, nama: `Pengguna ${u.username}`, username: u.username, role: 'staf' });
    expect(s!.csrf).toBe(csrf);
    expect(JSON.stringify(s)).not.toContain('password');
    expect(await getSession(env.DB, 'palsu')).toBeNull();
    expect(await getSession(env.DB, '')).toBeNull();
  });

  test('kedaluwarsa (8 jam) → null dan barisnya dihapus', async () => {
    const u = await makeUser('staf');
    const { token } = await createSession(env.DB, u.id, 1000);
    expect(await getSession(env.DB, token, 1000 + 28799)).not.toBeNull();
    expect(await getSession(env.DB, token, 1000 + 28801)).toBeNull();
    expect(await count('SELECT COUNT(*) c FROM sessions')).toBe(0);
  });

  test('peran diturunkan di DB langsung terbaca; user dihapus → null', async () => {
    const u = await makeUser('super_admin');
    const { token } = await createSession(env.DB, u.id);
    await env.DB.prepare("UPDATE users SET role='pembaca' WHERE id=?").bind(u.id).run();
    expect((await getSession(env.DB, token))!.user.role).toBe('pembaca');
    await env.DB.prepare('DELETE FROM users WHERE id=?').bind(u.id).run();
    expect(await getSession(env.DB, token)).toBeNull();
  });

  test('destroySession', async () => {
    const u = await makeUser('staf');
    const { token } = await createSession(env.DB, u.id);
    await destroySession(env.DB, token);
    expect(await getSession(env.DB, token)).toBeNull();
  });
});

describe('ensureAdmin', () => {
  beforeEach(resetDb);

  test('users kosong + secret kuat → admin dibuat dan bisa login', async () => {
    expect(await ensureAdmin(envWith('secret-kuat-123'))).toBe('ok');
    const r = await attemptLogin(env.DB, 'admin', 'secret-kuat-123');
    expect(r.ok).toBe(true);
    const u = await env.DB.prepare("SELECT role, nama FROM users WHERE username='admin'").first<{ role: string; nama: string }>();
    expect(u).toEqual({ role: 'super_admin', nama: 'Super Admin' });
  });
  test('tanpa secret → missing_secret, tidak ada user', async () => {
    expect(await ensureAdmin(envWith(undefined))).toBe('missing_secret');
    expect(await ensureAdmin(envWith(''))).toBe('missing_secret');
    expect(await count('SELECT COUNT(*) c FROM users')).toBe(0);
  });
  test('secret < 8 karakter → weak_secret, tidak ada user', async () => {
    expect(await ensureAdmin(envWith('short'))).toBe('weak_secret');
    expect(await count('SELECT COUNT(*) c FROM users')).toBe(0);
  });
  test('paralel/berulang → tepat satu admin; users sudah ada → ok tanpa mengubah apa pun', async () => {
    const e = envWith('secret-kuat-123');
    await Promise.all([ensureAdmin(e), ensureAdmin(e), ensureAdmin(e)]);
    expect(await count("SELECT COUNT(*) c FROM users WHERE username='admin'")).toBe(1);
    expect(await ensureAdmin(envWith(undefined))).toBe('ok');
    expect(await count('SELECT COUNT(*) c FROM users')).toBe(1);
  });
});
