# Déploiement & Exploitation ECC Campus (Windows Server / Laragon)

Ce guide couvre l'installation complète d'ECC Campus sur le serveur Windows existant (Apache 2.4 + PHP 8.3 + MySQL 8.x), la configuration HTTPS/SMTP institutionnelle, les tâches planifiées Windows, et la mise hors service des anciens sites Biblio et Laverie.

---

## 1. Base de données MySQL isolée

Exécuter une fois dans le client MySQL root :

```sql
CREATE DATABASE `ecc_campus_v1` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'campus_app'@'127.0.0.1' IDENTIFIED BY '<STRONG_RANDOM_DB_PASSWORD>';
GRANT ALL PRIVILEGES ON `ecc_campus_v1`.* TO 'campus_app'@'127.0.0.1';
FLUSH PRIVILEGES;
```

---

## 2. Déploiement applicatif (`C:\laragon\private\campus-release`)

```powershell
git clone https://github.com/CentraleTechClub/ecc_life.git C:\laragon\private\campus-release
cd C:\laragon\private\campus-release
$php = "C:\laragon\bin\php\php-8.3.36-Win32-vs16-x64\php.exe"

& $php C:\laragon\bin\composer\composer.phar install --no-dev --optimize-autoloader
npm.cmd ci --ignore-scripts
npm.cmd run build

Copy-Item .env.example .env
# Éditer .env : APP_ENV=production, APP_DEBUG=false, APP_URL=https://ecclife.centrale-casablanca.ma,
# SESSION_SECURE_COOKIE=true, DEMO_SEED_ENABLED=false, DB_*, MAIL_* (SMTP institutionnel fourni par la DSI),
# CAMPUS_EMAIL_DELIVERY_MODE=redirect (puis live après validation DSI)

& $php artisan key:generate
& $php artisan storage:link
& $php artisan migrate --force
& $php artisan campus:seed-catalogue
& $php artisan campus:create-admin

& $php artisan config:cache
& $php artisan route:cache
& $php artisan view:cache
& $php artisan campus:readiness
```

---

## 3. Workers Windows & Sauvegardes (`scripts/windows/`)

Voir [scripts/windows/README.md](scripts/windows/README.md).

1. **Workers (`CampusQueueWorker` & `CampusScheduler`) :**
   ```powershell
   & 'C:\laragon\private\campus-release\scripts\windows\Install-CampusWorkers.ps1' `
     -EnvironmentKind Production `
     -ExpectedDatabase 'ecc_campus_v1' `
     -Credential (Get-Credential '<SERVEUR_OU_DOMAINE>\<COMPTE_SERVICE_CAMPUS>')
   ```
2. **Sauvegarde nocturne :** planifier `scripts/windows/Backup-Campus.ps1` (dump MySQL `ecc_campus_v1` en `utf8mb4` + archive `storage/app/public/`).

---

## 4. VirtualHost Apache & SSL

1. Créer l'enregistrement DNS `A` pointant `ecclife.centrale-casablanca.ma` (ou le sous-domaine validé par la DSI) vers l'IP du serveur Windows (ports `80` et `443`).
2. Installer le certificat SSL institutionnel fourni par la DSI (ou via `win-acme` / Let's Encrypt dans `C:\laragon\etc\ssl\ecc-campus\`).
3. Activer le VirtualHost Apache à partir de [scripts/windows/apache-ecc-campus.conf.example](scripts/windows/apache-ecc-campus.conf.example) avec `DocumentRoot "C:/laragon/private/campus-release/public"` et `php_admin_flag engine off` sur `storage/app/public`.

---

## 5. Bascule et retrait des anciens sites Biblio et Laverie

1. Vérifier que `php artisan campus:readiness` passe sans erreur et que les comptes staff (`SCOLARITE_STAFF`, `CAMPUS_STAFF`, `BIBLIO_ADMIN`, `LAUNDRY_ADMIN`, `MUSIC_APPROVER`, `SECURITY_GUARD`) ainsi que le super-administrateur permanent (`centraletech@centrale-casablanca.ma`) sont créés.
2. Vérifier l'envoi d'e-mails en mode `redirect`, puis basculer `CAMPUS_EMAIL_DELIVERY_MODE=live` et exécuter `php artisan config:cache` + `Manage-CampusWorkers.ps1 -Action Restart`.
3. Désactiver les anciens VirtualHosts Apache des sites standalone **Biblio** et **Laverie** (ou configurer une redirection HTTP 301 vers `https://ecclife.centrale-casablanca.ma/biblio` et `/laundry`) et arrêter leurs anciennes tâches planifiées, tout en conservant une archive froide de leurs bases de données.
