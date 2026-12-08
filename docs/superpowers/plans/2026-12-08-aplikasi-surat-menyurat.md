# Aplikasi Surat Menyurat Bisnis Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi web surat masuk/keluar + Buku Agenda untuk tim kecil Divisi Bisnis, dengan UI dan menu seperti screenshot referensi.

**Architecture:** PHP 8.3 polos tanpa framework dan tanpa paket Composer. Satu front controller (`public/index.php`) + router kecil, PDO SQLite, view PHP dengan layout bersama, CSS tulisan tangan (tanpa CDN/unduhan). Tes memakai runner PHP sendiri (`tests/run.php`) karena PHPUnit tidak dipasang.

**Tech Stack:** PHP 8.3 (pdo_sqlite, fileinfo, mbstring), SQLite, CSS/JS vanilla.

**Spec:** `docs/superpowers/specs/2026-12-08-aplikasi-surat-menyurat-design.md`

## Global Constraints

- Tanpa deploy apa pun; semua di repositori ini, commit ke branch `claude/great-bardeen-vkf9mq`.
- Tanpa dependensi Composer/npm; tanpa memuat aset dari internet.
- Bahasa UI: Indonesia. Judul halaman format "Modul - Subjudul" (mis. "Divisi - Daftar Divisi") + breadcrumb.
- Peran persis: `super_admin`, `staf`, `pembaca`. Hanya super_admin: menu Pengaturan, hapus. Staf: tambah/ubah surat. Pembaca: lihat/cetak.
- Referensi awal Divisi: Sekretariat, Bisnis, Umum. Akun awal: `admin` / `admin123` (super_admin; tampilkan peringatan ganti sandi di README).
- Lampiran: pdf, jpg, png, doc(x), xls(x); maks 2 MB; disimpan di `storage/uploads/` dengan nama acak; dicek lewat finfo, bukan ekstensi saja.
- Sandi `password_hash`; CSRF token di semua POST; query berparameter; semua output di-escape lewat `e()`.
- Logo: teks sederhana, jangan salin logo pihak lain.

## Review Focus

- Tanggal tidak valid / format salah di form surat atau periode agenda → pesan error, bukan crash.
- Periode agenda dengan "dari" > "sampai", atau tanpa data → pesan jelas / tabel kosong "Tidak ada data".
- Upload file palsu (ekstensi .pdf isi lain), terlalu besar, atau nama berisi `../` → ditolak, tidak tersimpan.
- Hapus divisi/jenis/klasifikasi yang masih dipakai surat → ditolak dengan pesan, surat tidak rusak.
- Nomor surat ganda untuk jenis (masuk/keluar) yang sama → ditolak; karakter HTML di perihal tampil sebagai teks (XSS).
- Pengguna menghapus dirinya sendiri / super_admin terakhir → ditolak.

---

## File Structure

```
public/index.php          front controller + routes
public/assets/app.css, app.js
src/Db.php                koneksi PDO, migrate(), seed()
src/Router.php            add(method, path, handler); dispatch()
src/Auth.php              login/logout/user()/can()/csrf
src/helpers.php           e(), view(), redirect(), flash(), paginate()
src/Upload.php            simpan lampiran tervalidasi
src/Controllers/          ReferensiController, PenggunaController, SuratController, AgendaController, DashboardController, AuthController
views/layout.php, views/partials/{sidebar,table_tools,pagination}.php, views/<modul>/*.php
tests/run.php + tests/*Test.php
storage/ (gitignored: app.sqlite, uploads/)
```

### Task 1: Fondasi — router, DB, runner tes

**Files:** Create `src/Db.php`, `src/Router.php`, `src/helpers.php`, `public/index.php`, `tests/run.php`, `tests/DbTest.php`, `tests/RouterTest.php`, `.gitignore`.

**Interfaces:**
- Produces: `Db::pdo(?string $path = null): PDO` (path default `storage/app.sqlite`, `:memory:` untuk tes); `Db::migrate(PDO): void`; `Db::seed(PDO): void`; `Router::add(string $method, string $path, callable $h): void`, `Router::dispatch(string $method, string $uri): void` (path param `{id}` diteruskan ke handler sebagai array); `e(?string): string`; `view(string $name, array $data=[]): void`; `redirect(string $to): never`; `flash(?string $msg=null, string $type='success')`; test runner: `tests/run.php` menjalankan semua `tests/*Test.php` yang memanggil `test(string $name, callable $fn)` dan `assertEq($a,$b)`/`assertTrue($c)`; exit code ≠ 0 bila ada gagal.
- Tabel (migrate): `users(id, nama, username UNIQUE, password_hash, role)`, `divisi(id, nama UNIQUE)`, `jenis_surat(id, nama UNIQUE)`, `klasifikasi(id, kode, nama)`, `surat(id, arah CHECK in ('masuk','keluar'), nomor, tanggal, pihak, perihal, klasifikasi_id, divisi_id, jenis_id, lampiran, dibuat_oleh, created_at, UNIQUE(arah, nomor))`, foreign keys ON.

