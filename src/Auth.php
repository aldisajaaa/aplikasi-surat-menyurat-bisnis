<?php
declare(strict_types=1);

final class Auth
{
    private const PERMS = [
        'super_admin' => ['lihat', 'tulis', 'hapus', 'pengaturan'],
        'staf' => ['lihat', 'tulis'],
        'pembaca' => ['lihat'],
    ];

    private static ?PDO $pdo = null;
    private static ?array $cache = null;

    /** Kosongkan cache pengguna (dan override DB) — dipakai tes. */
    public static function reset(): void { self::$pdo = null; self::$cache = null; }

    /** Buang cache pengguna saja, memaksa baca ulang dari DB. */
    public static function forget(): void { self::$cache = null; }

    private static function start(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE && !defined('APP_TESTING')) {
            ini_set('session.gc_maxlifetime', '28800'); // 8 jam, agar isian tidak hilang karena sesi cepat habis
            session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => is_https($_SERVER)]);
            session_start();
        }
    }

    public static function attempt(string $username, string $password, ?PDO $pdo = null): bool
    {
        self::start();
        $pdo ??= Db::pdo();
        self::$pdo = $pdo; self::$cache = null;
        if (self::isLocked($username, $pdo)) return false;
        $st = $pdo->prepare('SELECT * FROM users WHERE username = ?');
        $st->execute([$username]);
        $u = $st->fetch();
        if (!$u || !password_verify($password, $u['password_hash'])) {
            $pdo->prepare('INSERT INTO login_attempts(username, at) VALUES(?, ?)')->execute([strtolower($username), time()]);
            return false;
        }
        $pdo->prepare('DELETE FROM login_attempts WHERE username = ?')->execute([strtolower($username)]);
        if (session_status() === PHP_SESSION_ACTIVE) session_regenerate_id(true);
        $_SESSION['uid'] = (int)$u['id'];
        return true;
    }

    /** Pengguna saat ini, dibaca dari DB (sekali per request) agar perubahan peran/hapus langsung berlaku. */
    public const MAX_ATTEMPTS = 5;
    public const LOCK_SECONDS = 900;

    /** Dikunci bila ≥5 percobaan gagal dalam 15 menit terakhir untuk username tsb. */
    public static function isLocked(string $username, ?PDO $pdo = null): bool
    {
        $st = ($pdo ?? self::$pdo ?? Db::pdo())->prepare('SELECT COUNT(*) FROM login_attempts WHERE username = ? AND at > ?');
        $st->execute([strtolower($username), time() - self::LOCK_SECONDS]);
        return (int)$st->fetchColumn() >= self::MAX_ATTEMPTS;
    }

    /** Akun bawaan `admin` masih memakai sandi awal. */
    public static function usingDefaultPassword(): bool
    {
        $u = self::user();
        if (!$u || $u['username'] !== 'admin') return false;
        $st = (self::$pdo ?? Db::pdo())->prepare('SELECT password_hash FROM users WHERE id = ?'); $st->execute([$u['id']]);
        return password_verify('admin123', (string)$st->fetchColumn());
    }

    public static function user(): ?array
    {
        self::start();
        $uid = $_SESSION['uid'] ?? null;
        if (!$uid) return null;
        if (self::$cache !== null && (int)self::$cache['id'] === (int)$uid) return self::$cache;
        $st = (self::$pdo ?? Db::pdo())->prepare('SELECT id, nama, username, role FROM users WHERE id = ?');
        $st->execute([$uid]);
        $u = $st->fetch();
        if (!$u) { unset($_SESSION['uid']); self::$cache = null; return null; }
        return self::$cache = $u;
    }

    public static function logout(): void
    {
        self::start();
        self::$cache = null;
        $_SESSION = [];
        if (session_status() === PHP_SESSION_ACTIVE) session_destroy();
    }

    public static function can(string $aksi): bool
    {
        $u = self::user();
        return $u !== null && in_array($aksi, self::PERMS[$u['role']] ?? [], true);
    }

    public static function require(string $aksi): void
    {
        if (self::user() === null) redirect('/login');
        if (!self::can($aksi)) abort(403, 'Anda tidak memiliki akses.');
    }

    public static function csrfToken(): string
    {
        self::start();
        return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }

    public static function checkCsrf(): void
    {
        $sent = $_POST['_csrf'] ?? '';
        if (!is_string($sent) || $sent === '' || !hash_equals(self::csrfToken(), $sent)) abort(419, 'Token CSRF tidak valid.');
    }
}
