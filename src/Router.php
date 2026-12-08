<?php
declare(strict_types=1);

final class Router
{
    /** @var array<int, array{string,string,callable}> */
    private static array $routes = [];

    public static function reset(): void { self::$routes = []; }

    public static function add(string $method, string $path, callable $h): void
    {
        $re = '#^' . preg_replace('#\{(\w+)\}#', '(?P<$1>[^/]+)', $path) . '$#';
        self::$routes[] = [strtoupper($method), $re, $h];
    }

    public static function dispatch(string $method, string $uri): bool
    {
        $path = rtrim((string)parse_url($uri, PHP_URL_PATH), '/') ?: '/';
        foreach (self::$routes as [$m, $re, $h]) {
            if ($m === strtoupper($method) && preg_match($re, $path, $mt)) {
                $params = array_filter($mt, 'is_string', ARRAY_FILTER_USE_KEY);
                $h($params);
                return true;
            }
        }
        if (!headers_sent()) http_response_code(404);
        echo '404 - Halaman tidak ditemukan';
        return false;
    }
}
