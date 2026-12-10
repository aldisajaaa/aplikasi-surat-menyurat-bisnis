import { Hono } from 'hono';
import { HttpError, type AppEnv } from '../env';
import { page, requireAksi, setFlash, str, type Ctx } from '../lib/http';
import { perPageOf } from '../lib/paginate';
import { isUploadKey } from '../lib/upload';
import { contentDisposition } from '../lib/validate';
import { can } from '../lib/auth';
import { deleteSurat, findSurat, listSurat, saveSurat, suratOptions, type Arah, type Opt, type SuratRow } from '../models/surat';
import { DeleteForm, EditLink, Pagination, TableTools } from '../views/parts';

const META = {
  masuk: { label: 'Surat Masuk', pihak: 'Pengirim', base: '/surat-masuk' },
  keluar: { label: 'Surat Keluar', pihak: 'Tujuan', base: '/surat-keluar' },
} as const;

function idOf(c: Ctx): number {
  const raw = c.req.param('id') ?? '';
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new HttpError(404, 'Data tidak ditemukan.');
  return Number(raw);
}

const Err = ({ m }: { m?: string }) => (m ? <span class="field-err">{m}</span> : null);
const Select = ({ name, label, opts, value, err }: { name: string; label: string; opts: Opt[]; value: string; err?: string }) => (
  <label>
    {label}
    <select name={name}>
      {opts.map((x) => (
        <option value={String(x.id)} selected={value === String(x.id)}>
          {x.label}
        </option>
      ))}
    </select>
    <Err m={err} />
  </label>
);

function Form(p: { arah: Arah; row: SuratRow | null; old: Record<string, string>; err: Record<string, string>; opt: { klasifikasi: Opt[]; divisi: Opt[]; jenis: Opt[] }; csrf: string }) {
  const m = META[p.arah];
  const { old, err, row } = p;
  return (
    <div class="card">
      <form method="post" enctype="multipart/form-data" class="stack" action={`${m.base}${row ? `/${row.id}` : ''}`}>
        <input type="hidden" name="_csrf" value={p.csrf} />
        <div class="form-grid">
          <label>
            Nomor Surat
            <input name="nomor" value={old.nomor ?? ''} required maxlength={100} />
            <Err m={err.nomor} />
          </label>
          <label>
            Tanggal
            <input type="date" name="tanggal" value={old.tanggal ?? new Date().toISOString().slice(0, 10)} required />
            <Err m={err.tanggal} />
          </label>
          <label>
            {m.pihak}
            <input name="pihak" value={old.pihak ?? ''} required maxlength={200} />
            <Err m={err.pihak} />
          </label>
          <Select name="jenis_id" label="Jenis" opts={p.opt.jenis} value={String(old.jenis_id ?? '')} err={err.jenis_id} />
          <Select name="klasifikasi_id" label="Klasifikasi" opts={p.opt.klasifikasi} value={String(old.klasifikasi_id ?? '')} err={err.klasifikasi_id} />
          <Select name="divisi_id" label="Divisi" opts={p.opt.divisi} value={String(old.divisi_id ?? '')} err={err.divisi_id} />
          <label class="full">
            Perihal
            <textarea name="perihal" rows={3} required maxlength={500}>
              {old.perihal ?? ''}
            </textarea>
            <Err m={err.perihal} />
          </label>
          <label class="full">
            Lampiran (pdf, jpg, png, doc, docx, xls, xlsx; maks. 2 MB)
            <input type="file" name="lampiran" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" />
            {row?.lampiran ? (
              <>
                <span class="muted">Saat ini: {row.nama_lampiran} (unggah file baru untuk mengganti)</span>
                <span style="font-weight:400">
                  <input type="checkbox" name="hapus_lampiran" value="1" style="padding:0" /> Hapus lampiran ini
                </span>
              </>
            ) : null}
            <Err m={err.lampiran} />
          </label>
        </div>
        <p>
          <button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href={m.base}>Batal</a>
        </p>
      </form>
    </div>
  );
}

