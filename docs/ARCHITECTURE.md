# Architecture ECC Campus (Laravel 12 + React Router)

## Vue d'ensemble

```mermaid
flowchart LR
  UI["React 19 + React Router (public/build)"] --> API["Laravel /api/* (Session + CSRF)"]
  API --> AUTH["Auth & SessionVersion Middleware"]
  API --> SETTINGS["CampusSettingsService (platform_settings + Cache)"]
  API --> ENGINE["BookingEngineService (Cache::lock + DB::transaction)"]
  ENGINE --> DB["MySQL 8.x (Prod) / SQLite (Local)"]
  SETTINGS --> DB
  ENGINE --> NOTIF["campus_notifications + jobs queue"]
  UI --> STORAGE["Local Storage (/storage -> storage/app/public)"]
  WORKER["CampusQueueWorker (Task Scheduler)"] --> NOTIF
  WORKER --> SMTP["SMTP institutionnel (redirect / live via .env)"]
```

- **Backend atomique :** `BookingEngineService` sérialise toutes les mutations de réservations, participants, déplacements prioritaires et quotas via `Cache::store('database')->lock('campus:booking-engine', 10)` + `DB::transaction()`.
- **Paramétrage dynamique :** `CampusSettingsService` stocke les règles configurables (quotas, durées max, horaires Scolarité/Musique, préavis 2h Musique, e-mails prioritaires Sports, navettes, liens Edunao/ProES, bandeau global) dans la table `platform_settings` avec mise en cache serveur et lecture publique via `GET /api/settings/public`.
- **Console Super-Admin (`/admin`) :** Réservée au rôle `PLATFORM_ADMIN` (avec `centraletech@centrale-casablanca.ma` protégé de façon permanente), offrant statistiques globales, réinitialisations séparées Biblio/Laverie, édition des paramètres, gestion des ressources/blocages et gouvernance des comptes.
- **Fuseau horaire :** Les dates/heures sont stockées en UTC ; `CampusTime` convertit les journées, semaines Lundi–Dimanche et le routage Scolarité selon `Africa/Casablanca`.
- **Navigation :** `resources/js/App.tsx` utilise React Router (`BrowserRouter`) avec chargement paresseux (`React.lazy`) des vues secondaires, routes miroirs dans `routes/web.php` (`SpaController`) et le hook `useBackableOverlay` pour fermer modales et menus sur retour mobile/navigateur.
