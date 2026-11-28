@extends('emails.layouts.campus', [
    'headerTitle' => 'Demande Salle de Musique à valider',
    'badgeText' => 'En attente de décision',
    'badgeBg' => '#fef3c7',
    'badgeColor' => '#92400e',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    <strong>{{ $requesterName }}</strong> ({{ $requesterEmail }}) souhaite réserver la Salle de Musique :
  </p>
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 18px; margin: 20px 0;">
    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Date</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $dateStr }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Horaire</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $timeStr }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Téléphone</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $contactPhone }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Activité</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $activityType }}</td></tr>
      <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Instruments</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ implode(', ', $equipments ?: ['Aucun']) }}</td></tr>
    </table>
  </div>
  <div style="text-align: center; margin: 24px 0 10px 0;">
    <a href="{{ $reviewUrl }}" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Examiner la demande &rarr;
    </a>
  </div>
@endsection
