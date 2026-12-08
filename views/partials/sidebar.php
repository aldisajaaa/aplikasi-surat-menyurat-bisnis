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
$tulis = Auth::can('tulis');
$utama = [
  ['Surat Masuk', null, '&#9993;', array_filter([['Daftar Surat Masuk', '/surat-masuk'], $tulis ? ['Tambah Surat Masuk', '/surat-masuk/create'] : null])],
  ['Surat Keluar', null, '&#10148;', array_filter([['Daftar Surat Keluar', '/surat-keluar'], $tulis ? ['Tambah Surat Keluar', '/surat-keluar/create'] : null])],
  ['Buku Agenda', null, '&#9636;', [['Surat Masuk', '/buku-agenda?arah=masuk'], ['Surat Keluar', '/buku-agenda?arah=keluar'], ['Rekap', '/buku-agenda']]],
  ['Dokumen', '/dokumen', '&#128196;', null],
];
$subActive = function (string $h) use ($path): bool {
  $hp = parse_url($h, PHP_URL_PATH); parse_str((string)parse_url($h, PHP_URL_QUERY), $hq);
  if ($path !== $hp) return false;
  if ($hp === '/buku-agenda') { $cur = in_array($_GET['arah'] ?? '', ['masuk', 'keluar'], true) ? $_GET['arah'] : ''; return $cur === ($hq['arah'] ?? ''); }
  return true;
};
$render = function (array $items) use ($is, $path, $subActive) {
  foreach ($items as [$label, $href, $icon, $sub]) {
    if ($sub === null) {
      echo '<a class="nav-item' . ($is($href) ? ' active' : '') . '" href="' . e($href) . '"><span class="ico">' . $icon . '</span><span>' . e($label) . '</span></a>';
    } else {
      $open = false; foreach ($sub as [, $h]) if ($subActive($h)) $open = true;
      echo '<div class="nav-group' . ($open ? ' open' : '') . '"><button type="button" class="nav-item nav-toggle' . ($open ? ' active' : '') . '"><span class="ico">' . $icon . '</span><span>' . e($label) . '</span><span class="chev">&#8250;</span></button><div class="nav-sub">';
      foreach ($sub as [$sl, $sh]) echo '<a class="nav-sub-item' . ($subActive($sh) ? ' active' : '') . '" href="' . e($sh) . '">' . e($sl) . '</a>';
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
