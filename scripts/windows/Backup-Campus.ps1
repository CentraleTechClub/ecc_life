#Requires -Version 4.0
[CmdletBinding()]
param(
    [string]$AppPath = 'C:\laragon\private\campus-release',
    [string]$BackupRoot = 'C:\laragon\backups\campus',
    [string]$MysqldumpPath = 'C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysqldump.exe',
    [int]$KeepDays = 14
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $BackupRoot)) {
    [void](New-Item -ItemType Directory -Path $BackupRoot -Force)
}

$stamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')
$envFile = Join-Path $AppPath '.env'
if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) { throw ".env missing at $envFile" }

$envLines = Get-Content -LiteralPath $envFile
$getEnv = {
    param([string]$Key, [string]$Default = '')
    $line = $envLines | Where-Object { $_ -like "$Key=*" } | Select-Object -First 1
    if ($null -eq $line) { return $Default }
    return ($line -split '=', 2)[1].Trim().Trim('"')
}

$dbName = & $getEnv 'DB_DATABASE' 'ecc_campus_v1'
$dbUser = & $getEnv 'DB_USERNAME' 'campus_app'
$dbPass = & $getEnv 'DB_PASSWORD' ''
$dbHost = & $getEnv 'DB_HOST' '127.0.0.1'

if (Test-Path -LiteralPath $MysqldumpPath -PathType Leaf) {
    $sqlOut = Join-Path $BackupRoot "campus-db-$stamp.sql"
    $env:MYSQL_PWD = $dbPass
    try {
        & $MysqldumpPath --host=$dbHost --user=$dbUser --default-character-set=utf8mb4 --single-transaction --routines --triggers "--result-file=$sqlOut" $dbName
        if ($LASTEXITCODE -ne 0) { throw "mysqldump failed with exit $LASTEXITCODE" }
    } finally {
        Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
    }
}

$storageDir = Join-Path $AppPath 'storage\app\public'
if (Test-Path -LiteralPath $storageDir) {
    $zipOut = Join-Path $BackupRoot "campus-files-$stamp.zip"
    Compress-Archive -Path (Join-Path $storageDir '*') -DestinationPath $zipOut -Force
}

$cutoff = (Get-Date).AddDays(-$KeepDays)
Get-ChildItem -LiteralPath $BackupRoot -File | Where-Object { $_.LastWriteTime -lt $cutoff } | Remove-Item -Force
Write-Output "Campus backup completed at $stamp."
