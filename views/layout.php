<?php
$user = Auth::user();
$flash = flash();
$title ??= 'Dashboard'; $subtitle ??= ''; $breadcrumb ??= [];
?><!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= e($title . ($subtitle ? ' - ' . $subtitle : '')) ?> | Surat Menyurat Bisnis</title>
<link rel="stylesheet" href="/assets/app.css"><script>document.documentElement.dataset.theme=localStorage.getItem('theme')||'light'</script></head>
<body>
<header class="topbar">
  <div class="brand"><span class="logo">SM</span></div>
  <div class="topbar-user"><span class="avatar"><?= e(strtoupper(substr($user['nama'] ?? '?', 0, 1))) ?></span>
    <span><?= e($user['nama'] ?? '') ?> <small class="muted">(<?= e(str_replace('_', ' ', $user['role'] ?? '')) ?>)</small></span>
    <form method="post" action="/logout"><input type="hidden" name="_csrf" value="<?= e(Auth::csrfToken()) ?>"><button class="link-btn" type="submit">Keluar</button></form></div>
</header>
<div class="shell">
  <?php require __DIR__ . '/partials/sidebar.php'; ?>
  <main class="main">
    <div class="page-title"><h1><strong><?= e($title) ?></strong><?= $subtitle ? ' - ' . e($subtitle) : '' ?></h1></div>
    <nav class="crumbs"><a href="/" aria-label="Beranda">&#8962;</a><?php foreach ($breadcrumb as $b): ?> <span>/</span> <span><?= e($b) ?></span><?php endforeach ?></nav>
    <div class="content">
      <?php if ($flash): ?><div class="alert alert-<?= e($flash['type']) ?>"><?= e($flash['msg']) ?></div><?php endif ?>
      <?= $content ?>
    </div>
  </main>
</div>
<button class="theme-btn" id="themeBtn" title="Ganti tema" aria-label="Ganti tema">&#9881;</button>
<script src="/assets/app.js"></script>
</body></html>
