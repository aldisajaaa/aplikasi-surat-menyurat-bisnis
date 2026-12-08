<?php
declare(strict_types=1);

final class PenggunaController
{
    public static function index(): void
    {
        Auth::require('pengaturan');
        $pg = Pengguna::list(Db::pdo(), trim((string)($_GET['q'] ?? '')), $_GET['page'] ?? 1, per_page());
        view('pengguna/index', ['title' => 'Pengguna', 'subtitle' => 'Daftar Pengguna', 'breadcrumb' => ['Daftar Pengguna'], 'pg' => $pg]);
    }

    public static function create(): void { Auth::require('pengaturan'); self::form(null, [], []); }

    public static function edit(array $p): void
    {
        Auth::require('pengaturan');
        $row = Pengguna::find(Db::pdo(), (int)$p['id']) ?? abort(404, 'Data tidak ditemukan');
        self::form($row, $row, []);
    }

    private static function form(?array $row, array $old, array $err): void
    {
        view('pengguna/form', ['title' => 'Pengguna', 'subtitle' => $row ? 'Ubah' : 'Tambah', 'breadcrumb' => ['Pengguna', $row ? 'Ubah' : 'Tambah'], 'row' => $row, 'old' => $old, 'err' => $err]);
    }

    public static function store(): void { self::persist(null); }
    public static function update(array $p): void { self::persist((int)$p['id']); }

    private static function persist(?int $id): void
    {
        Auth::require('pengaturan');
        $pdo = Db::pdo();
        if ($id !== null && !Pengguna::find($pdo, $id)) abort(404, 'Data tidak ditemukan');
        $err = Pengguna::save($pdo, $id, $_POST);
        if ($err) { self::form($id ? Pengguna::find($pdo, $id) : null, $_POST, $err); return; }
        flash('Pengguna berhasil disimpan.');
        redirect('/pengguna');
    }

    public static function destroy(array $p): void
    {
        Auth::require('pengaturan');
        $msg = Pengguna::delete(Db::pdo(), (int)$p['id'], (int)Auth::user()['id']);
        $msg ? flash($msg, 'danger') : flash('Pengguna berhasil dihapus.');
        redirect('/pengguna');
    }
}
