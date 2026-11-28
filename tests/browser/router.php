<?php

$uri = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');
$publicRoot = dirname(__DIR__, 2).DIRECTORY_SEPARATOR.'public';
$filePath = realpath($publicRoot.$uri);

if ($uri !== '/' && $filePath !== false && str_starts_with($filePath, $publicRoot) && is_file($filePath)) {
    $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
    $mime = match ($ext) {
        'js', 'mjs' => 'application/javascript; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
        'svg' => 'image/svg+xml',
        'png' => 'image/png',
        'jpg', 'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'pdf' => 'application/pdf',
        default => null,
    };
    if ($mime !== null) {
        header('Content-Type: '.$mime);
        readfile($filePath);

        return true;
    }

    return false;
}

require $publicRoot.DIRECTORY_SEPARATOR.'index.php';
