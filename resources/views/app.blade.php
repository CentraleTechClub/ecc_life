<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/CENTRALE_CASA_LOGO_OK.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />
    <title>ECC Campus — École Centrale Casablanca</title>
    <meta
      name="description"
      content="Portail numérique officiel de réservation des salles, boxes d'étude, laverie et terrains de l'École Centrale Casablanca."
    />
    @viteReactRefresh
    @vite(['resources/js/index.css', 'resources/js/main.tsx'])
  </head>
  <body class="bg-[#F4F7F7] text-[#0B3B46] font-sans antialiased selection:bg-[#F4C430]/40 selection:text-[#0B3B46]">
    <div id="root"></div>
  </body>
</html>
