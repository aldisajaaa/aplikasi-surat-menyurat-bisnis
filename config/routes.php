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
