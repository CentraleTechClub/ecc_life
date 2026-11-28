<?php

namespace App\Services;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Enums\UserRole;
use App\Models\Reservation;
use App\Models\User;

class CampusPermissions
{
    public const PROTECTED_SUPERADMIN_EMAIL = 'centraletech@centrale-casablanca.ma';

    public const SPORTS_PRIORITY_EMAILS = [
        'bds.ecc@centrale-casablanca.ma',
        'mostafa.rahmouni@centrale-casablanca.ma',
    ];

    public static function isProtectedSuperAdmin(User|string $userOrEmail): bool
    {
        $email = $userOrEmail instanceof User ? $userOrEmail->email : $userOrEmail;
        $protected = self::PROTECTED_SUPERADMIN_EMAIL;
        if (function_exists('app') && app()->bound('config')) {
            $protected = (string) config('campus.protected_superadmin_email', self::PROTECTED_SUPERADMIN_EMAIL);
        }

        return strtolower(trim($email)) === strtolower(trim($protected));
    }

    /**
     * @return array<int, string>
     */
    public static function sportsPriorityEmails(): array
    {
        if (function_exists('app') && app()->bound(CampusSettingsService::class)) {
            return app(CampusSettingsService::class)->stringList('sports_priority_emails', self::SPORTS_PRIORITY_EMAILS);
        }

        try {
            return (new CampusSettingsService)->stringList('sports_priority_emails', self::SPORTS_PRIORITY_EMAILS);
        } catch (\Throwable) {
            return self::SPORTS_PRIORITY_EMAILS;
        }
    }

    public static function isManager(User $user, ResourceType $kind): bool
    {
        if ($user->role === UserRole::PLATFORM_ADMIN) {
            return true;
        }

        return match ($kind) {
            ResourceType::BOX => $user->role === UserRole::BIBLIO_ADMIN,
            ResourceType::LAUNDRY => $user->role === UserRole::LAUNDRY_ADMIN,
            ResourceType::MUSIC => $user->role === UserRole::MUSIC_APPROVER,
            ResourceType::ROOM => in_array($user->role, [UserRole::SCOLARITE_STAFF, UserRole::CAMPUS_STAFF], true),
            ResourceType::SPORT => in_array(strtolower(trim($user->email)), self::sportsPriorityEmails(), true),
        };
    }

    public static function hasPriority(User $user, ResourceType $kind): bool
    {
        return in_array($kind, [ResourceType::BOX, ResourceType::SPORT], true)
            && self::isManager($user, $kind);
    }

    public static function canManageAnnouncements(User $user): bool
    {
        return in_array($user->role, [
            UserRole::CLUB_LEAD,
            UserRole::SCOLARITE_STAFF,
            UserRole::CAMPUS_STAFF,
            UserRole::PLATFORM_ADMIN,
        ], true);
    }

    public static function canManageEdt(User $user): bool
    {
        return in_array($user->role, [
            UserRole::SCOLARITE_STAFF,
            UserRole::PLATFORM_ADMIN,
        ], true);
    }

    public static function canAccessGuards(User $user): bool
    {
        return in_array($user->role, [
            UserRole::SECURITY_GUARD,
            UserRole::CAMPUS_STAFF,
            UserRole::PLATFORM_ADMIN,
        ], true);
    }

    public static function canReadReservation(User $user, Reservation $reservation): bool
    {
        if ($reservation->user_id === $user->id) {
            return true;
        }

        $kind = $reservation->resource?->type;
        if ($kind && self::isManager($user, $kind)) {
            return true;
        }

        if (
            in_array($user->role, [UserRole::SECURITY_GUARD, UserRole::CAMPUS_STAFF], true)
            && $kind
            && in_array($kind, [ResourceType::ROOM, ResourceType::SPORT, ResourceType::MUSIC], true)
            && in_array($reservation->status, [ReservationStatus::CONFIRMED, ReservationStatus::MEMBER_CONFIRMED], true)
        ) {
            return true;
        }

        return $reservation->participants()->where('user_id', $user->id)->exists();
    }
}
