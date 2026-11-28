#Requires -Version 4.0
[CmdletBinding()]
param(
    [string]$AppPath = 'C:\laragon\private\campus-release',
    [string]$PhpPath = 'C:\laragon\bin\php\php-8.3.36-Win32-vs16-x64\php.exe'
)

$ErrorActionPreference = 'Stop'
$artisan = Join-Path $AppPath 'artisan'
if (-not (Test-Path -LiteralPath $PhpPath -PathType Leaf)) { throw "PHP not found: $PhpPath" }
if (-not (Test-Path -LiteralPath $artisan -PathType Leaf)) { throw "artisan not found: $artisan" }

& $PhpPath $artisan schedule:run --no-interaction --no-ansi
exit $LASTEXITCODE
