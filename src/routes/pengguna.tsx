import { Hono } from 'hono';
import { HttpError, type AppEnv } from '../env';
import { page, requireAksi, setFlash, str, type Ctx } from '../lib/http';
import { perPageOf } from '../lib/paginate';
import { deletePengguna, findPengguna, listPengguna, ROLES, savePengguna, type PenggunaRow } from '../models/pengguna';
import { DeleteForm, EditLink, Pagination, TableTools } from '../views/parts';

export const penggunaRoutes = new Hono<AppEnv>();

function idOf(c: Ctx): number {
  const raw = c.req.param('id') ?? '';
  if (!/^\d{1,9}$/.test(raw) || Number(raw) < 1) throw new HttpError(404, 'Data tidak ditemukan.');
  return Number(raw);
}

type Old = Partial<Record<'nama' | 'username' | 'role', string>>;
const Err = ({ m }: { m?: string }) => (m ? <span class="field-err">{m}</span> : null);

function Form({ row, old, err, csrf }: { row: PenggunaRow | null; old: Old; err: Record<string, string>; csrf: string }) {
  return (
    <div class="card">
      <form method="post" class="stack" action={`/pengguna${row ? `/${row.id}` : ''}`}>
        <input type="hidden" name="_csrf" value={csrf} />
        <div class="form-grid">
          <label>
            Nama
            <input name="nama" value={old.nama ?? ''} required maxlength={100} />
            <Err m={err.nama} />
          </label>
          <label>
            Username
            <input name="username" value={old.username ?? ''} required maxlength={30} />
            <Err m={err.username} />
          </label>
          <label>
            Peran
            <select name="role">
              {Object.entries(ROLES).map(([k, l]) => (
                <option value={k} selected={(old.role ?? 'staf') === k}>
                  {l}
                </option>
              ))}
            </select>
            <Err m={err.role} />
          </label>
          <label>
            Sandi{row ? ' (kosongkan bila tidak diubah)' : ''}
            <input type="password" name="password" autocomplete="new-password" required={!row} />
            <Err m={err.password} />
          </label>
        </div>
        <p>
          <button class="btn btn-primary" type="submit">Simpan</button> <a class="btn btn-light" href="/pengguna">Batal</a>
        </p>
      </form>
    </div>
  );
}

const renderForm = (c: Ctx, row: PenggunaRow | null, old: Old, err: Record<string, string>, status: 200 | 422 = 200) =>
  page(c, { title: 'Pengguna', subtitle: row ? 'Ubah' : 'Tambah', breadcrumb: ['Pengguna', row ? 'Ubah' : 'Tambah'] }, <Form row={row} old={old} err={err} csrf={c.get('csrf')} />, status);

penggunaRoutes.get('/pengguna', async (c) => {
  requireAksi(c, 'pengaturan');
  const q = new URL(c.req.url).searchParams;
  const pg = await listPengguna(c.env.DB, (q.get('q') ?? '').trim(), q.get('page'), perPageOf(q));
  const csrf = c.get('csrf');
  const body = (
    <div class="card">
      <TableTools addUrl="/pengguna/create" query={q} />
      <table class="tbl">
        <thead>
          <tr>
            <th>No.</th>
            <th>Nama</th>
            <th>Username</th>
            <th>Peran</th>
            <th class="aksi">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {pg.rows.map((r, i) => (
            <tr>
              <td>{pg.from + i}.</td>
              <td>{r.nama}</td>
              <td>{r.username}</td>
              <td>{ROLES[r.role] ?? r.role}</td>
              <td class="aksi">
                <EditLink href={`/pengguna/${r.id}/edit`} />
                <DeleteForm action={`/pengguna/${r.id}/delete`} csrf={csrf} confirm="Hapus pengguna ini?" />
              </td>
            </tr>
          ))}
          {pg.rows.length === 0 ? (
            <tr>
              <td colspan={5} class="empty">
                Tidak ada data.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <Pagination pg={pg} path="/pengguna" query={q} />
    </div>
  );
  return page(c, { title: 'Pengguna', subtitle: 'Daftar Pengguna', breadcrumb: ['Daftar Pengguna'] }, body);
});

penggunaRoutes.get('/pengguna/create', (c) => {
  requireAksi(c, 'pengaturan');
  return renderForm(c, null, {}, {});
});

penggunaRoutes.get('/pengguna/:id/edit', async (c) => {
  requireAksi(c, 'pengaturan');
  const row = await findPengguna(c.env.DB, idOf(c));
  if (!row) throw new HttpError(404, 'Data tidak ditemukan.');
  return renderForm(c, row, row, {});
});

async function persist(c: Ctx, id: number | null) {
  requireAksi(c, 'pengaturan');
  const row = id === null ? null : await findPengguna(c.env.DB, id);
  if (id !== null && !row) throw new HttpError(404, 'Data tidak ditemukan.');
  const f = await c.req.parseBody();
  const input = { nama: str(f.nama), username: str(f.username), role: str(f.role), password: str(f.password) };
  const err = await savePengguna(c.env.DB, id, input);
  if (Object.keys(err).length > 0) return renderForm(c, row, input, err, 422);
  setFlash(c, 'Pengguna berhasil disimpan.');
  return c.redirect('/pengguna');
}

penggunaRoutes.post('/pengguna', (c) => persist(c, null));
penggunaRoutes.post('/pengguna/:id', (c) => persist(c, idOf(c)));

penggunaRoutes.post('/pengguna/:id/delete', async (c) => {
  requireAksi(c, 'pengaturan');
  const msg = await deletePengguna(c.env.DB, idOf(c), c.get('user')!.id);
  if (msg) setFlash(c, msg, 'danger');
  else setFlash(c, 'Pengguna berhasil dihapus.');
  return c.redirect('/pengguna');
});
