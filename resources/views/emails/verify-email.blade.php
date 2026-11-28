@extends('emails.layouts.campus', [
    'headerTitle' => 'Confirmation de votre compte ECC Campus',
    'badgeText' => 'Activation requise',
    'badgeBg' => '#dbeafe',
    'badgeColor' => '#1e40af',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Merci pour votre inscription sur le portail de services de l’École Centrale Casablanca. Cliquez sur le bouton ci-dessous pour activer votre compte :
  </p>
  <div style="text-align: center; margin: 26px 0 16px 0;">
    <a href="{{ $verifyUrl }}" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Confirmer mon adresse e-mail &rarr;
    </a>
  </div>
  <p style="font-size: 12px; color: #64748b;">
    Ce lien expire dans 24 heures. Si vous n’êtes pas à l’origine de cette inscription, ignorez cet e-mail.
  </p>
@endsection
