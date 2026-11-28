<?php

namespace App\Jobs;

use App\Mail\CampusTemplatedMail;
use App\Models\User;
use App\Support\MailDeliveryWindow;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

class SendPasswordResetLink implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 30;

    public function backoff(): array
    {
        return [30, 120, 300];
    }

    public function __construct(
        public int $userId,
        public int $linkId,
        public string $token,
    ) {}

    public function handle(): void
    {
        $link = DB::table('password_reset_links')
            ->where('id', $this->linkId)
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now('UTC'))
            ->where('created_at', '>=', MailDeliveryWindow::cutoff())
            ->first();

        if (! $link) {
            return;
        }

        $user = User::find($this->userId);
        if (! $user || ! $user->isVerified()) {
            return;
        }

        $resetUrl = rtrim((string) config('app.url'), '/')
            .'/reset-password/'.rawurlencode($this->token)
            .'?email='.rawurlencode($user->email);

        Mail::send(new CampusTemplatedMail(
            intendedRecipient: $user->email,
            baseSubject: 'Réinitialisation de votre mot de passe — ECC Campus',
            templateView: 'emails.reset-password',
            templateData: [
                'recipientName' => $user->fullName(),
                'resetUrl' => $resetUrl,
            ],
            customMessageId: 'ecc-reset-'.$this->linkId.'@centrale-casablanca.ma',
        ));
    }
}
