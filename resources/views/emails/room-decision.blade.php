@extends('emails.layouts.campus', [
    'headerTitle' => ($approved ? 'Salle confirmée — ' : 'Demande refusée — ') . $resourceName,
    'badgeText' => $approved ? 'Approuvé' : 'Refusé',
    'badgeBg' => $approved ? '#dcfce7' : '#fee2e2',
    'badgeColor' => $approved ? '#166534' : '#991b1b',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Votre demande de réservation pour <strong>{{ $resourceName }}</strong> ({{ $dateStr }}, {{ $timeStr }}) a été examinée par {{ $reviewerName }}.
  </p>
  @if(!empty($reviewerNotes))
    <div style="background-color: {{ $approved ? '#e0f2fe' : '#fee2e2' }}; border-left: 4px solid {{ $approved ? '#0284c7' : '#dc2626' }}; color: {{ $approved ? '#0369a1' : '#991b1b' }}; padding: 14px 16px; border-radius: 4px; margin: 20px 0; font-size: 13px;">
      <strong>{{ $approved ? 'Message de l’administration :' : 'Motif du refus :' }}</strong><br>
      {{ $reviewerNotes }}
    </div>
  @endif
@endsection
