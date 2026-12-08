<?php
declare(strict_types=1);
// Runner tes minimal tanpa dependensi: php tests/run.php
$GLOBALS['__tests'] = [];
function test(string $name, callable $fn): void { $GLOBALS['__tests'][] = [$name, $fn]; }
function assertEq(mixed $a, mixed $b, string $msg = ''): void {
    if ($a !== $b) throw new Exception(($msg ? "$msg: " : '') . 'expected ' . var_export($b, true) . ' got ' . var_export($a, true));
}
function assertTrue(mixed $c, string $msg = 'assertTrue'): void { if ($c !== true) throw new Exception($msg); }

$root = dirname(__DIR__);
define('APP_ROOT', $root);
define('APP_TESTING', true);
foreach (glob($root . '/src/*.php') as $f) require_once $f;
foreach (glob($root . '/src/Controllers/*.php') as $f) require_once $f;
foreach (glob(__DIR__ . '/*Test.php') as $f) require_once $f;

$fail = 0;
foreach ($GLOBALS['__tests'] as [$name, $fn]) {
    try { $fn(); echo "PASS $name\n"; }
    catch (Throwable $e) { $fail++; echo "FAIL $name: " . $e->getMessage() . "\n"; }
}
echo "\n" . count($GLOBALS['__tests']) . " tes, $fail gagal\n";
exit($fail ? 1 : 0);
