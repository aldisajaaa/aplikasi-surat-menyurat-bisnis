<?php
// Pengujian perbaikan temuan Minor dari review akhir.
function mfDb(): PDO { $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p); upDir(); return $p; }

test('surat: hapus lewat arah yang salah ditolak, surat tetap ada', function () {
    $p = mfDb(); Surat::save($p, 'masuk', null, srIn(), 1); $id = (int)$p->query('SELECT id FROM surat')->fetchColumn();
    assertTrue(Surat::delete($p, 'keluar', $id) !== null);
    assertEq((int)$p->query('SELECT COUNT(*) FROM surat')->fetchColumn(), 1);
    assertEq(Surat::delete($p, 'masuk', $id), null);
});
test('surat: centang hapus_lampiran menghapus file dan kolomnya', function () {
    $p = mfDb(); Surat::save($p, 'masuk', null, srIn(), 1, upFile(PDF_BODY, 'a.pdf'));
    $r = $p->query('SELECT * FROM surat')->fetch();
    assertEq(Surat::save($p, 'masuk', (int)$r['id'], srIn() + ['hapus_lampiran' => '1'], 1), []);
    $n = $p->query('SELECT lampiran, nama_lampiran FROM surat')->fetch();
    assertEq($n['lampiran'], null); assertEq($n['nama_lampiran'], null); assertTrue(!is_file(Upload::$dir . '/' . $r['lampiran']));
});
test('LIKE: % dan _ dari pengguna diperlakukan literal', function () {
    $p = mfDb(); Surat::save($p, 'masuk', null, srIn(['perihal' => 'Diskon 50% semua']), 1); Surat::save($p, 'masuk', null, srIn(['nomor' => '2', 'perihal' => 'Biasa saja']), 1);
    assertEq(Surat::list($p, 'masuk', '%', 1, 10)['total'], 1);
    assertEq(Surat::list($p, 'masuk', '_iasa', 1, 10)['total'], 0);
    assertEq(Referensi::list($p, 'divisi', '%', 1, 10)['total'], 0);
    assertEq(Pengguna::list($p, '%', 1, 10)['total'], 0);
    assertEq(Dokumen::list($p, '%', '', 1, 10)['total'], 0);
    assertEq(like_escape('a%b_c\\d'), 'a\\%b\\_c\\\\d');
});
test('surat: filter klasifikasi dan rentang tanggal pada daftar', function () {
    $p = mfDb();
    Surat::save($p, 'masuk', null, srIn(['nomor' => '1', 'tanggal' => '2026-01-10', 'klasifikasi_id' => '1']), 1);
    Surat::save($p, 'masuk', null, srIn(['nomor' => '2', 'tanggal' => '2026-02-10', 'klasifikasi_id' => '2']), 1);
    assertEq(Surat::list($p, 'masuk', '', 1, 10, ['klasifikasi' => '2'])['total'], 1);
    assertEq(Surat::list($p, 'masuk', '', 1, 10, ['dari' => '2026-02-01'])['total'], 1);
    assertEq(Surat::list($p, 'masuk', '', 1, 10, ['dari' => '2026-01-01', 'sampai' => '2026-01-31'])['total'], 1);
    assertEq(Surat::list($p, 'masuk', '', 1, 10, ['dari' => 'ngawur', 'sampai' => '2026-13-45'])['total'], 2, 'tanggal salah diabaikan');
});
test('surat/dokumen: gagal simpan ke DB tidak meninggalkan file yatim', function () {
    $p = mfDb(); $p->exec("CREATE TRIGGER tg BEFORE INSERT ON surat BEGIN SELECT RAISE(ABORT, 'boom'); END");
    $e = Surat::save($p, 'masuk', null, srIn(), 1, upFile(PDF_BODY, 'a.pdf'));
    assertTrue(isset($e['nomor']), 'galat dikembalikan'); assertEq(count(glob(Upload::$dir . '/*')), 0);
    $p->exec("CREATE TRIGGER td BEFORE INSERT ON dokumen BEGIN SELECT RAISE(ABORT, 'boom'); END");
    $e = Dokumen::save($p, null, dkIn(), 1, upFile(PDF_BODY, 'b.pdf'));
    assertTrue(isset($e['judul'])); assertEq(count(glob(Upload::$dir . '/*')), 0);
});
test('content_disposition: ASCII fallback + filename* UTF-8, tanpa injeksi header', function () {
    assertTrue(strpos(content_disposition('Laporan é.pdf'), 'filename="Laporan _.pdf"') !== false, 'satu karakter = satu garis bawah');
    $h = content_disposition("Laporan Tahunan é 2026.pdf");
    assertTrue(strpos($h, 'attachment; filename="') === 0); assertTrue(strpos($h, "filename*=UTF-8''Laporan%20Tahunan%20%C3%A9%202026.pdf") !== false, $h);
    $h = content_disposition("a\"b\r\nX-Evil: 1.pdf"); assertTrue(strpos($h, "\n") === false && strpos($h, "\r") === false);
});
test('error_page: 403/404/419/500 tampil di dalam layout bila login, polos bila tidak', function () {
    smokeSetup(); loginAs('super_admin'); $_SERVER['REQUEST_URI'] = '/x';
    foreach ([403, 404, 419, 500] as $c) { ob_start(); error_page($c, 'pesan uji'); $h = ob_get_clean();
        assertTrue(strpos($h, 'class="sidebar"') !== false, "layout $c"); assertTrue(strpos($h, 'pesan uji') !== false); }
    $_SESSION = []; Auth::reset(); ob_start(); error_page(403, 'pesan uji'); $h = ob_get_clean();
    assertTrue(strpos($h, 'class="sidebar"') === false); assertTrue(strpos($h, 'pesan uji') !== false); assertTrue(strpos($h, '/login') !== false);
    unset($_SERVER['REQUEST_URI']);
});
test('error_page: pesan di-escape', function () {
    $_SESSION = []; Auth::reset(); ob_start(); error_page(500, '<script>x</script>'); $h = ob_get_clean(); assertTrue(strpos($h, '<script>x') === false);
});
test('sidebar: Pembaca tidak melihat Tambah; Buku Agenda punya 3 submenu', function () {
    smokeSetup(); loginAs('pembaca'); $_SERVER['REQUEST_URI'] = '/';
    ob_start(); require APP_ROOT . '/views/partials/sidebar.php'; $h = ob_get_clean();
    assertTrue(strpos($h, 'Tambah Surat') === false, 'tanpa Tambah'); assertTrue(strpos($h, 'Daftar Surat Masuk') !== false);
    foreach (['href="/buku-agenda?arah=masuk"', 'href="/buku-agenda?arah=keluar"', 'href="/buku-agenda"'] as $x) assertTrue(strpos($h, $x) !== false, $x);
    loginAs('staf'); ob_start(); require APP_ROOT . '/views/partials/sidebar.php'; $h = ob_get_clean(); assertTrue(strpos($h, 'Tambah Surat Masuk') !== false);
    unset($_SERVER['REQUEST_URI']);
});
test('sidebar: submenu agenda aktif sesuai query arah', function () {
    smokeSetup(); loginAs('staf'); $_SERVER['REQUEST_URI'] = '/buku-agenda?arah=keluar'; $_GET = ['arah' => 'keluar'];
    ob_start(); require APP_ROOT . '/views/partials/sidebar.php'; $h = ob_get_clean();
    assertTrue(strpos($h, 'nav-sub-item active" href="/buku-agenda?arah=keluar"') !== false); assertTrue(strpos($h, 'nav-sub-item active" href="/buku-agenda"') === false);
    unset($_SERVER['REQUEST_URI']); $_GET = [];
});
test('login: dikunci setelah 5 gagal, berhasil mereset hitungan', function () {
    $_SESSION = []; $p = authDb(); Auth::reset();
    for ($i = 0; $i < 4; $i++) assertEq(Auth::attempt('admin', 'salah', $p), false);
    assertEq(Auth::isLocked('admin', $p), false);
    assertEq(Auth::attempt('admin', 'admin123', $p), true, 'sandi benar sebelum batas'); Auth::logout();
    for ($i = 0; $i < 5; $i++) Auth::attempt('admin', 'salah', $p);
    assertEq(Auth::isLocked('admin', $p), true); assertEq(Auth::isLocked('ADMIN', $p), true, 'tak peka huruf besar');
    assertEq(Auth::attempt('admin', 'admin123', $p), false, 'terkunci walau sandi benar');
    assertEq(Auth::isLocked('orang_lain', $p), false);
    $p->exec('UPDATE login_attempts SET at = at - 1000'); assertEq(Auth::isLocked('admin', $p), false, 'kunci berakhir setelah 15 menit');
    assertEq(Auth::attempt('admin', 'admin123', $p), true);
});
test('is_https: HTTPS=on atau X-Forwarded-Proto=https', function () {
    assertEq(is_https(['HTTPS' => 'on']), true); assertEq(is_https(['HTTP_X_FORWARDED_PROTO' => 'https']), true);
    assertEq(is_https(['HTTPS' => 'off']), false); assertEq(is_https([]), false);
});
test('Auth::usingDefaultPassword: true bila sandi masih admin123', function () {
    $_SESSION = []; $p = authDb(); Auth::attempt('admin', 'admin123', $p); assertEq(Auth::usingDefaultPassword(), true);
    $p->prepare('UPDATE users SET password_hash=? WHERE id=1')->execute([password_hash('baru-12345', PASSWORD_DEFAULT)]); Auth::forget();
    assertEq(Auth::usingDefaultPassword(), false);
});
