<?php
function pgDb(int $n): PDO {
    $p = Db::pdo(':memory:'); $p->exec('CREATE TABLE t(id INTEGER PRIMARY KEY, nama TEXT)');
    for ($i = 1; $i <= $n; $i++) $p->exec("INSERT INTO t(nama) VALUES('n$i')");
    return $p;
}
function pg(PDO $p, mixed $page, int $per = 10): array {
    return paginate($p, 'SELECT COUNT(*) FROM t', 'SELECT * FROM t ORDER BY id', [], $page, $per);
}
test('paginate 25 baris perPage 10 → 3 halaman', function () {
    $r = pg(pgDb(25), 1);
    assertEq($r['pages'], 3); assertEq($r['total'], 25); assertEq(count($r['rows']), 10);
});
test('paginate halaman 2: from 11 to 20', function () {
    $r = pg(pgDb(25), 2); assertEq($r['from'], 11); assertEq($r['to'], 20); assertEq($r['rows'][0]['nama'], 'n11');
});
test('paginate halaman terakhir parsial dan di-clamp', function () {
    $r = pg(pgDb(25), 99); assertEq($r['page'], 3); assertEq($r['from'], 21); assertEq($r['to'], 25);
});
test('paginate page non-angka/negatif → 1', function () {
    assertEq(pg(pgDb(25), 'abc')['page'], 1); assertEq(pg(pgDb(25), '-4')['page'], 1);
});
test('paginate total 0 → from 0 to 0, pages 1', function () {
    $r = pg(pgDb(0), 1); assertEq($r['from'], 0); assertEq($r['to'], 0); assertEq($r['pages'], 1); assertEq($r['rows'], []);
});
test('paginate memakai parameter terikat', function () {
    $p = pgDb(25);
    $r = paginate($p, 'SELECT COUNT(*) FROM t WHERE nama LIKE ?', 'SELECT * FROM t WHERE nama LIKE ? ORDER BY id', ['n2%'], 1, 10);
    assertEq($r['total'], 7); // n2, n20..n25
});
