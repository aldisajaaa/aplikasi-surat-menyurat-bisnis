# Versi Cloudflare (Workers + D1 + R2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port aplikasi surat menyurat (fitur, peran, UI identik dengan `php-app/`) ke Cloudflare Workers.

**Architecture:** Satu Worker TypeScript di root repo: Hono (render HTML dengan `hono/jsx`), D1 untuk data, R2 untuk lampiran, Static Assets untuk CSS/JS. Model = fungsi murni atas `D1Database`/`R2Bucket`; route tipis memanggil model; tes berjalan di workerd lokal lewat `@cloudflare/vitest-pool-workers`.

**Tech Stack:** TypeScript, Hono 5, Wrangler 4, Vitest 4 + `@cloudflare/vitest-pool-workers`, D1, R2.

**Spec:** `docs/superpowers/specs/2026-12-08-versi-cloudflare-design.md` (paritas fitur: `docs/superpowers/specs/2026-12-08-aplikasi-surat-menyurat-design.md`; referensi perilaku: kode dan tes di `php-app/`, jangan diubah).

## Global Constraints

- Jangan ubah `php-app/`. Worker di **root repo** (`package.json`, `wrangler.jsonc`, `src/`, `public/`, `test/`). Nama Worker `aplikasi-surat-menyurat-bisnis`.
- Pasang paket dengan `npm i --legacy-peer-deps` (npm gagal menyelesaikan peer dependency tanpa flag); commit `.npmrc` berisi `legacy-peer-deps=true` dan `package-lock.json` agar Workers Builds ikut. `vitest@^4.1.0` (bukan 5.x — tidak kompatibel dengan pool-workers).
- `compatibility_date` = `2026-08-01` (workerd lokal hanya mendukung sampai 2026-08-22).
- Binding: `DB` (D1), `UPLOADS` (R2), `ASSETS` (static assets dari `./public`), secret opsional `ADMIN_PASSWORD`. **Tidak ada sandi/akun bawaan di kode.** Tanpa secret kredensial rahasia apa pun di repo.
- Peran persis `super_admin | staf | pembaca`; matriks `lihat/tulis/hapus/pengaturan` sama dengan versi PHP (staf: lihat+tulis; pembaca: lihat; super_admin: semua).
- Sandi PBKDF2-SHA256, 100000 iterasi, format `pbkdf2$<iter>$<saltHex>$<hashHex>`. Sesi 8 jam; cookie `HttpOnly; Secure; SameSite=Lax; Path=/`. Kunci login: 5 gagal / 900 dtk per username (tak peka huruf besar).
- Lampiran maks **2 MB** (2*1024*1024 byte, tepat 2 MB boleh); tipe pdf, jpg, jpeg, png, doc, docx, xls, xlsx dicek dari byte awal + ekstensi; kunci R2 `<32 hex>.<ext>`.
- UI Bahasa Indonesia; judul "Modul - Subjudul" + breadcrumb; menu dan teks sama dengan versi PHP (lihat `php-app/views/partials/sidebar.php`). CSS/JS disalin dari `php-app/public/assets/` ke `public/assets/`.
- Semua data pengguna di-escape (JSX otomatis; jangan pakai `raw()`/`dangerouslySetInnerHTML` untuk data pengguna). SQL hanya dengan `.bind()`.
- Agen tidak men-deploy: verifikasi build dengan `npx wrangler deploy --dry-run --outdir dist`.

## Review Focus

- `ADMIN_PASSWORD` tidak ada/terlalu pendek (<8) → tidak ada admin dibuat, halaman login menjelaskan konfigurasi; tidak pernah ada sandi bawaan.
- Dua permintaan pertama bersamaan (cold start) → skema/admin dibuat idempoten, tanpa galat atau admin ganda.
- Cookie sesi rusak/kedaluwarsa/pengguna dihapus/peran diturunkan → langsung dialihkan ke login atau hak berkurang.
- Lampiran palsu (isi bukan pdf tapi `.pdf`), tanpa ekstensi, ekstensi ganda `x.pdf.exe`, >2 MB, nama `../../x.pdf`; gagal simpan DB → objek R2 dihapus.
- Tanggal tidak valid pada form surat/agenda/filter, parameter query berulang (`?q=a&q=b`), `per`/`page` aneh → pesan galat/nilai default, bukan 500.
- Data HTML/`<script>` di perihal, judul, nama file → tampil ter-escape, termasuk di header Content-Disposition.

