<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{ $headerTitle ?? 'ECC Campus' }}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6;">
  <div style="max-width: 620px; margin: 30px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
    @if(!empty($testBannerRecipient))
      <div style="background-color: #fef08a; color: #854d0e; padding: 8px 16px; font-size: 11px; font-weight: bold; text-align: center; border-bottom: 1px solid #fde047;">
        [ENVIRONNEMENT DE TEST] Destinataire prévu : <span style="text-decoration: underline;">{{ $testBannerRecipient }}</span>
      </div>
    @endif

    <div style="background-color: #0f172a; padding: 26px 28px; text-align: left; border-bottom: 3px solid #b91c1c;">
      <table style="width: 100%; border-collapse: collapse;">
        <tr>
          <td style="vertical-align: middle;">
            <span style="display: inline-block; background-color: #b91c1c; color: #ffffff; font-weight: 900; font-size: 14px; padding: 4px 8px; border-radius: 4px; letter-spacing: 0.5px; font-family: Georgia, serif;">
              ECC
            </span>
            <span style="color: #ffffff; font-size: 16px; font-weight: 700; margin-left: 10px; vertical-align: middle;">
              École Centrale Casablanca
            </span>
          </td>
          <td style="text-align: right; vertical-align: middle;">
            <span style="color: #94a3b8; font-size: 11px; text-transform: uppercase; font-weight: 600; letter-spacing: 0.5px;">
              Portail Campus
            </span>
          </td>
        </tr>
      </table>
      <h1 style="color: #ffffff; font-size: 19px; font-weight: 800; margin: 16px 0 0 0; font-family: Georgia, serif; line-height: 1.3;">
        {{ $headerTitle ?? 'ECC Campus' }}
      </h1>
    </div>

    <div style="padding: 28px;">
      @if(!empty($badgeText))
        <div style="margin-bottom: 18px;">
          <span style="display: inline-block; background-color: {{ $badgeBg ?? '#e2e8f0' }}; color: {{ $badgeColor ?? '#0f172a' }}; font-size: 11px; font-weight: 800; text-transform: uppercase; padding: 5px 12px; border-radius: 9999px; letter-spacing: 0.5px;">
            {{ $badgeText }}
          </span>
        </div>
      @endif

      <p style="font-size: 14px; color: #334155; margin: 0 0 16px 0;">
        Bonjour <strong>{{ $recipientName ?? 'Membre ECC' }}</strong>,
      </p>

      @yield('body')
    </div>

    <div style="background-color: #f8fafc; padding: 20px 28px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; line-height: 1.5;">
      <p style="margin: 0 0 4px 0; font-weight: 600; color: #64748b;">
        Portail de Services — École Centrale Casablanca
      </p>
      <p style="margin: 0;">
        Bouskoura Ville Verte, Casablanca, Maroc • E-mail automatique du système de réservation campus.
      </p>
    </div>
  </div>
</body>
</html>
