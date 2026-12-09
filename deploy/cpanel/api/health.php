<?php
/**
 * Shotroom cPanel / Shared Hosting Health Diagnostics Endpoint
 * Route: GET /api/health (rewritten via .htaccess -> /api/health.php)
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $_SERVER['REQUEST_METHOD'] !== 'HEAD') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed.']);
    exit;
}

$curlReady = function_exists('curl_init');
$proxyExists = is_file(__DIR__ . '/ai-proxy.php');

echo json_encode([
    'ok' => $curlReady && $proxyExists,
    'service' => 'shotroom-cpanel-api',
    'version' => '2.0.0',
    'php' => PHP_VERSION,
    'curlEnabled' => $curlReady,
    'aiProxyReady' => $proxyExists,
    'ssrfGuard' => 'active',
    'timestampUtc' => gmdate('c'),
], JSON_UNESCAPED_SLASHES);
