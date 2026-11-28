<?php

namespace App\Models;

use App\Enums\QuotaType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuotaReset extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'quota_type',
        'week_number',
        'year',
        'reset_at',
        'reset_by_id',
    ];

    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'quota_type' => QuotaType::class,
            'week_number' => 'integer',
            'year' => 'integer',
            'reset_at' => 'datetime',
            'reset_by_id' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
