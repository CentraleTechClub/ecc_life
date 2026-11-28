<?php

$campusQueueState = dirname(__DIR__, 2).'/storage/framework/campus-queue';
if (PHP_SAPI !== 'cli' || ($argv[1] ?? '') !== 'queue:work') {
    fwrite(STDERR, "This prepend file is only for the managed queue worker.\n");
    exit(64);
}
$campusQueueLock = fopen($campusQueueState.'/worker.lock', 'c+');
if ($campusQueueLock === false || ! flock($campusQueueLock, LOCK_EX | LOCK_NB)) {
    fwrite(STDERR, "Another managed worker owns the lock; no worker started.\n");
    exit(75);
}
if (is_file($campusQueueState.'/drain.request')) {
    exit(0);
}
$campusQueueIdentity = json_encode([
    'pid' => getmypid(),
    'generation' => bin2hex(random_bytes(16)),
    'startedUtc' => gmdate('c'),
], JSON_THROW_ON_ERROR);
if (file_put_contents($campusQueueState.'/worker.json', $campusQueueIdentity) === false) {
    fwrite(STDERR, "Cannot write worker identity; no worker started.\n");
    exit(74);
}
