import { randomToken } from './crypto';

export const MAX_BYTES = 2 * 1024 * 1024;
export class UploadError extends Error {}

export type Sniffed = 'pdf' | 'jpg' | 'png' | 'ole' | 'zip';

/** Jenis berkas dari byte awal (magic number); null bila tidak dikenal. */
export function sniffType(b: Uint8Array): Sniffed | null {
  const at = (...v: number[]) => v.every((x, i) => b[i] === x);
  if (at(0x25, 0x50, 0x44, 0x46)) return 'pdf';
  if (at(0xff, 0xd8, 0xff)) return 'jpg';
  if (at(0x89, 0x50, 0x4e, 0x47)) return 'png';
  if (at(0xd0, 0xcf, 0x11, 0xe0)) return 'ole';
  if (at(0x50, 0x4b, 0x03, 0x04)) return 'zip';
  return null;
}

export const EXT_TYPES: Record<string, Sniffed[]> = {
  pdf: ['pdf'], jpg: ['jpg'], jpeg: ['jpg'], png: ['png'], doc: ['ole'], xls: ['ole'], docx: ['zip'], xlsx: ['zip'],
};

const MIME: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const KEY_RE = /^[a-f0-9]{32}\.[a-z]{3,4}$/;
export const isUploadKey = (k: string): boolean => KEY_RE.test(k);

/** Ukuran potongan (byte mentah) per baris D1; sengaja kecil agar jauh di bawah batas baris D1. */
export const CHUNK_BYTES = 256 * 1024;

function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Simpan lampiran ke D1 (tabel berkas_chunk) setelah memeriksa ukuran, ekstensi, dan isi. null bila tidak ada file. */
export async function saveUpload(db: D1Database, file: File | null): Promise<{ key: string; name: string } | null> {
  if (!file || (file.size === 0 && file.name === '')) return null;
  if (file.size > MAX_BYTES) throw new UploadError('Ukuran lampiran maksimal 2 MB.');
  const base = file.name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
  if (!Object.prototype.hasOwnProperty.call(EXT_TYPES, ext)) throw new UploadError('Tipe lampiran tidak diizinkan (pdf, jpg, png, doc, docx, xls, xlsx).');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) throw new UploadError('Ukuran lampiran maksimal 2 MB.');
  const kind = sniffType(bytes.subarray(0, 8));
  if (!kind || !EXT_TYPES[ext].includes(kind)) throw new UploadError('Isi file tidak sesuai dengan ekstensinya.');
  const key = `${randomToken(16)}.${ext}`;
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0, n = 0; i < bytes.length; i += CHUNK_BYTES, n++) {
    stmts.push(db.prepare('INSERT INTO berkas_chunk(key, idx, data) VALUES(?,?,?)').bind(key, n, toBase64(bytes.subarray(i, i + CHUNK_BYTES))));
  }
  try {
    await db.batch(stmts); // satu transaksi: semua potongan atau tidak sama sekali
  } catch (e) {
    console.error(e);
    throw new UploadError('Lampiran gagal disimpan.');
  }
  return { key, name: [...base].slice(0, 150).join('') };
}

/** Baca lampiran utuh; null bila tidak ada/kunci tak sah. */
export async function getUpload(db: D1Database, key: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!KEY_RE.test(key)) return null;
  const rs = await db.prepare('SELECT data FROM berkas_chunk WHERE key = ? ORDER BY idx').bind(key).all<{ data: string }>();
  if (rs.results.length === 0) return null;
  const parts = rs.results.map((r) => fromBase64(r.data));
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { bytes.set(p, o); o += p.length; }
  return { bytes, contentType: MIME[key.split('.')[1]] ?? 'application/octet-stream' };
}

/** Hapus lampiran hanya bila kunci berbentuk kunci unggahan yang sah. */
export async function deleteUpload(db: D1Database, key: string | null): Promise<void> {
  if (key && KEY_RE.test(key)) await db.prepare('DELETE FROM berkas_chunk WHERE key = ?').bind(key).run();
}
