import { paginate, type Page } from '../lib/paginate';
import { deleteUpload, saveUpload, UploadError } from '../lib/upload';
import { likeEscape } from '../lib/validate';
import type { SuratEnv } from './surat';

export type DokumenRow = {
  id: number; judul: string; klasifikasi_id: number; file: string; nama_asli: string | null; keterangan: string | null;
  diunggah_oleh: number; created_at: string; klasifikasi_kode: string; klasifikasi_nama: string; pengunggah: string;
};

const SELECT = `SELECT d.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, u.nama AS pengunggah
  FROM dokumen d JOIN klasifikasi k ON k.id = d.klasifikasi_id JOIN users u ON u.id = d.diunggah_oleh`;

export function listDokumen(db: D1Database, q: string, klasifikasi: string, page: unknown, per: number): Promise<Page<DokumenRow>> {
  let w = ' WHERE 1=1';
  const params: unknown[] = [];
  if (q !== '') {
    const e = `%${likeEscape(q)}%`;
    w += " AND (d.judul LIKE ? ESCAPE '\\' OR d.keterangan LIKE ? ESCAPE '\\' OR d.nama_asli LIKE ? ESCAPE '\\')";
    params.push(e, e, e);
  }
  if (/^\d{1,9}$/.test(klasifikasi)) { w += ' AND d.klasifikasi_id = ?'; params.push(Number(klasifikasi)); }
  return paginate<DokumenRow>(db, `SELECT COUNT(*) FROM dokumen d${w}`, `${SELECT}${w} ORDER BY d.created_at DESC, d.id DESC`, params, page, per);
}

export function findDokumen(db: D1Database, id: number): Promise<DokumenRow | null> {
  return db.prepare(`${SELECT} WHERE d.id = ?`).bind(id).first<DokumenRow>();
}

export async function saveDokumen(
  env: SuratEnv,
  id: number | null,
  input: { judul: string; klasifikasi_id: string; keterangan: string },
  userId: number,
  file: File | null,
): Promise<Record<string, string>> {
  const { DB: db, UPLOADS: bucket } = env;
  const judul = input.judul.trim();
  const ket = input.keterangan.trim();
  const kid = input.klasifikasi_id;
  const err: Record<string, string> = {};
  if (judul === '') err.judul = 'Judul wajib diisi.';
  else if ([...judul].length > 200) err.judul = 'Judul maksimal 200 karakter.';
  if ([...ket].length > 1000) err.keterangan = 'Keterangan maksimal 1000 karakter.';
  let kOk = false;
  if (/^\d{1,9}$/.test(kid)) {
    const n = await db.prepare('SELECT COUNT(*) FROM klasifikasi WHERE id = ?').bind(Number(kid)).raw<number[]>();
    kOk = Number(n[0]?.[0] ?? 0) > 0;
  }
  if (!kOk) err.klasifikasi_id = 'Klasifikasi tidak valid.';
  let existing: DokumenRow | null = null;
  if (id !== null) {
    existing = await findDokumen(db, id);
    if (!existing) return { judul: 'Dokumen tidak ditemukan.' };
  }
  const hasFile = file !== null && !(file.size === 0 && file.name === '');
  if (id === null && !hasFile) err.file = 'File dokumen wajib diunggah.';
  let stored: { key: string; name: string } | null = null;
  if (Object.keys(err).length === 0) {
    try {
      stored = await saveUpload(bucket, file);
    } catch (e) {
      if (!(e instanceof UploadError)) throw e;
      err.file = e.message;
    }
  }
  if (Object.keys(err).length > 0) return err;

  try {
    if (id === null) {
      await db
        .prepare('INSERT INTO dokumen(judul,klasifikasi_id,file,nama_asli,keterangan,diunggah_oleh,created_at) VALUES(?,?,?,?,?,?,?)')
        .bind(judul, Number(kid), stored!.key, stored!.name, ket, userId, new Date().toISOString())
        .run();
    } else {
      const base = db.prepare('UPDATE dokumen SET judul=?, klasifikasi_id=?, keterangan=? WHERE id=?').bind(judul, Number(kid), ket, id);
      if (stored) await db.batch([base, db.prepare('UPDATE dokumen SET file=?, nama_asli=? WHERE id=?').bind(stored.key, stored.name, id)]);
      else await base.run();
    }
  } catch (e) {
    await deleteUpload(bucket, stored?.key ?? null).catch(() => undefined);
    console.error(e);
    return { judul: 'Gagal menyimpan dokumen. Silakan coba lagi.' };
  }
  if (stored && existing) await deleteUpload(bucket, existing.file).catch(() => undefined);
  return {};
}

export async function deleteDokumen(env: SuratEnv, id: number): Promise<string | null> {
  const d = await findDokumen(env.DB, id);
  if (!d) return 'Dokumen tidak ditemukan.';
  await env.DB.prepare('DELETE FROM dokumen WHERE id = ?').bind(id).run();
  await deleteUpload(env.UPLOADS, d.file).catch(() => undefined);
  return null;
}
