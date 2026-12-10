# ASAMURAT — Aplikasi Sederhana Manajemen Surat

Aplikasi surat masuk/keluar, Buku Agenda (rekap cetak per periode), dan arsip Dokumen untuk satu tim kecil Divisi Bisnis, dengan tiga peran (Super Admin, Staf, Pembaca).

| Lokasi | Isi |
|---|---|
| `src/`, `public/`, `test/`, `wrangler.jsonc` | **Versi Cloudflare** (yang di-deploy): TypeScript + Hono (JSX di server), D1 (SQLite) untuk data **dan lampiran** (dipecah per potongan). |
| `varian-r2/` | Salinan berkas varian lampiran di **R2** (tidak ikut build/tes); cara kembali ke R2 ada di `varian-r2/README.md`. |
| `php-app/` | Versi PHP + SQLite (86 tes). Butuh server PHP dengan disk persisten. **Disimpan untuk masa depan** (VPS/hosting PHP); lihat `php-app/README.md`. Tidak dipakai oleh Worker. |
| `docs/superpowers/` | Rancangan dan rencana kerja kedua versi. |

## Menjalankan lokal (Worker)

Butuh Node.js 20+.

```bash
npm i --legacy-peer-deps      # .npmrc sudah memuat legacy-peer-deps=true
printf 'ADMIN_PASSWORD=ganti-dengan-sandi-anda\n' > .dev.vars   # file ini diabaikan git
npx wrangler dev --local      # D1 lokal (tanpa login Cloudflare)
npm test                      # 181 tes (Vitest + workerd)
npx tsc --noEmit              # pemeriksaan tipe
```

Buka alamat yang dicetak wrangler, masuk dengan `admin` + nilai `ADMIN_PASSWORD`.

## Deploy ke Cloudflare

Belum pernah dijalankan di akun Cloudflare sungguhan oleh pembuatnya (lingkungan pengembangan tidak punya akses ke akun). Yang sudah diverifikasi: seluruh tes, `npx wrangler deploy --dry-run`, dan `wrangler dev --local`. Langkah di bawah adalah rencana yang **perlu Anda cek saat pertama kali**.

1. **D1**: buat database bernama `aplikasi-surat-menyurat-bisnis` (Dashboard → Storage & Databases → D1, atau `npx wrangler d1 create aplikasi-surat-menyurat-bisnis`). Bila wrangler/Workers Builds tidak menautkannya otomatis, tambahkan `"database_id": "<id>"` pada `d1_databases` di `wrangler.jsonc`.
2. **R2 tidak diperlukan** pada varian ini (lampiran disimpan di D1). Perhatikan ukuran database D1 karena lampiran ikut masuk; batas dan harga D1 perlu Anda cek di dokumentasi Cloudflare.
3. **Secret `ADMIN_PASSWORD`** (minimal 8 karakter, **jangan** ditulis di repo): `npx wrangler secret put ADMIN_PASSWORD`, atau Dashboard → Workers → aplikasi-surat-menyurat-bisnis → Settings → Variables and Secrets. Tanpa secret ini halaman login menampilkan pesan bahwa aplikasi belum dikonfigurasi.
4. **Workers Builds** (repo ini sudah ditautkan): Build command `npm ci`, Deploy command `npx wrangler deploy`. Deploy berjalan saat ada push ke branch produksi (`main`).
5. **Login pertama**: `admin` + sandi dari secret. Akun admin dibuat otomatis hanya bila tabel pengguna masih kosong. Setelah itu buat pengguna lain di Pengaturan → Pengguna.

Skema tabel dibuat otomatis (`CREATE TABLE IF NOT EXISTS`) pada permintaan pertama; data referensi awal (Divisi, Jenis Surat, Klasifikasi) diisi sekali.

## Peran
| Peran | Hak |
|---|---|
| Super Admin | Semua menu, kelola Pengguna & Referensi, hapus data |
| Staf | Lihat, tambah, ubah surat/dokumen; tidak bisa hapus; tanpa menu Pengaturan |
| Pembaca | Hanya lihat, unduh lampiran, cetak Buku Agenda |

## Catatan teknis dan keamanan
- Lampiran: pdf, jpg, png, doc, docx, xls, xlsx; maks. **2 MB**; tipe dicek dari isi file (magic number), bukan hanya ekstensi; kunci berkas acak. Lampiran disimpan di tabel `berkas_chunk` (base64, potongan 256 KB per baris); batas ukuran baris D1 yang sebenarnya belum diuji di Cloudflare (tes lokal memakai SQLite biasa).
- Sandi di-hash PBKDF2-SHA256 (100.000 iterasi, batas iterasi Workers). Sesi disimpan di D1 (token di-hash), berlaku 8 jam; peran pengguna dibaca dari DB tiap permintaan. Login dikunci 15 menit setelah 5 percobaan gagal per username. Semua POST memakai token CSRF; cookie `HttpOnly; Secure; SameSite=Lax`.
- HTTPS disediakan Cloudflare. Aplikasi ini **belum diaudit keamanannya**.
- Tanggal "bulan ini" dan waktu cetak memakai zona WIB (Asia/Jakarta).