---

## File Structure

```
package.json .npmrc tsconfig.json vitest.config.ts wrangler.jsonc
public/assets/{app.css,app.js}
src/index.ts                 app Hono: middleware, error handler, mount routes
src/env.ts                   tipe Env/User/Role/AppEnv, HttpError
src/db/schema.ts             SCHEMA, ensureSchema, seedReferensi
src/lib/{crypto,auth,validate,paginate,upload}.ts
src/models/{referensi,pengguna,surat,dokumen,agenda,dashboard}.ts
src/routes/{auth,referensi,pengguna,surat,dokumen,agenda,dashboard}.tsx
src/views/{layout,parts,error}.tsx
test/{helpers.ts,*.test.ts}
```

### Task 1: Scaffolding, skema D1, build

**Files:** Create `package.json`, `.npmrc`, `tsconfig.json`, `vitest.config.ts`, `wrangler.jsonc`, `src/env.ts`, `src/db/schema.ts`, `src/index.ts` (stub), `public/assets/*` (salin), `test/helpers.ts`, `test/schema.test.ts`.

**Interfaces:**
- Produces `src/env.ts`: `type Env = {DB: D1Database; UPLOADS: R2Bucket; ASSETS: Fetcher; ADMIN_PASSWORD?: string}`; `type Role`; `type User = {id:number;nama:string;username:string;role:Role}`; `type AppEnv = {Bindings: Env; Variables: {user: User|null; csrf: string; session: string|null}}`; `class HttpError extends Error {status:number}`.
- Produces `src/db/schema.ts`: `ensureSchema(db: D1Database): Promise<void>` (idempoten, memo per isolate); `resetSchemaMemo(): void`; `seedReferensi(db): Promise<void>` (Divisi: Sekretariat, Bisnis, Umum; Jenis: Undangan, Pemberitahuan, Permohonan, Penawaran; Klasifikasi: `100 Umum`, `200 Bisnis`; `INSERT OR IGNORE`).
- Tabel: salin dari `php-app/src/Db.php` (`users, divisi, jenis_surat, klasifikasi, surat, dokumen, login_attempts`) + `sessions(id TEXT PRIMARY KEY /*sha256 token*/, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, csrf TEXT NOT NULL, expires_at INTEGER NOT NULL)`.
- `test/helpers.ts`: `resetDb(): Promise<void>` (hapus semua baris semua tabel + `resetSchemaMemo()` + `ensureSchema`+`seedReferensi`).

