<?php
declare(strict_types=1);

final class Pengguna
{
    public const ROLES = ['super_admin' => 'Super Admin', 'staf' => 'Staf', 'pembaca' => 'Pembaca'];

    public static function list(PDO $pdo, string $q, mixed $page, int $per): array
    {
        $w = $q !== '' ? " WHERE nama LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\'" : '';
        $e = '%' . like_escape($q) . '%';
        $params = $q !== '' ? [$e, $e] : [];
        return paginate($pdo, "SELECT COUNT(*) FROM users$w", "SELECT id,nama,username,role FROM users$w ORDER BY id", $params, $page, $per);
    }

    public static function find(PDO $pdo, int $id): ?array
    {
        $st = $pdo->prepare('SELECT id,nama,username,role FROM users WHERE id = ?'); $st->execute([$id]);
        return $st->fetch() ?: null;
    }

    private static function superAdmins(PDO $pdo, int $exceptId): int
    {
        $st = $pdo->prepare("SELECT COUNT(*) FROM users WHERE role='super_admin' AND id != ?"); $st->execute([$exceptId]);
        return (int)$st->fetchColumn();
    }

    /** @return array<string,string> galat per field */
    public static function save(PDO $pdo, ?int $id, array $in): array
    {
        $nama = trim((string)($in['nama'] ?? '')); $user = trim((string)($in['username'] ?? ''));
        $role = (string)($in['role'] ?? ''); $pass = (string)($in['password'] ?? '');
        $err = [];
        if ($nama === '' || mb_strlen($nama) > 100) $err['nama'] = 'Nama wajib diisi (maks. 100 karakter).';
        if (!preg_match('/^[A-Za-z0-9._-]{3,30}$/', $user)) $err['username'] = 'Username 3-30 karakter: huruf, angka, titik, garis bawah, atau strip.';
        if (!isset(self::ROLES[$role])) $err['role'] = 'Peran tidak valid.';
        if ($id === null || $pass !== '') { if (mb_strlen($pass) < 8) $err['password'] = 'Sandi minimal 8 karakter.'; }
        if (!isset($err['username'])) {
            $st = $pdo->prepare('SELECT COUNT(*) FROM users WHERE username = ? COLLATE NOCASE AND id != ?'); $st->execute([$user, $id ?? 0]);
            if ((int)$st->fetchColumn() > 0) $err['username'] = 'Username sudah dipakai.';
        }
        if ($id !== null && !isset($err['role']) && $role !== 'super_admin') {
            $cur = self::find($pdo, $id);
            if ($cur && $cur['role'] === 'super_admin' && self::superAdmins($pdo, $id) === 0) $err['role'] = 'Super Admin terakhir tidak boleh diturunkan perannya.';
        }
        if ($err) return $err;
        if ($id === null) {
            $pdo->prepare('INSERT INTO users(nama,username,password_hash,role) VALUES(?,?,?,?)')->execute([$nama, $user, password_hash($pass, PASSWORD_DEFAULT), $role]);
        } elseif ($pass !== '') {
            $pdo->prepare('UPDATE users SET nama=?,username=?,role=?,password_hash=? WHERE id=?')->execute([$nama, $user, $role, password_hash($pass, PASSWORD_DEFAULT), $id]);
        } else {
            $pdo->prepare('UPDATE users SET nama=?,username=?,role=? WHERE id=?')->execute([$nama, $user, $role, $id]);
        }
        return [];
    }

    public static function delete(PDO $pdo, int $id, int $actorId): ?string
    {
        if ($id === $actorId) return 'Anda tidak dapat menghapus akun sendiri.';
        $cur = self::find($pdo, $id) ?? null;
        if (!$cur) return 'Pengguna tidak ditemukan.';
        if ($cur['role'] === 'super_admin' && self::superAdmins($pdo, $id) === 0) return 'Super Admin terakhir tidak boleh dihapus.';
        foreach (['SELECT COUNT(*) FROM surat WHERE dibuat_oleh = ?', 'SELECT COUNT(*) FROM dokumen WHERE diunggah_oleh = ?'] as $sql) {
            $st = $pdo->prepare($sql); $st->execute([$id]);
            if ((int)$st->fetchColumn() > 0) return 'Pengguna sudah mencatat surat/dokumen, tidak dapat dihapus.';
        }
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
        return null;
    }
}
