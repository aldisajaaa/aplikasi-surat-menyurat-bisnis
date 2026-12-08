<?php
declare(strict_types=1);

final class Auth
{
    private const PERMS = [
        'super_admin' => ['lihat', 'tulis', 'hapus', 'pengaturan'],
        'staf' => ['lihat', 'tulis'],
        'pembaca' => ['lihat'],
    ];

    private static function start(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE && !defined('APP_TESTING')) {
            session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
            session_start();
        }
    }

    public static function attempt(string $username, string $password, ?PDO $pdo = null): bool
    {
        self::start();
        $pdo ??= Db::pdo();
        $st = $pdo->prepare('SELECT * FROM users WHERE username = ?');
        $st->execute([$username]);
        $u = $st->fetch();
        if (!$u || !password_verify($password, $u['password_hash'])) return false;
        if (session_status() === PHP_SESSION_ACTIVE) session_regenerate_id(true);
        unset($u['password_hash']);
        $_SESSION['user'] = $u;
        return true;
    }

    public static function user(): ?array { self::start(); return $_SESSION['user'] ?? null; }

    public static function logout(): void
    {
        self::start();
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