- [ ] **Step 1:** Tulis `test/schema.test.ts`: (a) setelah `resetDb()` semua 8 tabel ada; (b) `ensureSchema` dua kali tidak galat; (c) `seedReferensi` dua kali → divisi tetap 3 baris, klasifikasi 2; (d) `UNIQUE(arah,nomor)` menolak nomor ganda dengan arah sama tapi menerima arah beda; (e) hapus user menghapus sesinya (cascade).
- [ ] **Step 2:** Buat tooling (package.json dengan skrip `test`=`vitest run`, `typecheck`=`tsc --noEmit`, `build:check`=`wrangler deploy --dry-run --outdir dist`), `npm i --legacy-peer-deps` untuk `hono wrangler vitest@^4.1.0 @cloudflare/vitest-pool-workers typescript @cloudflare/workers-types`; tsconfig dengan `jsx: react-jsx`, `jsxImportSource: hono/jsx`, types workers. Konfigurasi `vitest.config.ts` memakai `cloudflareTest({wrangler:{configPath:'./wrangler.jsonc'}, miniflare:{bindings:{ADMIN_PASSWORD:'test-admin-pass'}}})`. `wrangler.jsonc`: name, main, compat date, `assets {directory:"./public", binding:"ASSETS"}`, D1 `DB` (database_name `aplikasi-surat-menyurat-bisnis`, **tanpa database_id**) dan R2 `UPLOADS` (bucket_name `aplikasi-surat-menyurat-bisnis`).
- [ ] **Step 3:** Jalankan `npx vitest run` — Expected: FAIL (skema belum ada).
- [ ] **Step 4:** Implementasikan `schema.ts` (statement lewat `db.batch(prepare…)`; D1 tidak menerima `exec` multi-baris dengan baik) dan `env.ts`.
- [ ] **Step 5:** `npx vitest run` — Expected: PASS. Jalankan `npx tsc --noEmit` dan `npx wrangler deploy --dry-run --outdir dist`; Expected: tanpa galat. Bila dry-run menolak D1 tanpa `database_id`, catat Ruling: pakai UUID placeholder `00000000-0000-0000-0000-000000000000` + dokumentasikan penggantiannya di README (Task 10). Bila `typescript` 7.x bermasalah dengan JSX Hono, pakai 5.x dan catat ruling. Commit `chore: scaffolding worker, skema D1`.

### Task 2: Kripto dan inti autentikasi

**Files:** Create `src/lib/crypto.ts`, `src/lib/auth.ts`, `test/auth.test.ts`.

**Interfaces:**
- Produces `crypto.ts`: `hashPassword(pw: string, iterations?: number): Promise<string>`; `verifyPassword(pw: string, stored: string): Promise<boolean>` (format rusak → false, perbandingan waktu-konstan); `randomToken(bytes?: number): string` (hex); `sha256Hex(s: string): Promise<string>`.
- Produces `auth.ts`: `type Aksi = 'lihat'|'tulis'|'hapus'|'pengaturan'`; `can(role: Role|undefined|null, aksi: Aksi): boolean`; `attemptLogin(db, username, password, now?: number): Promise<{ok:true; userId:number} | {ok:false; locked:boolean}>` (gagal dicatat; sukses menghapus catatan username itu); `isLocked(db, username, now?): Promise<boolean>`; `createSession(db, userId, now?): Promise<{token:string; csrf:string}>` (simpan `sha256Hex(token)`, kedaluwarsa now+28800); `getSession(db, token, now?): Promise<{user:User; csrf:string}|null>` (baca user terbaru dari DB; kedaluwarsa/hilang → null dan baris sesi dihapus); `destroySession(db, token): Promise<void>`; `ensureAdmin(env: Env): Promise<'ok'|'missing_secret'|'weak_secret'>` (hanya bila tabel users kosong; `INSERT OR IGNORE` username `admin`, nama "Super Admin", role super_admin; secret <8 karakter → `weak_secret` dan tidak membuat apa pun).

