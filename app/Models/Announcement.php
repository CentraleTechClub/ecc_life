<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Announcement extends Model
{
    protected $fillable = [
        'title',
        'club_name',
        'club_email',
        'description',
        'event_date',
        'location',
        'image_url',
        'registration_link',
        'expires_at',
        'font_style',
        'attachments',
        'position',
        'created_by_id',
    ];

    protected function casts(): array
    {
        return [
            'event_date' => 'datetime',
            'expires_at' => 'datetime',
            'attachments' => 'array',
            'position' => 'array',
            'created_by_id' => 'integer',
        ];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_id');
    }
}
