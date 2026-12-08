<?php
function srDb(): PDO { $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p); upDir(); return $p; }
function srIn(array $o = []): array {
    return array_merge(['nomor' => '001/BIS/I/2026', 'tanggal' => '2026-01-15', 'pihak' => 'PT Maju', 'perihal' => 'Penawaran kerja sama',
        'klasifikasi_id' => '2', 'divisi_id' => '2', 'jenis_id' => '4'], $o);
}
test('surat: simpan surat valid dengan lampiran', function () {
    $p = srDb(); assertEq(Surat::save($p, 'masuk', null, srIn(), 1, upFile(PDF_BODY, 'a.pdf')), []);
    $r = $p->query('SELECT * FROM surat')->fetch();
    assertEq($r['arah'], 'masuk'); assertEq($r['nama_lampiran'], 'a.pdf'); assertTrue(is_file(Upload::$dir . '/' . $r['lampiran']));
});
test('surat: tanggal 2026-02-30, format salah, kosong ditolak', function () {
    $p = srDb();
    foreach (['2026-02-30', '15/01/2026', '', 'abc', '2026-13-01'] as $t) assertTrue(isset(Surat::save($p, 'masuk', null, srIn(['tanggal' => $t]), 1)['tanggal']), "tgl $t");
    assertEq((int)$p->query('SELECT COUNT(*) FROM surat')->fetchColumn(), 0);
});
test('surat: field wajib & referensi harus ada', function () {
    $p = srDb();
    $e = Surat::save($p, 'keluar', null, srIn(['nomor' => '', 'pihak' => ' ', 'perihal' => '', 'klasifikasi_id' => '999', 'divisi_id' => 'x', 'jenis_id' => '']), 1);
    foreach (['nomor', 'pihak', 'perihal', 'klasifikasi_id', 'divisi_id', 'jenis_id'] as $f) assertTrue(isset($e[$f]), $f);
});
test('surat: nomor ganda per arah ditolak, beda arah boleh, ubah diri sendiri boleh', function () {
    $p = srDb();
    assertEq(Surat::save($p, 'masuk', null, srIn(), 1), []);
    assertTrue(isset(Surat::save($p, 'masuk', null, srIn(), 1)['nomor']));
    assertEq(Surat::save($p, 'keluar', null, srIn(), 1), []);
    $id = (int)$p->query("SELECT id FROM surat WHERE arah='masuk'")->fetchColumn();
    assertEq(Surat::save($p, 'masuk', $id, srIn(['perihal' => 'Baru']), 1), []);
});
test('surat: lampiran palsu ditolak dan surat tidak tersimpan', function () {
    $p = srDb(); $e = Surat::save($p, 'masuk', null, srIn(), 1, upFile('teks', 'x.pdf'));
    assertTrue(isset($e['lampiran'])); assertEq((int)$p->query('SELECT COUNT(*) FROM surat')->fetchColumn(), 0);
});
test('surat: ganti lampiran menghapus file lama; hapus surat menghapus file', function () {
    $p = srDb(); Surat::save($p, 'masuk', null, srIn(), 1, upFile(PDF_BODY, 'a.pdf'));
    $r = $p->query('SELECT * FROM surat')->fetch(); $old = $r['lampiran'];
    Surat::save($p, 'masuk', (int)$r['id'], srIn(), 1, upFile(PDF_BODY . "\n%x", 'b.pdf'));
    assertTrue(!is_file(Upload::$dir . "/$old"), 'lama terhapus');
    $new = $p->query('SELECT lampiran FROM surat')->fetchColumn(); assertTrue(is_file(Upload::$dir . "/$new"));
    assertEq(Surat::delete($p, 'masuk', (int)$r['id']), null); assertTrue(!is_file(Upload::$dir . "/$new"));
});
test('surat: perihal HTML tampil ter-escape (XSS)', function () {
    $p = srDb(); loginAs('super_admin');
    Surat::save($p, 'masuk', null, srIn(['perihal' => '<script>alert(1)</script>', 'pihak' => '<b>x</b>']), 1);
    $pg = Surat::list($p, 'masuk', '', 1, 10);
    ob_start(); view('surat/index', ['layout' => false, 'arah' => 'masuk', 'm' => ['label' => 'Surat Masuk', 'pihak' => 'Pengirim', 'base' => '/surat-masuk'], 'pg' => $pg, 'title' => 't', 'subtitle' => '', 'breadcrumb' => []]); $html = ob_get_clean();
    assertTrue(strpos($html, '<script>alert(1)</script>') === false, 'script mentah');
    assertTrue(strpos($html, '&lt;script&gt;alert(1)&lt;/script&gt;') !== false);
});
test('surat: filter q mencari nomor/pihak/perihal', function () {
    $p = srDb(); Surat::save($p, 'masuk', null, srIn(), 1); Surat::save($p, 'masuk', null, srIn(['nomor' => '002', 'pihak' => 'CV Lain', 'perihal' => 'Undangan rapat']), 1);
    assertEq(Surat::list($p, 'masuk', 'rapat', 1, 10)['total'], 1);
    assertEq(Surat::list($p, 'masuk', 'maju', 1, 10)['total'], 1);
    assertEq(Surat::list($p, 'keluar', 'rapat', 1, 10)['total'], 0);
});
test('surat: pembaca tidak bisa menulis/menghapus, staf tidak bisa hapus', function () {
    loginAs('pembaca'); $c = null;
    try { SuratController::store('masuk', []); } catch (HttpException $h) { $c = $h->status; }
    assertEq($c, 403);
    loginAs('staf'); $c = null;
    try { SuratController::destroy('masuk', ['id' => '1']); } catch (HttpException $h) { $c = $h->status; }
    assertEq($c, 403);
});
