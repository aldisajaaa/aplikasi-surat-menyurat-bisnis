import { paginate, type Page } from '../lib/paginate';
import { deleteUpload, saveUpload, UploadError } from '../lib/upload';
import { likeEscape, validDate } from '../lib/validate';

export type Arah = 'masuk' | 'keluar';
export type SuratRow = {
  id: number; arah: Arah; nomor: string; tanggal: string; pihak: string; perihal: string;
  klasifikasi_id: number; divisi_id: number; jenis_id: number; lampiran: string | null; nama_lampiran: string | null;
  klasifikasi_kode: string; klasifikasi_nama: string; divisi_nama: string; jenis_nama: string;
};
export type Opt = { id: number; label: string };
export type SuratEnv = { DB: D1Database; UPLOADS: R2Bucket };

const SELECT = `SELECT s.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, d.nama AS divisi_nama, j.nama AS jenis_nama
  FROM surat s JOIN klasifikasi k ON k.id = s.klasifikasi_id JOIN divisi d ON d.id = s.divisi_id JOIN jenis_surat j ON j.id = s.jenis_id`;

export type Filter = { klasifikasi?: string; dari?: string; sampai?: string };

export function listSurat(db: D1Database, arah: Arah, q: string, page: unknown, per: number, f: Filter = {}): Promise<Page<SuratRow>> {
  let w = ' WHERE s.arah = ?';
  const params: unknown[] = [arah];
  if (q !== '') {
    const e = `%${likeEscape(q)}%`;
    w += " AND (s.nomor LIKE ? ESCAPE '\\' OR s.pihak LIKE ? ESCAPE '\\' OR s.perihal LIKE ? ESCAPE '\\')";
    params.push(e, e, e);
  }
  if (/^\d{1,9}$/.test(f.klasifikasi ?? '')) { w += ' AND s.klasifikasi_id = ?'; params.push(Number(f.klasifikasi)); }
  if (validDate(f.dari ?? '')) { w += ' AND s.tanggal >= ?'; params.push(f.dari); }
  if (validDate(f.sampai ?? '')) { w += ' AND s.tanggal <= ?'; params.push(f.sampai); }
  return paginate<SuratRow>(db, `SELECT COUNT(*) FROM surat s${w}`, `${SELECT}${w} ORDER BY s.tanggal DESC, s.id DESC`, params, page, per);
}

export function findSurat(db: D1Database, arah: Arah, id: number): Promise<SuratRow | null> {
  return db.prepare(`${SELECT} WHERE s.id = ? AND s.arah = ?`).bind(id, arah).first<SuratRow>();
}

export async function suratOptions(db: D1Database): Promise<{ klasifikasi: Opt[]; divisi: Opt[]; jenis: Opt[] }> {
  const [k, d, j] = await db.batch<Opt>([
    db.prepare("SELECT id, kode || ' - ' || nama AS label FROM klasifikasi ORDER BY kode"),
    db.prepare('SELECT id, nama AS label FROM divisi ORDER BY id'),
    db.prepare('SELECT id, nama AS label FROM jenis_surat ORDER BY id'),
  ]);
  return { klasifikasi: k.results, divisi: d.results, jenis: j.results };
}

const LIMITS = { nomor: 100, pihak: 200, perihal: 500 } as const;

