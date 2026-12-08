<?php if ($standalone): ?><!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= e($title) ?></title><link rel="stylesheet" href="/assets/app.css"></head><body class="login-body"><?php endif ?>
<div class="<?= $standalone ? 'login-card' : 'card' ?>">
  <h2 style="margin-top:0"><?= (int)$status ?> &mdash; <?= e($title) ?></h2>
  <p><?= e($msg) ?></p>
  <p><?php if ($standalone): ?><a class="btn btn-primary" href="/login">Ke halaman masuk</a><?php else: ?><a class="btn btn-primary" href="/">Ke Dashboard</a> <a class="btn btn-light" href="javascript:history.back()">Kembali</a><?php endif ?></p>
</div>
<?php if ($standalone): ?></body></html><?php endif ?>
