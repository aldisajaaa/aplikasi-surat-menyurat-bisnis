<?php
declare(strict_types=1);

final class RedirectException extends Exception
{
    public function __construct(public string $to) { parent::__construct("redirect $to"); }
}

function e(?string $s): string { return htmlspecialchars($s ?? '', ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** Render views/<name>.php, dibungkus views/layout.php bila ada (kecuali data['layout']===false). */
function view(string $name, array $data = []): void
{
    extract($data, EXTR_SKIP);
    ob_start();
    require APP_ROOT . '/views/' . $name . '.php';
    $content = ob_get_clean();
    $layout = APP_ROOT . '/views/layout.php';
    if (($data['layout'] ?? true) !== false && is_file($layout)) require $layout; else echo $content;
}

function redirect(string $to): never
{
    if (defined('APP_TESTING')) throw new RedirectException($to);
    header('Location: ' . $to);
    exit;
}

/** flash($msg,$type) menyimpan; flash() tanpa argumen mengambil dan menghapus. */
function flash(?string $msg = null, string $type = 'success'): ?array
{
    if (session_status() !== PHP_SESSION_ACTIVE && !headers_sent()) @session_start();
    if ($msg !== null) { $_SESSION['flash'] = ['msg' => $msg, 'type' => $type]; return null; }
    $f = $_SESSION['flash'] ?? null; unset($_SESSION['flash']);
    return $f;
}

final class HttpException extends Exception
{
    public function __construct(public int $status, string $msg = '') { parent::__construct($msg ?: "HTTP $status"); }
}

function abort(int $status, string $msg = ''): never { throw new HttpException($status, $msg); }
