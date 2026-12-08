import type { FC } from 'hono/jsx';
import type { Role } from '../env';
import { can } from '../lib/auth';
import type { Page } from '../lib/paginate';

/** Path + query saat ini dengan override (untuk link paginasi dll). */
export function withQuery(path: string, query: URLSearchParams, override: Record<string, string> = {}): string {
  const p = new URLSearchParams(query);
  for (const [k, v] of Object.entries(override)) p.set(k, v);
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

type SubItem = { label: string; href: string };
type Item = { label: string; icon: string; href?: string; sub?: SubItem[] };

function subActive(path: string, query: URLSearchParams, href: string): boolean {
  const [hp, hq = ''] = href.split('?');
  if (path !== hp) return false;
  if (hp === '/buku-agenda') {
    const arah = query.get('arah');
    const cur = arah === 'masuk' || arah === 'keluar' ? arah : '';
    return cur === (new URLSearchParams(hq).get('arah') ?? '');
  }
  return true;
}

function topActive(path: string, href: string): boolean {
  return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}

export const Sidebar: FC<{ role: Role; path: string; query: URLSearchParams }> = ({ role, path, query }) => {
  const tulis = can(role, 'tulis');
  const dashboard: Item[] = [{ label: 'Dashboard', icon: '⌂', href: '/' }];
  const pengaturan: Item[] = [
    { label: 'Pengguna', icon: '☺', href: '/pengguna' },
    {
      label: 'Referensi', icon: '⚑',
      sub: [
        { label: 'Divisi', href: '/referensi/divisi' },
        { label: 'Jenis Surat', href: '/referensi/jenis' },
        { label: 'Klasifikasi Surat', href: '/referensi/klasifikasi' },
      ],
    },
  ];
  const utama: Item[] = [
    {
      label: 'Surat Masuk', icon: '✉',
      sub: [{ label: 'Daftar Surat Masuk', href: '/surat-masuk' }, ...(tulis ? [{ label: 'Tambah Surat Masuk', href: '/surat-masuk/create' }] : [])],
    },
    {
      label: 'Surat Keluar', icon: '➤',
      sub: [{ label: 'Daftar Surat Keluar', href: '/surat-keluar' }, ...(tulis ? [{ label: 'Tambah Surat Keluar', href: '/surat-keluar/create' }] : [])],
    },
    {
      label: 'Buku Agenda', icon: '▤',
      sub: [
        { label: 'Surat Masuk', href: '/buku-agenda?arah=masuk' },
        { label: 'Surat Keluar', href: '/buku-agenda?arah=keluar' },
        { label: 'Rekap', href: '/buku-agenda' },
      ],
    },
    { label: 'Dokumen', icon: '📄', href: '/dokumen' },
  ];

  const render = (items: Item[]) =>
    items.map((it) => {
      if (!it.sub) {
        return (
          <a class={`nav-item${topActive(path, it.href!) ? ' active' : ''}`} href={it.href}>
            <span class="ico">{it.icon}</span>
            <span>{it.label}</span>
          </a>
        );
      }
      const open = it.sub.some((s) => subActive(path, query, s.href));
      return (
        <div class={`nav-group${open ? ' open' : ''}`}>
          <button type="button" class={`nav-item nav-toggle${open ? ' active' : ''}`}>
            <span class="ico">{it.icon}</span>
            <span>{it.label}</span>
            <span class="chev">›</span>
          </button>
          <div class="nav-sub">
            {it.sub.map((s) => (
              <a class={`nav-sub-item${subActive(path, query, s.href) ? ' active' : ''}`} href={s.href}>
                {s.label}
              </a>
            ))}
          </div>
        </div>
      );
    });

  return (
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-head">
        <strong>Menu</strong>
        <button type="button" class="collapse-btn" id="collapseBtn" aria-label="Ciutkan menu">⇄</button>
      </div>
      {render(dashboard)}
      {can(role, 'pengaturan') ? (
        <>
          <div class="nav-heading">PENGATURAN</div>
          {render(pengaturan)}
        </>
      ) : null}
      <div class="nav-heading">MENU UTAMA</div>
      {render(utama)}
    </aside>
  );
};

/** Tombol Tambah (opsional) + filter teks + pilihan jumlah baris. Parameter query lain dipertahankan. */
export const TableTools: FC<{ addUrl?: string; query: URLSearchParams }> = ({ addUrl, query }) => {
  const keep = [...query.entries()].filter(([k]) => !['q', 'per', 'page'].includes(k));
  const per = Number(query.get('per'));
  return (
    <>
      {addUrl ? (
        <a class="btn-add" href={addUrl}>
          <span class="plus">+</span>
          <span class="lbl">Tambah</span>
        </a>
      ) : null}
      <form class="tools" method="get">
        <label class="filter">
          Filter: <input type="text" name="q" value={query.get('q') ?? ''} placeholder="Type to filter..." />
        </label>
        {keep.map(([k, v]) => (
          <input type="hidden" name={k} value={v} />
        ))}
        <label class="show">
          Show:{' '}
          <select name="per" onchange="this.form.submit()">
            {[10, 25, 50].map((n) => (
              <option value={String(n)} selected={per === n || (n === 10 && ![25, 50].includes(per))}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </form>
    </>
  );
};

export const Pagination: FC<{ pg: Page<unknown>; path: string; query: URLSearchParams }> = ({ pg, path, query }) => {
  const link = (p: number) => withQuery(path, query, { page: String(p) });
  const nums: (number | null)[] = [];
  for (let i = 1; i <= pg.pages; i++) {
    if (i === 1 || i === pg.pages || Math.abs(i - pg.page) <= 2) nums.push(i);
    else if (nums[nums.length - 1] !== null) nums.push(null);
  }
  return (
    <div class="pager">
      <span>
        Showing {pg.from} to {pg.to} of {pg.total} entries
      </span>
      <nav>
        {pg.page > 1 ? <a href={link(pg.page - 1)}>Previous</a> : <span class="dis">Previous</span>}
        {nums.map((n) => (n === null ? <span class="dis">…</span> : <a class={n === pg.page ? 'cur' : ''} href={link(n)}>{n}</a>))}
        {pg.page < pg.pages ? <a href={link(pg.page + 1)}>Next</a> : <span class="dis">Next</span>}
      </nav>
    </div>
  );
};

export const DeleteForm: FC<{ action: string; csrf: string; confirm: string }> = ({ action, csrf, confirm }) => (
  <form method="post" action={action} data-confirm={confirm}>
    <input type="hidden" name="_csrf" value={csrf} />
    <button class="ico-btn ico-del" title="Hapus">🗑</button>
  </form>
);

export const EditLink: FC<{ href: string }> = ({ href }) => (
  <>
    <a class="ico-btn ico-edit" href={href} title="Ubah">✎</a>{' '}
  </>
);