- [ ] **Step 1:** Tes: hash tidak sama dengan sandi & `verifyPassword` benar/salah/format rusak; dua hash sandi sama berbeda (salt); matriks `can()` 3 peran × 4 aksi + `undefined`; `attemptLogin` sandi benar/salah/user tak ada; 5 gagal → `locked:true` walau sandi benar, `'ADMIN'` tak peka huruf, user lain tak terkunci, setelah `now+901` terbuka, sukses mereset; `getSession` kedaluwarsa → null; user dihapus → null; peran diturunkan di DB langsung terbaca; `ensureAdmin`: users kosong + secret kuat → `ok` dan admin bisa login; tanpa secret → `missing_secret` dan users tetap kosong; secret `'short'` → `weak_secret`; dipanggil dua kali/paralel (`Promise.all`) → tepat satu admin.
- [ ] **Step 2:** `npx vitest run test/auth.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Implementasikan sesuai signature (WebCrypto PBKDF2/`deriveBits`).
- [ ] **Step 4:** Tes PASS. Commit `feat: kripto, sesi, kunci login, admin dari secret`.

### Task 3: Komponen UI, paginasi, aset

**Files:** Create `src/lib/paginate.ts`, `src/lib/validate.ts`, `src/views/{layout,parts,error}.tsx`, `public/assets/{app.css,app.js}` (salin+sesuaikan), `test/ui.test.ts`.

**Interfaces:**
- Produces `paginate<T>(db, countSql, rowsSql, params: unknown[], page: unknown, perPage: number): Promise<Page<T>>` dengan `Page<T> = {rows:T[]; total:number; page:number; pages:number; from:number; to:number}` (rowsSql tanpa LIMIT; page non-angka/negatif→1, melebihi→dipotong ke halaman terakhir; total 0 → from=to=0,pages=1); `perPageOf(q: URLSearchParams): 10|25|50` (selain itu 10).
- Produces `validate.ts`: `validDate(s: string): boolean` (ketat `YYYY-MM-DD`, tanggal nyata); `likeEscape(q: string): string` (escape `\ % _`; query memakai `LIKE ? ESCAPE '\'`); `contentDisposition(name: string): string` (`attachment; filename="<ASCII>"; filename*=UTF-8''<pct>`; buang CR/LF/NUL/kutip/backslash/slash).
- Produces views: `Layout(p:{title; subtitle?; breadcrumb?: string[]; user: User; csrf: string; path: string; query: URLSearchParams; flash?: {msg:string; type:string}; children})`; `Sidebar({role, path, query})` (struktur dan item identik `php-app/views/partials/sidebar.php`: Pengaturan hanya super_admin; "Tambah …" hanya `can(role,'tulis')`; sub-item Buku Agenda: Surat Masuk `/buku-agenda?arah=masuk`, Surat Keluar `?arah=keluar`, Rekap `/buku-agenda`, aktif sesuai query); `TableTools({addUrl?: string; query: URLSearchParams})`; `Pagination({pg: Page<unknown>; path: string; query: URLSearchParams})`; `ErrorPage({status:number; msg:string; user?: User|null; csrf?: string; path?: string; query?: URLSearchParams})` (di dalam Layout bila user ada; halaman polos + tautan `/login` bila tidak); `DeleteForm({action: string; csrf: string; confirm: string})`.

- [ ] **Step 1:** Tes `ui.test.ts`: paginate (25 baris/10 per halaman → 3 halaman; hal. 2 from 11 to 20; hal. 99 dipotong ke 3; `'abc'`, `'-4'` → 1; total 0; parameter terikat `LIKE`); `validDate` (`2026-02-30`, `15/01/2026`, `''`, `2026-13-01` false; `2026-02-28` true); `likeEscape('a%b_c\\d')`; `contentDisposition('Laporan é.pdf')` memuat `filename="Laporan _.pdf"` dan `filename*=UTF-8''Laporan%20%C3%A9.pdf`, nama dengan `"\r\nX: 1` tak menghasilkan CR/LF; render `Sidebar` (string via `.toString()`): super_admin memuat `PENGATURAN`, pembaca tidak; pembaca tanpa "Tambah Surat"; staf dengan; `/referensi/divisi` → `nav-sub-item active" href="/referensi/divisi"`; `?arah=keluar` hanya mengaktifkan item keluar; `ErrorPage` dengan pesan `<script>x</script>` ter-escape; dengan user memuat `class="sidebar"`, tanpa user memuat `/login`.
- [ ] **Step 2:** FAIL → implementasi (JSX; markup/kelas CSS sama dengan versi PHP agar CSS tak berubah) → PASS. Verifikasi `npx tsc --noEmit`. Commit `feat: komponen UI dan paginasi`.

### Task 4: Aplikasi Hono, middleware, login/logout, galat

**Files:** Create/Modify `src/index.ts`, `src/routes/auth.tsx`, `test/helpers.ts` (tambah), `test/app.test.ts`.

