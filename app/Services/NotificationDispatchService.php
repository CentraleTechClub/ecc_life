<?php

namespace App\Services;

use App\Jobs\SendCampusTransactionalMail;
use App\Models\CampusNotification;
use App\Models\Reservation;
use App\Models\User;

class NotificationDispatchService
{
    /**
     * Records an in-app notification inside the current DB transaction and
     * queues the corresponding email job after commit.
     *
     * @param  array<string, mixed>  $extra
     */
    public function notify(
        int $targetUserId,
        string $eventKind,
        Reservation $reservation,
        string $message,
        array $extra = []
    ): void {
        $nowUtc = now('UTC');

        CampusNotification::create([
            'user_id' => $targetUserId,
            'reservation_id' => $reservation->id,
            'kind' => $eventKind,
            'title' => 'ECC Campus',
            'message' => $message,
            'created_at' => $nowUtc,
        ]);

        $reservation->loadMissing(['resource', 'user', 'reviewer', 'participants.user']);

        $coParticipants = $reservation->participants
            ->where('status', 'CONFIRMED')
            ->map(fn ($p) => $p->user?->fullName())
            ->filter()
            ->values()
            ->all();

        $snapshot = [
            'id' => $reservation->id,
            'resourceName' => $reservation->resource?->name ?? 'Espace Campus',
            'resourceType' => $reservation->resource?->type->value ?? 'ROOM',
            'startTime' => CampusTime::toIsoZ($reservation->start_time),
            'endTime' => CampusTime::toIsoZ($reservation->end_time),
            'status' => $reservation->status->value,
            'purpose' => $reservation->purpose,
            'contactPhone' => $reservation->contact_phone,
            'activityType' => $reservation->activity_type,
            'equipments' => $reservation->equipments ?? [],
            'adminMessage' => $reservation->admin_message,
            'rejectionReason' => $reservation->rejection_reason,
            'keyPickupInstructions' => $reservation->key_pickup_instructions,
            'requesterName' => $reservation->user?->fullName() ?? 'Étudiant ECC',
            'requesterEmail' => $reservation->user?->email ?? '',
            'reviewerName' => $reservation->reviewer?->fullName() ?? 'Administration ECC',
            'coParticipants' => $coParticipants,
        ];

        $recipient = User::find($targetUserId);
        if (! $recipient) {
            return;
        }

        try {
            SendCampusTransactionalMail::dispatch(
                targetUserId: $targetUserId,
                recipientEmail: $recipient->email,
                recipientName: $recipient->fullName(),
                eventKind: $eventKind,
                message: $message,
                reservationSnapshot: $snapshot,
                extra: $extra,
            )->afterCommit();
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
