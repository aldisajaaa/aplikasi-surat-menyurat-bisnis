import { Hono } from 'hono';
import { HttpError, type AppEnv } from '../env';
import { can } from '../lib/auth';
import { page, requireAksi, setFlash, str, type Ctx } from '../lib/http';
import { perPageOf } from '../lib/paginate';
import { getUpload, isUploadKey } from '../lib/upload';
import { fileResponse, Preview } from '../lib/preview';
import { deleteDokumen, findDokumen, listDokumen, saveDokumen, type DokumenRow } from '../models/dokumen';
import { suratOptions, type Opt } from '../models/surat';
import { DeleteForm, EditLink, Pagination, TableTools } from '../views/parts';

export const dokumenRoutes = new Hono<AppEnv>();

function idOf(c: Ctx): number {
  const raw = c.req.param('id') ?? '';
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new HttpError(404, 'Data tidak ditemukan.');
  return Number(raw);
}

const Err = ({ m }: { m?: string }) => (m ? <span class="field-err">{m}</span> : null);

function Form({ row, old, err, opt, csrf }: { row: DokumenRow | null; old: Record<string, string>; err: Record<string, string>; opt: Opt[]; csrf: string }) {
  return (
    <div class="card">
      <form method="post" enctype="multipart/form-data" class="stack" action={`/dokumen${row ? `/${row.id}` : ''}`}>
        <input type="hidden" name="_csrf" value={csrf} />
        <div class="form-grid">
          <label>
            Judul Dokumen
            <input name="judul" value={old.judul ?? ''} required maxlength={200} />
            <Err m={err.judul} />
          </label>
          <label>
            Klasifikasi Dokumen
            <select name="klasifikasi_id">
              {opt.map((x) => (
                <option value={String(x.id)} selected={String(old.klasifikasi_id ?? '') === String(x.id)}>
                  {x.label}
                </option>
              ))}
            </select>
            <Err m={err.klasifikasi_id} />
          </label>
          <label class="full">
            Keterangan
            <textarea name="keterangan" rows={3} maxlength={1000}>
              {old.keterangan ?? ''}
            </textarea>
            <Err m={err.keterangan} />
          </label>
          <label class="full">
            File Dokumen (pdf, jpg, png, doc, docx, xls, xlsx; maks. 2 MB)
            <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx" required={!row} />
            {row ? <span class="muted">Saat ini: {row.nama_asli} (unggah file baru untuk mengganti)</span> : null}
            <Err m={err.file} />
          </label>
        </div>
        <p>
          <button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href="/dokumen">Batal</a>
        </p>
      </form>
    </div>
  );
}

async function renderForm(c: Ctx, row: DokumenRow | null, old: Record<string, string>, err: Record<string, string>, status: 200 | 422 = 200) {
  const { klasifikasi } = await suratOptions(c.env.DB);
  return page(c, { title: 'Dokumen', subtitle: row ? 'Ubah' : 'Tambah', breadcrumb: ['Dokumen', row ? 'Ubah' : 'Tambah'] }, <Form row={row} old={old} err={err} opt={klasifikasi} csrf={c.get('csrf')} />, status);
}

