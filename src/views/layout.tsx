import type { FC, PropsWithChildren } from 'hono/jsx';
import type { User } from '../env';
import { Sidebar } from './parts';

export type LayoutProps = {
  title: string;
  subtitle?: string;
  breadcrumb?: string[];
  user: User;
  csrf: string;
  path: string;
  query: URLSearchParams;
  flash?: { msg: string; type: string } | null;
};

const THEME_SCRIPT = "document.documentElement.dataset.theme=localStorage.getItem('theme')||'light'";

export const Layout: FC<PropsWithChildren<LayoutProps>> = (p) => (
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>{p.title + (p.subtitle ? ` - ${p.subtitle}` : '')} | ASAMURAT</title>
      <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png" />
      <link rel="icon" type="image/png" sizes="16x16" href="/assets/favicon-16.png" />
      <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />
      <link rel="stylesheet" href="/assets/app.css" />
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
    </head>
    <body>
      <header class="topbar">
        <div class="brand"><a class="brand-logo" href="/" title="Dashboard"><img src="/assets/logo.png" alt="KTMBS" /></a><span class="brand-name" title="Aplikasi Sederhana Manajemen Surat">ASAMURAT</span></div>
        <div class="topbar-user">
          <span class="avatar">{(p.user.nama[0] ?? '?').toUpperCase()}</span>
          <span>
            {p.user.nama} <small class="muted">({p.user.role.replace('_', ' ')})</small>
          </span>
          <form method="post" action="/logout">
            <input type="hidden" name="_csrf" value={p.csrf} />
            <button class="link-btn" type="submit">Keluar</button>
          </form>
        </div>
      </header>
      <div class="shell">
        <Sidebar role={p.user.role} path={p.path} query={p.query} />
        <main class="main">
          <div class="page-title">
            <h1>
              <strong>{p.title}</strong>
              {p.subtitle ? ` - ${p.subtitle}` : ''}
            </h1>
          </div>
          <nav class="crumbs">
            <a href="/" aria-label="Beranda">⌂</a>
            {(p.breadcrumb ?? []).map((b) => (
              <>
                <span>/</span>
                <span>{b}</span>
              </>
            ))}
          </nav>
          <div class="content">
            {p.flash ? <div class={`alert alert-${p.flash.type}`}>{p.flash.msg}</div> : null}
            {p.children}
          </div>
        </main>
      </div>
      <button class="theme-btn" id="themeBtn" title="Ganti tema" aria-label="Ganti tema">⚙</button>
      <script src="/assets/app.js"></script>
    </body>
  </html>
);