**Interfaces:**
- Consumes Task 1–3.
- Produces `export default app` (Hono<AppEnv>) dengan urutan middleware: (1) `ensureSchema` + `seedReferensi` + `ensureAdmin` (memo, hasil `ensureAdmin` disimpan untuk halaman login); (2) tolak POST dengan `Content-Length` > 3 MB → flash "Data yang dikirim terlalu besar… Lampiran maksimal 2 MB" + redirect ke `Referer`/`/`; (3) muat sesi dari cookie `sid` → `c.var.user/csrf/session`; (4) CSRF: setiap POST wajib field `_csrf` = token sesi (untuk `/login`, cookie `csrf_pre` acak ikut dikirim sebagai field; cocokkan waktu-konstan) → gagal `HttpError(419)`; (5) penjaga: selain `/login` dan `/assets/*`, tanpa user → redirect `/login`. `app.onError`: `HttpError` → `ErrorPage` (419 tanpa user → flash "Sesi berakhir…" + redirect `/login`); lainnya → `console.error` + `ErrorPage` 500 ("Terjadi kesalahan pada server…"). `app.notFound` → `ErrorPage` 404.
- Produces helper (di `src/index.ts` atau `src/lib/http.ts`): `requireAksi(c, aksi: Aksi): void` (melempar `HttpError(403,'Anda tidak memiliki akses.')`); `setFlash(c, msg, type?)`/`takeFlash(c)` (cookie `flash`, sekali baca); `render(c, node, status?)`.
- Routes: `GET /login`, `POST /login`, `POST /logout`, `GET /` (stub sampai Task 10). Login gagal → pesan "Username atau sandi salah."; terkunci → "Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit."; `missing_secret`/`weak_secret` → pesan konfigurasi tentang secret `ADMIN_PASSWORD`.
- `test/helpers.ts` tambah: `makeUser(role, username?, password?): Promise<{id:number; username:string; password:string}>`; `loginAs(role): Promise<{cookie:string; csrf:string; userId:number}>` (buat user + `createSession` langsung); `call(path, opts?: {method?; cookie?; form?: Record<string,string>; files?: Record<string, File>; headers?}): Promise<Response>` lewat `exports.default.fetch` (form `FormData` bila ada file, redirect `manual`).

- [ ] **Step 1:** `app.test.ts`: GET `/` tanpa sesi → 302 `/login`; `/assets/app.css` → 200 tanpa login; login admin dari secret test (`admin`/`test-admin-pass`) → 302 `/` + cookie `sid` ber-atribut `HttpOnly`, `Secure`, `SameSite=Lax`; sandi salah → 200 berisi pesan; 5 gagal lalu sandi benar → pesan terkunci; POST tanpa/dengan `_csrf` salah saat login → 419 ke halaman (pre-login: kembali `/login` dengan pesan sesi); POST terautentikasi tanpa `_csrf` → halaman 419 di dalam layout; logout menghapus sesi (cookie lama → redirect login); user dihapus dari DB di tengah sesi → redirect login; peran diturunkan → `requireAksi` 403 pada permintaan berikutnya; URL tak dikenal (login) → 404 di dalam layout; flash `<b>x</b>` ter-escape; POST `Content-Length` 4 MB → redirect dengan flash; kesalahan tak terduga (rute tes yang melempar `Error`) → 500 ramah, tanpa jejak stack di body.
- [ ] **Step 2:** FAIL → implementasi → PASS (`npx vitest run`). Commit `feat: app Hono, login, CSRF, halaman galat`.

### Task 5: Referensi (Divisi, Jenis Surat, Klasifikasi)

**Files:** Create `src/models/referensi.ts`, `src/routes/referensi.tsx`, `test/referensi.test.ts`; Modify `src/index.ts` (mount).

