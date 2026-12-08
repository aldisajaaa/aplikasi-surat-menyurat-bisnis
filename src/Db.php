<?php
declare(strict_types=1);

final class Db
{
    /** Override lokasi database (dipakai tes). */
    public static ?string $default = null;

    public static function pdo(?string $path = null): PDO
    {
        $path ??= self::$default ?? APP_ROOT . '/storage/app.sqlite';
        if ($path !== ':memory:' && !is_dir(dirname($path))) mkdir(dirname($path), 0775, true);
        $pdo = new PDO('sqlite:' . $path);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA foreign_keys = ON');
        return $pdo;
    }

    public static function migrate(PDO $pdo): void
    {
        $pdo->exec("
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL,
            username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('super_admin','staf','pembaca')));
        CREATE TABLE IF NOT EXISTS divisi(id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL UNIQUE);
        CREATE TABLE IF NOT EXISTS jenis_surat(id INTEGER PRIMARY KEY AUTOINCREMENT, nama TEXT NOT NULL UNIQUE);
        CREATE TABLE IF NOT EXISTS klasifikasi(id INTEGER PRIMARY KEY AUTOINCREMENT, kode TEXT NOT NULL UNIQUE, nama TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS surat(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            arah TEXT NOT NULL CHECK(arah IN ('masuk','keluar')),
            nomor TEXT NOT NULL, tanggal TEXT NOT NULL, pihak TEXT NOT NULL, perihal TEXT NOT NULL,
            klasifikasi_id INTEGER NOT NULL REFERENCES klasifikasi(id),
            divisi_id INTEGER NOT NULL REFERENCES divisi(id),
            jenis_id INTEGER NOT NULL REFERENCES jenis_surat(id),
            lampiran TEXT, nama_lampiran TEXT,
            dibuat_oleh INTEGER NOT NULL REFERENCES users(id),
            created_at TEXT NOT NULL,
            UNIQUE(arah, nomor));
        CREATE TABLE IF NOT EXISTS login_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, at INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS idx_login_attempts ON login_attempts(username, at);
        CREATE TABLE IF NOT EXISTS dokumen(
            id INTEGER PRIMARY KEY AUTOINCREMENT, judul TEXT NOT NULL,
            klasifikasi_id INTEGER NOT NULL REFERENCES klasifikasi(id),
            file TEXT NOT NULL, nama_asli TEXT, keterangan TEXT,
            diunggah_oleh INTEGER NOT NULL REFERENCES users(id),
            created_at TEXT NOT NULL);
        ");
    }

    public static function seed(PDO $pdo): void
    {
        foreach (['Sekretariat', 'Bisnis', 'Umum'] as $n) $pdo->prepare('INSERT OR IGNORE INTO divisi(nama) VALUES(?)')->execute([$n]);
        foreach (['Undangan', 'Pemberitahuan', 'Permohonan', 'Penawaran'] as $n) $pdo->prepare('INSERT OR IGNORE INTO jenis_surat(nama) VALUES(?)')->execute([$n]);
        foreach ([['100', 'Umum'], ['200', 'Bisnis']] as [$k, $n]) $pdo->prepare('INSERT OR IGNORE INTO klasifikasi(kode,nama) VALUES(?,?)')->execute([$k, $n]);
        $pdo->prepare('INSERT OR IGNORE INTO users(nama,username,password_hash,role) VALUES(?,?,?,?)')
            ->execute(['Super Admin', 'admin', password_hash('admin123', PASSWORD_DEFAULT), 'super_admin']);
    }
}
