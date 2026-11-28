<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use App\Rules\SafePassword;
use App\Support\AccountInput;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;

class CreateAdministrator extends Command
{
    protected $signature = 'campus:create-admin';

    protected $description = 'Create or promote a verified staff/administrator account interactively';

    public function handle(): int
    {
        $email = AccountInput::email($this->ask('Institutional email address'));
        $firstName = trim((string) $this->ask('First name', 'Admin'));
        $lastName = trim((string) $this->ask('Last name', 'ECC'));
        $role = $this->choice('Role', UserRole::values(), UserRole::PLATFORM_ADMIN->value);
        $password = (string) $this->secret('Password (minimum 12 characters, max 72 bytes)');
        $confirm = (string) $this->secret('Confirm password');

        if ($password !== $confirm) {
            $this->error('Passwords do not match.');

            return self::FAILURE;
        }

        if (\App\Services\CampusPermissions::isProtectedSuperAdmin($email) && $role !== UserRole::PLATFORM_ADMIN->value) {
            $this->error('centraletech@centrale-casablanca.ma is the permanent super administrator and must retain role PLATFORM_ADMIN.');

            return self::FAILURE;
        }

        $validator = Validator::make([
            'email' => $email,
            'first_name' => $firstName,
            'last_name' => $lastName,
            'password' => $password,
        ], [
            'email' => ['required', 'email', 'max:255'],
            'first_name' => ['required', 'string', 'min:1', 'max:100'],
            'last_name' => ['required', 'string', 'min:1', 'max:100'],
            'password' => ['required', 'string', 'min:12', new SafePassword],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $err) {
                $this->error($err);
            }

            return self::FAILURE;
        }

        $user = User::where('email', $email)->first();
        if ($user) {
            $user->forceFill([
                'first_name' => $firstName,
                'last_name' => $lastName,
                'role' => $role,
                'password' => Hash::make($password),
                'email_verified_at' => $user->email_verified_at ?? now('UTC'),
                'session_version' => $user->session_version + 1,
            ])->save();
            $this->info("Updated existing account {$email} with role {$role}.");
        } else {
            User::create([
                'email' => $email,
                'first_name' => $firstName,
                'last_name' => $lastName,
                'role' => $role,
                'password' => Hash::make($password),
                'email_verified_at' => now('UTC'),
            ]);
            $this->info("Created verified account {$email} with role {$role}.");
        }

        return self::SUCCESS;
    }
}