**Interfaces:** Produces `type RefType = 'divisi'|'jenis'|'klasifikasi'`; `REFERENSI: Record<RefType, {table; label; fields: Record<string,string>; unique: string}>`; `listReferensi(db, type, q, page, per): Promise<Page<Row>>`; `findReferensi(db,type,id)`; `saveReferensi(db,type,id|null,input: Record<string,string>): Promise<Record<string,string>>` (galat per field; kosong = sukses; nama/kode tak peka huruf besar, maks 150 karakter); `deleteReferensi(db,type,id): Promise<string|null>` (ditolak bila dipakai surat; klasifikasi juga dokumen). Rute `/referensi/:type` (daftar), `/create`, `POST /` , `/:id/edit`, `POST /:id`, `POST /:id/delete`; hanya `pengaturan`; tipe tak dikenal → 404. Kolom daftar: divisi/jenis `NO., NAMA KATEGORI, AKSI`; klasifikasi `NO., KODE, NAMA, AKSI`; judul "Divisi - Daftar Divisi" dst.

- [ ] **Step 1:** Tes model seperti `php-app/tests/ReferensiTest.php` (nama kosong; ganda create/update; klasifikasi kode unik; hapus dipakai surat ditolak/bebas berhasil; klasifikasi dipakai dokumen ditolak; filter `q` dan `%` literal; paginasi) + tes rute: staf/pembaca → 403; super_admin daftar memuat "Sekretariat"; tipe `ngawur` → 404; ID tak ada → 404; POST simpan → redirect + flash.
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: modul referensi`.

### Task 6: Pengguna

**Files:** Create `src/models/pengguna.ts`, `src/routes/pengguna.tsx`, `test/pengguna.test.ts`.

**Interfaces:** `ROLES: Record<Role,string>`; `listPengguna(db,q,page,per)`; `findPengguna(db,id)`; `savePengguna(db,id|null,input:{nama,username,role,password}): Promise<Record<string,string>>`; `deletePengguna(db,id,actorId): Promise<string|null>`. Aturan identik `php-app/src/Pengguna.php` (username `^[A-Za-z0-9._-]{3,30}$` unik tak peka huruf; sandi ≥8 saat buat, kosong saat ubah = tetap; peran valid; super_admin terakhir tak boleh diturunkan/dihapus; tak bisa hapus diri sendiri; tak bisa hapus pengguna yang punya surat/dokumen). Rute `/pengguna` CRUD, hanya `pengaturan`.

- [ ] **Step 1:** Tes model dari `php-app/tests/PenggunaTest.php` (hash `pbkdf2$…` bukan sandi mentah; ganda; <8; ubah tanpa sandi mempertahankan hash; peran/username aneh; hapus diri sendiri; super_admin terakhir; pemilik surat) + rute 403 untuk non-super_admin.
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: modul pengguna`.

### Task 7: Surat Masuk/Keluar + lampiran R2

**Files:** Create `src/lib/upload.ts`, `src/models/surat.ts`, `src/routes/surat.tsx`, `test/upload.test.ts`, `test/surat.test.ts`; Modify `src/index.ts`.

**Interfaces:**
- `upload.ts`: `class UploadError extends Error`; `sniffType(b: Uint8Array): 'pdf'|'jpg'|'png'|'ole'|'zip'|null` (`%PDF`, `FFD8FF`, `89504E47`, `D0CF11E0`, `PK\x03\x04`); `const EXT_TYPES = {pdf:['pdf'], jpg:['jpg'], jpeg:['jpg'], png:['png'], doc:['ole'], xls:['ole'], docx:['zip'], xlsx:['zip']}`; `saveUpload(bucket: R2Bucket, file: File|null): Promise<{key:string; name:string}|null>` (null bila tak ada/ukuran 0 tanpa nama; melempar `UploadError` untuk >2 MB, ekstensi di luar whitelist, isi tak cocok; `name` = basename tanpa path, maks 150); `deleteUpload(bucket, key: string|null): Promise<void>` (hanya kunci cocok `^[a-f0-9]{32}\.[a-z]{3,4}$`).
- `surat.ts`: `type Arah = 'masuk'|'keluar'`; `listSurat(db, arah, q, page, per, f?: {klasifikasi?; dari?; sampai?}): Promise<Page<SuratRow>>` (join nama klasifikasi/divisi/jenis; filter tanggal tak valid diabaikan; `LIKE … ESCAPE`); `findSurat(db, arah, id)`; `suratOptions(db): Promise<{klasifikasi; divisi; jenis}>`; `saveSurat(env: {DB; UPLOADS}, arah, id|null, input: Record<string,string>, userId: number, file: File|null): Promise<Record<string,string>>` (validasi: nomor ≤100, pihak ≤200, perihal ≤500 wajib; tanggal `validDate`; klasifikasi/divisi/jenis harus ada; nomor unik per arah; `hapus_lampiran=1` menghapus lampiran; ganti file menghapus file lama; gagal tulis DB → hapus objek R2 baru, kembalikan galat `nomor`); `deleteSurat(env, arah, id): Promise<string|null>` (mencocokkan arah; hapus objek R2).
- Rute untuk `/surat-masuk` dan `/surat-keluar`: daftar (filter `q`, `per`, `page`, `dari`, `sampai`, `klasifikasi`), `create`, `POST /`, `/:id` (detail), `/:id/edit`, `POST /:id`, `POST /:id/delete` (butuh `hapus`), `GET /:id/lampiran` (stream R2; `X-Content-Type-Options: nosniff`; `Content-Disposition` dari `contentDisposition`). `tulis` untuk create/edit/simpan; `lihat` untuk daftar/detail/unduh.

