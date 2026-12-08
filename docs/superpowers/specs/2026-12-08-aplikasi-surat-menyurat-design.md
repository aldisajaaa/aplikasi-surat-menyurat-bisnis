# Aplikasi Surat Menyurat Bisnis — Design

Status: disetujui pengguna (2026-12-08).

## Tujuan
Aplikasi web untuk satu tim kecil Divisi Bisnis: mencatat dan menyimpan surat masuk dan surat keluar harian, dengan hak akses berbeda, plus Buku Agenda (rekap per periode, bisa dicetak). Tampilan dan menu meniru screenshot referensi dari pengguna.

## Non-goals
Deploy, surel, tanda tangan digital, disposisi, multi-organisasi, menyalin logo/merek pihak lain.

## Approaches
- A. PHP polos + SQLite + Tailwind (DIPILIH): tanpa dependensi/layanan luar, bisa dijalankan dan diuji di sandbox (`php -S`). Trade-off: struktur ditulis sendiri.
- B. Laravel + SQLite: standar, tapi bergantung unduhan paket (jaringan mungkin diblokir).
- C. Node/Express + SQLite: ringan, kurang lazim untuk aplikasi administrasi ini.
Pilihan A adalah keputusan Claude yang disetujui pengguna.

## Menu
Dashboard | Pengaturan: Pengguna, Referensi (Divisi, Jenis Surat, Klasifikasi Surat) | Menu Utama: Surat Masuk, Surat Keluar, Buku Agenda (sub-menu: Surat Masuk / Surat Keluar / Rekap).

## Peran (usulan Claude, disetujui)
- Super Admin: semua menu, kelola Pengguna dan Referensi, hapus.
- Staf: tambah/ubah surat, tanpa hapus, tanpa Pengaturan.
- Pembaca: hanya lihat dan cetak.

## Fitur
- Referensi: CRUD Divisi (awal: Sekretariat, Bisnis, Umum), Jenis Surat, Klasifikasi Surat.
- Surat Masuk/Keluar: daftar (filter, jumlah per halaman, paginasi) + form: nomor surat, tanggal, pengirim (masuk) / tujuan (keluar), perihal, klasifikasi, divisi, jenis, lampiran (PDF/gambar/dokumen, dibatasi tipe & ukuran, disimpan di `storage/`).
- Buku Agenda: periode dari-sampai, jenis (masuk/keluar/keduanya), tabel rekap, print CSS.
- UI: sidebar gelap, header dengan nama pengguna, tombol tema, tabel dengan aksi edit/hapus.
- Keamanan: password hash, CSRF, validasi upload, query berparameter, escape output.

## Tambahan (permintaan pengguna setelah persetujuan)
Menu **Dokumen** di Menu Utama: arsip upload dokumen (judul, file, keterangan) dengan pilihan klasifikasi dari tabel Klasifikasi Surat. Tafsiran Claude atas "satu kolom lagi khusus upload dokumen beserta pilihan klasifikasi dokumen"; bila yang dimaksud hanya kolom di form surat, ubah.

## Konstrain
Hanya tulis di repositori ini, commit ke branch `claude/great-bardeen-vkf9mq`, tanpa deploy.

## Diserahkan ke builder
Struktur folder, skema tabel, gaya CSS (Tailwind via build lokal atau CSS tulisan tangan bila unduhan diblokir), data awal, tema terang/gelap.