- [ ] **Step 1:** Tulis `tests/run.php` dan `DbTest`: migrate di `:memory:` membuat semua tabel; seed menghasilkan 3 divisi (Sekretariat, Bisnis, Umum) dan user `admin` dengan `password_verify('admin123', hash)` true; seed dipanggil dua kali tidak menggandakan data.
- [ ] **Step 2:** Tulis `RouterTest`: `/surat-masuk/5/edit` cocok dengan `/surat-masuk/{id}/edit` memberi `['id'=>'5']`; method salah / path tak dikenal → handler 404.
- [ ] **Step 3:** Jalankan `php tests/run.php` — Expected: FAIL (kelas belum ada).
- [ ] **Step 4:** Implementasikan `Db`, `Router`, `helpers.php`; `public/index.php` memuat src dan dispatch; seed isi Jenis Surat awal (Undangan, Pemberitahuan, Permohonan, Penawaran) dan Klasifikasi awal (`100 Umum`, `200 Bisnis`).
- [ ] **Step 5:** `php tests/run.php` — Expected: semua PASS. Commit `feat: fondasi router dan database`.

### Task 2: Autentikasi, peran, CSRF

**Files:** Create `src/Auth.php`, `src/Controllers/AuthController.php`, `views/auth/login.php`, `tests/AuthTest.php`; Modify `public/index.php`.

**Interfaces:**
- Consumes: `Db::pdo()`, `view()`, `redirect()`, `flash()`.
- Produces: `Auth::attempt(string $username, string $password): bool`; `Auth::user(): ?array`; `Auth::logout(): void`; `Auth::can(string $aksi): bool` dengan aksi `'lihat'|'tulis'|'hapus'|'pengaturan'`; `Auth::require(string $aksi): void` (belum login → redirect `/login`; tidak berhak → 403); `Auth::csrfToken(): string`; `Auth::checkCsrf(): void` (abort 419 bila salah). Route: `GET/POST /login`, `POST /logout`.

- [ ] **Step 1:** `AuthTest`: attempt benar/salah; matriks `can()` untuk 3 peran (super_admin semua; staf lihat+tulis; pembaca lihat saja); `checkCsrf` menolak token salah.
- [ ] **Step 2:** Jalankan tes — Expected: FAIL.
- [ ] **Step 3:** Implementasikan `Auth` (session; regenerate id saat login) dan halaman login. Semua route selain `/login` memanggil `Auth::require('lihat')`; setiap POST memanggil `checkCsrf()`.
- [ ] **Step 4:** Tes PASS. Commit `feat: login, peran, csrf`.

### Task 3: Layout UI sesuai screenshot

**Files:** Create `views/layout.php`, `views/partials/sidebar.php`, `views/partials/table_tools.php`, `views/partials/pagination.php`, `public/assets/app.css`, `public/assets/app.js`, `tests/PaginateTest.php`; Modify `src/helpers.php`.

**Interfaces:**
- Produces: `paginate(PDO $pdo, string $sqlCount, string $sqlRows, array $params, int $page, int $perPage): array{rows:array,total:int,page:int,pages:int,from:int,to:int}`; `view()` membungkus ke layout dengan data `title`, `subtitle`, `breadcrumb` (array label).
- Sidebar: Dashboard; heading PENGATURAN (Pengguna, Referensi ▸ Divisi/Jenis Surat/Klasifikasi Surat) hanya untuk super_admin; heading MENU UTAMA (Surat Masuk ▸ Daftar/Tambah, Surat Keluar ▸ Daftar/Tambah, Buku Agenda ▸ Rekap, Dokumen). Item aktif disorot; submenu bisa buka-tutup; tombol collapse sidebar; header dengan nama + peran pengguna dan tombol tema terang/gelap (disimpan di localStorage).
- Partial tabel: tombol Tambah (ikon + teks, biru), input "Filter" (`q`), pilihan "Show" (10/25/50), tabel dengan kolom NO., aksi edit (oranye) / hapus (merah, konfirmasi), teks "Showing X to Y of Z entries", Previous/halaman/Next.

