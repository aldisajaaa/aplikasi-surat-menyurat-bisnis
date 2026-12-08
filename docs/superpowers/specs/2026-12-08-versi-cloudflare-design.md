# Versi Cloudflare (Workers) — Design

Status: disetujui pengguna (2026-12-08), cara A.

## Tujuan
Menjalankan aplikasi surat menyurat di Cloudflare untuk sementara. Fitur, peran, dan tampilan **sama** dengan `php-app/` (spec: `2026-12-08-aplikasi-surat-menyurat-design.md`, termasuk revisi review: lampiran 2 MB, filter, kunci login, halaman galat, dst). Versi PHP + SQLite disimpan di `php-app/` untuk masa depan (VPS/hosting PHP) dan tidak diubah.

## Non-goals
Migrasi data (belum ada data hidup), menghapus versi PHP, fitur baru di luar paritas, domain kustom.

## Approaches
- A. Tulis ulang ke TypeScript di Workers (DIPILIH): Hono + D1 + R2. Trade-off: penulisan ulang besar, tes ditulis ulang.
- B. PHP via WebAssembly: eksperimental, penyimpanan tidak beres. Ditolak.
- C. Cloudflare Containers menjalankan PHP: disk sementara, data hilang. Ditolak.

## Keputusan teknis (dari Claude, disetujui pengguna pada poin 1–2)
1. Stack: TypeScript, Hono (render HTML sisi server dengan `hono/jsx`, auto-escape), D1 (database), R2 (lampiran), Workers Static Assets untuk CSS/JS (disalin dari `php-app/public/assets`).
2. Sandi admin awal dari secret `ADMIN_PASSWORD` (diisi pengguna di dashboard Cloudflare); **tidak ada sandi bawaan di kode**. Admin dibuat saat permintaan pertama bila tabel users kosong. Tanpa secret, halaman login menampilkan pesan konfigurasi yang jelas.
3. Hash sandi: PBKDF2-SHA256 (WebCrypto; bcrypt tidak tersedia). Format `pbkdf2$<iter>$<salt>$<hash>`; iterasi default 100000 (batas Workers diasumsikan; dicek saat membangun).
4. Sesi: token acak disimpan sebagai hash di tabel `sessions` (D1), kedaluwarsa 8 jam; cookie HttpOnly, Secure, SameSite=Lax. Pengguna dimuat dari DB tiap permintaan (peran/hapus langsung berlaku). Token CSRF terikat sesi. Kunci login: 5 gagal / 15 menit per username.
5. Skema: tabel sama dengan versi PHP + `sessions`, `login_attempts`. Dibuat lewat SQL idempoten yang dijalankan saat cold start (tanpa langkah migrasi saat deploy, karena deploy dilakukan integrasi Workers Builds tanpa perintah tambahan).
6. Lampiran di R2, maks 2 MB, tipe dicek dari byte awal file (pdf, jpg, png, OLE2 untuk doc/xls, zip untuk docx/xlsx) + ekstensi whitelist; kunci R2 acak; unduh lewat Worker dengan cek login, `nosniff`, Content-Disposition aman.
7. Lokasi: Worker di **root repositori** (`package.json`, `wrangler.jsonc`, `src/`, `public/`) agar integrasi Workers Builds yang sudah tersambung menemukannya. Nama Worker `aplikasi-surat-menyurat-bisnis` (sama dengan integrasi yang ada).
8. Tes: Vitest; utamakan `@cloudflare/vitest-pool-workers` (D1/R2 lokal). Bila tidak bisa dipasang/dijalankan di sandbox, builder memutuskan pengganti dan mencatat ruling.
9. Binding: `DB` (D1), `UPLOADS` (R2), secret `ADMIN_PASSWORD`. `wrangler.jsonc` tanpa `database_id` agar wrangler dapat membuat otomatis; bila ternyata tidak didukung, pengguna membuat D1/R2 di dashboard dan memberi ID D1 (bukan rahasia).

## Deploy & batas
Agen tidak bisa menjangkau API/dashboard Cloudflare (diblokir) dan tidak punya kredensial. Deploy = merge ke `main`, lalu Workers Builds membangun dan men-deploy. Hasil live tidak bisa diverifikasi agen; pengguna membagikan URL/log bila gagal. Cloudflare R2 mungkin perlu diaktifkan di akun (bisa memerlukan metode pembayaran) — perlu dicek pengguna.

## Diserahkan ke builder
Struktur modul, nama komponen JSX, detail SQL, pemilihan versi paket, gaya kode.
