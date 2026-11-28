#Requires -Version 4.0
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [ValidateSet('Restart', 'Start', 'Stop', 'Status')][string]$Action = 'Restart',
    [string]$AppPath = 'C:\laragon\private\campus-release',
    [ValidateRange(15, 86400)][int]$WaitSeconds = 180
)

. (Join-Path $PSScriptRoot 'QueueWorker.Common.ps1')
Import-Module ScheduledTasks
$paths = Get-QueuePaths $AppPath
$config = Read-QueueConfig $paths
[void](Assert-QueueTask $paths)

if ($Action -eq 'Status') {
    $status = Get-QueueStatus $paths
    $status
    if (-not $status.WorkerLockHeld -or -not $status.WorkerProcessExists -or
        -not $status.SupervisorRunning -or $status.Draining -or -not $status.TaskEnabled) { exit 1 }
    exit 0
}

$operation = Open-QueueLock $paths.OperatorLock
if ($null -eq $operation) { throw 'Another worker management command is running.' }
try {
    Disable-ScheduledTask -TaskPath '\' -TaskName 'CampusQueueWorker' | Out-Null
    [IO.File]::WriteAllText($paths.Drain, [DateTime]::UtcNow.ToString('o'))
    Write-QueueLog $paths.Log "Operator requested $Action; draining CampusQueueWorker."

    $deadline = [DateTime]::UtcNow.AddSeconds($WaitSeconds)
    $nextSignal = [DateTime]::MinValue
    while ((Test-QueueLockHeld $paths.SupervisorLock) -or (Test-QueueLockHeld $paths.WorkerLock)) {
        if ([DateTime]::UtcNow -ge $deadline) {
            throw 'Graceful drain timed out. Worker was NOT killed.'
        }
        if ((Test-QueueLockHeld $paths.WorkerLock) -and [DateTime]::UtcNow -ge $nextSignal) {
            Assert-QueueEnvironment $paths $config
            [void](Invoke-QueuePhp $paths $config @((Join-Path $paths.Root 'artisan'), 'queue:restart', '--no-interaction', '--no-ansi'))
            $nextSignal = [DateTime]::UtcNow.AddSeconds(3)
        }
        Start-Sleep -Milliseconds 500
    }

    if ($Action -eq 'Stop') {
        Write-QueueLog $paths.Log 'Stopped gracefully; task disabled and drain marker retained.'
        Write-Output 'CampusQueueWorker stopped gracefully.'
        exit 0
    }

    Assert-QueueEnvironment $paths $config
    Remove-Item -LiteralPath $paths.Drain -Force
    Enable-ScheduledTask -TaskPath '\' -TaskName 'CampusQueueWorker' | Out-Null
    Start-ScheduledTask -TaskPath '\' -TaskName 'CampusQueueWorker'

    $deadline = [DateTime]::UtcNow.AddSeconds($WaitSeconds)
    $generation = $null
    $stableSince = [DateTime]::UtcNow
    while ([DateTime]::UtcNow -lt $deadline) {
        $status = Get-QueueStatus $paths
        if ($status.SupervisorRunning -and $status.WorkerLockHeld -and $status.WorkerProcessExists -and -not $status.Draining) {
            if ($status.Generation -ne $generation) {
                $generation = $status.Generation
                $stableSince = [DateTime]::UtcNow
            } elseif (([DateTime]::UtcNow - $stableSince).TotalSeconds -ge 5) {
                Write-QueueLog $paths.Log "Restart verified pid=$($status.WorkerPid) generation=$generation."
                $status
                exit 0
            }
        } else {
            $generation = $null
            $stableSince = [DateTime]::UtcNow
        }
        Start-Sleep -Seconds 1
    }
    throw 'Startup not verified. Inspect supervisor, worker and Laravel logs.'
} finally { $operation.Dispose() }
