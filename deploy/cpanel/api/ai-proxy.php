<?php
declare(strict_types=1);

/**
 * Shotroom Production AI CORS Relay (PHP 8.1+ / cPanel / Apache / LiteSpeed).
 * Drop into public_html/api/ai-proxy.php alongside deploy/cpanel/.htaccess to
 * enable 9router, ElevenLabs, Kling, Runway, Anthropic, and custom AI gateways
 * on standard shared hosting with zero background Node daemons.
 */

@set_time_limit(240);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($method !== 'POST') {
    http_response_code(405);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$rawInput = file_get_contents('php://input');
$payload = json_decode($rawInput ?: '', true);

if (!is_array($payload) || empty($payload['url']) || !is_string($payload['url'])) {
    http_response_code(400);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Invalid request payload: missing url']);
    exit;
}

$targetUrl = trim($payload['url']);
$parsed = parse_url($targetUrl);
$scheme = strtolower((string)($parsed['scheme'] ?? ''));
$host = strtolower((string)($parsed['host'] ?? ''));

if (($scheme !== 'http' && $scheme !== 'https') || $host === '') {
    http_response_code(400);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Only http:// and https:// endpoints are supported.']);
    exit;
}

// Block local loopback and cloud instance metadata endpoints on shared servers
$blockedHosts = [
    'localhost',
    '127.0.0.1',
    '0.0.0.0',
    '::1',
    '169.254.169.254',
    'metadata.google.internal',
];
if (
    in_array($host, $blockedHosts, true) ||
    str_starts_with($host, '127.') ||
    str_starts_with($host, '169.254.')
) {
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Target host is not allowed on shared proxy.']);
    exit;
}

if (!function_exists('curl_init')) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'PHP cURL extension is unavailable on server.']);
    exit;
}

$upstreamMethod = strtoupper((string)($payload['method'] ?? 'POST'));
$allowedMethods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
if (!in_array($upstreamMethod, $allowedMethods, true)) {
    $upstreamMethod = 'POST';
}

$headersList = [];
$hasAccept = false;
if (isset($payload['headers']) && is_array($payload['headers'])) {
    foreach ($payload['headers'] as $k => $v) {
        if (!is_string($k) || !is_scalar($v)) {
            continue;
        }
        $lk = strtolower(trim($k));
        if (in_array($lk, ['host', 'content-length', 'connection', 'accept-encoding', 'transfer-encoding'], true)) {
            continue;
        }
        if ($lk === 'accept') {
            $hasAccept = true;
        }
        $headersList[] = trim($k) . ': ' . (string)$v;
    }
}
if (!$hasAccept) {
    $headersList[] = 'Accept: */*';
}

$ch = curl_init($targetUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_MAXREDIRS => 4,
    CURLOPT_CONNECTTIMEOUT => 20,
    CURLOPT_TIMEOUT => 220,
    CURLOPT_CUSTOMREQUEST => $upstreamMethod,
    CURLOPT_HTTPHEADER => $headersList,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_USERAGENT => 'Shotroom-Studio-Proxy/1.0',
]);

if (array_key_exists('body', $payload) && $payload['body'] !== null && $upstreamMethod !== 'GET') {
    $encodedBody = is_string($payload['body'])
        ? $payload['body']
        : json_encode($payload['body'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $encodedBody);
}

$responseBody = curl_exec($ch);
$curlErr = curl_error($ch);
$statusCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$contentType = (string)(curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: 'application/octet-stream');
curl_close($ch);

if ($responseBody === false) {
    http_response_code(502);
    header('Content-Type: application/json');
    echo json_encode(['error' => $curlErr ?: 'Upstream AI proxy request failed.']);
    exit;
}

if ($statusCode <= 0) {
    $statusCode = 502;
}

$responseType = (string)($payload['responseType'] ?? 'json');

if ($responseType === 'base64') {
    http_response_code($statusCode);
    header('Content-Type: application/json');
    $out = [
        'ok' => $statusCode >= 200 && $statusCode < 300,
        'status' => $statusCode,
        'contentType' => $contentType,
        'base64' => base64_encode($responseBody),
    ];
    if ($statusCode >= 400) {
        $out['error'] = $responseBody;
    }
    echo json_encode($out);
    exit;
}

http_response_code($statusCode);
header('Content-Type: ' . $contentType);
echo $responseBody;
