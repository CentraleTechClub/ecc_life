<?php

namespace App\Models;

use App\Enums\UserRole;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use Notifiable;

    protected $attributes = [
        'session_version' => 1,
    ];

    protected $fillable = [
        'email',
        'password',
        'first_name',
        'last_name',
        'role',
        'student_id',
        'room_number',
        'email_verified_at',
        'terms_accepted_at',
        'session_version',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'role' => UserRole::class,
            'email_verified_at' => 'datetime',
            'terms_accepted_at' => 'datetime',
            'session_version' => 'integer',
        ];
    }

    public function fullName(): string
    {
        return trim($this->first_name.' '.$this->last_name);
    }

    public function isVerified(): bool
    {
        return $this->email_verified_at !== null;
    }
}
