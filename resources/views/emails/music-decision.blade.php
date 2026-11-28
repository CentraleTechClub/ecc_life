@extends('emails.layouts.campus', [
    'headerTitle' => $approved ? 'Salle de Musique approuvée' : 'Demande Salle de Musique refusée',
    'badgeText' => $approved ? 'Approuvé' : 'Refusé',
    'badgeBg' => $approved ? '#dcfce7' : '#fee2e2',
    'badgeColor' => $approved ? '#166534' : '#991b1b',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Votre demande pour la Salle de Musique le <strong>{{ $dateStr }}</strong> ({{ $timeStr }}) a été <strong>{{ $approved ? 'approuvée' : 'refusée' }}</strong>.
  </p>
  @if($approved && !empty($musicWhatsappPhone))
    <div style="background-color: #e0f2fe; border-left: 4px solid #0284c7; color: #0369a1; padding: 14px 16px; border-radius: 4px; margin: 20px 0; font-size: 13px;">
      <strong>Remise des clés ({{ $musicManagerName ?? 'Responsable Salle de Musique' }}) :</strong><br>
      Contactez le responsable sur WhatsApp au <strong>{{ $musicWhatsappPhone }}</strong> avant votre créneau.
    </div>
  @endif
  @if(!empty($noteOrReason))
    <div style="background-color: {{ $approved ? '#dcfce7' : '#fee2e2' }}; border-left: 4px solid {{ $approved ? '#16a34a' : '#dc2626' }}; color: {{ $approved ? '#15803d' : '#991b1b' }}; padding: 14px 16px; border-radius: 4px; margin: 20px 0; font-size: 13px;">
      <strong>{{ $approved ? 'Consignes de remise des clés :' : 'Motif du refus :' }}</strong><br>
      {{ $noteOrReason }}
    </div>
  @endif
@endsection
