<?php
/**
 * Dynamic Auto-Sync XML Sitemap for MultipleDarkNews Tools
 * Always pulls the live real-time XML sitemap from Cloudflare Worker first so Hostinger
 * NEVER needs manual sitemap.xml uploads when new tools, posts, or PDF books are added.
 */
header('Content-Type: application/xml; charset=utf-8');
header('Cache-Control: public, max-age=300, must-revalidate');

$url = 'https://multiple-dark-news.sohitprakash970.workers.dev/sitemap.xml';
$content = false;

// 1. Fetch live XML from Cloudflare Worker via cURL
if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Accept: application/xml, text/xml']);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    unset($ch);
    if ($raw && $status >= 200 && $status < 300 && strpos($raw, '<urlset') !== false) {
        $content = $raw;
    }
}

// 2. Fallback to file_get_contents if cURL returned nothing
if (!$content) {
    $ctx = stream_context_create([
        'http' => [
            'timeout' => 8,
            'header' => "Accept: application/xml\r\n",
        ],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    if ($raw && strpos($raw, '<urlset') !== false) {
        $content = $raw;
    }
}

if ($content) {
    echo $content;
    exit;
}

// 3. Emergency fallback ONLY if upstream Cloudflare Worker is unreachable
if (file_exists(__DIR__ . '/sitemap.xml')) {
    echo file_get_contents(__DIR__ . '/sitemap.xml');
    exit;
}

echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://tools.multipledarknews.com/</loc></url></urlset>';
?>