- [ ] **Step 1:** `PaginateTest` (DB memori): 25 baris, perPage 10 → pages 3; halaman 2 from=11 to=20; page di luar rentang di-clamp; page non-angka → 1; total 0 → from=0,to=0.
- [ ] **Step 2:** Tes FAIL → implementasikan `paginate()`, layout, partial, CSS (sidebar gelap `#222b3a`, aksen `#5b6bc0`, tabel dan kartu putih, responsif ≤768px sidebar jadi laci), JS.
- [ ] **Step 3:** Tes PASS. Verifikasi visual: jalankan `php -S 127.0.0.1:8080 -t public`, ambil screenshot dengan Playwright (sudah terpasang) dari halaman contoh dan bandingkan dengan screenshot referensi. Commit `feat: layout dan komponen UI`.

### Task 4: Referensi (Divisi, Jenis Surat, Klasifikasi)

**Files:** Create `src/Controllers/ReferensiController.php`, `views/referensi/{index,form}.php`, `tests/ReferensiTest.php`; Modify `public/index.php`.

**Interfaces:**
- Consumes: `paginate()`, `Auth::require()`.
- Produces: `ReferensiController` generik diparameterkan `(table, label, fields)`; rute `/referensi/{divisi|jenis|klasifikasi}` (daftar `?q=&per=&page=`), `/create`, `/{id}/edit`, `POST` simpan/ubah, `POST /{id}/delete`. Kolom daftar divisi/jenis: NO., NAMA KATEGORI, AKSI; klasifikasi: NO., KODE, NAMA, AKSI. Hanya super_admin.

- [ ] **Step 1:** Tes (layer model, tanpa HTTP): tambah nama kosong ditolak; nama ganda ditolak; hapus divisi yang dipakai surat ditolak dengan pesan; hapus yang tidak dipakai berhasil; filter `q` memfilter.
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: modul referensi`.

### Task 5: Pengguna

**Files:** Create `src/Controllers/PenggunaController.php`, `views/pengguna/{index,form}.php`, `tests/PenggunaTest.php`.

**Interfaces:** Consumes `Auth`, `paginate`. Produces rute `/pengguna` CRUD (super_admin saja); form: nama, username, peran, sandi (wajib saat buat; kosong saat ubah = tidak berubah; min. 8 karakter).

- [ ] **Step 1:** Tes: username ganda ditolak; sandi <8 ditolak; sandi tersimpan sebagai hash; hapus diri sendiri ditolak; menurunkan/menghapus super_admin terakhir ditolak.
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: modul pengguna`.

### Task 6: Surat Masuk & Surat Keluar + lampiran

**Files:** Create `src/Upload.php`, `src/Controllers/SuratController.php`, `views/surat/{index,form,show}.php`, `tests/UploadTest.php`, `tests/SuratTest.php`; Modify `public/index.php`.

**Interfaces:**
- Produces: `Upload::save(array $file): ?string` (mengembalikan nama file acak, melempar `InvalidArgumentException` bila tipe/ukuran salah; `null` bila tidak ada file); `Upload::delete(string $name): void` (hanya basename). `SuratController` untuk `arah` `masuk|keluar`; rute `/surat-masuk` dan `/surat-keluar` (daftar, create, `{id}` detail, `{id}/edit`, simpan, `{id}/delete`, `{id}/lampiran` unduh lewat PHP dengan cek login). Kolom daftar: NO., NOMOR SURAT, TANGGAL, PENGIRIM/TUJUAN, PERIHAL, JENIS, DIVISI, LAMPIRAN, AKSI. Filter `q` mencari nomor/pihak/perihal. Tulis butuh `tulis`, hapus butuh `hapus`.
- Validasi: semua field wajib kecuali lampiran; tanggal `Y-m-d` valid via `DateTime::createFromFormat` + cek error; klasifikasi/divisi/jenis harus ada di tabel.

- [ ] **Step 1:** `UploadTest`: PDF asli diterima; file teks bernama `x.pdf` ditolak; >2 MB ditolak; nama `../../x.pdf` tidak keluar dari folder; `delete('../../etc')` tidak menghapus di luar uploads.
- [ ] **Step 2:** `SuratTest`: simpan surat valid; tanggal `2026-02-30` ditolak; nomor ganda per arah ditolak tapi boleh beda arah; perihal `<script>` tampil ter-escape di HTML hasil `view()`; hapus surat menghapus file lampiran; pembaca tidak bisa tulis.
- [ ] **Step 3:** FAIL → implementasi → PASS. Commit `feat: surat masuk, surat keluar, lampiran`.

