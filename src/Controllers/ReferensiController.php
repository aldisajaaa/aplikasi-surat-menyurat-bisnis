<?php
declare(strict_types=1);

final class ReferensiController
{
    private static function cfg(array $p): array
    {
        Auth::require('pengaturan');
        try { return Referensi::config($p['type']); } catch (InvalidArgumentException) { abort(404, 'Halaman tidak ditemukan'); }
    }

    public static function index(array $p): void
    {
        $c = self::cfg($p);
        $pg = Referensi::list(Db::pdo(), $p['type'], trim((string)($_GET['q'] ?? '')), $_GET['page'] ?? 1, per_page());
        view('referensi/index', ['title' => $c['label'], 'subtitle' => 'Daftar ' . $c['label'], 'breadcrumb' => ['Daftar ' . $c['label']],
            'c' => $c, 'type' => $p['type'], 'pg' => $pg]);
    }

    public static function create(array $p): void { self::form($p, null, [], []); }

    public static function edit(array $p): void
    {
        self::cfg($p);
        $row = Referensi::find(Db::pdo(), $p['type'], (int)$p['id']) ?? abort(404, 'Data tidak ditemukan');
        self::form($p, $row, $row, []);
    }

    private static function form(array $p, ?array $row, array $old, array $err): void
    {
        $c = self::cfg($p);
        view('referensi/form', ['title' => $c['label'], 'subtitle' => $row ? 'Ubah' : 'Tambah', 'breadcrumb' => [$c['label'], $row ? 'Ubah' : 'Tambah'],
            'c' => $c, 'type' => $p['type'], 'row' => $row, 'old' => $old, 'err' => $err]);
    }

    public static function store(array $p): void { self::persist($p, null); }
    public static function update(array $p): void { self::persist($p, (int)$p['id']); }

    private static function persist(array $p, ?int $id): void
    {
        $c = self::cfg($p);
        $pdo = Db::pdo();
        if ($id !== null && !Referensi::find($pdo, $p['type'], $id)) abort(404, 'Data tidak ditemukan');
        $err = Referensi::save($pdo, $p['type'], $id, $_POST);
        if ($err) { self::form($p, $id ? Referensi::find($pdo, $p['type'], $id) : null, $_POST, $err); return; }
        flash($c['label'] . ' berhasil disimpan.');
        redirect('/referensi/' . $p['type']);
    }

    public static function destroy(array $p): void
    {
        $c = self::cfg($p);
        $msg = Referensi::delete(Db::pdo(), $p['type'], (int)$p['id']);
        $msg ? flash($msg, 'danger') : flash($c['label'] . ' berhasil dihapus.');
        redirect('/referensi/' . $p['type']);
    }
}
