<?php

return [
    'timezone' => env('CAMPUS_TIMEZONE', 'Africa/Casablanca'),
    'email_delivery_mode' => env('CAMPUS_EMAIL_DELIVERY_MODE', 'redirect'),
    'email_redirect_to' => env('CAMPUS_EMAIL_REDIRECT_TO', 'anwar.mounir@centrale-casablanca.ma'),
    'max_email_delay_minutes' => (int) env('CAMPUS_MAX_EMAIL_DELAY_MINUTES', 15),
    'demo_seed_enabled' => (bool) env('DEMO_SEED_ENABLED', false),
    'demo_password' => env('DEMO_PASSWORD', ''),
    'protected_superadmin_email' => 'centraletech@centrale-casablanca.ma',

    // Default operational rules (editable live via /admin platform_settings)
    'biblio_weekly_limit_sessions' => 5,
    'biblio_max_session_hours' => 3,
    'biblio_min_co_participants' => 2,
    'laundry_weekly_limit_hours' => 8,
    'laundry_max_session_hours' => 2,
    'sport_private_min_co_participants' => 3,
    'room_scolarite_start' => '08:30',
    'room_scolarite_end' => '18:00',
    'music_open_hour' => '11:00',
    'music_close_hour' => '00:00',
    'music_min_advance_hours' => 2,
    'music_daily_limit_per_user' => 2,
    'music_manager_name' => env('CAMPUS_MUSIC_MANAGER_NAME', 'Jovite Jean-Paul Gbatta'),
    'music_whatsapp_phone' => env('CAMPUS_MUSIC_WHATSAPP_PHONE', ''),
    'music_default_pickup_note' => 'Clé disponible auprès du responsable Salle de Musique. Veillez au respect du matériel acoustique.',
    'sports_priority_emails' => [
        'bds.ecc@centrale-casablanca.ma',
        'mostafa.rahmouni@centrale-casablanca.ma',
    ],
    'support_email' => 'centraletech@centrale-casablanca.ma',
    'edunao_url' => 'https://centrale-casablanca.edunao.com/login/index.php',
    'proes_url' => 'https://proes.fecc.ma',
];
