# Stops the detached game share server and Cloudflare tunnel started by
# scripts/friend-stay.ps1 (or "bun run friend" / "bun run share").
# It finds the server by its listening port (8080) and by visible command
# lines, so it still works when Windows hides the process command line.
# Usage: bun run friend:stop        (Windows only)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'friend-common.ps1')
$Port = 8080
$self = $PID

$all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine)
$byId = @{}
foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }
$targets = New-Object System.Collections.Generic.HashSet[int]

# 1. The running share server, found by port or visible command line.
$info = Get-ShareServerInfo -Port $Port
if ($info) { [void]$targets.Add([int]$info.RootPid) }

# 2. Standalone share servers, friend wrappers and tunnels with a visible command line.
foreach ($p in $all) {
  if ([int]$p.ProcessId -eq $self) { continue }
  $isNode = $p.Name -match '^(node|bun)(\.exe)?$'
  if ($isNode -and $p.CommandLine -and $p.CommandLine -match 'scripts[/\\](friend|share)\.mjs') {
    $target = [int]$p.ProcessId
    if ($p.CommandLine -match 'scripts[/\\]share\.mjs') {
      $parId = [int]$p.ParentProcessId
      if ($parId -and $byId.ContainsKey($parId)) {
        $par = $byId[$parId]
        if ($par.Name -match '^(node|bun)(\.exe)?$' -and ((-not $par.CommandLine) -or $par.CommandLine -match 'scripts[/\\]friend\.mjs')) {
          $target = $parId
        }
      }
    }
    [void]$targets.Add($target)
  }
  if ($p.Name -eq 'cloudflared.exe' -and $p.CommandLine -and $p.CommandLine -match 'tunnel') {
    [void]$targets.Add([int]$p.ProcessId)
  }
}

if ($targets.Count -eq 0) {
  'Nothing to stop: the tunnel is not running.'
  exit 0
}

# Drop targets that are children of another target: killing the parent tree covers them.
$roots = @()
foreach ($id in @($targets)) {
  $cur = if ($byId.ContainsKey([int]$id)) { $byId[[int]$id] } else { $null }
  $covered = $false
  for ($i = 0; $i -lt 8 -and $cur; $i++) {
    $parId = [int]$cur.ParentProcessId
    if (-not $parId -or -not $byId.ContainsKey($parId)) { break }
    $par = $byId[$parId]
    if ($targets.Contains([int]$par.ProcessId)) { $covered = $true; break }
    $cur = $par
  }
  if (-not $covered) { $roots += [int]$id }
}

$failed = $false
foreach ($id in $roots) {
  $p = if ($byId.ContainsKey($id)) { $byId[$id] } else { $null }
  if (-not $p) { continue }
  $out = @(& taskkill.exe /PID $id /T /F 2>&1)
  if ($LASTEXITCODE -eq 0) {
    "Stopped $($p.Name) (pid $id)"
  } else {
    $failed = $true
    "Could not stop $($p.Name) (pid $id): $($out -join ' ')"
    'Run this command from a PowerShell window opened as administrator.'
  }
}
if ($failed) { exit 1 }
