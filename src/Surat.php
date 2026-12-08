<?php
declare(strict_types=1);

final class Surat
{
    private const SELECT = 'SELECT s.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, d.nama AS divisi_nama, j.nama AS jenis_nama
        FROM surat s JOIN klasifikasi k ON k.id = s.klasifikasi_id JOIN divisi d ON d.id = s.divisi_id JOIN jenis_surat j ON j.id = s.jenis_id';

    public static function list(PDO $pdo, string $arah, string $q, mixed $page, int $per): array
    {
        $w = ' WHERE s.arah = ?'; $params = [$arah];
        if ($q !== '') { $w .= ' AND (s.nomor LIKE ? OR s.pihak LIKE ? OR s.perihal LIKE ?)'; array_push($params, "%$q%", "%$q%", "%$q%"); }
        return paginate($pdo, "SELECT COUNT(*) FROM surat s$w", self::SELECT . "$w ORDER BY s.tanggal DESC, s.id DESC", $params, $page, $per);
    }

    public static function find(PDO $pdo, string $arah, int $id): ?array
    {
        $st = $pdo->prepare(self::SELECT . ' WHERE s.id = ? AND s.arah = ?'); $st->execute([$id, $arah]);
        return $st->fetch() ?: null;
    }

    public static function options(PDO $pdo): array
    {
        return ['klasifikasi' => $pdo->query('SELECT id, kode || " - " || nama AS label FROM klasifikasi ORDER BY kode')->fetchAll(),
            'divisi' => $pdo->query('SELECT id, nama AS label FROM divisi ORDER BY id')->fetchAll(),
            'jenis' => $pdo->query('SELECT id, nama AS label FROM jenis_surat ORDER BY id')->fetchAll()];
    }

    public static function validDate(string $s): bool
    {
        $d = DateTime::createFromFormat('!Y-m-d', $s);
        $e = DateTime::getLastErrors();
        return $d !== false && $d->format('Y-m-d') === $s && (!$e || ($e['warning_count'] === 0 && $e['error_count'] === 0));
    }

    /** @return array<string,string> galat per field; kosong bila tersimpan */
    public static function save(PDO $pdo, string $arah, ?int $id, array $in, int $userId, ?array $file = null): array
    {
        $v = [];
        foreach (['nomor' => 100, 'pihak' => 200, 'perihal' => 500] as $f => $max) $v[$f] = trim((string)($in[$f] ?? ''));
        $v['tanggal'] = trim((string)($in['tanggal'] ?? ''));
        $err = [];
        $lbl = ['nomor' => 'Nomor surat', 'pihak' => $arah === 'masuk' ? 'Pengirim' : 'Tujuan', 'perihal' => 'Perihal'];
        foreach (['nomor' => 100, 'pihak' => 200, 'perihal' => 500] as $f => $max) {
            if ($v[$f] === '') $err[$f] = $lbl[$f] . ' wajib diisi.';
            elseif (mb_strlen($v[$f]) > $max) $err[$f] = $lbl[$f] . " maksimal $max karakter.";
        }
        if (!self::validDate($v['tanggal'])) $err['tanggal'] = 'Tanggal tidak valid (format YYYY-MM-DD).';
        foreach (['klasifikasi_id' => ['klasifikasi', 'Klasifikasi'], 'divisi_id' => ['divisi', 'Divisi'], 'jenis_id' => ['jenis_surat', 'Jenis']] as $f => [$tbl, $label]) {
            $v[$f] = (string)($in[$f] ?? '');
            $ok = ctype_digit($v[$f]) && (int)$pdo->query("SELECT COUNT(*) FROM $tbl WHERE id = " . (int)$v[$f])->fetchColumn() > 0;
            if (!$ok) $err[$f] = "$label tidak valid.";
        }
        $existing = null;
        if ($id !== null) { $existing = self::find($pdo, $arah, $id); if (!$existing) return ['nomor' => 'Surat tidak ditemukan.']; }
        if (!isset($err['nomor'])) {
            $st = $pdo->prepare('SELECT COUNT(*) FROM surat WHERE arah = ? AND nomor = ? AND id != ?'); $st->execute([$arah, $v['nomor'], $id ?? 0]);
            if ((int)$st->fetchColumn() > 0) $err['nomor'] = 'Nomor surat sudah ada.';
        }
        $stored = null;
        if (!$err) {
            try { $stored = Upload::save($file); } catch (InvalidArgumentException $e) { $err['lampiran'] = $e->getMessage(); }
        }
        if ($err) return $err;
        $nama = $stored !== null ? mb_substr(basename((string)$file['name']), 0, 150) : null;
        if ($id === null) {
            $pdo->prepare('INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,lampiran,nama_lampiran,dibuat_oleh,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
                ->execute([$arah, $v['nomor'], $v['tanggal'], $v['pihak'], $v['perihal'], $v['klasifikasi_id'], $v['divisi_id'], $v['jenis_id'], $stored, $nama, $userId, date('Y-m-d H:i:s')]);
        } else {
            $pdo->prepare('UPDATE surat SET nomor=?,tanggal=?,pihak=?,perihal=?,klasifikasi_id=?,divisi_id=?,jenis_id=? WHERE id=?')
                ->execute([$v['nomor'], $v['tanggal'], $v['pihak'], $v['perihal'], $v['klasifikasi_id'], $v['divisi_id'], $v['jenis_id'], $id]);
            if ($stored !== null) {
                $pdo->prepare('UPDATE surat SET lampiran=?, nama_lampiran=? WHERE id=?')->execute([$stored, $nama, $id]);
                Upload::delete($existing['lampiran']);
            }
        }
        return [];
    }

    public static function delete(PDO $pdo, int $id): ?string
    {
        $st = $pdo->prepare('SELECT lampiran FROM surat WHERE id = ?'); $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) return 'Surat tidak ditemukan.';
        $pdo->prepare('DELETE FROM surat WHERE id = ?')->execute([$id]);
        Upload::delete($row['lampiran']);
        return null;
    }
}
