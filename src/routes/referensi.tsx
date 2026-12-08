import { Hono } from 'hono';
import { HttpError, type AppEnv } from '../env';
import { page, requireAksi, setFlash, str, type Ctx } from '../lib/http';
import { perPageOf } from '../lib/paginate';
import { deleteReferensi, findReferensi, isRefType, listReferensi, REFERENSI, saveReferensi, type RefType, type Row } from '../models/referensi';
import { DeleteForm, EditLink, Pagination, TableTools } from '../views/parts';

export const referensiRoutes = new Hono<AppEnv>();

/** Hak `pengaturan` + tipe dikenal; selain itu 403/404. */
function guard(c: Ctx): RefType {
  requireAksi(c, 'pengaturan');
  const t = c.req.param('type') ?? '';
  if (!isRefType(t)) throw new HttpError(404, 'Halaman tidak ditemukan.');
  return t;
}

/** ID path harus bilangan bulat positif; selain itu 404. */
function idOf(c: Ctx): number {
  const raw = c.req.param('id') ?? '';
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new HttpError(404, 'Data tidak ditemukan.');
  return Number(raw);
}

function Form({ type, row, old, err, csrf }: { type: RefType; row: Row | null; old: Record<string, string>; err: Record<string, string>; csrf: string }) {
  const c = REFERENSI[type];
  return (
    <div class="card">
      <form method="post" class="stack" action={`/referensi/${type}${row ? `/${row.id}` : ''}`}>
        <input type="hidden" name="_csrf" value={csrf} />
        <div class="form-grid">
          {Object.entries(c.fields).map(([f, label]) => (
            <label>
              {label}
              <input name={f} value={old[f] ?? ''} maxlength={150} required />
              {err[f] ? <span class="field-err">{err[f]}</span> : null}
            </label>
          ))}
        </div>
        <p>
          <button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href={`/referensi/${type}`}>Batal</a>
        </p>
      </form>
    </div>
  );
}

async function renderForm(c: Ctx, type: RefType, row: Row | null, old: Record<string, string>, err: Record<string, string>, status: 200 | 422 = 200) {
  const cfg = REFERENSI[type];
  return page(c, { title: cfg.label, subtitle: row ? 'Ubah' : 'Tambah', breadcrumb: [cfg.label, row ? 'Ubah' : 'Tambah'] }, <Form type={type} row={row} old={old} err={err} csrf={c.get('csrf')} />, status);
}

referensiRoutes.get('/referensi/:type', async (c) => {
  const type = guard(c);
  const cfg = REFERENSI[type];
  const q = new URL(c.req.url).searchParams;
  const pg = await listReferensi(c.env.DB, type, (q.get('q') ?? '').trim(), q.get('page'), perPageOf(q));
  const csrf = c.get('csrf');
  const base = `/referensi/${type}`;
  const body = (
    <div class="card">
      <TableTools addUrl={`${base}/create`} query={q} />
      <table class="tbl">
        <thead>
          <tr>
            <th>No.</th>
            {Object.values(cfg.fields).map((l) => (
              <th>{l}</th>
            ))}
            <th class="aksi">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {pg.rows.map((r, i) => (
            <tr>
              <td>{pg.from + i}.</td>
              {Object.keys(cfg.fields).map((f) => (
                <td>{String(r[f] ?? '')}</td>
              ))}
              <td class="aksi">
                <EditLink href={`${base}/${r.id}/edit`} />
                <DeleteForm action={`${base}/${r.id}/delete`} csrf={csrf} confirm="Hapus data ini?" />
              </td>
            </tr>
          ))}
          {pg.rows.length === 0 ? (
            <tr>
              <td colspan={Object.keys(cfg.fields).length + 2} class="empty">
                Tidak ada data.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <Pagination pg={pg} path={base} query={q} />
    </div>
  );
  return page(c, { title: cfg.label, subtitle: `Daftar ${cfg.label}`, breadcrumb: [`Daftar ${cfg.label}`] }, body);
});

referensiRoutes.get('/referensi/:type/create', (c) => renderForm(c, guard(c), null, {}, {}));

referensiRoutes.get('/referensi/:type/:id/edit', async (c) => {
  const type = guard(c);
  const row = await findReferensi(c.env.DB, type, idOf(c));
  if (!row) throw new HttpError(404, 'Data tidak ditemukan.');
  const old: Record<string, string> = {};
  for (const f of Object.keys(REFERENSI[type].fields)) old[f] = String(row[f] ?? '');
  return renderForm(c, type, row, old, {});
});

async function persist(c: Ctx, id: number | null) {
  const type = guard(c);
  const row = id === null ? null : await findReferensi(c.env.DB, type, id);
  if (id !== null && !row) throw new HttpError(404, 'Data tidak ditemukan.');
  const form = await c.req.parseBody();
  const input: Record<string, string> = {};
  for (const f of Object.keys(REFERENSI[type].fields)) input[f] = str(form[f]);
  const err = await saveReferensi(c.env.DB, type, id, input);
  if (Object.keys(err).length > 0) return renderForm(c, type, row, input, err, 422);
  setFlash(c, `${REFERENSI[type].label} berhasil disimpan.`);
  return c.redirect(`/referensi/${type}`);
}

referensiRoutes.post('/referensi/:type', (c) => persist(c, null));
referensiRoutes.post('/referensi/:type/:id', (c) => persist(c, idOf(c)));

referensiRoutes.post('/referensi/:type/:id/delete', async (c) => {
  const type = guard(c);
  const msg = await deleteReferensi(c.env.DB, type, idOf(c));
  if (msg) setFlash(c, msg, 'danger');
  else setFlash(c, `${REFERENSI[type].label} berhasil dihapus.`);
  return c.redirect(`/referensi/${type}`);
});
