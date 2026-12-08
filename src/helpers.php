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

/** Paginasi: $sqlRows tanpa LIMIT; fungsi menambahkan LIMIT/OFFSET. */
function paginate(PDO $pdo, string $sqlCount, string $sqlRows, array $params, mixed $page, int $perPage): array
{
    $perPage = max(1, $perPage);
    $st = $pdo->prepare($sqlCount); $st->execute($params);
    $total = (int)$st->fetchColumn();
    $pages = max(1, (int)ceil($total / $perPage));
    $page = is_numeric($page) ? (int)$page : 1;
    $page = min(max(1, $page), $pages);
    $st = $pdo->prepare($sqlRows . ' LIMIT ' . $perPage . ' OFFSET ' . (($page - 1) * $perPage));
    $st->execute($params);
    $rows = $st->fetchAll();
    return ['rows' => $rows, 'total' => $total, 'page' => $page, 'pages' => $pages,
        'from' => $total ? ($page - 1) * $perPage + 1 : 0, 'to' => $total ? ($page - 1) * $perPage + count($rows) : 0];
}

/** Query string saat ini dengan override (untuk link paginasi). */
function qs(array $override = []): string
{
    return '?' . http_build_query(array_merge($_GET, $override));
}

function per_page(): int { $n = (int)($_GET['per'] ?? 10); return in_array($n, [10, 25, 50], true) ? $n : 10; }


/** Escape karakter khusus LIKE; pakai bersama `LIKE ? ESCAPE '\'`. */
function like_escape(string $q): string { return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q); }

/** Header Content-Disposition aman: fallback ASCII + filename* UTF-8 (RFC 5987), tanpa CR/LF/kutip. */
function content_disposition(string $name): string
{
    $name = str_replace(["\r", "\n", "\0"], '', $name);
    $ascii = preg_replace('/[^\x20-\x7E]/u', '_', str_replace(['"', '\\', '/'], '_', $name));
    return 'attachment; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($name);
}

function is_https(array $server): bool
{
    return in_array(strtolower((string)($server['HTTPS'] ?? '')), ['on', '1'], true)
        || strtolower((string)($server['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}

/** Halaman galat: di dalam layout bila sudah login, halaman polos bila belum. */
function error_page(int $status, string $msg): void
{
    if (!headers_sent()) http_response_code($status);
    $titles = [403 => 'Akses Ditolak', 404 => 'Tidak Ditemukan', 419 => 'Sesi Tidak Valid', 500 => 'Terjadi Kesalahan'];
    $logged = Auth::user() !== null;
    view('error', ['title' => $titles[$status] ?? 'Galat', 'subtitle' => (string)$status, 'breadcrumb' => [(string)$status],
        'status' => $status, 'msg' => $msg, 'layout' => $logged, 'standalone' => !$logged]);
}
