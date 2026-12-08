<?php
function refDb(): PDO { $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p); return $p; }

test('referensi: nama kosong ditolak', function () {
    $r = Referensi::save(refDb(), 'divisi', null, ['nama' => '  ']);
    assertTrue(isset($r['nama']), 'error nama');
});
test('referensi: nama ganda ditolak (create dan update)', function () {
    $p = refDb();
    assertTrue(isset(Referensi::save($p, 'divisi', null, ['nama' => 'Bisnis'])['nama']));
    assertEq(Referensi::save($p, 'divisi', null, ['nama' => 'Keuangan']), []);
    $id = (int)$p->query("SELECT id FROM divisi WHERE nama='Keuangan'")->fetchColumn();
    assertTrue(isset(Referensi::save($p, 'divisi', $id, ['nama' => 'Umum'])['nama']));
    assertEq(Referensi::save($p, 'divisi', $id, ['nama' => 'Keuangan']), [], 'nama sendiri boleh');
});
test('referensi: klasifikasi butuh kode unik dan nama', function () {
    $p = refDb();
    assertTrue(isset(Referensi::save($p, 'klasifikasi', null, ['kode' => '', 'nama' => 'X'])['kode']));
    assertTrue(isset(Referensi::save($p, 'klasifikasi', null, ['kode' => '100', 'nama' => 'Dobel'])['kode']));
    assertEq(Referensi::save($p, 'klasifikasi', null, ['kode' => '300', 'nama' => 'Keuangan']), []);
});
test('referensi: hapus yang dipakai surat ditolak, yang bebas berhasil', function () {
    $p = refDb();
    $p->exec("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES('masuk','1','2026-01-01','a','b',1,2,1,1,'x')");
    $err = Referensi::delete($p, 'divisi', 2);
    assertTrue($err !== null, 'divisi dipakai');
    assertEq((int)$p->query('SELECT COUNT(*) FROM divisi')->fetchColumn(), 3);
    assertEq(Referensi::delete($p, 'divisi', 3), null);
    assertEq((int)$p->query('SELECT COUNT(*) FROM divisi')->fetchColumn(), 2);
    assertTrue(Referensi::delete($p, 'klasifikasi', 1) !== null, 'klasifikasi dipakai surat');
    assertTrue(Referensi::delete($p, 'jenis', 1) !== null, 'jenis dipakai surat');
});
test('referensi: klasifikasi dipakai dokumen tidak bisa dihapus', function () {
    $p = refDb();
    $p->exec("INSERT INTO dokumen(judul,klasifikasi_id,file,diunggah_oleh,created_at) VALUES('d',2,'f',1,'x')");
    assertTrue(Referensi::delete($p, 'klasifikasi', 2) !== null);
});
test('referensi: filter q dan paginasi', function () {
    $p = refDb();
    $r = Referensi::list($p, 'divisi', 'bis', 1, 10);
    assertEq($r['total'], 1); assertEq($r['rows'][0]['nama'], 'Bisnis');
    assertEq(Referensi::list($p, 'divisi', '', 1, 2)['pages'], 2);
});
test('referensi: tipe tak dikenal → exception', function () {
    $t = false; try { Referensi::config('hacker; DROP'); } catch (InvalidArgumentException $e) { $t = true; }
    assertTrue($t);
});
