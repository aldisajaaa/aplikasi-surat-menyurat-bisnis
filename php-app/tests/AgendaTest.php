<?php
function agDb(): PDO {
    $p = Db::pdo(':memory:'); Db::migrate($p); Db::seed($p);
    $ins = $p->prepare("INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,dibuat_oleh,created_at) VALUES(?,?,?,?,?,1,1,1,1,'x')");
    foreach ([['masuk', 'M1', '2026-01-01'], ['keluar', 'K1', '2026-01-15'], ['masuk', 'M2', '2026-01-31'], ['masuk', 'M3', '2026-02-01'], ['keluar', 'K0', '2025-12-31']] as [$a, $n, $t]) $ins->execute([$a, $n, $t, 'p', 'perihal']);
    return $p;
}
test('agenda: rentang inklusif di kedua ujung, urut tanggal naik', function () {
    $r = AgendaController::rekap(agDb(), '2026-01-01', '2026-01-31', 'semua');
    assertEq($r['error'], null); assertEq(array_column($r['rows'], 'nomor'), ['M1', 'K1', 'M2']);
});
test('agenda: filter arah', function () {
    $p = agDb();
    assertEq(array_column(AgendaController::rekap($p, '2026-01-01', '2026-02-28', 'masuk')['rows'], 'nomor'), ['M1', 'M2', 'M3']);
    assertEq(array_column(AgendaController::rekap($p, '2025-01-01', '2026-02-28', 'keluar')['rows'], 'nomor'), ['K0', 'K1']);
});
test('agenda: dari > sampai → error, rows kosong', function () {
    $r = AgendaController::rekap(agDb(), '2026-02-01', '2026-01-01', 'semua');
    assertTrue($r['error'] !== null); assertEq($r['rows'], []);
});
test('agenda: tanggal salah / kosong → error', function () {
    $p = agDb();
    foreach ([['2026-02-30', '2026-03-01'], ['abc', '2026-03-01'], ['2026-01-01', ''], ['', '']] as [$a, $b]) assertTrue(AgendaController::rekap($p, $a, $b, 'semua')['error'] !== null, "$a..$b");
});
test('agenda: arah tak dikenal → error', function () {
    assertTrue(AgendaController::rekap(agDb(), '2026-01-01', '2026-01-31', 'hack')['error'] !== null);
});
test('agenda: tanpa data → rows kosong tanpa error', function () {
    $r = AgendaController::rekap(agDb(), '2030-01-01', '2030-01-31', 'semua'); assertEq($r['rows'], []); assertEq($r['error'], null);
});
