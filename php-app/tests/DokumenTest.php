<?php
function dkDb(): PDO { $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p); upDir(); return $p; }
function dkIn(array $o = []): array { return array_merge(['judul' => 'Kontrak Vendor', 'klasifikasi_id' => '2', 'keterangan' => 'Final'], $o); }

test('dokumen: simpan valid dengan file', function () {
    $p = dkDb(); assertEq(Dokumen::save($p, null, dkIn(), 1, upFile(PDF_BODY, 'kontrak.pdf')), []);
    $r = $p->query('SELECT * FROM dokumen')->fetch();
    assertEq($r['judul'], 'Kontrak Vendor'); assertEq($r['nama_asli'], 'kontrak.pdf'); assertTrue(is_file(Upload::$dir . '/' . $r['file']));
});
test('dokumen: tanpa file saat buat ditolak', function () {
    $p = dkDb(); assertTrue(isset(Dokumen::save($p, null, dkIn(), 1, null)['file']));
    assertEq((int)$p->query('SELECT COUNT(*) FROM dokumen')->fetchColumn(), 0);
});
test('dokumen: judul kosong dan klasifikasi tak ada ditolak', function () {
    $p = dkDb(); $e = Dokumen::save($p, null, dkIn(['judul' => ' ', 'klasifikasi_id' => '999']), 1, upFile(PDF_BODY, 'a.pdf'));
    assertTrue(isset($e['judul'])); assertTrue(isset($e['klasifikasi_id']));
    assertEq(count(glob(Upload::$dir . '/*')), 0, 'file tidak boleh tersimpan bila validasi gagal');
});
test('dokumen: file palsu ditolak', function () {
    $p = dkDb(); assertTrue(isset(Dokumen::save($p, null, dkIn(), 1, upFile('bukan pdf', 'a.pdf'))['file']));
});
test('dokumen: ganti file menghapus file lama; ubah tanpa file mempertahankan', function () {
    $p = dkDb(); Dokumen::save($p, null, dkIn(), 1, upFile(PDF_BODY, 'a.pdf'));
    $r = $p->query('SELECT * FROM dokumen')->fetch(); $old = $r['file'];
    assertEq(Dokumen::save($p, (int)$r['id'], dkIn(['judul' => 'Baru']), 1, null), []);
    assertEq($p->query('SELECT file FROM dokumen')->fetchColumn(), $old); assertTrue(is_file(Upload::$dir . "/$old"));
    Dokumen::save($p, (int)$r['id'], dkIn(), 1, upFile(PDF_BODY . "\n%y", 'b.pdf'));
    assertTrue(!is_file(Upload::$dir . "/$old"), 'lama terhapus'); assertEq($p->query('SELECT nama_asli FROM dokumen')->fetchColumn(), 'b.pdf');
});
test('dokumen: hapus menghapus file', function () {
    $p = dkDb(); Dokumen::save($p, null, dkIn(), 1, upFile(PDF_BODY, 'a.pdf'));
    $r = $p->query('SELECT * FROM dokumen')->fetch(); assertEq(Dokumen::delete($p, (int)$r['id']), null);
    assertTrue(!is_file(Upload::$dir . '/' . $r['file'])); assertEq((int)$p->query('SELECT COUNT(*) FROM dokumen')->fetchColumn(), 0);
});
test('dokumen: filter klasifikasi dan q', function () {
    $p = dkDb(); Dokumen::save($p, null, dkIn(), 1, upFile(PDF_BODY, 'a.pdf'));
    Dokumen::save($p, null, dkIn(['judul' => 'Notulen Rapat', 'klasifikasi_id' => '1']), 1, upFile(PDF_BODY . "\n%z", 'b.pdf'));
    assertEq(Dokumen::list($p, '', '2', 1, 10)['total'], 1);
    assertEq(Dokumen::list($p, 'rapat', '', 1, 10)['total'], 1);
    assertEq(Dokumen::list($p, '', '', 1, 10)['total'], 2);
});
test('dokumen: judul HTML ter-escape', function () {
    $p = dkDb(); loginAs('super_admin'); Dokumen::save($p, null, dkIn(['judul' => '<img src=x onerror=alert(1)>']), 1, upFile(PDF_BODY, 'a.pdf'));
    ob_start(); view('dokumen/index', ['layout' => false, 'pg' => Dokumen::list($p, '', '', 1, 10), 'opt' => Surat::options($p), 'title' => 't', 'subtitle' => '', 'breadcrumb' => []]); $h = ob_get_clean();
    assertTrue(strpos($h, '<img src=x') === false); assertTrue(strpos($h, '&lt;img') !== false);
});
test('dokumen: pembaca tidak bisa menulis; staf tidak bisa hapus', function () {
    loginAs('pembaca'); $c = null; try { DokumenController::store(); } catch (HttpException $h) { $c = $h->status; } assertEq($c, 403);
    loginAs('staf'); $c = null; try { DokumenController::destroy(['id' => '1']); } catch (HttpException $h) { $c = $h->status; } assertEq($c, 403);
});
