import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { page, requireAksi } from '../lib/http';
import { dashboardStats } from '../models/dashboard';

export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.get('/', async (c) => {
  requireAksi(c, 'lihat');
  const s = await dashboardStats(c.env.DB);
  const body = (
    <>
      <div class="stat-grid">
        <div class="stat"><span class="muted">Surat Masuk (bulan ini)</span><b>{s.masuk_bulan}</b></div>
        <div class="stat"><span class="muted">Surat Keluar (bulan ini)</span><b>{s.keluar_bulan}</b></div>
        <div class="stat"><span class="muted">Total Surat Masuk</span><b>{s.total_masuk}</b></div>
        <div class="stat"><span class="muted">Total Surat Keluar</span><b>{s.total_keluar}</b></div>
        <div class="stat"><span class="muted">Total Dokumen</span><b>{s.total_dokumen}</b></div>
      </div>
      <div class="card">
        <h3 style="margin-top:0">5 Surat Terbaru</h3>
        <table class="tbl">
          <thead>
            <tr><th>Arah</th><th>Nomor Surat</th><th>Tanggal</th><th>Pengirim/Tujuan</th><th>Perihal</th></tr>
          </thead>
          <tbody>
            {s.terbaru.map((r) => (
              <tr>
                <td>{r.arah === 'masuk' ? 'Masuk' : 'Keluar'}</td>
                <td><a href={`/surat-${r.arah}/${r.id}`}>{r.nomor}</a></td>
                <td>{r.tanggal}</td>
                <td>{r.pihak}</td>
                <td>{r.perihal}</td>
              </tr>
            ))}
            {s.terbaru.length === 0 ? (
              <tr><td colspan={5} class="empty">Belum ada surat.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
  return page(c, { title: 'Dashboard', subtitle: 'Ringkasan', breadcrumb: ['Ringkasan'] }, body);
});
