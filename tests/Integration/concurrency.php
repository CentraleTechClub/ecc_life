<?php

declare(strict_types=1);

use App\Enums\UserRole;
use App\Models\Reservation;
use App\Models\User;
use App\Services\BookingEngineService;
use App\Services\CampusTime;
use Database\Seeders\CampusCatalogueSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;

require __DIR__.'/../../vendor/autoload.php';

$root = dirname(__DIR__, 2);
$dbFile = $root.'/storage/framework/testing/concurrency-test.sqlite';
@mkdir(dirname($dbFile), 0777, true);
@unlink($dbFile);
touch($dbFile);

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

$app = require $root.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

Artisan::call('migrate:fresh', ['--force' => true]);
(new CampusCatalogueSeeder)->run();

$s1 = User::create([
    'email' => 'race1@centrale-casablanca.ma',
    'password' => Hash::make('StrongPassword123!'),
    'first_name' => 'Race',
    'last_name' => 'One',
    'role' => UserRole::STUDENT,
    'email_verified_at' => now('UTC'),
]);

$s2 = User::create([
    'email' => 'race2@centrale-casablanca.ma',
    'password' => Hash::make('StrongPassword123!'),
    'first_name' => 'Race',
    'last_name' => 'Two',
    'role' => UserRole::STUDENT,
    'email_verified_at' => now('UTC'),
]);

$s3 = User::create([
    'email' => 'race3@centrale-casablanca.ma',
    'password' => Hash::make('StrongPassword123!'),
    'first_name' => 'Race',
    'last_name' => 'Quota',
    'role' => UserRole::STUDENT,
    'email_verified_at' => now('UTC'),
]);

$day = now(CampusTime::tz())->addDays(2);
$slotStart = CampusTime::toIsoZ($day->copy()->setTime(10, 0)->utc());
$slotEnd = CampusTime::toIsoZ($day->copy()->setTime(11, 0)->utc());

$runParallel = function (array $jobs) use ($root, $dbFile): array {
    $barrier = $root.'/storage/framework/testing/race-barrier-'.bin2hex(random_bytes(4)).'.go';
    @unlink($barrier);

    $procs = [];
    $pipesList = [];
    foreach ($jobs as $job) {
        $payload = base64_encode(json_encode($job, JSON_THROW_ON_ERROR));
        $iniArg = is_file($root.'/.php-local.ini') ? '-c "'.$root.'/.php-local.ini" ' : '';
        $cmd = '"'.PHP_BINARY.'" '.$iniArg.'"'.$root.'/tests/Integration/concurrency_worker.php" "'.$dbFile.'" "'.$barrier.'" "'.$payload.'"';
        $proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $root);
        if (! is_resource($proc)) {
            throw new RuntimeException('Failed to spawn child PHP process.');
        }
        $procs[] = $proc;
        $pipesList[] = $pipes;
    }

    usleep(250000);
    file_put_contents($barrier, 'GO');

    $results = [];
    foreach ($procs as $i => $proc) {
        $stdout = stream_get_contents($pipesList[$i][1]);
        $stderr = stream_get_contents($pipesList[$i][2]);
        fclose($pipesList[$i][1]);
        fclose($pipesList[$i][2]);
        $code = proc_close($proc);
        $results[] = ['code' => $code, 'out' => trim((string) $stdout), 'err' => trim((string) $stderr)];
    }
    @unlink($barrier);

    return $results;
};

// 1. Two processes racing for the exact same laundry machine & slot
$slotRace = $runParallel([
    ['userId' => $s1->id, 'machineId' => 31, 'startTime' => $slotStart, 'endTime' => $slotEnd],
    ['userId' => $s2->id, 'machineId' => 31, 'startTime' => $slotStart, 'endTime' => $slotEnd],
]);

$slotSuccesses = count(array_filter($slotRace, fn ($r) => $r['code'] === 0));
if ($slotSuccesses !== 1 || Reservation::where('resource_id', 31)->count() !== 1) {
    fwrite(STDERR, "FAIL slot-overlap race: ".json_encode($slotRace)."\n");
    exit(1);
}
echo "PASS slot-overlap race (1 succeeded, 1 rejected)\n";

// 2. Same student with 7h used (limit 8h) racing 2x 2h bookings on different machines
$engine = $app->make(BookingEngineService::class);
for ($i = 0; $i < 3; $i++) {
    $engine->createOrUpdate($s3, [
        'resourceId' => 32,
        'startTime' => CampusTime::toIsoZ($day->copy()->setTime(8 + ($i * 2), 0)->utc()),
        'endTime' => CampusTime::toIsoZ($day->copy()->setTime(10 + ($i * 2), 0)->utc()),
        'participantIds' => [],
    ]);
}
$engine->createOrUpdate($s3, [
    'resourceId' => 32,
    'startTime' => CampusTime::toIsoZ($day->copy()->setTime(14, 0)->utc()),
    'endTime' => CampusTime::toIsoZ($day->copy()->setTime(15, 0)->utc()),
    'participantIds' => [],
]);

$quotaRace = $runParallel([
    [
        'userId' => $s3->id,
        'machineId' => 33,
        'startTime' => CampusTime::toIsoZ($day->copy()->setTime(16, 0)->utc()),
        'endTime' => CampusTime::toIsoZ($day->copy()->setTime(17, 0)->utc()),
    ],
    [
        'userId' => $s3->id,
        'machineId' => 34,
        'startTime' => CampusTime::toIsoZ($day->copy()->setTime(16, 0)->utc()),
        'endTime' => CampusTime::toIsoZ($day->copy()->setTime(17, 0)->utc()),
    ],
]);

$quotaSuccesses = count(array_filter($quotaRace, fn ($r) => $r['code'] === 0));
if ($quotaSuccesses !== 1) {
    fwrite(STDERR, "FAIL quota race: ".json_encode($quotaRace)."\n");
    exit(1);
}
echo "PASS weekly-quota race (1 succeeded, 1 rejected, cap enforced)\n";
@unlink($dbFile);
exit(0);
