<?php
declare(strict_types=1);

final class Surat
{
    private const SELECT = 'SELECT s.*, k.kode AS klasifikasi_kode, k.nama AS klasifikasi_nama, d.nama AS divisi_nama, j.nama AS jenis_nama
        FROM surat s JOIN klasifikasi k ON k.id = s.klasifikasi_id JOIN divisi d ON d.id = s.divisi_id JOIN jenis_surat j ON j.id = s.jenis_id';

    /** @param array{klasifikasi?:string,dari?:string,sampai?:string} $f filter tambahan (tanggal tidak valid diabaikan) */
    public static function list(PDO $pdo, string $arah, string $q, mixed $page, int $per, array $f = []): array
    {
        $w = ' WHERE s.arah = ?'; $params = [$arah];
        if ($q !== '') { $e = '%' . like_escape($q) . '%'; $w .= " AND (s.nomor LIKE ? ESCAPE '\\' OR s.pihak LIKE ? ESCAPE '\\' OR s.perihal LIKE ? ESCAPE '\\')"; array_push($params, $e, $e, $e); }
        if (ctype_digit((string)($f['klasifikasi'] ?? ''))) { $w .= ' AND s.klasifikasi_id = ?'; $params[] = (int)$f['klasifikasi']; }
        if (self::validDate((string)($f['dari'] ?? ''))) { $w .= ' AND s.tanggal >= ?'; $params[] = $f['dari']; }
        if (self::validDate((string)($f['sampai'] ?? ''))) { $w .= ' AND s.tanggal <= ?'; $params[] = $f['sampai']; }
        return paginate($pdo, "SELECT COUNT(*) FROM surat s$w", self::SELECT . "$w ORDER BY s.tanggal DESC, s.id DESC", $params, $page, $per);
    }

    public static function find(PDO $pdo, string $arah, int $id): ?array
    {
        $st = $pdo->prepare(self::SELECT . ' WHERE s.id = ? AND s.arah = ?'); $st->execute([$id, $arah]);
        return $st->fetch() ?: null;
    }

    public static function options(PDO $pdo): array
    {
        return ['klasifikasi' => $pdo->query('SELECT id, kode || \' - \' || nama AS label FROM klasifikasi ORDER BY kode')->fetchAll(),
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
        $hapus = $id !== null && $stored === null && ($in['hapus_lampiran'] ?? '') === '1';
        try {
            if ($id === null) {
                $pdo->prepare('INSERT INTO surat(arah,nomor,tanggal,pihak,perihal,klasifikasi_id,divisi_id,jenis_id,lampiran,nama_lampiran,dibuat_oleh,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
                    ->execute([$arah, $v['nomor'], $v['tanggal'], $v['pihak'], $v['perihal'], $v['klasifikasi_id'], $v['divisi_id'], $v['jenis_id'], $stored, $nama, $userId, date('Y-m-d H:i:s')]);
            } else {
                $pdo->prepare('UPDATE surat SET nomor=?,tanggal=?,pihak=?,perihal=?,klasifikasi_id=?,divisi_id=?,jenis_id=? WHERE id=?')
                    ->execute([$v['nomor'], $v['tanggal'], $v['pihak'], $v['perihal'], $v['klasifikasi_id'], $v['divisi_id'], $v['jenis_id'], $id]);
                if ($stored !== null) $pdo->prepare('UPDATE surat SET lampiran=?, nama_lampiran=? WHERE id=?')->execute([$stored, $nama, $id]);
                elseif ($hapus) $pdo->prepare('UPDATE surat SET lampiran=NULL, nama_lampiran=NULL WHERE id=?')->execute([$id]);
            }
        } catch (PDOException $e) {
            Upload::delete($stored); error_log($e->getMessage());
            return ['nomor' => 'Gagal menyimpan (mungkin nomor surat baru saja dipakai pengguna lain). Silakan coba lagi.'];
        }
        if ($existing && ($stored !== null || $hapus)) Upload::delete($existing['lampiran']);
        return [];
    }

    public static function delete(PDO $pdo, string $arah, int $id): ?string
    {
        $st = $pdo->prepare('SELECT lampiran FROM surat WHERE id = ? AND arah = ?'); $st->execute([$id, $arah]);
        $row = $st->fetch();
        if (!$row) return 'Surat tidak ditemukan.';
        $pdo->prepare('DELETE FROM surat WHERE id = ? AND arah = ?')->execute([$id, $arah]);
        Upload::delete($row['lampiran']);
        return null;
    }
}
