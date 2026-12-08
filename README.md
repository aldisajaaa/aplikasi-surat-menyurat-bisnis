# Aplikasi Surat Menyurat Bisnis

Aplikasi web untuk satu tim kecil Divisi Bisnis: mencatat surat masuk dan surat keluar, mengarsipkan dokumen, dan mencetak Buku Agenda per periode. **Belum di-deploy** — dijalankan lokal saja.

## Menjalankan
Butuh PHP 8.1+ dengan ekstensi `pdo_sqlite`, `fileinfo`, `mbstring`. Tanpa Composer/npm.

```bash
php -d upload_max_filesize=6M -d post_max_size=8M -S 127.0.0.1:8080 -t public
```

Batas bawaan PHP (`upload_max_filesize=2M`) lebih kecil dari batas lampiran aplikasi (5 MB), jadi dua opsi `-d` di atas perlu dipakai.

Buka http://127.0.0.1:8080. Database SQLite dibuat otomatis di `storage/app.sqlite`; lampiran disimpan di `storage/uploads/` (keduanya diabaikan git).

**Akun awal:** `admin` / `admin123` (Super Admin). **Segera ganti sandi ini** lewat menu Pengaturan → Pengguna sebelum dipakai untuk data sungguhan.

## Peran
| Peran | Hak |
|---|---|
| Super Admin | Semua menu, kelola Pengguna & Referensi, hapus data |
| Staf | Lihat, tambah, dan ubah surat/dokumen; tidak bisa hapus dan tidak punya menu Pengaturan |
| Pembaca | Hanya melihat, mengunduh lampiran, dan mencetak Buku Agenda |

## Menu
Dashboard · Pengaturan (Pengguna, Referensi: Divisi, Jenis Surat, Klasifikasi Surat) · Menu Utama (Surat Masuk, Surat Keluar, Buku Agenda, Dokumen).
Dokumen = arsip unggahan file (judul, keterangan, file) dengan pilihan klasifikasi dari tabel Klasifikasi Surat.

## Lampiran
pdf, jpg, png, doc, docx, xls, xlsx; maksimal 5 MB. Tipe dicek dari isi file, bukan hanya ekstensi. Pastikan `upload_max_filesize` ≥ 5M dan `post_max_size` > 5M (di `php -S` lewat opsi `-d`, di server lain lewat php.ini) dan folder `storage/` dapat ditulis.

## Tes
```bash
php tests/run.php
```
Runner tes sederhana tanpa dependensi (PHPUnit tidak dipakai).

## Struktur
`public/` front controller + aset · `config/routes.php` rute · `src/` model, Auth, Router, Upload · `src/Controllers/` · `views/` · `tests/` · `docs/superpowers/` rancangan dan rencana kerja.

## Catatan keamanan
Sandi di-hash (`password_hash`), semua POST dilindungi token CSRF, query berparameter, output di-escape. Aplikasi ini belum diaudit; tidak ada pembatasan percobaan login (rate limit) dan tidak ada HTTPS bawaan — pasang di belakang HTTPS bila dipakai di jaringan.
