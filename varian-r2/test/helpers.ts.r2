import { env, exports } from 'cloudflare:workers';
import type { Role } from '../src/env';
import { createSession } from '../src/lib/auth';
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
  const l = await env.UPLOADS.list();
  if (l.objects.length) await env.UPLOADS.delete(l.objects.map((o) => o.key));
}

/** Kunci semua objek di R2 (untuk memastikan tak ada yang tertinggal). */
export async function r2Keys(): Promise<string[]> {
  return (await env.UPLOADS.list()).objects.map((o) => o.key);
}

/** Berkas uji dengan isi awal tertentu. */
export function fakeFile(name: string, head: number[] | string = [0x25, 0x50, 0x44, 0x46], size = 64): File {
  const bytes = new Uint8Array(Math.max(size, typeof head === 'string' ? head.length : head.length));
  if (typeof head === 'string') bytes.set(new TextEncoder().encode(head));
  else bytes.set(head);
  return new File([bytes], name);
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

// ---- helper HTTP untuk tes rute ----
export type CallOpts = {
  method?: string;
  cookie?: string;
  csrf?: string; // otomatis ditambahkan sebagai field `_csrf` pada POST
  form?: Record<string, string>;
  files?: Record<string, File>;
  headers?: Record<string, string>;
};

/** Panggil Worker (tanpa mengikuti redirect). */
export async function call(path: string, o: CallOpts = {}): Promise<Response> {
  const method = o.method ?? (o.form || o.files ? 'POST' : 'GET');
  const headers = new Headers(o.headers);
  if (o.cookie) headers.set('cookie', o.cookie);
  let body: BodyInit | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    const fields: Record<string, string> = { ...(o.form ?? {}) };
    if (o.csrf !== undefined) fields._csrf = o.csrf;
    if (o.files) {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.append(k, v);
      for (const [k, v] of Object.entries(o.files)) fd.append(k, v);
      body = fd;
    } else {
      body = new URLSearchParams(fields);
    }
  }
  return (exports as unknown as { default: { fetch(r: Request): Promise<Response> } }).default.fetch(new Request(`http://localhost${path}`, { method, headers, body, redirect: 'manual' }));
}

/** Gabungkan Set-Cookie menjadi header Cookie (abaikan cookie yang dihapus). */
export function cookiesFrom(res: Response, existing = ''): string {
  const jar = new Map<string, string>();
  for (const part of existing.split('; ').filter(Boolean)) jar.set(part.split('=')[0], part);
  for (const sc of res.headers.getSetCookie()) {
    const kv = sc.split(';')[0];
    const [name, value] = [kv.split('=')[0], kv.slice(kv.indexOf('=') + 1)];
    if (value === '' || /max-age=0/i.test(sc) || /expires=Thu, 01 Jan 1970/i.test(sc)) jar.delete(name);
    else jar.set(name, kv);
  }
  return [...jar.values()].join('; ');
}

/** Buat pengguna + sesi langsung di DB; kembalikan cookie dan token CSRF-nya. */
export async function loginAs(role: Role, username?: string): Promise<{ cookie: string; csrf: string; userId: number; token: string }> {
  const u = await makeUser(role, username);
  const { token, csrf } = await createSession(env.DB, u.id);
  return { cookie: `sid=${token}`, csrf, userId: u.id, token };
}

export const csrfIn = (html: string): string => /name="_csrf" value="([a-f0-9]+)"/.exec(html)?.[1] ?? '';
