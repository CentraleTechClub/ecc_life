<?php

namespace App\Enums;

enum ResourceType: string
{
    case ROOM = 'ROOM';
    case BOX = 'BOX';
    case LAUNDRY = 'LAUNDRY';
    case SPORT = 'SPORT';
    case MUSIC = 'MUSIC';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
