<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Masuk - Surat Menyurat Bisnis</title><link rel="stylesheet" href="/assets/app.css"></head>
<body class="login-body">
<form class="login-card" method="post" action="/login">
  <h1>Surat Menyurat</h1><p class="muted">Masuk untuk melanjutkan</p>
  <?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif ?>
  <input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>">
  <label>Username<input name="username" value="<?= e($username) ?>" required autofocus></label>
  <label>Sandi<input type="password" name="password" required></label>
  <button class="btn btn-primary" type="submit">Masuk</button>
</form></body></html>
