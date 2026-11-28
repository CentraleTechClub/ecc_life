@extends('emails.layouts.campus', [
    'headerTitle' => 'Accès autorisé — ' . $resourceName,
    'badgeText' => 'Registre Sécurité',
    'badgeBg' => '#e0f2fe',
    'badgeColor' => '#0369a1',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Une nouvelle réservation de salle vient d’être approuvée :
  </p>
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 18px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Salle</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $resourceName }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Date & Horaire</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $dateStr }} ({{ $timeStr }})</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Responsable</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $requesterName }} ({{ $contactPhone }})</td></tr>
    </table>
  </div>
  <div style="text-align: center; margin: 24px 0 10px 0;">
    <a href="{{ $guardsUrl }}" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Ouvrir le Poste de Sécurité &rarr;
    </a>
  </div>
@endsection
