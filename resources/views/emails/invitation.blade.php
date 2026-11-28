@extends('emails.layouts.campus', [
    'headerTitle' => (! empty($batchSlots) && count($batchSlots) > 1)
        ? 'Invitation à confirmer — ' . count($batchSlots) . ' créneaux BiblioBox'
        : 'Invitation à confirmer — ' . $resourceName,
    'badgeText' => 'Action requise',
    'badgeBg' => '#fef3c7',
    'badgeColor' => '#92400e',
])

@section('body')
  <p style="font-size: 14px; color: #475569; margin: 0 0 16px 0;">
    <strong>{{ $requesterName }}</strong> vous invite à confirmer votre participation pour {{ (! empty($batchSlots) && count($batchSlots) > 1) ? 'les créneaux suivants' : 'le créneau suivant' }} :
  </p>
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 18px; margin: 18px 0;">
    @if (! empty($batchSlots) && count($batchSlots) > 1)
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr>
          <th style="text-align: left; padding: 6px 0; color: #475569; border-bottom: 1px solid #e2e8f0;">Espace</th>
          <th style="text-align: left; padding: 6px 0; color: #475569; border-bottom: 1px solid #e2e8f0;">Date</th>
          <th style="text-align: left; padding: 6px 0; color: #475569; border-bottom: 1px solid #e2e8f0;">Horaire</th>
        </tr>
        @foreach ($batchSlots as $slot)
          <tr>
            <td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $slot['resourceName'] }}</td>
            <td style="padding: 6px 0; color: #0f172a;">{{ $slot['dateStr'] }}</td>
            <td style="padding: 6px 0; color: #0f172a; font-weight: 600;">{{ $slot['timeStr'] }}</td>
          </tr>
        @endforeach
      </table>
    @else
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Espace</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $resourceName }}</td></tr>
        <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Date</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $dateStr }}</td></tr>
        <tr><td style="padding: 6px 0; color: #475569; font-weight: 600;">Horaire</td><td style="padding: 6px 0; color: #0f172a; font-weight: 700;">{{ $timeStr }}</td></tr>
      </table>
    @endif
  </div>
  @if ($resourceType === 'BOX')
    <p style="font-size: 12px; color: #475569; margin: 0 0 16px 0;">
      Une seule confirmation d’un membre invité du groupe suffit pour valider définitivement la réservation.
    </p>
  @endif
  <div style="text-align: center; margin: 24px 0 10px 0;">
    <a href="{{ $confirmUrl }}" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 26px; border-radius: 6px;">
      Confirmer ma participation &rarr;
    </a>
  </div>
@endsection
