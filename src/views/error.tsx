import type { FC } from 'hono/jsx';
import type { User } from '../env';
import { Layout } from './layout';

const TITLES: Record<number, string> = { 403: 'Akses Ditolak', 404: 'Tidak Ditemukan', 419: 'Sesi Tidak Valid', 500: 'Terjadi Kesalahan' };

type Props = { status: number; msg: string; user?: User | null; csrf?: string; path?: string; query?: URLSearchParams };

/** Halaman galat: di dalam layout bila sudah login, halaman polos + tautan /login bila belum. */
export const ErrorPage: FC<Props> = ({ status, msg, user, csrf, path, query }) => {
  const title = TITLES[status] ?? 'Galat';
  if (user) {
    return (
      <Layout title={title} subtitle={String(status)} breadcrumb={[String(status)]} user={user} csrf={csrf ?? ''} path={path ?? '/'} query={query ?? new URLSearchParams()}>
        <div class="card">
          <h2 style="margin-top:0">{status} — {title}</h2>
          <p>{msg}</p>
          <p>
            <a class="btn btn-primary" href="/">Ke Dashboard</a> <a class="btn btn-light" href="javascript:history.back()">Kembali</a>
          </p>
        </div>
      </Layout>
    );
  }
  return (
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>{title}</title>
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body class="login-body">
        <div class="login-card">
          <h2 style="margin-top:0">{status} — {title}</h2>
          <p>{msg}</p>
          <p><a class="btn btn-primary" href="/login">Ke halaman masuk</a></p>
        </div>
      </body>
    </html>
  );
};
