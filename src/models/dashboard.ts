import { nowWib } from './agenda';

export type Terbaru = { id: number; arah: 'masuk' | 'keluar'; nomor: string; tanggal: string; pihak: string; perihal: string };
export type Stats = { masuk_bulan: number; keluar_bulan: number; total_masuk: number; total_keluar: number; total_dokumen: number; terbaru: Terbaru[] };

/** Statistik ringkas; "bulan ini" menurut zona WIB. */
export async function dashboardStats(db: D1Database, now: Date = new Date()): Promise<Stats> {
  const { monthStart, monthEnd } = nowWib(now);
  const n = (rs: D1Result<{ c: number }>) => Number(rs.results[0]?.c ?? 0);
  const bulan = 'SELECT COUNT(*) c FROM surat WHERE arah = ? AND tanggal BETWEEN ? AND ?';
  const [mb, kb, tm, tk, td, ter] = await db.batch<{ c: number } & Terbaru>([
    db.prepare(bulan).bind('masuk', monthStart, monthEnd),
    db.prepare(bulan).bind('keluar', monthStart, monthEnd),
    db.prepare("SELECT COUNT(*) c FROM surat WHERE arah = 'masuk'"),
    db.prepare("SELECT COUNT(*) c FROM surat WHERE arah = 'keluar'"),
    db.prepare('SELECT COUNT(*) c FROM dokumen'),
    db.prepare('SELECT id, arah, nomor, tanggal, pihak, perihal FROM surat ORDER BY tanggal DESC, id DESC LIMIT 5'),
  ]);
  return {
    masuk_bulan: n(mb), keluar_bulan: n(kb), total_masuk: n(tm), total_keluar: n(tk), total_dokumen: n(td),
    terbaru: ter.results as unknown as Terbaru[],
  };
}
