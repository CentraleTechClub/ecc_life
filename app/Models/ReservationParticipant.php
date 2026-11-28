<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReservationParticipant extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'reservation_id',
        'user_id',
        'status',
        'confirmation_token_hash',
        'invited_at',
        'expires_at',
        'confirmed_at',
    ];

    protected function casts(): array
    {
        return [
            'reservation_id' => 'integer',
            'user_id' => 'integer',
            'invited_at' => 'datetime',
            'expires_at' => 'datetime',
            'confirmed_at' => 'datetime',
        ];
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class, 'reservation_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
