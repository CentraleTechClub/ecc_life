<?php

declare(strict_types=1);

use App\Models\User;
use App\Services\BookingEngineService;

require __DIR__.'/../../vendor/autoload.php';

[$dbFile, $barrier, $encodedPayload] = [$argv[1], $argv[2], $argv[3]];
$job = json_decode((string) base64_decode($encodedPayload, true), true, flags: JSON_THROW_ON_ERROR);

putenv("DB_CONNECTION=sqlite");
putenv("DB_DATABASE={$dbFile}");
putenv("CACHE_STORE=database");
putenv("QUEUE_CONNECTION=sync");
putenv("MAIL_MAILER=array");
$_ENV['DB_CONNECTION'] = $_SERVER['DB_CONNECTION'] = 'sqlite';
$_ENV['DB_DATABASE'] = $_SERVER['DB_DATABASE'] = $dbFile;
$_ENV['CACHE_STORE'] = $_SERVER['CACHE_STORE'] = 'database';
$_ENV['QUEUE_CONNECTION'] = $_SERVER['QUEUE_CONNECTION'] = 'sync';
$_ENV['MAIL_MAILER'] = $_SERVER['MAIL_MAILER'] = 'array';

$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

while (! is_file($barrier)) {
    usleep(5000);
}

try {
    $user = User::findOrFail((int) $job['userId']);
    $app->make(BookingEngineService::class)->createOrUpdate($user, [
        'resourceId' => (int) $job['machineId'],
        'startTime' => (string) $job['startTime'],
        'endTime' => (string) $job['endTime'],
        'participantIds' => [],
    ]);
    echo "OK\n";
    exit(0);
} catch (Throwable $e) {
    echo 'ERR: '.$e->getMessage()."\n";
    exit(2);
}