- [ ] **Step 1:** `upload.test.ts`: PDF asli diterima, kunci acak; tanpa file → null; isi teks bernama `x.pdf` ditolak; `x.php` ditolak; `x.pdf.exe` ditolak; tanpa ekstensi ditolak; 2 MB + 1 byte ditolak, tepat 2 MB diterima; nama `../../x.pdf` → kunci tanpa `/`; `deleteUpload('../x')` tak menghapus apa pun; objek R2 tidak tertinggal setelah penolakan.
- [ ] **Step 2:** `surat.test.ts`: seluruh tes `php-app/tests/SuratTest.php` + `MinorFixTest.php` yang relevan (simpan valid dengan lampiran; tanggal tak valid ×5; field wajib & referensi; nomor ganda per arah; lampiran palsu → surat tidak tersimpan; ganti/hapus lampiran; hapus surat menghapus objek R2; hapus lewat arah salah ditolak; `q='%'` literal; filter klasifikasi/tanggal; gagal DB (trigger `RAISE(ABORT)`) tidak meninggalkan objek R2) + rute: perihal `<script>` ter-escape di daftar dan detail; pembaca 403 di create/POST; staf 403 di delete; ID tak ada → 404; unduh mengembalikan header `nosniff` dan `Content-Disposition` aman untuk nama `é`.
- [ ] **Step 3:** FAIL → implementasi → PASS. Commit `feat: surat masuk, surat keluar, lampiran R2`.

### Task 8: Dokumen

**Files:** Create `src/models/dokumen.ts`, `src/routes/dokumen.tsx`, `test/dokumen.test.ts`.

**Interfaces:** Consumes `saveUpload/deleteUpload`, `suratOptions`. Produces `listDokumen(db,q,klasifikasi,page,per)`, `findDokumen(db,id)`, `saveDokumen(env,id|null,input:{judul,klasifikasi_id,keterangan},userId,file): Promise<Record<string,string>>` (judul wajib ≤200; keterangan ≤1000; klasifikasi harus ada; file wajib saat buat, opsional saat ubah; galat file di kunci `file`; gagal DB → hapus objek baru, galat di `judul`), `deleteDokumen(env,id)`. Rute `/dokumen` (+filter klasifikasi), `create`, `POST /`, `/:id/edit`, `POST /:id`, `POST /:id/delete`, `GET /:id/unduh`. Menu sidebar "Dokumen" sudah di Task 3.

