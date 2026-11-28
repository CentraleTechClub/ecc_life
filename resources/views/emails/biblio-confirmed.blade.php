@extends('emails.layouts.campus', [
    'headerTitle' => 'Réservation Confirmée — ' . $resourceName,
    'badgeText' => 'Confirmé • BiblioBox',
    'badgeBg' => '#dcfce7',
    'badgeColor' => '#166534',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Votre réservation pour <strong>{{ $resourceName }}</strong> à la Bibliothèque Universitaire est confirmée.
  </p>
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 18px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Espace</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $resourceName }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Date</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $dateStr }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Horaires</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $timeStr }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Objet</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $purpose }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Quota restant</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ (int) $remainingQuotaHours }} réservation(s) cette semaine</td></tr>
    </table>
  </div>
  <div style="text-align: center; margin: 24px 0 10px 0;">
    <a href="{{ $biblioUrl }}" style="display: inline-block; background-color: #1e3a8a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Accéder à BiblioBox &rarr;
    </a>
  </div>
@endsection
