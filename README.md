> **PROPRIÉTÉ PRIVÉE — TOUS DROITS RÉSERVÉS**
>
> Ce dépôt et son contenu sont la propriété privée de leurs titulaires de droits. Aucun droit ni aucune licence d'utilisation n'est accordé par la mise à disposition de ce dépôt. Sans autorisation écrite préalable des titulaires de droits, toute utilisation, copie, modification, reproduction, distribution, publication, sous-licence ou création d'un fork est interdite. Toute utilisation non autorisée peut entraîner des poursuites judiciaires.
>
> **PRIVATE PROPERTY — ALL RIGHTS RESERVED**
>
> This repository and its contents are the private property of their respective rights holders. Making this repository available grants no right or license to use it. Without prior written permission from the rights holders, any use, copying, modification, reproduction, distribution, publication, sublicensing, or forking is prohibited. Unauthorized activity may result in legal action.

---
# ECC Campus — Services et réservations (Architecture Plug-and-Play Laravel 12)

Portail de l'École Centrale Casablanca : annonces associatives, EDT des sept promotions, demandes de salles, BiblioBox, laverie, sports, musique, poste de sécurité et console Super-Admin CentraleTech (`/admin`).

Le projet fonctionne de manière autonome sur **PHP 8.3 + Laravel 12 + MySQL (ou SQLite en local)** avec **React 19, React Router et Tailwind CSS** compilés dans `public/build/` (aucun serveur Node.js en production). Les fichiers et e-mails utilisent le stockage local et le SMTP institutionnel.

## Démarrage local

Prérequis : PHP 8.3+ (`openssl`, `mbstring`, `pdo_sqlite`, `pdo_mysql`, `fileinfo`, `curl`, `intl`, `zip`), Composer 2, Node >= 20.0.

```powershell
Copy-Item .env.example .env
composer install
php artisan key:generate
php artisan storage:link
php artisan migrate --seed
php artisan campus:create-admin
npm.cmd ci
npm.cmd run build
php artisan serve --host=127.0.0.1 --port=8000
```

## Commandes Artisan utiles

- `php artisan campus:seed-catalogue` — Crée/met à jour les 5 catégories et 46 ressources du campus.
- `php artisan campus:create-admin` — Crée ou promeut un compte administrateur/staff vérifié.
- `php artisan campus:reset-user-password {email}` — Réinitialise un mot de passe et révoque les sessions actives.
- `php artisan campus:expire-invitations` — Annule les réservations dont les invitations expirées ne peuvent plus être confirmées.
- `php artisan campus:readiness` — Vérification en lecture seule de la configuration de production.

## Documentation

- [Sécurité & Architecture d'audit](SECURITY.md)
- [Checklist de déploiement Windows Server / SSL](DEPLOYMENT_CHECKLIST.md)
- [Permissions de chaque administration](docs/PERMISSIONS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Contrats API](docs/API.md)
- [Workers Windows / Laragon](scripts/windows/README.md)

## Vérification

```powershell
composer audit --locked
npm.cmd audit --audit-level=moderate
npm.cmd run build
php vendor/bin/phpunit --fail-on-warning
php tests/Integration/concurrency.php
npm.cmd run test:smoke
```
