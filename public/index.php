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
require APP_ROOT . '/src/routes.php';
try {
    Router::dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
} catch (RedirectException $r) {
    header('Location: ' . $r->to);
}
