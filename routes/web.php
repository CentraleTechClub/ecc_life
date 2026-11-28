<?php

use App\Enums\UserRole;
use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AnnouncementController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BiblioController;
use App\Http\Controllers\Api\EdtController;
use App\Http\Controllers\Api\GuardController;
use App\Http\Controllers\Api\LaundryController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\ReservationController;
use App\Http\Controllers\Api\RoomController;
use App\Http\Controllers\Api\SportsController;
use App\Http\Controllers\Api\StorageController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

// ---------------------------------------------------------------------------
// API JSON Routes (Session Cookies + CSRF)
// ---------------------------------------------------------------------------
Route::prefix('api')->group(function () {
    // Public auth & recovery endpoints
    Route::get('/auth/csrf', [AuthController::class, 'csrf']);
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:signup');
    Route::match(['get', 'post'], '/auth/verify-email', [AuthController::class, 'verifyEmail'])->middleware('throttle:signup');
    Route::post('/auth/resend-verification', [AuthController::class, 'resendVerification'])->middleware('throttle:reset');
    Route::post('/auth/forgot-password', [PasswordResetController::class, 'sendResetLinkEmail'])->middleware('throttle:reset');
    Route::post('/auth/reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:reset');

    // Public read-only catalogues & boards
    Route::get('/settings/public', [AdminController::class, 'publicSettings']);
    Route::get('/rooms', [RoomController::class, 'index']);
    Route::get('/biblio/boxes', [BiblioController::class, 'boxes']);
    Route::get('/sports/facilities', [SportsController::class, 'facilities']);
    Route::get('/sports/resources', [SportsController::class, 'facilities']);
    Route::get('/clubs/announcements', [AnnouncementController::class, 'index']);
    Route::get('/edt/current', [EdtController::class, 'current']);

    // Authenticated & verified routes
    Route::middleware(['auth', 'session.version', 'verified.account', 'throttle:api-read', 'throttle:api-write'])->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::get('/auth/students/list', [AuthController::class, 'studentsList']);

        // Rooms
        Route::get('/rooms/{id}/schedule', [RoomController::class, 'schedule'])->whereNumber('id');
        Route::get('/rooms/my-requests', [RoomController::class, 'myRequests']);
        Route::post('/rooms/requests', [RoomController::class, 'store']);
        Route::put('/rooms/requests/{id}', [RoomController::class, 'update'])->whereNumber('id');

        Route::middleware('role:'.implode(',', [
            UserRole::SCOLARITE_STAFF->value,
            UserRole::CAMPUS_STAFF->value,
            UserRole::PLATFORM_ADMIN->value,
        ]))->group(function () {
            Route::get('/rooms/admin/pending', [RoomController::class, 'pending']);
            Route::get('/rooms/pending', [RoomController::class, 'pending']);
            Route::post('/rooms/admin/review/{id}', [RoomController::class, 'review'])->whereNumber('id');
            Route::post('/rooms/admin/review', [RoomController::class, 'review']);
            Route::post('/rooms/review', [RoomController::class, 'review']);
        });

        // Guards
        Route::middleware('role:'.implode(',', [
            UserRole::SECURITY_GUARD->value,
            UserRole::CAMPUS_STAFF->value,
            UserRole::PLATFORM_ADMIN->value,
        ]))->group(function () {
            Route::get('/rooms/guards/daily-list', [GuardController::class, 'approved']);
            Route::get('/guards/approved-reservations', [GuardController::class, 'approved']);
            Route::get('/guards/all-reservations', [GuardController::class, 'approved']);
        });

        // BiblioBox
        Route::get('/biblio/all-boxes-schedule', [BiblioController::class, 'schedule']);
        Route::get('/biblio/schedule', [BiblioController::class, 'schedule']);
        Route::post('/biblio/reserve', [BiblioController::class, 'reserve']);
        Route::delete('/biblio/reservations/{id}', [BiblioController::class, 'cancel'])->whereNumber('id');
        Route::post('/biblio/reservations/{id}', [BiblioController::class, 'cancel'])->whereNumber('id');
        Route::post('/biblio/cancel', [BiblioController::class, 'cancel']);

        Route::middleware('role:'.implode(',', [
            UserRole::BIBLIO_ADMIN->value,
            UserRole::PLATFORM_ADMIN->value,
        ]))->group(function () {
            Route::post('/biblio/bulk-reserve', [BiblioController::class, 'bulkReserve']);
            Route::post('/biblio/quota-reset/{id}', [BiblioController::class, 'resetQuota'])->whereNumber('id');
            Route::post('/biblio/reset-quota', [BiblioController::class, 'resetQuota']);
        });

        // Laundry
        Route::get('/laundry/group-schedule', [LaundryController::class, 'schedule']);
        Route::get('/laundry/slots', [LaundryController::class, 'schedule']);
        Route::post('/laundry/reserve', [LaundryController::class, 'reserve']);
        Route::delete('/laundry/reservations/{id}', [LaundryController::class, 'cancel'])->whereNumber('id');
        Route::post('/laundry/reservations/{id}', [LaundryController::class, 'cancel'])->whereNumber('id');
        Route::post('/laundry/cancel', [LaundryController::class, 'cancel']);

        Route::middleware('role:'.implode(',', [
            UserRole::LAUNDRY_ADMIN->value,
            UserRole::PLATFORM_ADMIN->value,
        ]))->group(function () {
            Route::post('/laundry/quota-reset/{id}', [LaundryController::class, 'resetQuota'])->whereNumber('id');
            Route::post('/laundry/reset-quota', [LaundryController::class, 'resetQuota']);
        });

        // Sports & Music
        Route::get('/sports/facilities/{id}/schedule', [SportsController::class, 'schedule'])->whereNumber('id');
        Route::get('/sports/schedule', [SportsController::class, 'schedule']);
        Route::post('/sports/sessions', [SportsController::class, 'store']);
        Route::post('/sports/reserve', [SportsController::class, 'store']);
        Route::post('/sports/sessions/{id}/join', [SportsController::class, 'join'])->whereNumber('id');
        Route::post('/sports/sessions/{id}/leave', [SportsController::class, 'leave'])->whereNumber('id');

        Route::middleware('role:'.implode(',', [
            UserRole::MUSIC_APPROVER->value,
            UserRole::PLATFORM_ADMIN->value,
        ]))->group(function () {
            Route::get('/sports/music-pending', [SportsController::class, 'musicPending']);
            Route::get('/sports/music-history', [SportsController::class, 'musicHistory']);
            Route::post('/sports/music-approve/{id}', [SportsController::class, 'musicApprove'])->whereNumber('id');
            Route::post('/sports/music-reject/{id}', [SportsController::class, 'musicReject'])->whereNumber('id');
        });

        // Generic reservation cancellation & invitations
        Route::post('/reservations/{id}/cancel', [ReservationController::class, 'cancel'])->whereNumber('id');
        Route::get('/reservations/invitations', [ReservationController::class, 'invitations']);
        Route::post('/reservations/respond', [ReservationController::class, 'respond']);
        Route::post('/biblio/confirm-member-link', [ReservationController::class, 'respond']);
        Route::post('/sports/confirm-participant-link', [ReservationController::class, 'respond']);

        // Club announcements & local file storage
        Route::post('/clubs/announcements', [AnnouncementController::class, 'store']);
        Route::post('/clubs/announcements/auto-arrange', [AnnouncementController::class, 'autoArrange']);
        Route::delete('/clubs/announcements/{id}', [AnnouncementController::class, 'destroy'])->whereNumber('id');
        Route::post('/storage/announcements', [StorageController::class, 'uploadAnnouncementFile'])
            ->middleware('throttle:uploads');
        Route::delete('/storage/announcements', [StorageController::class, 'deleteAnnouncementFiles']);

        // Notifications
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
        Route::post('/notifications/{id}/read', [NotificationController::class, 'read'])->whereNumber('id');
        Route::delete('/notifications/{id}', [NotificationController::class, 'destroy'])->whereNumber('id');

        // EDT uploads
        Route::middleware('role:'.implode(',', [
            UserRole::SCOLARITE_STAFF->value,
            UserRole::PLATFORM_ADMIN->value,
        ]))->group(function () {
            Route::post('/edt/upload', [EdtController::class, 'upload'])->middleware('throttle:uploads');
            Route::post('/edt/reset', [EdtController::class, 'reset']);
        });

        // Super Admin Console (PLATFORM_ADMIN)
        Route::prefix('admin')->middleware('role:'.UserRole::PLATFORM_ADMIN->value)->group(function () {
            Route::get('/overview', [AdminController::class, 'overview']);
            Route::get('/quotas', [AdminController::class, 'quotas']);
            Route::post('/quotas/reset-all', [AdminController::class, 'resetAllQuotas']);
            Route::get('/settings', [AdminController::class, 'settings']);
            Route::put('/settings', [AdminController::class, 'updateSettings']);
            Route::get('/resources', [AdminController::class, 'resources']);
            Route::post('/resources', [AdminController::class, 'storeResource']);
            Route::put('/resources/{id}', [AdminController::class, 'updateResource'])->whereNumber('id');
            Route::delete('/resources/{id}', [AdminController::class, 'destroyResource'])->whereNumber('id');
            Route::get('/blocked-slots', [AdminController::class, 'blockedSlots']);
            Route::post('/blocked-slots', [AdminController::class, 'storeBlockedSlot']);
            Route::delete('/blocked-slots/{id}', [AdminController::class, 'destroyBlockedSlot'])->whereNumber('id');
            Route::get('/users', [AdminController::class, 'users']);
            Route::post('/users', [AdminController::class, 'storeUser']);
            Route::put('/users/{id}/role', [AdminController::class, 'updateUserRole'])->whereNumber('id');
            Route::delete('/users/{id}', [AdminController::class, 'destroyUser'])->whereNumber('id');
            Route::post('/queue/retry-failed', [AdminController::class, 'retryFailedJobs']);
            Route::post('/queue/flush-failed', [AdminController::class, 'flushFailedJobs']);
        });
    });

    Route::any('/{any}', fn () => response()->json(['message' => 'Point d’entrée API introuvable.'], 404))
        ->where('any', '.*');
});

// ---------------------------------------------------------------------------
// SPA Web Routes (React Router Browser History Entry Points)
// ---------------------------------------------------------------------------
Route::get('/', [SpaController::class, 'index']);
Route::get('/rooms', [SpaController::class, 'index']);
Route::get('/rooms/my-requests', [SpaController::class, 'index']);
Route::get('/biblio', [SpaController::class, 'index']);
Route::get('/laundry', [SpaController::class, 'index']);
Route::get('/sports', [SpaController::class, 'index']);
Route::get('/approvals', [SpaController::class, 'index']);
Route::get('/music-approvals', [SpaController::class, 'index']);
Route::get('/music-approvals/history', [SpaController::class, 'index']);
Route::get('/guards', [SpaController::class, 'index']);
Route::get('/admin', [SpaController::class, 'index']);
Route::get('/reset-password/{token}', [SpaController::class, 'index']);
Route::get('/verify-email', [SpaController::class, 'index']);
Route::get('/confirm-biblio', [SpaController::class, 'index']);
Route::get('/confirm-sport', [SpaController::class, 'index']);
