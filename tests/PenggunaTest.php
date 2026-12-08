<?php
function pgnDb(): PDO { $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p); return $p; }
function pgnIn(array $o = []): array { return array_merge(['nama' => 'Budi', 'username' => 'budi', 'role' => 'staf', 'password' => 'rahasia123'], $o); }

test('pengguna: sandi tersimpan sebagai hash', function () {
    $p = pgnDb(); assertEq(Pengguna::save($p, null, pgnIn()), []);
    $h = $p->query("SELECT password_hash FROM users WHERE username='budi'")->fetchColumn();
    assertTrue($h !== 'rahasia123' && password_verify('rahasia123', $h));
});
test('pengguna: username ganda ditolak', function () {
    $p = pgnDb(); Pengguna::save($p, null, pgnIn());
    assertTrue(isset(Pengguna::save($p, null, pgnIn(['nama' => 'Lain']))['username']));
    assertTrue(isset(Pengguna::save($p, null, pgnIn(['username' => 'ADMIN']))['username']), 'tidak peka huruf besar');
});
test('pengguna: sandi < 8 ditolak saat buat; kosong saat ubah = tidak berubah', function () {
    $p = pgnDb();
    assertTrue(isset(Pengguna::save($p, null, pgnIn(['password' => '1234567']))['password']));
    assertTrue(isset(Pengguna::save($p, null, pgnIn(['password' => '']))['password']));
    Pengguna::save($p, null, pgnIn()); $id = (int)$p->query("SELECT id FROM users WHERE username='budi'")->fetchColumn();
    assertEq(Pengguna::save($p, $id, pgnIn(['password' => '', 'nama' => 'Budi S'])), []);
    assertTrue(password_verify('rahasia123', $p->query("SELECT password_hash FROM users WHERE id=$id")->fetchColumn()));
    assertTrue(isset(Pengguna::save($p, $id, pgnIn(['password' => 'pendek']))['password']));
});
test('pengguna: peran tidak valid dan username aneh ditolak', function () {
    $p = pgnDb();
    assertTrue(isset(Pengguna::save($p, null, pgnIn(['role' => 'root']))['role']));
    assertTrue(isset(Pengguna::save($p, null, pgnIn(['username' => 'a b<script>']))['username']));
});
test('pengguna: hapus diri sendiri ditolak', function () {
    $p = pgnDb(); Pengguna::save($p, null, pgnIn(['username' => 'adm2', 'role' => 'super_admin']));
    assertTrue(Pengguna::delete($p, 1, 1) !== null);
    assertEq((int)$p->query('SELECT COUNT(*) FROM users')->fetchColumn(), 2);
});
test('pengguna: super_admin terakhir tak bisa dihapus/diturunkan', function () {
    $p = pgnDb(); Pengguna::save($p, null, pgnIn()); $sid = (int)$p->query("SELECT id FROM users WHERE username='budi'")->fetchColumn();
    assertTrue(Pengguna::delete($p, 1, $sid) !== null, 'admin terakhir');
    assertTrue(isset(Pengguna::save($p, 1, pgnIn(['username' => 'admin', 'role' => 'staf']))['role']), 'turun peran admin terakhir');
    assertEq(Pengguna::delete($p, $sid, 1), null);
});
test('pengguna: yang punya surat tidak bisa dihapus', function () {
    $p = pgnDb(); Pengguna::save($p, null, pgnIn()); $id = (int)$p->query("SELECT id FROM users WHERE username='budi'")->fetchColumn();
    $p->exec("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES('masuk','1','2026-01-01','a','b',1,1,1,$id,'x')");
    assertTrue(Pengguna::delete($p, $id, 1) !== null);
});
