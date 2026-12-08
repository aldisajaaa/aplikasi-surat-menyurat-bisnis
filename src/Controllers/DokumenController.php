<?php
declare(strict_types=1);

final class DokumenController
{
    public static function index(): void
    {
        Auth::require('lihat'); $pdo = Db::pdo();
        $pg = Dokumen::list($pdo, trim((string)($_GET['q'] ?? '')), (string)($_GET['klasifikasi'] ?? ''), $_GET['page'] ?? 1, per_page());
        view('dokumen/index', ['title' => 'Dokumen', 'subtitle' => 'Daftar Dokumen', 'breadcrumb' => ['Daftar Dokumen'], 'pg' => $pg, 'opt' => Surat::options($pdo)]);
    }

    public static function create(): void { Auth::require('tulis'); self::form(null, [], []); }

    public static function edit(array $p): void
    {
        Auth::require('tulis');
        $row = Dokumen::find(Db::pdo(), (int)$p['id']) ?? abort(404, 'Data tidak ditemukan');
        self::form($row, $row, []);
    }

    private static function form(?array $row, array $old, array $err): void
    {
        view('dokumen/form', ['title' => 'Dokumen', 'subtitle' => $row ? 'Ubah' : 'Tambah', 'breadcrumb' => ['Dokumen', $row ? 'Ubah' : 'Tambah'],
            'row' => $row, 'old' => $old, 'err' => $err, 'opt' => Surat::options(Db::pdo())]);
    }

    public static function store(): void { self::persist(null); }
    public static function update(array $p): void { self::persist((int)$p['id']); }

    private static function persist(?int $id): void
    {
        Auth::require('tulis'); $pdo = Db::pdo();
        $err = Dokumen::save($pdo, $id, $_POST, (int)Auth::user()['id'], $_FILES['file'] ?? null);
        if ($err) { self::form($id ? Dokumen::find($pdo, $id) : null, $_POST, $err); return; }
        flash('Dokumen berhasil disimpan.');
        redirect('/dokumen');
    }

    public static function destroy(array $p): void
    {
        Auth::require('hapus');
        $msg = Dokumen::delete(Db::pdo(), (int)$p['id']);
        $msg ? flash($msg, 'danger') : flash('Dokumen berhasil dihapus.');
        redirect('/dokumen');
    }

    public static function unduh(array $p): void
    {
        Auth::require('lihat');
        $row = Dokumen::find(Db::pdo(), (int)$p['id']);
        $path = $row ? Upload::path($row['file']) : null;
        if (!$path) abort(404, 'File tidak ditemukan');
        header('Content-Type: ' . (new finfo(FILEINFO_MIME_TYPE))->file($path));
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="' . str_replace(['"', "\r", "\n", '\\'], '_', (string)$row['nama_asli']) . '"');
        header('Content-Length: ' . filesize($path));
        readfile($path);
    }
}