export async function saveSurat(
  env: SuratEnv,
  arah: Arah,
  id: number | null,
  input: Record<string, string>,
  userId: number,
  file: File | null,
): Promise<Record<string, string>> {
  const { DB: db, UPLOADS: bucket } = env;
  const v: Record<string, string> = {};
  const err: Record<string, string> = {};
  const lbl = { nomor: 'Nomor surat', pihak: arah === 'masuk' ? 'Pengirim' : 'Tujuan', perihal: 'Perihal' };
  for (const [f, max] of Object.entries(LIMITS)) {
    v[f] = (input[f] ?? '').trim();
    const l = lbl[f as keyof typeof lbl];
    if (v[f] === '') err[f] = `${l} wajib diisi.`;
    else if ([...v[f]].length > max) err[f] = `${l} maksimal ${max} karakter.`;
  }
  v.tanggal = (input.tanggal ?? '').trim();
  if (!validDate(v.tanggal)) err.tanggal = 'Tanggal tidak valid (format YYYY-MM-DD).';
  for (const [f, tbl, label] of [['klasifikasi_id', 'klasifikasi', 'Klasifikasi'], ['divisi_id', 'divisi', 'Divisi'], ['jenis_id', 'jenis_surat', 'Jenis']] as const) {
    v[f] = input[f] ?? '';
    let ok = false;
    if (/^\d{1,9}$/.test(v[f])) {
      const n = await db.prepare(`SELECT COUNT(*) FROM ${tbl} WHERE id = ?`).bind(Number(v[f])).raw<number[]>();
      ok = Number(n[0]?.[0] ?? 0) > 0;
    }
    if (!ok) err[f] = `${label} tidak valid.`;
  }
  let existing: SuratRow | null = null;
  if (id !== null) {
    existing = await findSurat(db, arah, id);
    if (!existing) return { nomor: 'Surat tidak ditemukan.' };
  }
  if (!err.nomor) {
    const n = await db.prepare('SELECT COUNT(*) FROM surat WHERE arah = ? AND nomor = ? AND id != ?').bind(arah, v.nomor, id ?? 0).raw<number[]>();
    if (Number(n[0]?.[0] ?? 0) > 0) err.nomor = 'Nomor surat sudah ada.';
  }
  let stored: { key: string; name: string } | null = null;
  if (Object.keys(err).length === 0) {
    try {
      stored = await saveUpload(bucket, file);
    } catch (e) {
      if (!(e instanceof UploadError)) throw e;
      err.lampiran = e.message;
    }
  }
  if (Object.keys(err).length > 0) return err;

  const hapus = id !== null && stored === null && input.hapus_lampiran === '1';
  try {
    if (id === null) {
      await db
        .prepare('INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,lampiran,nama_lampiran,dibuat_oleh,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(arah, v.nomor, v.tanggal, v.pihak, v.perihal, Number(v.klasifikasi_id), Number(v.divisi_id), Number(v.jenis_id), stored?.key ?? null, stored?.name ?? null, userId, new Date().toISOString())
        .run();
    } else {
      const base = db
        .prepare('UPDATE surat SET nomor=?,tanggal=?,pihak=?,perihal=?,klasifikasi_id=?,divisi_id=?,jenis_id=? WHERE id=? AND arah=?')
        .bind(v.nomor, v.tanggal, v.pihak, v.perihal, Number(v.klasifikasi_id), Number(v.divisi_id), Number(v.jenis_id), id, arah);
      if (stored) await db.batch([base, db.prepare('UPDATE surat SET lampiran=?, nama_lampiran=? WHERE id=?').bind(stored.key, stored.name, id)]);
      else if (hapus) await db.batch([base, db.prepare('UPDATE surat SET lampiran=NULL, nama_lampiran=NULL WHERE id=?').bind(id)]);
      else await base.run();
    }
  } catch (e) {
    await deleteUpload(bucket, stored?.key ?? null).catch(() => undefined);
    console.error(e);
    return { nomor: 'Gagal menyimpan (mungkin nomor surat baru saja dipakai pengguna lain). Silakan coba lagi.' };
  }
  if (existing && (stored || hapus)) await deleteUpload(bucket, existing.lampiran).catch(() => undefined);
  return {};
}

/** Pesan galat bila gagal; null bila terhapus. */
export async function deleteSurat(env: SuratEnv, arah: Arah, id: number): Promise<string | null> {
  const row = await env.DB.prepare('SELECT lampiran FROM surat WHERE id = ? AND arah = ?').bind(id, arah).first<{ lampiran: string | null }>();
  if (!row) return 'Surat tidak ditemukan.';
  await env.DB.prepare('DELETE FROM surat WHERE id = ? AND arah = ?').bind(id, arah).run();
  await deleteUpload(env.UPLOADS, row.lampiran).catch(() => undefined);
  return null;
}
