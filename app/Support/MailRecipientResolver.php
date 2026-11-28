<?php

namespace App\Support;

use InvalidArgumentException;

class MailRecipientResolver
{
    public static function isInstitutionalAddress(string $email): bool
    {
        return (bool) preg_match('/^[^@\s]+@(centrale-casablanca|centralecasablanca)\.ma$/i', trim($email));
    }

    public static function isRedirectMode(): bool
    {
        return strtolower((string) config('campus.email_delivery_mode', 'redirect')) !== 'live';
    }

    /**
     * @return array{to: string, subjectPrefix: string, testBannerRecipient: ?string}
     */
    public static function resolve(string $intendedRecipient): array
    {
        $intended = AccountInput::email($intendedRecipient);
        if (! self::isInstitutionalAddress($intended)) {
            throw new InvalidArgumentException('Destinataire non admissible.');
        }

        if (self::isRedirectMode()) {
            $redirectTo = AccountInput::email(config('campus.email_redirect_to', 'anwar.mounir@centrale-casablanca.ma'));
            if ($redirectTo === '') {
                $redirectTo = 'anwar.mounir@centrale-casablanca.ma';
            }

            return [
                'to' => $redirectTo,
                'subjectPrefix' => '[ECC Campus - TEST] ',
                'testBannerRecipient' => $intended,
            ];
        }

        return [
            'to' => $intended,
            'subjectPrefix' => '',
            'testBannerRecipient' => null,
        ];
    }
}
