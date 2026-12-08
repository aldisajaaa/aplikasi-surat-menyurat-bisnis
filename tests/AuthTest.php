<?php
function authDb(): PDO { $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p); return $p; }
function loginAs(string $role): void {
    Auth::reset(); Db::$default = sys_get_temp_dir() . '/auth_' . bin2hex(random_bytes(4)) . '.sqlite';
    $p = Db::pdo(); Db::migrate($p); Db::seed($p); $p->prepare('UPDATE users SET role = ? WHERE id = 1')->execute([$role]);
    $_SESSION = ['uid' => 1];
}

test('attempt: sandi benar login, salah/tak dikenal gagal', function () {
    $_SESSION = []; $p = authDb();
    assertEq(Auth::attempt('admin', 'salah', $p), false);
    assertEq(Auth::attempt('nobody', 'admin123', $p), false);
    assertEq(Auth::user(), null);
    assertEq(Auth::attempt('admin', 'admin123', $p), true);
    assertEq(Auth::user()['role'], 'super_admin');
    assertTrue(!isset(Auth::user()['password_hash']), 'hash tidak boleh di session');
    Auth::logout(); assertEq(Auth::user(), null);
});
test('matriks can() per peran', function () {
    $m = [
        'super_admin' => ['lihat' => true, 'tulis' => true, 'hapus' => true, 'pengaturan' => true],
        'staf' => ['lihat' => true, 'tulis' => true, 'hapus' => false, 'pengaturan' => false],
        'pembaca' => ['lihat' => true, 'tulis' => false, 'hapus' => false, 'pengaturan' => false],
    ];
    foreach ($m as $role => $acts) { loginAs($role); foreach ($acts as $a => $exp) assertEq(Auth::can($a), $exp, "$role/$a"); }
    $_SESSION = []; assertEq(Auth::can('lihat'), false);
});
test('require: belum login redirect /login, tak berhak 403', function () {
    $_SESSION = []; $to = null;
    try { Auth::require('lihat'); } catch (RedirectException $r) { $to = $r->to; }
    assertEq($to, '/login');
    loginAs('pembaca'); $code = null;
    try { Auth::require('tulis'); } catch (HttpException $h) { $code = $h->status; }
    assertEq($code, 403);
});
test('checkCsrf menolak token salah/kosong, menerima yang benar', function () {
    $_SESSION = []; $tok = Auth::csrfToken();
    $_POST = ['_csrf' => 'salah']; $code = null;
    try { Auth::checkCsrf(); } catch (HttpException $h) { $code = $h->status; }
    assertEq($code, 419);
    $_POST = []; $code = null;
    try { Auth::checkCsrf(); } catch (HttpException $h) { $code = $h->status; }
    assertEq($code, 419);
    $_POST = ['_csrf' => $tok]; Auth::checkCsrf(); assertTrue(true);
    $_POST = [];
});

test('auth: peran diturunkan saat sesi berjalan langsung berlaku', function () {
    $_SESSION = []; $p = authDb(); Auth::attempt('admin', 'admin123', $p);
    assertEq(Auth::can('hapus'), true);
    $p->exec("UPDATE users SET role='pembaca' WHERE id=1"); Auth::forget();
    assertEq(Auth::can('hapus'), false); assertEq(Auth::can('tulis'), false); assertEq(Auth::user()['role'], 'pembaca');
});
test('auth: pengguna dihapus saat sesi berjalan → otomatis keluar', function () {
    $_SESSION = []; $p = authDb(); Auth::attempt('admin', 'admin123', $p);
    $p->exec('DELETE FROM users WHERE id=1'); Auth::forget();
    assertEq(Auth::user(), null); assertEq(Auth::can('lihat'), false);
    $to = null; try { Auth::require('lihat'); } catch (RedirectException $r) { $to = $r->to; } assertEq($to, '/login');
});
