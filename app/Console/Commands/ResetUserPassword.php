<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Rules\SafePassword;
use App\Support\AccountInput;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class ResetUserPassword extends Command
{
    protected $signature = 'campus:reset-user-password {email : User email address}';

    protected $description = 'Reset a user password from CLI and revoke active sessions';

    public function handle(): int
    {
        $email = AccountInput::email($this->argument('email'));
        $user = User::where('email', $email)->first();

        if (! $user) {
            $this->error("User not found: {$email}");

            return self::FAILURE;
        }

        $password = (string) $this->secret('New password (minimum 12 characters, max 72 bytes)');
        $confirm = (string) $this->secret('Confirm new password');

        if ($password !== $confirm) {
            $this->error('Passwords do not match.');

            return self::FAILURE;
        }

        $validator = Validator::make(['password' => $password], [
            'password' => ['required', 'string', 'min:12', new SafePassword],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $err) {
                $this->error($err);
            }

            return self::FAILURE;
        }

        DB::transaction(function () use ($user, $password) {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
                'session_version' => $user->session_version + 1,
            ])->save();

            if (config('session.driver') === 'database') {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }
        });

        $this->info("Password reset and active sessions revoked for {$email}.");

        return self::SUCCESS;
    }
}
