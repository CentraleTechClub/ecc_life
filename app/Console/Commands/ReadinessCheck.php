<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReadinessCheck extends Command
{
    protected $signature = 'campus:readiness';

    protected $description = 'Read-only production readiness diagnostic; never prints secrets or personal rows';

    public function handle(): int
    {
        $failed = 0;
        $check = function (bool $ok, string $label) use (&$failed): void {
            $this->line(($ok ? 'PASS ' : 'FAIL ').$label);
            $failed += (int) ! $ok;
        };

        $check(app()->environment('production'), 'APP_ENV is production');
        $check(! config('app.debug'), 'Debug details are disabled');
        $check((bool) config('app.key'), 'Application key is configured');
        $check(parse_url((string) config('app.url'), PHP_URL_SCHEME) === 'https', 'Canonical application URL uses HTTPS');
        $check((bool) config('session.secure'), 'Session cookies require HTTPS');
        $check(! config('campus.demo_seed_enabled'), 'Demo seeding is disabled');
        $check(! in_array(config('mail.default'), ['log', 'array', null], true), 'A delivery mailer is configured');
        $check(config('queue.default') === 'database', 'Background work uses database queue');
        $check(! file_exists(public_path('hot')), 'No development Vite hot file is present');
        $check(is_dir(public_path('storage')), 'Public storage link exists');

        $manifest = public_path('build/manifest.json');
        $assets = is_file($manifest) ? json_decode((string) file_get_contents($manifest), true) : null;
        $validAssets = is_array($assets);
        foreach (['resources/js/index.css', 'resources/js/main.tsx'] as $entry) {
            $validAssets = $validAssets
                && isset($assets[$entry]['file'])
                && is_file(public_path('build/'.$assets[$entry]['file']));
        }
        $check($validAssets, 'Built CSS and JavaScript exist in public/build');

        try {
            DB::connection()->getPdo();
            $check(true, 'Database connection works');

            $requiredTables = [
                'users',
                'email_verification_links',
                'password_reset_links',
                'sessions',
                'cache',
                'cache_locks',
                'jobs',
                'failed_jobs',
                'resource_categories',
                'resources',
                'blocked_slots',
                'reservations',
                'reservation_participants',
                'quota_resets',
                'announcements',
                'campus_edt_versions',
                'campus_edts',
                'campus_notifications',
                'platform_settings',
            ];

            foreach ($requiredTables as $table) {
                $check(Schema::hasTable($table), 'Required table: '.$table);
            }

            if (Schema::hasTable('migrations')) {
                $applied = DB::table('migrations')->pluck('migration')->all();
                $pending = array_filter(
                    glob(database_path('migrations/*.php')) ?: [],
                    fn ($file) => ! in_array(basename($file, '.php'), $applied, true)
                );
                $check($pending === [], 'All repository migrations have run');
            } else {
                $check(false, 'Migration history exists');
            }
        } catch (\Throwable) {
            $check(false, 'Database/schema inspection failed; inspect server logs privately');
        }

        $this->line('INFO Email delivery mode: '.(string) config('campus.email_delivery_mode', 'redirect'));
        $this->warn('MANUAL: verify CampusQueueWorker, CampusScheduler, real SMTP delivery, HTTPS routing and nightly backups.');

        return $failed > 0 ? self::FAILURE : self::SUCCESS;
    }
}
