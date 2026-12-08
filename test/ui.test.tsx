import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, test } from 'vitest';
import type { Role, User } from '../src/env';
import { paginate, perPageOf } from '../src/lib/paginate';
import { contentDisposition, likeEscape, validDate } from '../src/lib/validate';
import { ErrorPage } from '../src/views/error';
import { Layout } from '../src/views/layout';
import { Pagination, Sidebar, TableTools } from '../src/views/parts';

// Render JSX Hono menjadi string.
const html = async (node: unknown): Promise<string> => String(await (node as { toString(): string | Promise<string> }).toString());
const user = (role: Role): User => ({ id: 1, nama: 'Tes', username: 'tes', role });
const q = (s = '') => new URLSearchParams(s);

describe('paginate', () => {
  beforeAll(async () => {
    await env.DB.prepare('DROP TABLE IF EXISTS t_pg').run();
    await env.DB.prepare('CREATE TABLE t_pg(id INTEGER PRIMARY KEY, nama TEXT)').run();
    await env.DB.batch(Array.from({ length: 25 }, (_, i) => env.DB.prepare('INSERT INTO t_pg(nama) VALUES(?)').bind(`n${i + 1}`)));
  });
  const pg = (page: unknown, per = 10) =>
    paginate<{ nama: string }>(env.DB, 'SELECT COUNT(*) FROM t_pg', 'SELECT * FROM t_pg ORDER BY id', [], page, per);

  test('25 baris, 10 per halaman → 3 halaman', async () => {
    const r = await pg(1);
    expect(r.pages).toBe(3);
    expect(r.total).toBe(25);
    expect(r.rows).toHaveLength(10);
  });
  test('halaman 2: from 11 to 20', async () => {
    const r = await pg(2);
    expect([r.from, r.to, r.rows[0].nama]).toEqual([11, 20, 'n11']);
  });
  test('halaman di luar rentang dipotong ke terakhir', async () => {
    const r = await pg(99);
    expect([r.page, r.from, r.to]).toEqual([3, 21, 25]);
  });
  test("page non-angka/negatif/nol → 1", async () => {
    for (const p of ['abc', '-4', '0', undefined, null, ['1', '2']]) expect((await pg(p)).page).toBe(1);
  });
  test('total 0 → from 0 to 0, pages 1', async () => {
    const r = await paginate(env.DB, 'SELECT COUNT(*) FROM t_pg WHERE nama = ?', 'SELECT * FROM t_pg WHERE nama = ?', ['tidak-ada'], 1, 10);
    expect([r.total, r.from, r.to, r.pages, r.rows]).toEqual([0, 0, 0, 1, []]);
  });
  test('parameter terikat dipakai (LIKE)', async () => {
    const r = await paginate(env.DB, 'SELECT COUNT(*) FROM t_pg WHERE nama LIKE ?', 'SELECT * FROM t_pg WHERE nama LIKE ? ORDER BY id', ['n2%'], 1, 10);
    expect(r.total).toBe(7); // n2, n20..n25
  });
  test('perPageOf: hanya 10/25/50, selain itu 10', () => {
    expect(perPageOf(q('per=25'))).toBe(25);
    expect(perPageOf(q('per=50'))).toBe(50);
    for (const s of ['per=7', 'per=abc', '', 'per=-1', 'per=1000']) expect(perPageOf(q(s))).toBe(10);
  });
});

describe('validate', () => {
  test('validDate ketat', () => {
    for (const s of ['2026-02-30', '15/01/2026', '', '2026-13-01', '2026-1-1', 'abc', '2026-02-29', '2026-00-10', ' 2026-01-01'])
      expect(validDate(s), s).toBe(false);
    for (const s of ['2026-02-28', '2028-02-29', '2026-12-31']) expect(validDate(s), s).toBe(true);
  });
  test('likeEscape meng-escape \\ % _', () => {
    expect(likeEscape('a%b_c\\d')).toBe('a\\%b\\_c\\\\d');
  });
  test('contentDisposition: fallback ASCII + filename* UTF-8', () => {
    expect(contentDisposition('Laporan é.pdf')).toContain('filename="Laporan _.pdf"');
    expect(contentDisposition('Laporan Tahunan é 2026.pdf')).toContain("filename*=UTF-8''Laporan%20Tahunan%20%C3%A9%202026.pdf");
    expect(contentDisposition("a'(b)*.pdf")).toContain("filename*=UTF-8''a%27%28b%29%2A.pdf");
  });
  test('contentDisposition: tanpa CR/LF/NUL, kutip dan slash diganti', () => {
    const h = contentDisposition('a"b\r\nX-Evil: 1\0/..\\x.pdf');
    expect(h).not.toMatch(/[\r\n\0]/);
    expect(h).toMatch(/^attachment; filename="[^"\\\/\r\n]*"; filename\*=UTF-8''[A-Za-z0-9%._~-]*$/);
  });
});

