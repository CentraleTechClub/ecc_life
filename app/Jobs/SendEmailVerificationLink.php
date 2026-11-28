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

class SendEmailVerificationLink implements ShouldBeEncrypted, ShouldQueue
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
        $link = DB::table('email_verification_links')
            ->where('id', $this->linkId)
            ->whereNull('consumed_at')
            ->where('expires_at', '>', now('UTC'))
            ->where('created_at', '>=', MailDeliveryWindow::cutoff())
            ->first();

        if (! $link) {
            return;
        }

        $user = User::find($this->userId);
        if (! $user || $user->isVerified()) {
            return;
        }

        $verifyUrl = rtrim((string) config('app.url'), '/').'/verify-email?token='.rawurlencode($this->token);

        Mail::send(new CampusTemplatedMail(
            intendedRecipient: $user->email,
            baseSubject: 'Confirmation de votre compte ECC Campus',
            templateView: 'emails.verify-email',
            templateData: [
                'recipientName' => $user->fullName(),
                'verifyUrl' => $verifyUrl,
            ],
            customMessageId: 'ecc-verify-'.$this->linkId.'@centrale-casablanca.ma',
        ));
    }
}
