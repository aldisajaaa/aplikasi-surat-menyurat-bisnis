import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, test } from 'vitest';
import { ensureSchema, resetSchemaMemo } from '../src/db/schema';
import { attemptLogin } from '../src/lib/auth';
import { call, resetDb } from './helpers';

beforeEach(resetDb);

describe('data referensi tidak muncul kembali setelah cold start', () => {
  test('hapus/ubah tetap bertahan setelah isolate baru (ensureSchema ulang)', async () => {
    await env.DB.prepare("DELETE FROM jenis_surat WHERE nama='Penawaran'").run();
    await env.DB.prepare("UPDATE divisi SET nama='Umum & RT' WHERE nama='Umum'").run();
    resetSchemaMemo();
    await ensureSchema(env.DB);
    const j = await env.DB.prepare("SELECT COUNT(*) c FROM jenis_surat WHERE nama='Penawaran'").first<{ c: number }>();
    const d = await env.DB.prepare("SELECT COUNT(*) c FROM divisi WHERE nama='Umum'").first<{ c: number }>();
    expect([j!.c, d!.c]).toEqual([0, 0]);
  });
});

describe('login tidak bisa dipakai mengisi D1', () => {
  test('username > 30 karakter ditolak tanpa menyimpan percobaan', async () => {
    const r = await attemptLogin(env.DB, 'x'.repeat(31), 'apa-saja');
    expect(r).toEqual({ ok: false, locked: false });
    expect((await env.DB.prepare('SELECT COUNT(*) c FROM login_attempts').first<{ c: number }>())!.c).toBe(0);
  });
  test('lewat rute: username sangat panjang → pesan biasa, tanpa baris tersimpan', async () => {
    const h = await call('/login');
    const pre = /csrf_pre=([a-f0-9]+)/.exec(h.headers.get('set-cookie') ?? '')![1];
    const r = await call('/login', { cookie: `csrf_pre=${pre}`, csrf: pre, form: { username: 'a'.repeat(100000), password: 'x' } });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('Username atau sandi salah');
    expect((await env.DB.prepare('SELECT COUNT(*) c FROM login_attempts').first<{ c: number }>())!.c).toBe(0);
  });
  test('percobaan kedaluwarsa dibersihkan saat login gagal berikutnya', async () => {
    const old = Math.floor(Date.now() / 1000) - 5000;
    await env.DB.prepare('INSERT INTO login_attempts(username, at) VALUES(?,?)').bind('lama', old).run();
    await attemptLogin(env.DB, 'baru', 'salah');
    const rows = await env.DB.prepare('SELECT username FROM login_attempts').all<{ username: string }>();
    expect(rows.results.map((x) => x.username)).toEqual(['baru']);
  });
});