export function suratRoutes(arah: Arah): Hono<AppEnv> {
  const m = META[arah];
  const r = new Hono<AppEnv>();

  const renderForm = async (c: Ctx, row: SuratRow | null, old: Record<string, string>, err: Record<string, string>, status: 200 | 422 = 200) => {
    const opt = await suratOptions(c.env.DB);
    return page(c, { title: m.label, subtitle: row ? 'Ubah' : 'Tambah', breadcrumb: [m.label, row ? 'Ubah' : 'Tambah'] }, <Form arah={arah} row={row} old={old} err={err} opt={opt} csrf={c.get('csrf')} />, status);
  };
  const oldOf = (row: SuratRow): Record<string, string> => ({
    nomor: row.nomor, tanggal: row.tanggal, pihak: row.pihak, perihal: row.perihal,
    klasifikasi_id: String(row.klasifikasi_id), divisi_id: String(row.divisi_id), jenis_id: String(row.jenis_id),
  });

  r.get(m.base, async (c) => {
    requireAksi(c, 'lihat');
    const q = new URL(c.req.url).searchParams;
    const f = { klasifikasi: q.get('klasifikasi') ?? '', dari: q.get('dari') ?? '', sampai: q.get('sampai') ?? '' };
    const [pg, opt] = await Promise.all([listSurat(c.env.DB, arah, (q.get('q') ?? '').trim(), q.get('page'), perPageOf(q), f), suratOptions(c.env.DB)]);
    const role = c.get('user')!.role;
    const csrf = c.get('csrf');
    const body = (
      <div class="card">
        <TableTools addUrl={can(role, 'tulis') ? `${m.base}/create` : undefined} query={q} />
        <form method="get" class="tools" style="justify-content:flex-start;align-items:flex-end">
          <input type="hidden" name="q" value={q.get('q') ?? ''} />
          <input type="hidden" name="per" value={String(perPageOf(q))} />
          <label class="stack">
            Dari
            <input type="date" name="dari" value={f.dari} />
          </label>
          <label class="stack">
            Sampai
            <input type="date" name="sampai" value={f.sampai} />
          </label>
          <label class="stack">
            Klasifikasi
            <select name="klasifikasi">
              <option value="">Semua</option>
              {opt.klasifikasi.map((x) => (
                <option value={String(x.id)} selected={f.klasifikasi === String(x.id)}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <button class="btn btn-light" type="submit">Terapkan</button>
        </form>
        <div style="overflow-x:auto">
          <table class="tbl">
            <thead>
              <tr>
                <th>No.</th><th>Nomor Surat</th><th>Tanggal</th><th>{m.pihak}</th><th>Perihal</th><th>Jenis</th><th>Divisi</th><th>Lampiran</th>
                <th class="aksi">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.map((s, i) => (
                <tr>
                  <td>{pg.from + i}.</td>
                  <td><a href={`${m.base}/${s.id}`}>{s.nomor}</a></td>
                  <td>{s.tanggal}</td>
                  <td>{s.pihak}</td>
                  <td>{s.perihal}</td>
                  <td>{s.jenis_nama}</td>
                  <td>{s.divisi_nama}</td>
                  <td>{s.lampiran ? <a href={`${m.base}/${s.id}/lampiran`} title="Unduh">{s.nama_lampiran}</a> : '-'}</td>
                  <td class="aksi">
                    {can(role, 'tulis') ? <EditLink href={`${m.base}/${s.id}/edit`} /> : null}
                    {can(role, 'hapus') ? <DeleteForm action={`${m.base}/${s.id}/delete`} csrf={csrf} confirm="Hapus surat ini?" /> : null}
                  </td>
                </tr>
              ))}
              {pg.rows.length === 0 ? (
                <tr><td colspan={9} class="empty">Tidak ada data.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <Pagination pg={pg} path={m.base} query={q} />
      </div>
    );
    return page(c, { title: m.label, subtitle: `Daftar ${m.label}`, breadcrumb: [`Daftar ${m.label}`] }, body);
  });

  r.get(`${m.base}/create`, (c) => {
    requireAksi(c, 'tulis');
    return renderForm(c, null, {}, {});
  });

  r.get(`${m.base}/:id`, async (c) => {
    requireAksi(c, 'lihat');
    const s = await findSurat(c.env.DB, arah, idOf(c));
    if (!s) throw new HttpError(404, 'Data tidak ditemukan.');
    const body = (
      <div class="card">
        <table class="tbl">
          <tbody>
            <tr><th>Nomor Surat</th><td>{s.nomor}</td></tr>
            <tr><th>Tanggal</th><td>{s.tanggal}</td></tr>
            <tr><th>{m.pihak}</th><td>{s.pihak}</td></tr>
            <tr><th>Perihal</th><td>{s.perihal}</td></tr>
            <tr><th>Jenis</th><td>{s.jenis_nama}</td></tr>
            <tr><th>Klasifikasi</th><td>{`${s.klasifikasi_kode} - ${s.klasifikasi_nama}`}</td></tr>
            <tr><th>Divisi</th><td>{s.divisi_nama}</td></tr>
            <tr><th>Lampiran</th><td>{s.lampiran ? <a href={`${m.base}/${s.id}/lampiran`}>{s.nama_lampiran}</a> : '-'}</td></tr>
          </tbody>
        </table>
        <p><a class="btn btn-light" href={m.base}>Kembali</a></p>
      </div>
    );
    return page(c, { title: m.label, subtitle: 'Detail', breadcrumb: [m.label, 'Detail'] }, body);
  });

  r.get(`${m.base}/:id/edit`, async (c) => {
    requireAksi(c, 'tulis');
    const s = await findSurat(c.env.DB, arah, idOf(c));
    if (!s) throw new HttpError(404, 'Data tidak ditemukan.');
    return renderForm(c, s, oldOf(s), {});
  });

  r.get(`${m.base}/:id/lampiran`, async (c) => {
    requireAksi(c, 'lihat');
    const s = await findSurat(c.env.DB, arah, idOf(c));
    if (!s?.lampiran || !isUploadKey(s.lampiran)) throw new HttpError(404, 'Lampiran tidak ditemukan.');
    const obj = await c.env.UPLOADS.get(s.lampiran);
    if (!obj) throw new HttpError(404, 'Lampiran tidak ditemukan.');
    return new Response(obj.body, {
      headers: {
        'content-type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
        'content-length': String(obj.size),
        'x-content-type-options': 'nosniff',
        'content-disposition': contentDisposition(s.nama_lampiran ?? 'lampiran'),
        'cache-control': 'private, no-store',
      },
    });
  });

  async function persist(c: Ctx, id: number | null) {
    requireAksi(c, 'tulis');
    const form = await c.req.parseBody();
    const input: Record<string, string> = {};
    for (const k of ['nomor', 'tanggal', 'pihak', 'perihal', 'klasifikasi_id', 'divisi_id', 'jenis_id', 'hapus_lampiran']) input[k] = str(form[k]);
    const file = form.lampiran instanceof File ? form.lampiran : null;
    const err = await saveSurat(c.env, arah, id, input, c.get('user')!.id, file);
    if (Object.keys(err).length > 0) {
      if (id !== null && err.nomor === 'Surat tidak ditemukan.') throw new HttpError(404, 'Data tidak ditemukan.');
      const row = id === null ? null : await findSurat(c.env.DB, arah, id);
      return renderForm(c, row, input, err, 422);
    }
    setFlash(c, `${m.label} berhasil disimpan.`);
    return c.redirect(m.base);
  }

  r.post(m.base, (c) => persist(c, null));
  r.post(`${m.base}/:id`, (c) => persist(c, idOf(c)));

  r.post(`${m.base}/:id/delete`, async (c) => {
    requireAksi(c, 'hapus');
    const msg = await deleteSurat(c.env, arah, idOf(c));
    if (msg) setFlash(c, msg, 'danger');
    else setFlash(c, `${m.label} berhasil dihapus.`);
    return c.redirect(m.base);
  });

  return r;
}
