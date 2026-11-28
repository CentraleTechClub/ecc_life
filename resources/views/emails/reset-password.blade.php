@extends('emails.layouts.campus', [
    'headerTitle' => 'Réinitialisation de votre mot de passe',
    'badgeText' => 'Sécurité du compte',
    'badgeBg' => '#fef3c7',
    'badgeColor' => '#92400e',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Nous avons reçu une demande de réinitialisation du mot de passe pour votre compte ECC Campus.
  </p>
  <div style="text-align: center; margin: 26px 0 16px 0;">
    <a href="{{ $resetUrl }}" style="display: inline-block; background-color: #b91c1c; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Réinitialiser mon mot de passe &rarr;
    </a>
  </div>
  <p style="font-size: 12px; color: #64748b;">
    Ce lien est valable pendant 60 minutes. Si vous n’avez pas demandé de réinitialisation, aucune action n’est requise.
  </p>
@endsection
