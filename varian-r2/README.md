# Varian penyimpanan lampiran: Cloudflare R2

Salinan berkas versi Worker yang menyimpan lampiran di **R2** (commit `b77dfbd` di `main`). Versi yang berjalan di `src/` sekarang menyimpan lampiran di **D1**, supaya tidak perlu mengaktifkan R2.

Folder ini tidak ikut dikompilasi atau dites (semua berkas berakhiran `.r2`).

## Kembali ke R2
Dari akar repo, salin tiap berkas `varian-r2/<jalur>.r2` ke `<jalur>` (menimpa), mis.:

```bash
cd varian-r2 && find . -name '*.r2' | while read f; do cp "$f" "../${f%.r2}"; done
```

Lalu buat bucket R2 `aplikasi-surat-menyurat-bisnis`, jalankan `npm test`, dan deploy. Tabel `berkas_chunk` di D1 boleh dibiarkan (tidak dipakai); lampiran lama yang sudah ada di D1 tidak otomatis dipindah ke R2.
