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

/** Simpan lampiran ke R2 setelah memeriksa ukuran, ekstensi, dan isi. null bila tidak ada file. */
export async function saveUpload(bucket: R2Bucket, file: File | null): Promise<{ key: string; name: string } | null> {
  if (!file || (file.size === 0 && file.name === '')) return null;
  if (file.size > MAX_BYTES) throw new UploadError('Ukuran lampiran maksimal 2 MB.');
  const base = file.name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const ext = dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
  if (!Object.prototype.hasOwnProperty.call(EXT_TYPES, ext)) throw new UploadError('Tipe lampiran tidak diizinkan (pdf, jpg, png, doc, docx, xls, xlsx).');
  const buf = await file.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) throw new UploadError('Ukuran lampiran maksimal 2 MB.');
  const kind = sniffType(new Uint8Array(buf.slice(0, 8)));
  if (!kind || !EXT_TYPES[ext].includes(kind)) throw new UploadError('Isi file tidak sesuai dengan ekstensinya.');
  const key = `${randomToken(16)}.${ext}`;
  try {
    await bucket.put(key, buf, { httpMetadata: { contentType: MIME[ext] } });
  } catch {
    throw new UploadError('Lampiran gagal disimpan.');
  }
  return { key, name: [...base].slice(0, 150).join('') };
}

/** Hapus objek hanya bila kunci berbentuk kunci unggahan yang sah. */
export async function deleteUpload(bucket: R2Bucket, key: string | null): Promise<void> {
  if (key && KEY_RE.test(key)) await bucket.delete(key);
}
