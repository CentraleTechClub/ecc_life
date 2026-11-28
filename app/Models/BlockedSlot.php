<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BlockedSlot extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'resource_id',
        'title',
        'start_time',
        'end_time',
        'created_by_id',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'resource_id' => 'integer',
            'created_by_id' => 'integer',
            'start_time' => 'datetime',
            'end_time' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function resource(): BelongsTo
    {
        return $this->belongsTo(Resource::class, 'resource_id');
    }
}
