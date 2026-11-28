<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CampusEdtVersion extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'promo',
        'disk_path',
        'file_name',
        'file_size',
        'week_monday',
        'uploaded_by',
        'uploaded_at',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
            'week_monday' => 'date',
            'uploaded_at' => 'datetime',
        ];
    }
}