describe('Sidebar', () => {
  test('super_admin melihat PENGATURAN; pembaca tidak', async () => {
    expect(await html(<Sidebar role="super_admin" path="/" query={q()} />)).toContain('PENGATURAN');
    const p = await html(<Sidebar role="pembaca" path="/" query={q()} />);
    expect(p).not.toContain('PENGATURAN');
    expect(p).toContain('MENU UTAMA');
    expect(p).toContain('Dokumen');
  });
  test('Tambah hanya untuk yang boleh menulis', async () => {
    expect(await html(<Sidebar role="pembaca" path="/" query={q()} />)).not.toContain('Tambah Surat');
    expect(await html(<Sidebar role="staf" path="/" query={q()} />)).toContain('Tambah Surat Masuk');
    expect(await html(<Sidebar role="staf" path="/" query={q()} />)).not.toContain('PENGATURAN');
  });
  test('Buku Agenda punya 3 submenu', async () => {
    const h = await html(<Sidebar role="pembaca" path="/" query={q()} />);
    for (const x of ['href="/buku-agenda?arah=masuk"', 'href="/buku-agenda?arah=keluar"', 'href="/buku-agenda"']) expect(h).toContain(x);
  });
  test('sub-item aktif dan grup terbuka sesuai path', async () => {
    const h = await html(<Sidebar role="super_admin" path="/referensi/divisi" query={q()} />);
    expect(h).toContain('nav-sub-item active" href="/referensi/divisi"');
    expect(h).toContain('nav-group open');
    expect(h).not.toContain('nav-sub-item active" href="/referensi/jenis"');
  });
  test('submenu agenda aktif sesuai query arah', async () => {
    const k = await html(<Sidebar role="staf" path="/buku-agenda" query={q('arah=keluar')} />);
    expect(k).toContain('nav-sub-item active" href="/buku-agenda?arah=keluar"');
    expect(k).not.toContain('nav-sub-item active" href="/buku-agenda"');
    const r = await html(<Sidebar role="staf" path="/buku-agenda" query={q('arah=ngawur')} />);
    expect(r).toContain('nav-sub-item active" href="/buku-agenda"');
  });
  test('Dashboard aktif hanya di "/"', async () => {
    expect(await html(<Sidebar role="staf" path="/" query={q()} />)).toContain('nav-item active" href="/"');
    expect(await html(<Sidebar role="staf" path="/dokumen" query={q()} />)).not.toContain('nav-item active" href="/"');
    expect(await html(<Sidebar role="staf" path="/dokumen/3/edit" query={q()} />)).toContain('nav-item active" href="/dokumen"');
  });
});

describe('Layout, TableTools, Pagination, ErrorPage', () => {
  test('Layout: sidebar, judul "Modul - Subjudul", breadcrumb, flash ter-escape, csrf logout', async () => {
    const h = await html(
      <Layout title="Divisi" subtitle="Daftar Divisi" breadcrumb={['Daftar Divisi']} user={user('super_admin')} csrf="tok123" path="/referensi/divisi" query={q()}
        flash={{ msg: '<b>x</b>', type: 'danger' }}>
        <p>isi</p>
      </Layout>,
    );
    expect(h).toContain('class="sidebar"');
    expect(h).toContain('<strong>Divisi</strong> - Daftar Divisi');
    expect(h).toContain('Daftar Divisi');
    expect(h).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(h).not.toContain('<b>x</b>');
    expect(h).toContain('name="_csrf" value="tok123"');
    expect(h).toContain('<p>isi</p>');
    expect(h).toContain('/assets/app.css');
  });
  test('Layout: nama pengguna ter-escape', async () => {
    const h = await html(<Layout title="T" user={{ ...user('staf'), nama: '<img src=x onerror=alert(1)>' }} csrf="c" path="/" query={q()}>x</Layout>);
    expect(h).not.toContain('<img src=x');
    expect(h).toContain('&lt;img');
  });
  test('TableTools: tombol Tambah opsional, filter menjaga query lain', async () => {
    const a = await html(<TableTools addUrl="/dokumen/create" query={q('q=abc&klasifikasi=2&page=3&per=25')} />);
    expect(a).toContain('href="/dokumen/create"');
    expect(a).toContain('name="klasifikasi" value="2"');
    expect(a).not.toContain('name="page"');
    expect(a).toContain('value="abc"');
    expect(await html(<TableTools query={q()} />)).not.toContain('btn-add');
  });
  test('Pagination: teks entries dan link Next/Previous', async () => {
    const mid = await html(<Pagination pg={{ rows: [], total: 25, page: 2, pages: 3, from: 11, to: 20 }} path="/dokumen" query={q('q=a')} />);
    expect(mid).toContain('Showing 11 to 20 of 25 entries');
    expect(mid).toContain('href="/dokumen?q=a&amp;page=1"');
    expect(mid).toContain('href="/dokumen?q=a&amp;page=3"');
    const one = await html(<Pagination pg={{ rows: [], total: 0, page: 1, pages: 1, from: 0, to: 0 }} path="/dokumen" query={q()} />);
    expect(one).toContain('Showing 0 to 0 of 0 entries');
    expect(one).toContain('class="dis"');
  });
  test('ErrorPage: pesan ter-escape; dengan user di dalam layout, tanpa user polos + /login', async () => {
    const a = await html(<ErrorPage status={403} msg="<script>x</script>" user={user('staf')} csrf="c" path="/x" query={q()} />);
    expect(a).not.toContain('<script>x');
    expect(a).toContain('&lt;script&gt;x');
    expect(a).toContain('class="sidebar"');
    const b = await html(<ErrorPage status={404} msg="hilang" />);
    expect(b).not.toContain('class="sidebar"');
    expect(b).toContain('/login');
    expect(b).toContain('hilang');
  });
});
