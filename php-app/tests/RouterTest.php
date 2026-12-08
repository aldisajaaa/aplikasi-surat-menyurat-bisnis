<?php
test('router mencocokkan param {id}', function () {
    Router::reset(); $got = null;
    Router::add('GET', '/surat-masuk/{id}/edit', function (array $p) use (&$got) { $got = $p; });
    assertTrue(Router::dispatch('GET', '/surat-masuk/5/edit?x=1'));
    assertEq($got, ['id' => '5']);
});
test('router 404 untuk method/path salah', function () {
    Router::reset(); Router::add('GET', '/a', function () {});
    ob_start(); $r1 = Router::dispatch('POST', '/a'); $r2 = Router::dispatch('GET', '/b'); $out = ob_get_clean();
    assertEq($r1, false); assertEq($r2, false); assertEq($out, '', 'router tidak mencetak apa pun; halaman 404 dirender oleh error_page');
});
test('e() meng-escape HTML', function () {
    assertEq(e('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
    assertEq(e(null), '');
});
