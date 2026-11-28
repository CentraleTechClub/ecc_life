<?php

namespace App\Services;

use App\Models\PlatformSetting;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class CampusSettingsService
{
    public const CACHE_KEY = 'campus:platform-settings:v1';

    /**
     * @return array<string, mixed>
     */
    public static function defaults(): array
    {
        $cfg = function (string $key, mixed $fallback): mixed {
            if (function_exists('app') && app()->bound('config')) {
                return config('campus.'.$key, $fallback);
            }

            return $fallback;
        };

        return [
            'biblio_weekly_limit_sessions' => (int) $cfg('biblio_weekly_limit_sessions', 5),
            'biblio_max_session_hours' => (int) $cfg('biblio_max_session_hours', 3),
            'biblio_min_co_participants' => (int) $cfg('biblio_min_co_participants', 2),
            'laundry_weekly_limit_hours' => (int) $cfg('laundry_weekly_limit_hours', 8),
            'laundry_max_session_hours' => (int) $cfg('laundry_max_session_hours', 2),
            'sport_private_min_co_participants' => (int) $cfg('sport_private_min_co_participants', 3),
            'room_scolarite_start' => (string) $cfg('room_scolarite_start', '08:30'),
            'room_scolarite_end' => (string) $cfg('room_scolarite_end', '18:00'),
            'music_open_hour' => (string) $cfg('music_open_hour', '11:00'),
            'music_close_hour' => (string) $cfg('music_close_hour', '00:00'),
            'music_min_advance_hours' => (int) $cfg('music_min_advance_hours', 2),
            'music_daily_limit_per_user' => (int) $cfg('music_daily_limit_per_user', 2),
            'music_manager_name' => (string) $cfg('music_manager_name', 'Jovite Jean-Paul Gbatta'),
            'music_whatsapp_phone' => (string) $cfg('music_whatsapp_phone', ''),
            'music_default_pickup_note' => (string) $cfg('music_default_pickup_note', 'Clé disponible auprès du responsable Salle de Musique. Veillez au respect du matériel acoustique.'),
            'sports_priority_emails' => array_values(array_map(
                'strtolower',
                (array) $cfg('sports_priority_emails', [
                    'bds.ecc@centrale-casablanca.ma',
                    'mostafa.rahmouni@centrale-casablanca.ma',
                ])
            )),
            'support_email' => (string) $cfg('support_email', 'centraletech@centrale-casablanca.ma'),
            'edunao_url' => (string) $cfg('edunao_url', 'https://centrale-casablanca.edunao.com/login/index.php'),
            'proes_url' => (string) $cfg('proes_url', 'https://proes.fecc.ma'),
            'campus_banner_enabled' => false,
            'campus_banner_message' => '',
            'shuttle_student_rows' => self::defaultStudentShuttleRows(),
            'shuttle_stagiaires_rows' => self::defaultStagiairesShuttleRows(),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function defaultStudentShuttleRows(): array
    {
        return [
            ['days' => 'Lundi–Vendredi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Campus Bouskoura', 'arrival' => 'Technopark', 'depTime' => '12h25', 'arrTime' => '12h45'],
            ['days' => 'Lundi–Vendredi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Technopark', 'arrival' => 'Campus Bouskoura', 'depTime' => '13h40', 'arrTime' => '14h00'],
            ['days' => 'Lundi–Vendredi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Campus Bouskoura', 'arrival' => 'Technopark', 'depTime' => '17h00', 'arrTime' => '17h15'],
            ['days' => 'Lundi–Vendredi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Campus Bouskoura', 'arrival' => 'Technopark', 'depTime' => '18h10', 'arrTime' => '18h30'],
            ['days' => 'Lundi–Vendredi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Technopark', 'arrival' => 'Campus Bouskoura', 'depTime' => '19h30', 'arrTime' => '19h45'],
            ['days' => 'Lundi–Vendredi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Technopark', 'arrival' => 'Campus Bouskoura', 'depTime' => '20h00', 'arrTime' => '20h15'],
            ['days' => 'Samedi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Campus Bouskoura', 'arrival' => 'Technopark', 'depTime' => '12h30', 'arrTime' => '12h45'],
            ['days' => 'Samedi', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Technopark', 'arrival' => 'Campus Bouskoura', 'depTime' => '19h00', 'arrTime' => '19h15'],
            ['days' => 'Dimanche', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Campus Bouskoura', 'arrival' => 'Technopark', 'depTime' => '9h30', 'arrTime' => '9h45'],
            ['days' => 'Dimanche', 'service' => 'Navette Étudiant', 'seats' => 17, 'departure' => 'Technopark', 'arrival' => 'Campus Bouskoura', 'depTime' => '15h30', 'arrTime' => '15h45'],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function defaultStagiairesShuttleRows(): array
    {
        return [
            [
                'days' => 'Lundi–Vendredi',
                'service' => 'Navette Stagiaires Exceptionnelle',
                'seats' => 17,
                'departure' => 'Campus Bouskoura',
                'stops' => ['Technopark', 'Boulevard Abdelmoumen', "Espace Porte d'Anfa", 'Marina'],
                'time' => '7h30',
            ],
            [
                'days' => 'Lundi–Vendredi',
                'service' => 'Navette Stagiaires Exceptionnelle',
                'seats' => 17,
                'departure' => 'Marina',
                'stops' => ["Espace Porte d'Anfa", 'Boulevard Abdelmoumen', 'Technopark', 'Campus Bouskoura'],
                'time' => '18h25',
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        $defaults = self::defaults();

        if (! function_exists('app') || ! app()->bound('db') || ! app()->bound('cache')) {
            return $defaults;
        }

        try {
            $stored = Cache::store('database')->remember(self::CACHE_KEY, 3600, function () {
                $rows = PlatformSetting::query()->get(['key', 'value']);
                $map = [];
                foreach ($rows as $row) {
                    $decoded = json_decode((string) $row->value, true);
                    if (json_last_error() === JSON_ERROR_NONE) {
                        $map[$row->key] = $decoded;
                    }
                }

                return $map;
            });

            return array_replace($defaults, is_array($stored) ? $stored : []);
        } catch (\Throwable) {
            return $defaults;
        }
    }

    public function get(string $key, mixed $fallback = null): mixed
    {
        $all = $this->all();

        return array_key_exists($key, $all) ? $all[$key] : $fallback;
    }

    public function int(string $key, int $fallback): int
    {
        return (int) $this->get($key, $fallback);
    }

    public function float(string $key, float $fallback): float
    {
        return (float) $this->get($key, $fallback);
    }

    public function bool(string $key, bool $fallback = false): bool
    {
        return (bool) $this->get($key, $fallback);
    }

    public function string(string $key, string $fallback = ''): string
    {
        return (string) $this->get($key, $fallback);
    }

    /**
     * @param  array<int, string>  $fallback
     * @return array<int, string>
     */
    public function stringList(string $key, array $fallback = []): array
    {
        $val = $this->get($key, $fallback);
        if (! is_array($val)) {
            return $fallback;
        }

        return array_values(array_filter(array_map(
            fn ($item) => is_string($item) ? strtolower(trim($item)) : '',
            $val
        )));
    }

    /**
     * @param  array<string, mixed>  $updates
     * @return array<string, mixed>
     */
    public function update(User $actor, array $updates): array
    {
        $allowedKeys = array_keys(self::defaults());

        DB::transaction(function () use ($actor, $updates, $allowedKeys) {
            $nowUtc = now('UTC');
            foreach ($updates as $key => $value) {
                if (! in_array($key, $allowedKeys, true)) {
                    continue;
                }

                PlatformSetting::updateOrCreate(
                    ['key' => $key],
                    [
                        'value' => json_encode($value, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
                        'updated_by_id' => $actor->id,
                        'updated_at' => $nowUtc,
                    ]
                );
            }
        }, 3);

        try {
            Cache::store('database')->forget(self::CACHE_KEY);
        } catch (\Throwable) {
            // Ignore cache clear failure if store is transient
        }

        return $this->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function publicPayload(): array
    {
        return $this->all();
    }
}
