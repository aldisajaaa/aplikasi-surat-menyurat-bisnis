<?php
declare(strict_types=1);

/** Model generik untuk tabel referensi: divisi, jenis_surat, klasifikasi. */
final class Referensi
{
    private const TYPES = [
        'divisi' => ['table' => 'divisi', 'label' => 'Divisi', 'fields' => ['nama' => 'Nama Kategori'], 'unique' => 'nama',
            'used' => ['SELECT COUNT(*) FROM surat WHERE divisi_id = ?']],
        'jenis' => ['table' => 'jenis_surat', 'label' => 'Jenis Surat', 'fields' => ['nama' => 'Nama Kategori'], 'unique' => 'nama',
            'used' => ['SELECT COUNT(*) FROM surat WHERE jenis_id = ?']],
        'klasifikasi' => ['table' => 'klasifikasi', 'label' => 'Klasifikasi Surat', 'fields' => ['kode' => 'Kode', 'nama' => 'Nama'], 'unique' => 'kode',
            'used' => ['SELECT COUNT(*) FROM surat WHERE klasifikasi_id = ?', 'SELECT COUNT(*) FROM dokumen WHERE klasifikasi_id = ?']],
    ];

    public static function config(string $type): array
    {
        return self::TYPES[$type] ?? throw new InvalidArgumentException("Tipe referensi tidak dikenal: $type");
    }

    public static function list(PDO $pdo, string $type, string $q, mixed $page, int $per): array
    {
        $c = self::config($type);
        $where = $q !== '' ? ' WHERE ' . implode(' OR ', array_map(fn($f) => "$f LIKE ? ESCAPE '\\'", array_keys($c['fields']))) : '';
        $params = $q !== '' ? array_fill(0, count($c['fields']), '%' . like_escape($q) . '%') : [];
        return paginate($pdo, "SELECT COUNT(*) FROM {$c['table']}$where", "SELECT * FROM {$c['table']}$where ORDER BY id", $params, $page, $per);
    }

    public static function find(PDO $pdo, string $type, int $id): ?array
    {
        $st = $pdo->prepare('SELECT * FROM ' . self::config($type)['table'] . ' WHERE id = ?');
        $st->execute([$id]);
        return $st->fetch() ?: null;
    }

    /** @return array<string,string> galat per field; kosong bila sukses */
    public static function save(PDO $pdo, string $type, ?int $id, array $in): array
    {
        $c = self::config($type);
        $vals = []; $err = [];
        foreach ($c['fields'] as $f => $label) {
            $vals[$f] = trim((string)($in[$f] ?? ''));
            if ($vals[$f] === '') $err[$f] = "$label wajib diisi.";
            elseif (mb_strlen($vals[$f]) > 150) $err[$f] = "$label maksimal 150 karakter.";
        }
        if (!$err) {
            $u = $c['unique'];
            $st = $pdo->prepare("SELECT COUNT(*) FROM {$c['table']} WHERE $u = ? COLLATE NOCASE AND id != ?");
            $st->execute([$vals[$u], $id ?? 0]);
            if ((int)$st->fetchColumn() > 0) $err[$u] = $c['fields'][$u] . ' sudah ada.';
        }
        if ($err) return $err;
        if ($id === null) {
            $pdo->prepare("INSERT INTO {$c['table']}(" . implode(',', array_keys($vals)) . ') VALUES(' . implode(',', array_fill(0, count($vals), '?')) . ')')->execute(array_values($vals));
        } else {
            $pdo->prepare("UPDATE {$c['table']} SET " . implode(',', array_map(fn($f) => "$f = ?", array_keys($vals))) . ' WHERE id = ?')->execute([...array_values($vals), $id]);
        }
        return [];
    }

    /** @return ?string pesan galat, null bila terhapus */
    public static function delete(PDO $pdo, string $type, int $id): ?string
    {
        $c = self::config($type);
        foreach ($c['used'] as $sql) {
            $st = $pdo->prepare($sql); $st->execute([$id]);
            if ((int)$st->fetchColumn() > 0) return $c['label'] . ' masih dipakai pada data surat/dokumen, tidak dapat dihapus.';
        }
        $pdo->prepare("DELETE FROM {$c['table']} WHERE id = ?")->execute([$id]);
        return null;
    }
}