dokumenRoutes.get('/dokumen', async (c) => {
  requireAksi(c, 'lihat');
  const q = new URL(c.req.url).searchParams;
  const kl = q.get('klasifikasi') ?? '';
  const [pg, opt] = await Promise.all([listDokumen(c.env.DB, (q.get('q') ?? '').trim(), kl, q.get('page'), perPageOf(q)), suratOptions(c.env.DB)]);
  const role = c.get('user')!.role;
  const csrf = c.get('csrf');
  const body = (
    <div class="card">
      <TableTools addUrl={can(role, 'tulis') ? '/dokumen/create' : undefined} query={q} />
      <form method="get" class="tools" style="justify-content:flex-start">
        <input type="hidden" name="q" value={q.get('q') ?? ''} />
        <input type="hidden" name="per" value={String(perPageOf(q))} />
        <label>
          Klasifikasi:{' '}
          <select name="klasifikasi" onchange="this.form.submit()">
            <option value="">Semua</option>
            {opt.klasifikasi.map((x) => (
              <option value={String(x.id)} selected={kl === String(x.id)}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
      </form>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead>
            <tr>
              <th>No.</th><th>Judul</th><th>Klasifikasi</th><th>File</th><th>Diunggah</th>
              <th class="aksi">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((d, i) => (
              <tr>
                <td>{pg.from + i}.</td>
                <td>
                  <a href={`/dokumen/${d.id}`}><strong>{d.judul}</strong></a>
                  {d.keterangan ? (
                    <>
                      <br />
                      <span class="muted">{d.keterangan}</span>
                    </>
                  ) : null}
                </td>
                <td>{`${d.klasifikasi_kode} - ${d.klasifikasi_nama}`}</td>
                <td><a href={`/dokumen/${d.id}/unduh`}>{d.nama_asli}</a></td>
                <td>
                  {d.created_at.slice(0, 10)}
                  <br />
                  <span class="muted">{d.pengunggah}</span>
                </td>
                <td class="aksi">
                  {can(role, 'tulis') ? <EditLink href={`/dokumen/${d.id}/edit`} /> : null}
                  {can(role, 'hapus') ? <DeleteForm action={`/dokumen/${d.id}/delete`} csrf={csrf} confirm="Hapus dokumen ini?" /> : null}
                </td>
              </tr>
            ))}
            {pg.rows.length === 0 ? (
              <tr><td colspan={6} class="empty">Tidak ada data.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <Pagination pg={pg} path="/dokumen" query={q} />
    </div>
  );
  return page(c, { title: 'Dokumen', subtitle: 'Daftar Dokumen', breadcrumb: ['Daftar Dokumen'] }, body);
});

dokumenRoutes.get('/dokumen/create', (c) => {
  requireAksi(c, 'tulis');
  return renderForm(c, null, {}, {});
});

dokumenRoutes.get('/dokumen/:id/edit', async (c) => {
  requireAksi(c, 'tulis');
  const d = await findDokumen(c.env.DB, idOf(c));
  if (!d) throw new HttpError(404, 'Data tidak ditemukan.');
  return renderForm(c, d, { judul: d.judul, klasifikasi_id: String(d.klasifikasi_id), keterangan: d.keterangan ?? '' }, {});
});

dokumenRoutes.get('/dokumen/:id', async (c) => {
  requireAksi(c, 'lihat');
  const d = await findDokumen(c.env.DB, idOf(c));
  if (!d) throw new HttpError(404, 'Data tidak ditemukan.');
  const body = (
    <>
      <div class="card">
        <table class="tbl">
          <tbody>
            <tr><th>Judul</th><td>{d.judul}</td></tr>
            <tr><th>Klasifikasi</th><td>{`${d.klasifikasi_kode} - ${d.klasifikasi_nama}`}</td></tr>
            <tr><th>Keterangan</th><td>{d.keterangan || '-'}</td></tr>
            <tr><th>File</th><td><a href={`/dokumen/${d.id}/unduh`}>{d.nama_asli}</a></td></tr>
            <tr><th>Diunggah</th><td>{`${d.created_at.slice(0, 10)} oleh ${d.pengunggah}`}</td></tr>
          </tbody>
        </table>
        <p><a class="btn btn-light" href="/dokumen">Kembali</a></p>
      </div>
      <Preview src={`/dokumen/${d.id}/unduh`} fileKey={d.file} name={d.nama_asli} />
    </>
  );
  return page(c, { title: 'Dokumen', subtitle: 'Detail', breadcrumb: ['Dokumen', 'Detail'] }, body);
});

dokumenRoutes.get('/dokumen/:id/unduh', async (c) => {
  requireAksi(c, 'lihat');
  const d = await findDokumen(c.env.DB, idOf(c));
  if (!d || !isUploadKey(d.file)) throw new HttpError(404, 'File tidak ditemukan.');
  const obj = await getUpload(c.env.DB, d.file);
  if (!obj) throw new HttpError(404, 'File tidak ditemukan.');
  return fileResponse(obj.bytes, obj.contentType, d.file, d.nama_asli ?? 'dokumen', c.req.query('inline') === '1');
});

async function persist(c: Ctx, id: number | null) {
  requireAksi(c, 'tulis');
  const f = await c.req.parseBody();
  const input = { judul: str(f.judul), klasifikasi_id: str(f.klasifikasi_id), keterangan: str(f.keterangan) };
  const file = f.file instanceof File ? f.file : null;
  const err = await saveDokumen(c.env, id, input, c.get('user')!.id, file);
  if (Object.keys(err).length > 0) {
    if (id !== null && err.judul === 'Dokumen tidak ditemukan.') throw new HttpError(404, 'Data tidak ditemukan.');
    const row = id === null ? null : await findDokumen(c.env.DB, id);
    return renderForm(c, row, input, err, 422);
  }
  setFlash(c, 'Dokumen berhasil disimpan.');
  return c.redirect('/dokumen');
}

dokumenRoutes.post('/dokumen', (c) => persist(c, null));
dokumenRoutes.post('/dokumen/:id', (c) => persist(c, idOf(c)));

dokumenRoutes.post('/dokumen/:id/delete', async (c) => {
  requireAksi(c, 'hapus');
  const msg = await deleteDokumen(c.env, idOf(c));
  if (msg) setFlash(c, msg, 'danger');
  else setFlash(c, 'Dokumen berhasil dihapus.');
  return c.redirect('/dokumen');
});
