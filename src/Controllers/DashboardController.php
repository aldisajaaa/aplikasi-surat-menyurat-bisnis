<?php
declare(strict_types=1);

final class DashboardController
{
    public static function stats(PDO $pdo): array
    {
        $count = function (string $sql, array $p = []) use ($pdo): int { $st = $pdo->prepare($sql); $st->execute($p); return (int)$st->fetchColumn(); };
        $awal = date('Y-m-01'); $akhir = date('Y-m-t');
        $bulan = 'SELECT COUNT(*) FROM surat WHERE arah = ? AND tanggal BETWEEN ? AND ?';
        return [
            'masuk_bulan' => $count($bulan, ['masuk', $awal, $akhir]), 'keluar_bulan' => $count($bulan, ['keluar', $awal, $akhir]),
            'total_masuk' => $count('SELECT COUNT(*) FROM surat WHERE arah = ?', ['masuk']), 'total_keluar' => $count('SELECT COUNT(*) FROM surat WHERE arah = ?', ['keluar']),
            'total_dokumen' => $count('SELECT COUNT(*) FROM dokumen'),
            'terbaru' => $pdo->query('SELECT id, arah, nomor, tanggal, pihak, perihal FROM surat ORDER BY tanggal DESC, id DESC LIMIT 5')->fetchAll(),
        ];
    }

    public static function index(): void
    {
        Auth::require('lihat');
        view('dashboard', ['title' => 'Dashboard', 'subtitle' => 'Ringkasan', 'breadcrumb' => ['Ringkasan'], 's' => self::stats(Db::pdo()), 'defaultPass' => Auth::usingDefaultPassword()]);
    }
}
