<?php

namespace App\Services;

use App\Models\Announcement;
use App\Models\BlockedSlot;
use App\Models\CampusEdtVersion;
use App\Models\CampusNotification;
use App\Models\Reservation;
use App\Models\Resource;
use App\Models\User;

class ApiSerializer
{
    public static function user(User $user, ?array $quotas = null): array
    {
        $payload = [
            'id' => $user->id,
            'email' => $user->email,
            'firstName' => $user->first_name,
            'lastName' => $user->last_name,
            'role' => $user->role->value,
            'studentId' => $user->student_id,
            'roomNumber' => $user->room_number,
            'isVerified' => $user->isVerified(),
            'createdAt' => CampusTime::toIsoZ($user->created_at),
            'updatedAt' => CampusTime::toIsoZ($user->updated_at),
        ];

        if ($quotas !== null) {
            $payload['quotas'] = $quotas;
        }

        return $payload;
    }

    public static function studentDirectoryItem(User $user): array
    {
        return [
            'id' => $user->id,
            'email' => $user->email,
            'firstName' => $user->first_name,
            'lastName' => $user->last_name,
            'role' => $user->role->value,
            'studentId' => $user->student_id,
        ];
    }

    public static function resource(Resource $resource): array
    {
        return [
            'id' => $resource->id,
            'name' => $resource->name,
            'code' => $resource->code,
            'type' => $resource->type->value,
            'capacity' => $resource->capacity,
            'location' => $resource->location,
            'equipment' => $resource->equipment,
            'status' => $resource->status,
            'categoryId' => $resource->category_id,
        ];
    }

    public static function blockedSlot(BlockedSlot $slot): array
    {
        return [
            'id' => $slot->id,
            'resourceId' => $slot->resource_id,
            'title' => $slot->title,
            'startTime' => CampusTime::toIsoZ($slot->start_time),
            'endTime' => CampusTime::toIsoZ($slot->end_time),
            'createdById' => $slot->created_by_id,
            'createdAt' => CampusTime::toIsoZ($slot->created_at),
        ];
    }

    public static function reservation(Reservation $reservation): array
    {
        $reservation->loadMissing(['resource', 'participants']);

        $participantIds = $reservation->participants
            ->where('status', '!=', 'DECLINED')
            ->sortBy('id')
            ->pluck('user_id')
            ->values()
            ->all();

        return [
            'id' => $reservation->id,
            'userId' => $reservation->user_id,
            'resourceId' => $reservation->resource_id,
            'resourceType' => $reservation->resource?->type->value,
            'startTime' => CampusTime::toIsoZ($reservation->start_time),
            'endTime' => CampusTime::toIsoZ($reservation->end_time),
            'purpose' => $reservation->purpose,
            'organization' => $reservation->organization,
            'participantCount' => $reservation->participant_count,
            'participantIds' => $participantIds,
            'equipmentRequested' => $reservation->equipment_requested,
            'adminMessage' => $reservation->admin_message,
            'isPrivate' => $reservation->is_private,
            'requiredConfirmations' => $reservation->required_confirmations,
            'activityType' => $reservation->activity_type,
            'contactPhone' => $reservation->contact_phone,
            'equipments' => $reservation->equipments,
            'keyPickupInstructions' => $reservation->key_pickup_instructions,
            'status' => $reservation->status->value,
            'rejectionReason' => $reservation->rejection_reason,
            'reviewedById' => $reservation->reviewed_by_id,
            'reviewedAt' => CampusTime::toIsoZ($reservation->reviewed_at),
            'revision' => $reservation->revision,
            'reviewHistory' => $reservation->review_history ?? [],
            'createdAt' => CampusTime::toIsoZ($reservation->created_at),
            'updatedAt' => CampusTime::toIsoZ($reservation->updated_at),
        ];
    }

    public static function announcement(Announcement $a): array
    {
        return [
            'id' => $a->id,
            'title' => $a->title,
            'clubName' => $a->club_name,
            'clubEmail' => $a->club_email,
            'description' => $a->description,
            'eventDate' => CampusTime::toIsoZ($a->event_date),
            'location' => $a->location,
            'imageUrl' => $a->image_url,
            'registrationLink' => $a->registration_link,
            'expiresAt' => CampusTime::toIsoZ($a->expires_at),
            'fontStyle' => $a->font_style,
            'attachments' => $a->attachments ?? [],
            'position' => $a->position ?? ['x' => 50, 'y' => 50, 'width' => 'medium', 'rotation' => 0],
            'createdById' => $a->created_by_id,
            'authorId' => $a->created_by_id,
            'createdAt' => CampusTime::toIsoZ($a->created_at),
            'updatedAt' => CampusTime::toIsoZ($a->updated_at),
        ];
    }

    public static function notification(CampusNotification $n): array
    {
        return [
            'id' => $n->id,
            'userId' => $n->user_id,
            'reservationId' => $n->reservation_id,
            'title' => $n->title,
            'message' => $n->message,
            'type' => $n->kind === 'DISPLACED' ? 'WARNING' : 'INFO',
            'read' => $n->read_at !== null,
            'createdAt' => CampusTime::toIsoZ($n->created_at),
        ];
    }

    public static function edtVersion(CampusEdtVersion $version): array
    {
        $promoLabels = [
            '1A' => '1ère Année Ingénieur (1A - S5)',
            '2A' => '2ème Année Ingénieur (2A - S7)',
            '3A' => '3ème Année Ingénieur (3A - S9)',
            'B1' => 'Bachelor 1ère Année (B1)',
            'B2' => 'Bachelor 2ème Année (B2)',
            'B3' => 'Bachelor 3ème Année (B3)',
            'B4' => 'Bachelor 4ème Année (B4)',
        ];

        $monday = $version->week_monday->copy();
        $friday = $monday->copy()->addDays(4);

        return [
            'id' => $version->id,
            'promo' => $version->promo,
            'promoLabel' => $promoLabels[$version->promo] ?? $version->promo,
            'weekLabel' => 'Semaine du '.$monday->format('d/m').' au '.$friday->format('d/m/Y'),
            'weekMonday' => $monday->format('Y-m-d'),
            'fileName' => $version->file_name,
            'fileSize' => $version->file_size,
            'uploadedAt' => CampusTime::toIsoZ($version->uploaded_at),
            'uploadedBy' => $version->uploaded_by,
            'pdfDataUrl' => '/storage/'.$version->disk_path,
        ];
    }
}
