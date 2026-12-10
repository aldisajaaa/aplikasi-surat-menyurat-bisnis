import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { page, requireAksi } from '../lib/http';
import { nowWib, rekap } from '../models/agenda';

export const agendaRoutes = new Hono<AppEnv>();

const ARAH_OPT: Record<string, string> = { semua: 'Masuk & Keluar', masuk: 'Surat Masuk', keluar: 'Surat Keluar' };
const ARAH_JUDUL: Record<string, string> = { semua: 'Surat Masuk & Keluar', masuk: 'Surat Masuk', keluar: 'Surat Keluar' };

/** Nilai query tunggal; bila diulang (?dari=a&dari=b) dianggap tidak valid (''). Tak ada → default. */
function one(q: URLSearchParams, key: string, def: string): string {
  const all = q.getAll(key);
  if (all.length === 0) return def;
  return all.length === 1 ? all[0] : '';
}

agendaRoutes.get('/buku-agenda', async (c) => {
  requireAksi(c, 'lihat');
  const q = new URL(c.req.url).searchParams;
  const now = nowWib();
  const dari = one(q, 'dari', now.monthStart);
  const sampai = one(q, 'sampai', now.monthEnd);
  const arah = one(q, 'arah', 'semua');
  const { rows, error } = await rekap(c.env.DB, dari, sampai, arah);
  const pratinjau = q.get('pratinjau') === '1';
  const body = (
    <div class="card">
      <form method="get" class="tools no-print" style="justify-content:flex-start;align-items:flex-end">
        <label class="stack">
          Dari
          <input type="date" name="dari" value={dari} />
        </label>
        <label class="stack">
          Sampai
          <input type="date" name="sampai" value={sampai} />
        </label>
        <label class="stack">
          Jenis
          <select name="arah">
            {Object.entries(ARAH_OPT).map(([k, l]) => (
              <option value={k} selected={arah === k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <button class="btn btn-primary" type="submit">Tampilkan</button>
        {!error ? (
          <>
            <button class="btn btn-light" type="submit" name="pratinjau" value="1">Pratinjau Cetak</button>
            <button class="btn btn-light" type="button" onclick="window.print()">Cetak</button>
          </>
        ) : null}
      </form>
      {error ? (
        <div class="alert alert-danger">{error}</div>
      ) : (
        <div class={pratinjau ? 'paper-stage' : ''}>
         <div class={pratinjau ? 'paper' : ''}>
          <div class="print-head">
            <h2 style="margin:0 0 4px">Buku Agenda</h2>
            <p class="muted" style="margin:0 0 12px">
              {`Periode ${dari} s.d. ${sampai} · ${ARAH_JUDUL[arah]} · dicetak ${now.date} ${now.time}`}
            </p>
          </div>
          <div style="overflow-x:auto">
            <table class="tbl">
              <thead>
                <tr>
                  <th>No.</th><th>Tanggal</th><th>Arah</th><th>Nomor Surat</th><th>Pengirim/Tujuan</th><th>Perihal</th><th>Klasifikasi</th><th>Divisi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr>
                    <td>{i + 1}.</td>
                    <td>{r.tanggal}</td>
                    <td>{r.arah === 'masuk' ? 'Masuk' : 'Keluar'}</td>
                    <td>{r.nomor}</td>
                    <td>{r.pihak}</td>
                    <td>{r.perihal}</td>
                    <td>{r.klasifikasi_kode}</td>
                    <td>{r.divisi_nama}</td>
                  </tr>
                ))}
                {rows.length === 0 ? (
                  <tr><td colspan={8} class="empty">Tidak ada data.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
         </div>
        </div>
      )}
    </div>
  );
  return page(c, { title: 'Buku Agenda', subtitle: 'Rekap', breadcrumb: ['Rekap'] }, body);
});
