<?php

namespace App\Models;

use App\Enums\ResourceType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Resource extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'name',
        'code',
        'type',
        'capacity',
        'location',
        'equipment',
        'status',
        'category_id',
    ];

    protected function casts(): array
    {
        return [
            'type' => ResourceType::class,
            'capacity' => 'integer',
            'category_id' => 'integer',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ResourceCategory::class, 'category_id');
    }

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class, 'resource_id');
    }
}
