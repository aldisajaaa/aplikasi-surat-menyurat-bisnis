<?php
declare(strict_types=1);
define('APP_ROOT', dirname(__DIR__));
// Server bawaan PHP: biarkan file statis (assets) dilayani langsung.
if (PHP_SAPI === 'cli-server') {
    $p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if ($p !== '/' && is_file(__DIR__ . $p)) return false;
}
foreach (glob(APP_ROOT . '/src/*.php') as $f) require_once $f;
foreach (glob(APP_ROOT . '/src/Controllers/*.php') as $f) require_once $f;
$pdo = Db::pdo();
Db::migrate($pdo);
Db::seed($pdo);
require APP_ROOT . '/config/routes.php';
try {
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') Auth::checkCsrf();
    if ($path !== '/login') Auth::require('lihat');
    Router::dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
} catch (RedirectException $r) {
    header('Location: ' . $r->to);
} catch (HttpException $h) {
    http_response_code($h->status);
    echo e($h->getMessage());
}
