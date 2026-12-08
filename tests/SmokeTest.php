<?php
function smokeGet(string $uri): string {
    Router::reset(); require APP_ROOT . '/config/routes.php';
    ob_start(); try { $ok = Router::dispatch('GET', $uri); $out = ob_get_clean(); } catch (Throwable $e) { ob_end_clean(); throw $e; }
    assertTrue($ok, "route $uri"); return $out;
}
function smokeSetup(): void {
    $f = sys_get_temp_dir() . '/smoke_' . bin2hex(random_bytes(4)) . '.sqlite'; Db::$default = $f;
    $p = Db::pdo(); Db::migrate($p); Db::seed($p); upDir();
}
test('dashboard: statistik bulan ini, total, dan 5 terbaru', function () {
    $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p);
    $m = date('Y-m-') . '05'; $old = '2020-01-01';
    $ins = $p->prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES(?,?,?,?,?,1,1,1,1,'x')");
    foreach ([['masuk', '1', $m], ['masuk', '2', $old], ['keluar', '3', $m], ['masuk', '4', $m], ['masuk', '5', $m], ['masuk', '6', $m], ['masuk', '7', $m]] as $r) $ins->execute([$r[0], $r[1], $r[2], 'p', 'x']);
    $s = DashboardController::stats($p);
    assertEq($s['masuk_bulan'], 5); assertEq($s['keluar_bulan'], 1); assertEq($s['total_masuk'], 6); assertEq($s['total_keluar'], 1); assertEq($s['total_dokumen'], 0);
    assertEq(count($s['terbaru']), 5);
});
test('smoke: semua halaman utama render dengan layout untuk super_admin', function () {
    smokeSetup(); loginAs('super_admin');
    foreach (['/', '/pengguna', '/pengguna/create', '/pengguna/1/edit', '/referensi/divisi', '/referensi/jenis', '/referensi/klasifikasi', '/referensi/klasifikasi/create', '/referensi/divisi/1/edit',
        '/surat-masuk', '/surat-masuk/create', '/surat-keluar', '/surat-keluar/create', '/buku-agenda', '/buku-agenda?dari=2026-03-01&sampai=2026-01-01', '/dokumen', '/dokumen/create'] as $u) {
        $h = smokeGet($u); assertTrue(strpos($h, 'class="sidebar"') !== false, "layout di $u"); assertTrue(strpos($h, 'Fatal') === false && strpos($h, 'Warning') === false, "tanpa error di $u");
    }
});
test('smoke: staf/pembaca dilarang dari Pengaturan; pembaca dari form tambah', function () {
    smokeSetup();
    foreach (['staf', 'pembaca'] as $role) { loginAs($role);
        foreach (['/pengguna', '/referensi/divisi'] as $u) { $c = null; try { smokeGet($u); } catch (HttpException $h) { $c = $h->status; } assertEq($c, 403, "$role $u"); } }
    loginAs('pembaca'); $c = null; try { smokeGet('/surat-masuk/create'); } catch (HttpException $h) { $c = $h->status; } assertEq($c, 403);
    loginAs('staf'); assertTrue(strlen(smokeGet('/surat-masuk/create')) > 100);
});
test('smoke: sidebar menyembunyikan Pengaturan dari non-super_admin', function () {
    smokeSetup(); loginAs('pembaca'); $h = smokeGet('/');
    assertTrue(strpos($h, 'PENGATURAN') === false); assertTrue(strpos($h, 'MENU UTAMA') !== false); assertTrue(strpos($h, 'Dokumen') !== false);
});
test('smoke: ID tidak ada → 404, bukan crash', function () {
    smokeSetup(); loginAs('super_admin');
    foreach (['/surat-masuk/999', '/surat-masuk/999/edit', '/dokumen/999/edit', '/pengguna/999/edit', '/referensi/divisi/999/edit', '/referensi/ngawur'] as $u) {
        $c = null; try { smokeGet($u); } catch (HttpException $h) { $c = $h->status; } assertEq($c, 404, $u); }
});
test('smoke: belum login → redirect ke /login', function () {
    smokeSetup(); $_SESSION = []; $to = null;
    try { Auth::require('lihat'); } catch (RedirectException $r) { $to = $r->to; } assertEq($to, '/login');
});

test('sidebar: tanpa peringatan PHP dan sub-menu aktif tersorot', function () {
    smokeSetup(); loginAs('super_admin'); $_SERVER['REQUEST_URI'] = '/referensi/divisi';
    set_error_handler(function ($no, $str) { throw new Exception("PHP warning: $str"); });
    try { ob_start(); require APP_ROOT . '/views/partials/sidebar.php'; $h = ob_get_clean(); } finally { restore_error_handler(); unset($_SERVER['REQUEST_URI']); }
    assertTrue(strpos($h, 'nav-sub-item active" href="/referensi/divisi"') !== false, 'sub-item aktif');
    assertTrue(strpos($h, 'nav-group open') !== false, 'grup terbuka');
});
