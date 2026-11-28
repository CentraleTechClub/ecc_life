<?php

namespace App\Enums;

enum QuotaType: string
{
    case BIBLIO_SESSIONS = 'BIBLIO_SESSIONS';
    case LAUNDRY_HOURS = 'LAUNDRY_HOURS';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
