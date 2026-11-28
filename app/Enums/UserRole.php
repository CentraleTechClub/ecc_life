<?php

namespace App\Enums;

enum UserRole: string
{
    case STUDENT = 'STUDENT';
    case CLUB_LEAD = 'CLUB_LEAD';
    case SCOLARITE_STAFF = 'SCOLARITE_STAFF';
    case CAMPUS_STAFF = 'CAMPUS_STAFF';
    case BIBLIO_ADMIN = 'BIBLIO_ADMIN';
    case LAUNDRY_ADMIN = 'LAUNDRY_ADMIN';
    case MUSIC_APPROVER = 'MUSIC_APPROVER';
    case SECURITY_GUARD = 'SECURITY_GUARD';
    case PLATFORM_ADMIN = 'PLATFORM_ADMIN';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
