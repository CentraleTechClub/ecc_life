<?php

namespace App\Enums;

enum ReservationStatus: string
{
    case DRAFT = 'DRAFT';
    case PENDING_SCOLARITE = 'PENDING_SCOLARITE';
    case PENDING_CAMPUS = 'PENDING_CAMPUS';
    case PENDING_MEMBERS = 'PENDING_MEMBERS';
    case MEMBER_CONFIRMED = 'MEMBER_CONFIRMED';
    case CONFIRMED = 'CONFIRMED';
    case REJECTED = 'REJECTED';
    case CANCELLED = 'CANCELLED';
    case NO_SHOW = 'NO_SHOW';
    case COMPLETED = 'COMPLETED';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
