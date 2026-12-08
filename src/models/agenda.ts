import { validDate } from '../lib/validate';

export type AgendaRow = {
  id: number; arah: 'masuk' | 'keluar'; nomor: string; tanggal: string; pihak: string; perihal: string;
  klasifikasi_kode: string; klasifikasi_nama: string; divisi_nama: string;
};

/** Rekap surat per periode (inklusif), urut tanggal naik lalu nomor. */
export async function rekap(db: D1Database, dari: string, sampai: string, arah: string): Promise<{ rows: AgendaRow[]; error: string | null }> {
  if (!['masuk', 'keluar', 'semua'].includes(arah)) return { rows: [], error: 'Jenis surat tidak valid.' };
  if (!validDate(dari) || !validDate(sampai)) return { rows: [], error: 'Tanggal tidak valid (format YYYY-MM-DD).' };
  if (dari > sampai) return { rows: [], error: 'Tanggal "dari" tidak boleh melewati tanggal "sampai".' };
  const sql = `SELECT s.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, d.nama AS divisi_nama
    FROM surat s JOIN klasifikasi k ON k.id = s.klasifikasi_id JOIN divisi d ON d.id = s.divisi_id
    WHERE s.tanggal BETWEEN ? AND ?${arah !== 'semua' ? ' AND s.arah = ?' : ''} ORDER BY s.tanggal ASC, s.nomor ASC, s.id ASC`;
  const params = arah !== 'semua' ? [dari, sampai, arah] : [dari, sampai];
  const rs = await db.prepare(sql).bind(...params).all<AgendaRow>();
  return { rows: rs.results, error: null };
}

/** Tanggal/jam saat ini di zona WIB (Asia/Jakarta). */
export function nowWib(d = new Date()): { date: string; time: string; monthStart: string; monthEnd: string } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value]),
  );
  const last = new Date(Date.UTC(Number(p.year), Number(p.month), 0)).getUTCDate();
  const hh = p.hour === '24' ? '00' : p.hour;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${hh}:${p.minute}`,
    monthStart: `${p.year}-${p.month}-01`,
    monthEnd: `${p.year}-${p.month}-${String(last).padStart(2, '0')}`,
  };
}
