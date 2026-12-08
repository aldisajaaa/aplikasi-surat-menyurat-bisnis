<?php
function upDir(): string { $d = sys_get_temp_dir() . '/up_' . bin2hex(random_bytes(4)); mkdir($d); Upload::$dir = $d; return $d; }
function upFile(string $content, string $name): array {
    $f = tempnam(sys_get_temp_dir(), 'upl'); file_put_contents($f, $content);
    return ['name' => $name, 'tmp_name' => $f, 'size' => strlen($content), 'error' => UPLOAD_ERR_OK, 'type' => 'x'];
}
const PDF_BODY = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";

test('upload: PDF asli diterima dan tersimpan dengan nama acak', function () {
    $d = upDir(); $n = Upload::save(upFile(PDF_BODY, 'Laporan Q1.pdf'));
    assertTrue(is_string($n) && preg_match('/^[a-f0-9]{32}\.pdf$/', $n) === 1, 'nama acak: ' . var_export($n, true));
    assertTrue(is_file("$d/$n"));
});
test('upload: tidak ada file → null', function () {
    upDir(); assertEq(Upload::save(['name' => '', 'tmp_name' => '', 'size' => 0, 'error' => UPLOAD_ERR_NO_FILE]), null);
    assertEq(Upload::save(null), null);
});
test('upload: isi bukan PDF tapi bernama .pdf ditolak', function () {
    upDir(); $t = false;
    try { Upload::save(upFile("ini cuma teks biasa\n", 'x.pdf')); } catch (InvalidArgumentException) { $t = true; }
    assertTrue($t);
});
test('upload: ekstensi tak diizinkan ditolak (php/exe)', function () {
    upDir(); $t = false;
    try { Upload::save(upFile(PDF_BODY, 'x.php')); } catch (InvalidArgumentException) { $t = true; }
    assertTrue($t);
});
test('upload: lebih dari 5 MB ditolak', function () {
    $d = upDir(); $t = false;
    try { Upload::save(upFile(PDF_BODY . str_repeat('A', 5 * 1024 * 1024), 'besar.pdf')); } catch (InvalidArgumentException) { $t = true; }
    assertTrue($t); assertEq(count(glob("$d/*")), 0);
});
test('upload: nama ../../x.pdf tidak keluar dari folder', function () {
    $d = upDir(); $n = Upload::save(upFile(PDF_BODY, '../../x.pdf'));
    assertTrue(strpos($n, '/') === false && strpos($n, '..') === false);
    assertTrue(is_file("$d/$n"));
});
test('upload: delete hanya menghapus di folder uploads', function () {
    $d = upDir(); $outside = sys_get_temp_dir() . '/outside_' . bin2hex(random_bytes(3)); file_put_contents($outside, 'x');
    Upload::delete('../' . basename($outside)); assertTrue(is_file($outside), 'file luar utuh');
    $n = Upload::save(upFile(PDF_BODY, 'a.pdf')); Upload::delete($n); assertTrue(!is_file("$d/$n"));
    unlink($outside);
});

test('upload: galat batas ukuran server menyebut batas sebenarnya', function () {
    upDir(); $m = '';
    try { Upload::save(['name' => 'a.pdf', 'tmp_name' => '', 'size' => 0, 'error' => UPLOAD_ERR_INI_SIZE]); } catch (InvalidArgumentException $e) { $m = $e->getMessage(); }
    assertTrue(strpos($m, ini_get('upload_max_filesize')) !== false, $m);
});
test('upload: POST kosong dengan CONTENT_LENGTH > 0 dikenali sebagai melebihi post_max_size', function () {
    assertEq(Upload::exceedsPostLimit(['REQUEST_METHOD' => 'POST', 'CONTENT_LENGTH' => '9000000'], []), true);
    assertEq(Upload::exceedsPostLimit(['REQUEST_METHOD' => 'POST', 'CONTENT_LENGTH' => '9000000'], ['a' => 'b']), false);
    assertEq(Upload::exceedsPostLimit(['REQUEST_METHOD' => 'GET', 'CONTENT_LENGTH' => '0'], []), false);
    assertEq(Upload::exceedsPostLimit(['REQUEST_METHOD' => 'POST'], []), false);
});
