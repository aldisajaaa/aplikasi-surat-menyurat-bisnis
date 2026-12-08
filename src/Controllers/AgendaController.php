<?php
declare(strict_types=1);

final class AgendaController
{
    /** @return array{rows:array,error:?string} */
    public static function rekap(PDO $pdo, string $dari, string $sampai, string $arah): array
    {
        if (!in_array($arah, ['masuk', 'keluar', 'semua'], true)) return ['rows' => [], 'error' => 'Jenis surat tidak valid.'];
        if (!Surat::validDate($dari) || !Surat::validDate($sampai)) return ['rows' => [], 'error' => 'Tanggal tidak valid (format YYYY-MM-DD).'];
        if ($dari > $sampai) return ['rows' => [], 'error' => 'Tanggal "dari" tidak boleh melewati tanggal "sampai".'];
        $sql = 'SELECT s.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, d.nama AS divisi_nama
                FROM surat s JOIN klasifikasi k ON k.id = s.klasifikasi_id JOIN divisi d ON d.id = s.divisi_id
                WHERE s.tanggal BETWEEN ? AND ?' . ($arah !== 'semua' ? ' AND s.arah = ?' : '') . ' ORDER BY s.tanggal ASC, s.nomor ASC, s.id ASC';
        $st = $pdo->prepare($sql);
        $st->execute($arah !== 'semua' ? [$dari, $sampai, $arah] : [$dari, $sampai]);
        return ['rows' => $st->fetchAll(), 'error' => null];
    }

    public static function index(): void
    {
        Auth::require('lihat');
        $dari = (string)($_GET['dari'] ?? date('Y-m-01'));
        $sampai = (string)($_GET['sampai'] ?? date('Y-m-t'));
        $arah = (string)($_GET['arah'] ?? 'semua');
        $r = self::rekap(Db::pdo(), $dari, $sampai, $arah);
        view('agenda/index', ['title' => 'Buku Agenda', 'subtitle' => 'Rekap', 'breadcrumb' => ['Rekap'], 'dari' => $dari, 'sampai' => $sampai, 'arah' => $arah, 'rows' => $r['rows'], 'error' => $r['error']]);
    }
}
