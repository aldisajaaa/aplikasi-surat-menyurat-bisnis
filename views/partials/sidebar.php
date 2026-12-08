<?php
$path = rtrim((string)parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH), '/') ?: '/';
$is = fn(string $p) => $path === $p || ($p !== '/' && str_starts_with($path, $p . '/'));
$menu = [
  ['Dashboard', '/', '&#8962;', null],
];
$pengaturan = [
  ['Pengguna', '/pengguna', '&#9786;', null],
  ['Referensi', null, '&#9873;', [['Divisi', '/referensi/divisi'], ['Jenis Surat', '/referensi/jenis'], ['Klasifikasi Surat', '/referensi/klasifikasi']]],
];
$utama = [
  ['Surat Masuk', null, '&#9993;', [['Daftar Surat Masuk', '/surat-masuk'], ['Tambah Surat Masuk', '/surat-masuk/create']]],
  ['Surat Keluar', null, '&#10148;', [['Daftar Surat Keluar', '/surat-keluar'], ['Tambah Surat Keluar', '/surat-keluar/create']]],
  ['Buku Agenda', null, '&#9636;', [['Rekap', '/buku-agenda']]],
  ['Dokumen', '/dokumen', '&#128196;', null],
];
$render = function (array $items) use ($is, $path) {
  foreach ($items as [$label, $href, $icon, $sub]) {
    if ($sub === null) {
      echo '<a class="nav-item' . ($is($href) ? ' active' : '') . '" href="' . e($href) . '"><span class="ico">' . $icon . '</span><span>' . e($label) . '</span></a>';
    } else {
      $open = false; foreach ($sub as [, $h]) if ($is($h)) $open = true;
      echo '<div class="nav-group' . ($open ? ' open' : '') . '"><button type="button" class="nav-item nav-toggle' . ($open ? ' active' : '') . '"><span class="ico">' . $icon . '</span><span>' . e($label) . '</span><span class="chev">&#8250;</span></button><div class="nav-sub">';
      foreach ($sub as [$sl, $sh]) echo '<a class="nav-sub-item' . ($path === $sh ? ' active' : '') . '" href="' . e($sh) . '">' . e($sl) . '</a>';
      echo '</div></div>';
    }
  }
};
?>
<aside class="sidebar" id="sidebar">
  <div class="sidebar-head"><strong>Menu</strong><button type="button" class="collapse-btn" id="collapseBtn" aria-label="Ciutkan menu">&#8644;</button></div>
  <?php $render($menu); ?>
  <?php if (Auth::can('pengaturan')): ?><div class="nav-heading">PENGATURAN</div><?php $render($pengaturan); ?><?php endif ?>
  <div class="nav-heading">MENU UTAMA</div>
  <?php $render($utama); ?>
</aside>
