<?php
declare(strict_types=1);

final class SuratController
{
    private static function meta(string $arah): array
    {
        return $arah === 'masuk'
            ? ['label' => 'Surat Masuk', 'pihak' => 'Pengirim', 'base' => '/surat-masuk']
            : ['label' => 'Surat Keluar', 'pihak' => 'Tujuan', 'base' => '/surat-keluar'];
    }

    public static function index(string $arah): void
    {
        Auth::require('lihat'); $m = self::meta($arah);
        $pdo = Db::pdo(); $f = ['klasifikasi' => (string)($_GET['klasifikasi'] ?? ''), 'dari' => (string)($_GET['dari'] ?? ''), 'sampai' => (string)($_GET['sampai'] ?? '')];
        $pg = Surat::list($pdo, $arah, trim((string)($_GET['q'] ?? '')), $_GET['page'] ?? 1, per_page(), $f);
        view('surat/index', ['f' => $f, 'opt' => Surat::options($pdo), 'title' => $m['label'], 'subtitle' => 'Daftar ' . $m['label'], 'breadcrumb' => ['Daftar ' . $m['label']], 'arah' => $arah, 'm' => $m, 'pg' => $pg]);
    }

    public static function create(string $arah): void { Auth::require('tulis'); self::form($arah, null, [], []); }

    public static function edit(string $arah, array $p): void
    {
        Auth::require('tulis');
        $row = Surat::find(Db::pdo(), $arah, (int)$p['id']) ?? abort(404, 'Data tidak ditemukan');
        self::form($arah, $row, $row, []);
    }

    private static function form(string $arah, ?array $row, array $old, array $err): void
    {
        $m = self::meta($arah);
        view('surat/form', ['title' => $m['label'], 'subtitle' => $row ? 'Ubah' : 'Tambah', 'breadcrumb' => [$m['label'], $row ? 'Ubah' : 'Tambah'],
            'arah' => $arah, 'm' => $m, 'row' => $row, 'old' => $old, 'err' => $err, 'opt' => Surat::options(Db::pdo())]);
    }

    public static function show(string $arah, array $p): void
    {
        Auth::require('lihat'); $m = self::meta($arah);
        $row = Surat::find(Db::pdo(), $arah, (int)$p['id']) ?? abort(404, 'Data tidak ditemukan');
        view('surat/show', ['title' => $m['label'], 'subtitle' => 'Detail', 'breadcrumb' => [$m['label'], 'Detail'], 'arah' => $arah, 'm' => $m, 'row' => $row]);
    }

    public static function store(string $arah, array $p): void { self::persist($arah, null); }
    public static function update(string $arah, array $p): void { self::persist($arah, (int)$p['id']); }

    private static function persist(string $arah, ?int $id): void
    {
        Auth::require('tulis'); $pdo = Db::pdo();
        $err = Surat::save($pdo, $arah, $id, $_POST, (int)Auth::user()['id'], $_FILES['lampiran'] ?? null);
        if ($err) { self::form($arah, $id ? Surat::find($pdo, $arah, $id) : null, $_POST, $err); return; }
        flash(self::meta($arah)['label'] . ' berhasil disimpan.');
        redirect(self::meta($arah)['base']);
    }

    public static function destroy(string $arah, array $p): void
    {
        Auth::require('hapus');
        $msg = Surat::delete(Db::pdo(), $arah, (int)$p['id']);
        $msg ? flash($msg, 'danger') : flash(self::meta($arah)['label'] . ' berhasil dihapus.');
        redirect(self::meta($arah)['base']);
    }

    public static function lampiran(string $arah, array $p): void
    {
        Auth::require('lihat');
        $row = Surat::find(Db::pdo(), $arah, (int)$p['id']);
        $path = $row && $row['lampiran'] ? Upload::path($row['lampiran']) : null;
        if (!$path) abort(404, 'Lampiran tidak ditemukan');
        header('Content-Type: ' . (new finfo(FILEINFO_MIME_TYPE))->file($path));
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: ' . content_disposition((string)$row['nama_lampiran']));
        header('Content-Length: ' . filesize($path));
        readfile($path);
    }
}
