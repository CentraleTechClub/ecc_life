<?php

namespace App\Models;

use App\Enums\ReservationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Reservation extends Model
{
    protected $fillable = [
        'batch_id',
        'user_id',
        'resource_id',
        'start_time',
        'end_time',
        'purpose',
        'organization',
        'participant_count',
        'equipment_requested',
        'admin_message',
        'is_private',
        'required_confirmations',
        'activity_type',
        'contact_phone',
        'equipments',
        'key_pickup_instructions',
        'status',
        'rejection_reason',
        'reviewed_by_id',
        'reviewed_at',
        'revision',
        'review_history',
    ];

    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'resource_id' => 'integer',
            'start_time' => 'datetime',
            'end_time' => 'datetime',
            'participant_count' => 'integer',
            'is_private' => 'boolean',
            'required_confirmations' => 'integer',
            'equipments' => 'array',
            'status' => ReservationStatus::class,
            'reviewed_by_id' => 'integer',
            'reviewed_at' => 'datetime',
            'revision' => 'integer',
            'review_history' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function resource(): BelongsTo
    {
        return $this->belongsTo(Resource::class, 'resource_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(ReservationParticipant::class, 'reservation_id');
    }
}
