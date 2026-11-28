@extends('emails.layouts.campus', [
    'headerTitle' => 'Invitation à confirmer — ' . $resourceName,
    'badgeText' => 'Action requise',
    'badgeBg' => '#fef3c7',
    'badgeColor' => '#92400e',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    <strong>{{ $requesterName }}</strong> vous invite à confirmer votre participation pour le créneau suivant :
  </p>
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 18px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Espace</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $resourceName }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Date</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $dateStr }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Horaire</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $timeStr }}</td></tr>
    </table>
  </div>
  <div style="text-align: center; margin: 24px 0 10px 0;">
    <a href="{{ $confirmUrl }}" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Confirmer ma participation &rarr;
    </a>
  </div>
@endsection
