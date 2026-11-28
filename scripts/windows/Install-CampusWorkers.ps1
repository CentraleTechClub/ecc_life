#Requires -Version 4.0
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [string]$AppPath = 'C:\laragon\private\campus-release',
    [string]$PhpPath = 'C:\laragon\bin\php\php-8.3.36-Win32-vs16-x64\php.exe',
    [ValidateSet('Production')][string]$EnvironmentKind = 'Production',
    [Parameter(Mandatory)][ValidatePattern('\A[A-Za-z0-9_-]+\z')][string]$ExpectedDatabase,
    [string]$ExpectedDatabaseHost = '127.0.0.1',
    [Parameter(Mandatory)][PSCredential]$Credential
)

. (Join-Path $PSScriptRoot 'QueueWorker.Common.ps1')
Import-Module ScheduledTasks
$paths = Get-QueuePaths $AppPath
$php = [IO.Path]::GetFullPath($PhpPath)
if ($paths.Root -ne [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..')).TrimEnd('\')) {
    throw 'Run the installer from the checkout specified by AppPath.'
}
if (-not (Test-Path -LiteralPath $php -PathType Leaf)) { throw "PHP not found: $php" }
[void](New-Item -ItemType Directory -Path $paths.State -Force)
[void](New-Item -ItemType Directory -Path (Split-Path $paths.Log) -Force)

$operation = Open-QueueLock $paths.OperatorLock
if ($null -eq $operation) { throw 'Another worker management command is running.' }
$temporary = Join-Path $paths.State ('install-' + [guid]::NewGuid().ToString('N') + '.json')
$installationLock = $null
try {
    $existing = Get-ScheduledTask -TaskPath '\' -TaskName 'CampusQueueWorker' -ErrorAction SilentlyContinue
    if ($null -ne $existing) { [void](Assert-QueueTask $paths) }
    $config = [ordered]@{
        Version = 1
        TaskName = 'CampusQueueWorker'
        AppPath = $paths.Root
        PhpPath = $php
        EnvironmentKind = $EnvironmentKind
        ExpectedDatabase = $ExpectedDatabase
        ExpectedDatabaseHost = $ExpectedDatabaseHost
        TaskUser = $Credential.UserName
    }
    [IO.File]::WriteAllText($temporary, ($config | ConvertTo-Json), (New-Object Text.UTF8Encoding($false)))
    $probeConfig = [pscustomobject]$config
    [void](Invoke-QueuePhp $paths $probeConfig @((Join-Path $PSScriptRoot 'check-queue-environment.php'), $temporary))

    $installationLock = Open-QueueLock $paths.SupervisorLock
    if ($null -eq $installationLock -or (Test-QueueLockHeld $paths.WorkerLock)) {
        throw 'A worker/supervisor started during installation. Stop it gracefully and rerun.'
    }
    Move-Item -LiteralPath $temporary -Destination $paths.Config -Force
    [void](Read-QueueConfig $paths)

    $shell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $workerArgs = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -AppPath "{1}"' -f (Join-Path $PSScriptRoot 'Run-CampusQueueWorker.ps1'), $paths.Root
    $workerAction = New-ScheduledTaskAction -Execute $shell -Argument $workerArgs -WorkingDirectory $paths.Root
    $startup = New-ScheduledTaskTrigger -AtStartup
    $watchdog = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(1)) -RepetitionInterval (New-TimeSpan -Minutes 1)
    $workerSettings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $principal = New-ScheduledTaskPrincipal -UserId $Credential.UserName -LogonType Password -RunLevel Limited
    $workerTask = New-ScheduledTask -Action $workerAction -Trigger @($startup, $watchdog) -Settings $workerSettings -Principal $principal -Description 'ECC Campus database queue supervisor.'

    $schedArgs = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}" -AppPath "{1}" -PhpPath "{2}"' -f (Join-Path $PSScriptRoot 'Run-CampusScheduler.ps1'), $paths.Root, $php
    $schedAction = New-ScheduledTaskAction -Execute $shell -Argument $schedArgs -WorkingDirectory $paths.Root
    $schedSettings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $schedTask = New-ScheduledTask -Action $schedAction -Trigger $watchdog -Settings $schedSettings -Principal $principal -Description 'ECC Campus 1-minute Laravel scheduler.'

    $password = $Credential.GetNetworkCredential().Password
    try {
        [void](Register-ScheduledTask -TaskPath '\' -TaskName 'CampusQueueWorker' -InputObject $workerTask -User $Credential.UserName -Password $password -Force)
        [void](Register-ScheduledTask -TaskPath '\' -TaskName 'CampusScheduler' -InputObject $schedTask -User $Credential.UserName -Password $password -Force)
    } finally { $password = $null }

    $installationLock.Dispose()
    $installationLock = $null
    if (Test-Path -LiteralPath $paths.Drain) {
        Write-Output 'Tasks installed. Existing drain marker preserved; use Manage-CampusWorkers.ps1 -Action Restart when ready.'
    } else {
        Start-ScheduledTask -TaskPath '\' -TaskName 'CampusQueueWorker'
        Write-Output 'CampusQueueWorker and CampusScheduler installed and started.'
    }
} finally {
    if ($null -ne $installationLock) { $installationLock.Dispose() }
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
    $operation.Dispose()
}
