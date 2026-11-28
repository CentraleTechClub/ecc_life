# ECC Campus Background Workers & Backups on Windows / Laragon

These scripts run ECC Campus's queue worker (`CampusQueueWorker`) and 1-minute scheduler (`CampusScheduler`) completely isolated from legacy services during migration.

- Default checkout path: `C:\laragon\private\campus-release`
- Default MySQL database: `ecc_campus_v1`
- State directory: `storage\framework\campus-queue`
- Example Apache VirtualHost: [apache-ecc-campus.conf.example](apache-ecc-campus.conf.example)

## One-Time Installation (PowerShell as Administrator)

```powershell
& 'C:\laragon\private\campus-release\scripts\windows\Install-CampusWorkers.ps1' `
  -EnvironmentKind Production `
  -ExpectedDatabase 'ecc_campus_v1' `
  -Credential (Get-Credential '<SERVEUR_OU_DOMAINE>\<COMPTE_SERVICE_CAMPUS>')
```

## Operations

```powershell
# Check live worker status
& 'C:\laragon\private\campus-release\scripts\windows\Manage-CampusWorkers.ps1' -Action Status

# Graceful drain + restart after deploying updates
& 'C:\laragon\private\campus-release\scripts\windows\Manage-CampusWorkers.ps1' -Action Restart

# Graceful stop before maintenance
& 'C:\laragon\private\campus-release\scripts\windows\Manage-CampusWorkers.ps1' -Action Stop

# Database + storage backup (UTF-8mb4 + zip, 14-day retention)
& 'C:\laragon\private\campus-release\scripts\windows\Backup-Campus.ps1'
```
