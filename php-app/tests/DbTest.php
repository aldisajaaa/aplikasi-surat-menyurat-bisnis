<?php
test('migrate membuat semua tabel', function () {
    $pdo = Db::pdo(':memory:'); Db::migrate($pdo);
    $t = $pdo->query("SELECT name FROM sqlite_master WHERE type='table'")->fetchAll(PDO::FETCH_COLUMN);
    foreach (['users','divisi','jenis_surat','klasifikasi','surat','dokumen'] as $n) assertTrue(in_array($n, $t, true), "tabel $n");
});
test('seed mengisi divisi dan admin', function () {
    $pdo = Db::pdo(':memory:'); Db::migrate($pdo); Db::seed($pdo);
    $d = $pdo->query('SELECT nama FROM divisi ORDER BY id')->fetchAll(PDO::FETCH_COLUMN);
    assertEq($d, ['Sekretariat','Bisnis','Umum']);
    $u = $pdo->query("SELECT * FROM users WHERE username='admin'")->fetch(PDO::FETCH_ASSOC);
    assertEq($u['role'], 'super_admin');
    assertTrue(password_verify('admin123', $u['password_hash']));
});
test('seed dua kali tidak menggandakan', function () {
    $pdo = Db::pdo(':memory:'); Db::migrate($pdo); Db::seed($pdo); Db::seed($pdo);
    assertEq((int)$pdo->query('SELECT COUNT(*) FROM divisi')->fetchColumn(), 3);
    assertEq((int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(), 1);
});
test('nomor surat unik per arah', function () {
    $pdo = Db::pdo(':memory:'); Db::migrate($pdo); Db::seed($pdo);
    $ins = $pdo->prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES(?,?,?,?,?,1,1,1,1,'x')");
    $ins->execute(['masuk','001','2026-01-01','a','b']);
    $ins->execute(['keluar','001','2026-01-01','a','b']);
    $threw = false;
    try { $ins->execute(['masuk','001','2026-01-01','a','b']); } catch (PDOException $e) { $threw = true; }
    assertTrue($threw, 'duplikat harus ditolak');
});
