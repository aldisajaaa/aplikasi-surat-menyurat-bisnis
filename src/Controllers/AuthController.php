<?php
declare(strict_types=1);

final class AuthController
{
    public static function form(): void
    {
        if (Auth::user()) redirect('/');
        view('auth/login', ['layout' => false, 'error' => flash()['msg'] ?? null, 'username' => '']);
    }

    public static function login(): void
    {
        $u = trim((string)($_POST['username'] ?? ''));
        if (Auth::isLocked($u)) { view('auth/login', ['layout' => false, 'error' => 'Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.', 'username' => $u]); return; }
        if (Auth::attempt($u, (string)($_POST['password'] ?? ''))) redirect('/');
        view('auth/login', ['layout' => false, 'error' => 'Username atau sandi salah.', 'username' => $u]);
    }

    public static function logout(): void { Auth::logout(); redirect('/login'); }
}
