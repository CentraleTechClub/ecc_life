@extends('emails.layouts.campus', [
    'headerTitle' => 'Créneau réquisitionné — ' . $resourceName,
    'badgeText' => 'Réquisition prioritaire',
    'badgeBg' => '#fef3c7',
    'badgeColor' => '#92400e',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 20px 0;">
    Votre créneau pour <strong>{{ $resourceName }}</strong> ({{ $dateStr }}, {{ $timeStr }}) a été réquisitionné en priorité.
  </p>
  <div style="background-color: #fef3c7; border-left: 4px solid #d97706; color: #92400e; padding: 14px 16px; border-radius: 4px; margin: 20px 0; font-size: 13px;">
    {{ $priorityAuthority }} — Votre quota a été intégralement restitué.
  </div>
@endsection