- [ ] **Step 1:** Tes dari `php-app/tests/DokumenTest.php` (valid; tanpa file saat buat ditolak; judul/klasifikasi; file palsu; ganti file menghapus lama, ubah tanpa file mempertahankan; hapus menghapus objek; filter; judul HTML ter-escape; gagal DB tanpa objek yatim) + rute 403 (pembaca tulis, staf hapus).
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: modul dokumen`.

### Task 9: Buku Agenda

**Files:** Create `src/models/agenda.ts`, `src/routes/agenda.tsx`, `test/agenda.test.ts`.

**Interfaces:** `rekap(db, dari: string, sampai: string, arah: string): Promise<{rows: AgendaRow[]; error: string|null}>` (arah ∈ masuk|keluar|semua; tanggal `validDate`; dari>sampai → galat; urut tanggal naik lalu nomor; rentang inklusif). Rute `GET /buku-agenda?dari=&sampai=&arah=` (default bulan berjalan, `semua`); `lihat`; tombol Cetak (`window.print()`), `print-head`, kelas `no-print` seperti versi PHP.

- [ ] **Step 1:** Tes dari `php-app/tests/AgendaTest.php` (rentang inklusif & urutan; filter arah; dari>sampai; tanggal salah/kosong; arah tak dikenal; tanpa data) + rute: `?dari[]=x` / parameter berulang → pesan galat, bukan 500; HTML berisi `print-head` dan `no-print`.
- [ ] **Step 2:** FAIL → implementasi → PASS. Commit `feat: buku agenda`.

### Task 10: Dashboard, README/deploy, verifikasi akhir

**Files:** Create `src/models/dashboard.ts`, `src/routes/dashboard.tsx`, `test/dashboard.test.ts`, `test/smoke.test.ts`; Modify `src/index.ts` (route `/` sebenarnya), `README.md` (root).

**Interfaces:** `dashboardStats(db, now?: Date): Promise<{masuk_bulan; keluar_bulan; total_masuk; total_keluar; total_dokumen; terbaru: Row[]}>` (5 terbaru urut tanggal desc, id desc). README root: ringkasan, struktur (`php-app/` vs Worker), cara jalan lokal (`npm i --legacy-peer-deps`, `npx wrangler dev`, `npm test`), **langkah deploy**: buat D1 `aplikasi-surat-menyurat-bisnis` + R2 bucket `aplikasi-surat-menyurat-bisnis` di akun Cloudflare (R2 mungkin perlu diaktifkan), isi `database_id` bila diperlukan, set secret `ADMIN_PASSWORD` (≥8 karakter, bukan di repo) lewat `npx wrangler secret put ADMIN_PASSWORD` atau dashboard, build command `npm ci` / deploy command `npx wrangler deploy` pada Workers Builds, login pertama `admin` + sandi tersebut lalu buat pengguna lain; catatan batas (belum diaudit; HTTPS disediakan Cloudflare).

- [ ] **Step 1:** `dashboard.test.ts` (statistik bulan ini/total/5 terbaru, termasuk dokumen); `smoke.test.ts`: untuk setiap rute GET utama (`/`, `/pengguna`, `/pengguna/create`, `/referensi/{divisi,jenis,klasifikasi}`, `…/create`, `/surat-masuk`, `/surat-masuk/create`, `/surat-keluar`, `/surat-keluar/create`, `/buku-agenda`, `/dokumen`, `/dokumen/create`) sebagai super_admin → 200 + `class="sidebar"`; staf/pembaca → 403 pada `/pengguna` dan `/referensi/divisi`; ID tak ada → 404 untuk `/surat-masuk/999`, `/surat-masuk/999/edit`, `/dokumen/999/edit`, `/pengguna/999/edit`, `/referensi/divisi/999/edit`; tanpa sesi → 302 `/login`.
- [ ] **Step 2:** FAIL → implementasi → seluruh `npx vitest run` PASS; `npx tsc --noEmit` bersih; `npx wrangler deploy --dry-run --outdir dist` sukses.
- [ ] **Step 3:** Jalankan `npx wrangler dev --local` (tanpa login), buka lewat `curl`/Playwright: login admin, tambah surat dengan lampiran, unduh, cetak agenda, bandingkan tampilan halaman Divisi dengan `php-app` (screenshot), pastikan tanpa galat di log. Commit `feat: dashboard, readme, verifikasi` lalu `git push -u origin claude/great-bardeen-vkf9mq`.
