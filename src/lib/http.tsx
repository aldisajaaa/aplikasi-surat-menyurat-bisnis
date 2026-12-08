import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { StatusCode } from 'hono/utils/http-status';
import { HttpError, type AppEnv } from '../env';
import { can, type Aksi } from './auth';
import { ErrorPage } from '../views/error';
import { Layout } from '../views/layout';

export type Ctx = Context<AppEnv>;

export const COOKIE_BASE = { path: '/', httpOnly: true, secure: true, sameSite: 'Lax' } as const;

/** Render node JSX menjadi Response HTML lengkap dengan doctype. */
export async function htmlResponse(c: Ctx, node: unknown, status: StatusCode = 200): Promise<Response> {
  const s = await (node as { toString(): string | Promise<string> }).toString();
  return c.html(`<!DOCTYPE html>${s}`, status as never);
}

export function setFlash(c: Ctx, msg: string, type: 'success' | 'danger' = 'success'): void {
  setCookie(c, 'flash', JSON.stringify({ msg: msg.slice(0, 500), type }), { ...COOKIE_BASE, maxAge: 60 });
}

/** Ambil flash sekali pakai (cookie dihapus). Data rusak diabaikan. */
export function takeFlash(c: Ctx): { msg: string; type: string } | null {
  const raw = getCookie(c, 'flash');
  if (raw === undefined) return null;
  deleteCookie(c, 'flash', { path: '/' });
  try {
    const o = JSON.parse(raw) as { msg?: unknown; type?: unknown };
    if (typeof o.msg !== 'string' || o.msg === '') return null;
    return { msg: o.msg.slice(0, 500), type: o.type === 'danger' ? 'danger' : 'success' };
  } catch {
    return null;
  }
}

/** Lempar 403 bila peran pengguna tak punya hak. */
export function requireAksi(c: Ctx, aksi: Aksi): void {
  if (!can(c.get('user')?.role, aksi)) throw new HttpError(403, 'Anda tidak memiliki akses.');
}

/** Halaman dalam layout (pengguna harus sudah login). */
export async function page(
  c: Ctx,
  meta: { title: string; subtitle?: string; breadcrumb?: string[] },
  body: unknown,
  status: StatusCode = 200,
): Promise<Response> {
  const url = new URL(c.req.url);
  const node = (
    <Layout
      title={meta.title} subtitle={meta.subtitle} breadcrumb={meta.breadcrumb}
      user={c.get('user')!} csrf={c.get('csrf')} path={url.pathname} query={url.searchParams} flash={takeFlash(c)}
    >
      {body as never}
    </Layout>
  );
  return htmlResponse(c, node, status);
}

export async function errorResponse(c: Ctx, status: number, msg: string): Promise<Response> {
  const url = new URL(c.req.url);
  const node = <ErrorPage status={status} msg={msg} user={c.get('user') ?? null} csrf={c.get('csrf') ?? ''} path={url.pathname} query={url.searchParams} />;
  return htmlResponse(c, node, status as StatusCode);
}

/** Tujuan "kembali" yang aman: hanya path situs ini dari Referer, selain itu "/". */
export function safeBack(c: Ctx): string {
  try {
    const ref = c.req.header('referer');
    if (!ref) return '/';
    const r = new URL(ref);
    return r.host === new URL(c.req.url).host ? r.pathname + r.search : '/';
  } catch {
    return '/';
  }
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Nilai form bertipe string (File/undefined → ''). */
export const str = (v: unknown): string => (typeof v === 'string' ? v : '');
