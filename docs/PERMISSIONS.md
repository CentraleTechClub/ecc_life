# Permissions ECC Campus

Règles confirmées et appliquées côté serveur dans [CampusPermissions.php](../app/Services/CampusPermissions.php), [BookingEngineService.php](../app/Services/BookingEngineService.php), [AdminController.php](../app/Http/Controllers/Api/AdminController.php) et le middleware `role` ([routes/web.php](../routes/web.php)).

Un étudiant vérifié consulte les documents et annonces, demande des salles et la musique, réserve les services, répond personnellement aux invitations, rejoint les matchs ouverts et annule ses réservations. Un participant peut retirer sa participation ; le retrait d'un membre obligatoire annule le groupe. Il ne publie pas d'annonce et ne valide pas de demande administrative.

| Fonction supplémentaire | Comptes / rôle autorisés |
| --- | --- |
| Publier et gérer ses annonces et fichiers | Clubs, Scolarité, Campus, `PLATFORM_ADMIN` |
| Modifier/supprimer les annonces et fichiers d'un autre compte | **`PLATFORM_ADMIN` uniquement** |
| Publier des EDT et restaurer le document de référence | Scolarité, `PLATFORM_ADMIN` |
| Valider/refuser les salles : début en semaine selon plage Scolarité (défaut `08:30–18:00`) | Scolarité, `PLATFORM_ADMIN` |
| Valider/refuser les salles : autres horaires | Campus, `PLATFORM_ADMIN` |
| Valider/refuser la musique (préavis min 2h par défaut), donner les consignes de clé | Responsable Musique (`MUSIC_APPROVER`), `PLATFORM_ADMIN` |
| Registre des accès approuvés, contacts utiles et impression | Sécurité, Campus, `PLATFORM_ADMIN` ; espaces ROOM/SPORT/MUSIC |
| Gérer les boxes, réserver en bloc, réinitialiser le quota Biblio | `BIBLIO_ADMIN`, `PLATFORM_ADMIN` |
| Remplacer une réservation Biblio en conflit | `BIBLIO_ADMIN`, `PLATFORM_ADMIN` |
| Gérer la laverie et réinitialiser son quota | `LAUNDRY_ADMIN`, `PLATFORM_ADMIN` |
| Remplacer une réservation sportive en conflit | Identités configurées dans `sports_priority_emails` (défaut BDS, Mostafa), `PLATFORM_ADMIN` |
| Réquisitionner une machine de laverie | Aucun compte, y compris `PLATFORM_ADMIN` |
| Changer la disponibilité d'une ressource | Responsable de son module ; `PLATFORM_ADMIN` via `/admin` |
| Créer/supprimer des ressources, gérer blocages et paramètres globaux | **`PLATFORM_ADMIN` via `/admin`** |
| Réinitialiser séparément les quotas Biblio ou Laverie (individuel ou global) | **`PLATFORM_ADMIN` via `/admin`** (et admins de module pour l'individuel) |
| Attribuer/retirer des rôles et créer des comptes vérifiés | **`PLATFORM_ADMIN` via `/admin` (avec confirmation `currentPassword`)** ou CLI `campus:create-admin` |

## Gouvernance Super-Admin (`PLATFORM_ADMIN`)

- Le compte **`centraletech@centrale-casablanca.ma`** est le super-administrateur permanent du portail : il ne peut jamais être rétrogradé ni supprimé (ni via `/admin`, ni via CLI).
- Tous les autres comptes `PLATFORM_ADMIN` disposent des mêmes droits sans hiérarchie interne : ils peuvent promouvoir d'autres comptes `@centrale-casablanca.ma`, rétrograder ou supprimer un autre `PLATFORM_ADMIN` (hors CentraleTech), ou se rétrograder eux-mêmes.
- Les rôles sont appliqués côté serveur indépendamment du navigateur. Tout changement de rôle incrémente `session_version` et révoque les sessions actives de la cible.

Sources : [CampusPermissions.php](../app/Services/CampusPermissions.php), [BookingEngineService.php](../app/Services/BookingEngineService.php), [AdminController.php](../app/Http/Controllers/Api/AdminController.php) et [permissions.ts](../resources/js/lib/permissions.ts). Voir [architecture](ARCHITECTURE.md) et [sécurité](../SECURITY.md).
