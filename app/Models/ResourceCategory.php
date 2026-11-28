<?php

namespace App\Models;

use App\Enums\ResourceType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ResourceCategory extends Model
{
    public $timestamps = false;

    protected $fillable = ['code', 'name', 'type'];

    protected function casts(): array
    {
        return [
            'type' => ResourceType::class,
        ];
    }

    public function resources(): HasMany
    {
        return $this->hasMany(Resource::class, 'category_id');
    }
}
