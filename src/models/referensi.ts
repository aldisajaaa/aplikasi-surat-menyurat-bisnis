import { likeEscape } from '../lib/validate';
import { paginate, type Page } from '../lib/paginate';

export type RefType = 'divisi' | 'jenis' | 'klasifikasi';
export type Row = Record<string, unknown> & { id: number };

type Cfg = { table: string; label: string; fields: Record<string, string>; unique: string; used: string[] };

export const REFERENSI: Record<RefType, Cfg> = {
  divisi: { table: 'divisi', label: 'Divisi', fields: { nama: 'Nama Kategori' }, unique: 'nama', used: ['SELECT COUNT(*) FROM surat WHERE divisi_id = ?'] },
  jenis: { table: 'jenis_surat', label: 'Jenis Surat', fields: { nama: 'Nama Kategori' }, unique: 'nama', used: ['SELECT COUNT(*) FROM surat WHERE jenis_id = ?'] },
  klasifikasi: {
    table: 'klasifikasi', label: 'Klasifikasi Surat', fields: { kode: 'Kode', nama: 'Nama' }, unique: 'kode',
    used: ['SELECT COUNT(*) FROM surat WHERE klasifikasi_id = ?', 'SELECT COUNT(*) FROM dokumen WHERE klasifikasi_id = ?'],
  },
};

export const isRefType = (t: string): t is RefType => Object.prototype.hasOwnProperty.call(REFERENSI, t);

export async function listReferensi(db: D1Database, type: RefType, q: string, page: unknown, per: number): Promise<Page<Row>> {
  const c = REFERENSI[type];
  const keys = Object.keys(c.fields);
  const where = q !== '' ? ` WHERE ${keys.map((f) => `${f} LIKE ? ESCAPE '\\'`).join(' OR ')}` : '';
  const params = q !== '' ? keys.map(() => `%${likeEscape(q)}%`) : [];
  return paginate<Row>(db, `SELECT COUNT(*) FROM ${c.table}${where}`, `SELECT * FROM ${c.table}${where} ORDER BY id`, params, page, per);
}

export async function findReferensi(db: D1Database, type: RefType, id: number): Promise<Row | null> {
  return db.prepare(`SELECT * FROM ${REFERENSI[type].table} WHERE id = ?`).bind(id).first<Row>();
}

/** Galat per field; objek kosong bila sukses. */
export async function saveReferensi(db: D1Database, type: RefType, id: number | null, input: Record<string, string>): Promise<Record<string, string>> {
  const c = REFERENSI[type];
  const vals: Record<string, string> = {};
  const err: Record<string, string> = {};
  for (const [f, label] of Object.entries(c.fields)) {
    vals[f] = (input[f] ?? '').trim();
    if (vals[f] === '') err[f] = `${label} wajib diisi.`;
    else if ([...vals[f]].length > 150) err[f] = `${label} maksimal 150 karakter.`;
  }
  if (Object.keys(err).length === 0) {
    const u = c.unique;
    const n = await db.prepare(`SELECT COUNT(*) FROM ${c.table} WHERE ${u} = ? COLLATE NOCASE AND id != ?`).bind(vals[u], id ?? 0).raw<number[]>();
    if (Number(n[0]?.[0] ?? 0) > 0) err[u] = `${c.fields[u]} sudah ada.`;
  }
  if (Object.keys(err).length > 0) return err;
  const keys = Object.keys(vals);
  const values = keys.map((k) => vals[k]);
  try {
    if (id === null) {
      await db.prepare(`INSERT INTO ${c.table}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`).bind(...values).run();
    } else {
      await db.prepare(`UPDATE ${c.table} SET ${keys.map((k) => `${k} = ?`).join(',')} WHERE id = ?`).bind(...values, id).run();
    }
  } catch (e) {
    // Balapan antar permintaan: batas UNIQUE di DB menjadi pengaman terakhir.
    if (/UNIQUE/i.test(String(e))) return { [c.unique]: `${c.fields[c.unique]} sudah ada.` };
    throw e;
  }
  return {};
}

/** Pesan galat bila ditolak; null bila terhapus. */
export async function deleteReferensi(db: D1Database, type: RefType, id: number): Promise<string | null> {
  const c = REFERENSI[type];
  for (const sql of c.used) {
    const n = await db.prepare(sql).bind(id).raw<number[]>();
    if (Number(n[0]?.[0] ?? 0) > 0) return `${c.label} masih dipakai pada data surat/dokumen, tidak dapat dihapus.`;
  }
  await db.prepare(`DELETE FROM ${c.table} WHERE id = ?`).bind(id).run();
  return null;
}
