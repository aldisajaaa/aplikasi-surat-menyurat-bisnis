# Aplikasi Surat Menyurat Bisnis

Aplikasi web untuk satu tim kecil Divisi Bisnis: mencatat surat masuk dan surat keluar, mengarsipkan dokumen, dan mencetak Buku Agenda per periode. **Belum di-deploy** — dijalankan lokal saja.

## Menjalankan
Butuh PHP 8.1+ dengan ekstensi `pdo_sqlite`, `fileinfo`, `mbstring`. Tanpa Composer/npm.

```bash
php -S 127.0.0.1:8080 -t public
```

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
pdf, jpg, png, doc, docx, xls, xlsx; maksimal **2 MB** (sama dengan batas bawaan PHP `upload_max_filesize=2M`, jadi tidak perlu pengaturan khusus). Tipe dicek dari isi file, bukan hanya ekstensi. Pastikan folder `storage/` dapat ditulis. Bila `upload_max_filesize` di server Anda lebih kecil dari 2M, lampiran akan ditolak dengan pesan ukuran.

## Tes
```bash
php tests/run.php
```
Runner tes sederhana tanpa dependensi (PHPUnit tidak dipakai).

## Struktur
`public/` front controller + aset · `config/routes.php` rute · `src/` model, Auth, Router, Upload · `src/Controllers/` · `views/` · `tests/` · `docs/superpowers/` rancangan dan rencana kerja.

## Catatan keamanan
Sandi di-hash (`password_hash`), semua POST dilindungi token CSRF, query berparameter (karakter `%`/`_` pada pencarian di-escape), output di-escape. Login dikunci 15 menit setelah 5 percobaan gagal untuk username yang sama. Peran pengguna dibaca dari database pada setiap permintaan, sehingga perubahan peran/penghapusan langsung berlaku. Cookie sesi bertanda `secure` otomatis bila diakses lewat HTTPS. Dashboard memperingatkan bila akun `admin` masih memakai sandi bawaan. Aplikasi ini belum diaudit dan tidak menyediakan HTTPS sendiri — pasang di belakang HTTPS bila dipakai di jaringan.
