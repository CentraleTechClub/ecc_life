<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CampusEdt extends Model
{
    public $timestamps = false;

    protected $primaryKey = 'promo';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'promo',
        'active_version_id',
        'reference_version_id',
    ];

    protected function casts(): array
    {
        return [
            'active_version_id' => 'integer',
            'reference_version_id' => 'integer',
        ];
    }

    public function activeVersion(): BelongsTo
    {
        return $this->belongsTo(CampusEdtVersion::class, 'active_version_id');
    }

    public function referenceVersion(): BelongsTo
    {
        return $this->belongsTo(CampusEdtVersion::class, 'reference_version_id');
    }
}
