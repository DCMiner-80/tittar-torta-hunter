# Starts the game share server + Cloudflare tunnel as a hidden, detached process.
# It keeps running after the terminal, editor or Freebuff closes, until you run
# scripts/friend-stop.ps1 (or "bun run friend:stop").
# Usage: bun run friend:stay        (Windows only)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$entry = Join-Path $PSScriptRoot 'friend.mjs'
$logDir = Join-Path $root '.tools'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$log = Join-Path $logDir 'friend.log'

# Already running? Just report the link from the last start.
$running = Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -and $_.CommandLine -match 'scripts\\friend\.mjs'
}
if ($running) {
  "The tunnel is already running (pid $($running[0].ProcessId))."
  if (Test-Path $log) {
    $m = Select-String -Path $log -Pattern 'GAME_URL=(https://\S+)' -AllMatches
    if ($m) { "Tunnel URL: $($m.Matches[0].Groups[1].Value)"; exit 0 }
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches
    if ($m) { "Tunnel URL: $($m.Matches[0].Value)"; exit 0 }
  }
  "See $log for the link."
  exit 0
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$node = if ($nodeCmd) { $nodeCmd.Source } else { 'C:\Program Files\nodejs\node.exe' }

if (Test-Path $log) { Remove-Item $log -Force }
$cmdline = 'cmd.exe /c ""' + $node + '" "' + $entry + '" > "' + $log + '" 2>&1"'
$startup = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly
$res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
  CommandLine = $cmdline
  CurrentDirectory = $root
  ProcessStartupInformation = $startup
}
"Started, process id $($res.ProcessId), return code $($res.ReturnValue)"

$url = $null
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 500
  if (Test-Path $log) {
    $m = Select-String -Path $log -Pattern 'GAME_URL=(https://\S+)' -AllMatches
    if ($m) { $url = $m.Matches[0].Groups[1].Value; break }
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches
    if ($m) { $url = $m.Matches[0].Value; break }
  }
}
if ($url) { "Tunnel URL: $url" } else { "No tunnel URL yet. See $log" }
