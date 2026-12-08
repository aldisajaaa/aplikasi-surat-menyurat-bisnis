<?php
// Daftar rute aplikasi; diisi tiap modul.
Router::add('GET', '/login', [AuthController::class, 'form']);
Router::add('POST', '/login', [AuthController::class, 'login']);
Router::add('POST', '/logout', [AuthController::class, 'logout']);
Router::add('GET', '/', fn() => view('dashboard', ['title' => 'Dashboard', 'breadcrumb' => []]));