### Task 7: Buku Agenda (rekap cetak)

**Files:** Create `src/Controllers/AgendaController.php`, `views/agenda/index.php`, `public/assets/print.css` (atau `@media print` di app.css), `tests/AgendaTest.php`.

**Interfaces:** Produces `AgendaController::rekap(PDO, string $dari, string $sampai, string $arah): array{rows:array,error:?string}` dengan `$arah` `masuk|keluar|semua`; rute `GET /buku-agenda?dari=&sampai=&arah=`; tombol "Cetak" (`window.print()`); tampilan cetak menyembunyikan sidebar/header/form dan menampilkan judul "Buku Agenda", periode, dan tanggal cetak. Urut tanggal naik lalu nomor. Kolom: NO., TANGGAL, ARAH, NOMOR SURAT, PENGIRIM/TUJUAN, PERIHAL, KLASIFIKASI, DIVISI. Default periode: bulan berjalan.

- [ ] **Step 1:** Tes: rentang inklusif di kedua ujung; filter arah; `dari > sampai` → `error` terisi dan rows kosong; tanggal salah → error; tanpa data → rows kosong tanpa error.
- [ ] **Step 2:** FAIL → implementasi → PASS. Verifikasi cetak: Playwright `page.pdf()` dari halaman agenda, pastikan sidebar tidak muncul. Commit `feat: buku agenda`.

### Task 8: Dokumen (arsip upload + klasifikasi)

**Files:** Create `src/Controllers/DokumenController.php`, `views/dokumen/{index,form}.php`, `tests/DokumenTest.php`; Modify `public/index.php`, `src/Db.php` (tabel), `views/partials/sidebar.php` (menu).

**Interfaces:** Consumes `Upload::save/delete` (Task 6), `paginate`, tabel `klasifikasi`. Produces tabel `dokumen(id, judul, klasifikasi_id NOT NULL, file NOT NULL, nama_asli, keterangan, diunggah_oleh, created_at)`; rute `/dokumen` (daftar `?q=&per=&page=`, filter juga `?klasifikasi=`), `/dokumen/create`, `POST /dokumen`, `/dokumen/{id}/edit`, `POST /dokumen/{id}`, `POST /dokumen/{id}/delete`, `GET /dokumen/{id}/unduh`. Form: Judul, Klasifikasi (dropdown dari tabel klasifikasi), Keterangan, File (wajib saat buat, opsional saat ubah). Kolom daftar: NO., JUDUL, KLASIFIKASI, FILE, DIUNGGAH, AKSI. Tulis butuh `tulis`, hapus butuh `hapus`. Menu sidebar "Dokumen" di MENU UTAMA.

- [ ] **Step 1:** `DokumenTest`: simpan dokumen valid; tanpa file saat buat ditolak; klasifikasi tidak ada ditolak; judul kosong ditolak; file palsu ditolak; hapus dokumen menghapus file; ganti file menghapus file lama; pembaca tidak bisa tulis; filter klasifikasi bekerja.
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: modul dokumen`.

### Task 9: Dashboard, README, verifikasi menyeluruh

**Files:** Create `src/Controllers/DashboardController.php`, `views/dashboard.php`, `README.md` (timpa), `tests/SmokeTest.php`.

**Interfaces:** Dashboard: kartu jumlah surat masuk/keluar bulan ini dan total, 5 surat terbaru. README: cara menjalankan (`php -S`), akun awal + peringatan ganti sandi, peran, struktur, cara menjalankan tes, catatan "belum di-deploy".

- [ ] **Step 1:** `SmokeTest` (termasuk `/dokumen`): DB baru → seed → login admin → semua rute GET utama mengembalikan 200 (render lewat `ob_start` pada router) dan staf/pembaca mendapat 403 di `/pengguna`.
- [ ] **Step 2:** Implementasi → `php tests/run.php` semua PASS.
- [ ] **Step 3:** Jalankan server, telusuri tiap menu dengan Playwright, screenshot Divisi dan bandingkan dengan referensi; perbaiki selisih mencolok. Commit `feat: dashboard, readme` lalu `git push -u origin claude/great-bardeen-vkf9mq`.
