import type { FC } from 'hono/jsx';

type Props = { csrf: string; error?: string | null; notice?: string | null; username?: string };

export const LoginPage: FC<Props> = ({ csrf, error, notice, username }) => (
  <html lang="id">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>Masuk - ASAMURAT</title>
      <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png" />
      <link rel="icon" type="image/png" sizes="16x16" href="/assets/favicon-16.png" />
      <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />
      <link rel="stylesheet" href="/assets/app.css" />
    </head>
    <body class="login-body">
      <div class="dots"></div>
      <div class="login-wrap">
      <img class="login-logo" src="/assets/logo.png" alt="KTMBS" />
      <form class="login-card" method="post" action="/login">
        <h1>ASAMURAT</h1><p class="tagline">Aplikasi Sederhana Manajemen Surat</p>
        <p class="muted">Masuk untuk melanjutkan</p>
        {notice ? <div class="alert alert-danger">{notice}</div> : null}
        {error ? <div class="alert alert-danger">{error}</div> : null}
        <input type="hidden" name="_csrf" value={csrf} />
        <label>
          Username
          <input name="username" value={username ?? ''} required autofocus autocomplete="username" />
        </label>
        <label>
          Sandi
          <input type="password" name="password" required autocomplete="current-password" />
        </label>
        <button class="btn btn-primary" type="submit">Masuk</button>
      </form>
      </div>
    </body>
  </html>
);
