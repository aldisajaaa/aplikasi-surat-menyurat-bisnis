<?php
// Daftar rute aplikasi; diisi tiap modul.
Router::add('GET', '/login', [AuthController::class, 'form']);
Router::add('POST', '/login', [AuthController::class, 'login']);
Router::add('POST', '/logout', [AuthController::class, 'logout']);
Router::add('GET', '/', fn() => view('dashboard', ['title' => 'Dashboard', 'breadcrumb' => []]));

Router::add('GET', '/referensi/{type}', [ReferensiController::class, 'index']);
Router::add('GET', '/referensi/{type}/create', [ReferensiController::class, 'create']);
Router::add('POST', '/referensi/{type}', [ReferensiController::class, 'store']);
Router::add('GET', '/referensi/{type}/{id}/edit', [ReferensiController::class, 'edit']);
Router::add('POST', '/referensi/{type}/{id}', [ReferensiController::class, 'update']);
Router::add('POST', '/referensi/{type}/{id}/delete', [ReferensiController::class, 'destroy']);

Router::add('GET', '/pengguna', [PenggunaController::class, 'index']);
Router::add('GET', '/pengguna/create', [PenggunaController::class, 'create']);
Router::add('POST', '/pengguna', [PenggunaController::class, 'store']);
Router::add('GET', '/pengguna/{id}/edit', [PenggunaController::class, 'edit']);
Router::add('POST', '/pengguna/{id}', [PenggunaController::class, 'update']);
Router::add('POST', '/pengguna/{id}/delete', [PenggunaController::class, 'destroy']);

foreach (['masuk' => '/surat-masuk', 'keluar' => '/surat-keluar'] as $arah => $base) {
    Router::add('GET', $base, fn() => SuratController::index($arah));
    Router::add('GET', "$base/create", fn() => SuratController::create($arah));
    Router::add('POST', $base, fn($p) => SuratController::store($arah, $p));
    Router::add('GET', "$base/{id}", fn($p) => SuratController::show($arah, $p));
    Router::add('GET', "$base/{id}/edit", fn($p) => SuratController::edit($arah, $p));
    Router::add('GET', "$base/{id}/lampiran", fn($p) => SuratController::lampiran($arah, $p));
    Router::add('POST', "$base/{id}", fn($p) => SuratController::update($arah, $p));
    Router::add('POST', "$base/{id}/delete", fn($p) => SuratController::destroy($arah, $p));
}

Router::add('GET', '/buku-agenda', [AgendaController::class, 'index']);

Router::add('GET', '/dokumen', [DokumenController::class, 'index']);
Router::add('GET', '/dokumen/create', [DokumenController::class, 'create']);
Router::add('POST', '/dokumen', [DokumenController::class, 'store']);
Router::add('GET', '/dokumen/{id}/edit', [DokumenController::class, 'edit']);
Router::add('GET', '/dokumen/{id}/unduh', [DokumenController::class, 'unduh']);
Router::add('POST', '/dokumen/{id}', [DokumenController::class, 'update']);
Router::add('POST', '/dokumen/{id}/delete', [DokumenController::class, 'destroy']);
