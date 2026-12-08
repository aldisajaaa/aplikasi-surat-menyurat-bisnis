<?php
declare(strict_types=1);

final class Dokumen
{
    private const SELECT = 'SELECT d.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, u.nama AS pengunggah
        FROM dokumen d JOIN klasifikasi k ON k.id = d.klasifikasi_id JOIN users u ON u.id = d.diunggah_oleh';

    public static function list(PDO $pdo, string $q, string $klasifikasi, mixed $page, int $per): array
    {
        $w = ' WHERE 1=1'; $params = [];
        if ($q !== '') { $e = '%' . like_escape($q) . '%'; $w .= " AND (d.judul LIKE ? ESCAPE '\\' OR d.keterangan LIKE ? ESCAPE '\\' OR d.nama_asli LIKE ? ESCAPE '\\')"; array_push($params, $e, $e, $e); }
        if ($klasifikasi !== '' && ctype_digit($klasifikasi)) { $w .= ' AND d.klasifikasi_id = ?'; $params[] = (int)$klasifikasi; }
        return paginate($pdo, "SELECT COUNT(*) FROM dokumen d$w", self::SELECT . "$w ORDER BY d.created_at DESC, d.id DESC", $params, $page, $per);
    }

    public static function find(PDO $pdo, int $id): ?array
    {
        $st = $pdo->prepare(self::SELECT . ' WHERE d.id = ?'); $st->execute([$id]);
        return $st->fetch() ?: null;
    }

    /** @return array<string,string> galat per field; kosong bila tersimpan */
    public static function save(PDO $pdo, ?int $id, array $in, int $userId, ?array $file = null): array
    {
        $judul = trim((string)($in['judul'] ?? '')); $ket = trim((string)($in['keterangan'] ?? '')); $kid = (string)($in['klasifikasi_id'] ?? '');
        $err = [];
        if ($judul === '') $err['judul'] = 'Judul wajib diisi.'; elseif (mb_strlen($judul) > 200) $err['judul'] = 'Judul maksimal 200 karakter.';
        if (mb_strlen($ket) > 1000) $err['keterangan'] = 'Keterangan maksimal 1000 karakter.';
        if (!ctype_digit($kid) || (int)$pdo->query('SELECT COUNT(*) FROM klasifikasi WHERE id = ' . (int)$kid)->fetchColumn() === 0) $err['klasifikasi_id'] = 'Klasifikasi tidak valid.';
        $existing = null;
        if ($id !== null) { $existing = self::find($pdo, $id); if (!$existing) return ['judul' => 'Dokumen tidak ditemukan.']; }
        $hasFile = $file !== null && ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
        if ($id === null && !$hasFile) $err['file'] = 'File dokumen wajib diunggah.';
        $stored = null;
        if (!$err) { try { $stored = Upload::save($file); } catch (InvalidArgumentException $e) { $err['file'] = $e->getMessage(); } }
        if ($err) return $err;
        $nama = $stored !== null ? mb_substr(basename((string)$file['name']), 0, 150) : null;
        try {
            if ($id === null) {
                $pdo->prepare('INSERT INTO dokumen(judul,klasifikasi_id,file,nama_asli,keterangan,diunggah_oleh,created_at) VALUES(?,?,?,?,?,?,?)')
                    ->execute([$judul, $kid, $stored, $nama, $ket, $userId, date('Y-m-d H:i:s')]);
            } else {
                $pdo->prepare('UPDATE dokumen SET judul=?, klasifikasi_id=?, keterangan=? WHERE id=?')->execute([$judul, $kid, $ket, $id]);
                if ($stored !== null) $pdo->prepare('UPDATE dokumen SET file=?, nama_asli=? WHERE id=?')->execute([$stored, $nama, $id]);
            }
        } catch (PDOException $e) {
            Upload::delete($stored); error_log($e->getMessage());
            return ['judul' => 'Gagal menyimpan dokumen. Silakan coba lagi.'];
        }
        if ($stored !== null && $existing) Upload::delete($existing['file']);
        return [];
    }

    public static function delete(PDO $pdo, int $id): ?string
    {
        $d = self::find($pdo, $id);
        if (!$d) return 'Dokumen tidak ditemukan.';
        $pdo->prepare('DELETE FROM dokumen WHERE id = ?')->execute([$id]);
        Upload::delete($d['file']);
        return null;
    }
}
