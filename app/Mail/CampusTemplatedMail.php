<?php

namespace App\Mail;

use App\Support\MailRecipientResolver;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CampusTemplatedMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $resolvedSubject;

    public ?string $testBannerRecipient;

    public function __construct(
        public string $intendedRecipient,
        public string $baseSubject,
        public string $templateView,
        public array $templateData = [],
        public ?string $customMessageId = null,
    ) {
        $resolved = MailRecipientResolver::resolve($intendedRecipient);
        $cleanSubject = str_replace(["\r", "\n"], ' ', $baseSubject);

        $this->resolvedSubject = $resolved['subjectPrefix'].$cleanSubject;
        $this->testBannerRecipient = $resolved['testBannerRecipient'];
        $this->to($resolved['to']);
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: $this->resolvedSubject,
        );
    }

    public function content(): Content
    {
        return new Content(
            view: $this->templateView,
            with: [
                ...$this->templateData,
                'intendedRecipient' => $this->intendedRecipient,
                'testBannerRecipient' => $this->testBannerRecipient,
            ],
        );
    }

    public function headers(): \Illuminate\Mail\Mailables\Headers
    {
        return new \Illuminate\Mail\Mailables\Headers(
            messageId: $this->customMessageId,
        );
    }
}
