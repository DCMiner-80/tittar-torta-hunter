# Starts the game share server + Cloudflare tunnel as a hidden, detached process.
# It keeps running after the terminal, editor or Freebuff closes, until you run
# scripts/friend-stop.ps1 (or "bun run friend:stop").
# It finds a running share server by its port (8080), even when Windows hides
# the process command line, and it copes with a locked friend.log.
# Usage: bun run friend:stay        (Windows only)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'friend-common.ps1')
$root = Split-Path -Parent $PSScriptRoot
$entry = Join-Path $PSScriptRoot 'friend.mjs'
$logDir = Join-Path $root '.tools'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$log = Join-Path $logDir 'friend.log'
$Port = 8080

# Already running? Just report the link from the last start. Do not touch the log.
$info = Get-ShareServerInfo -Port $Port
if ($info) {
  "The tunnel is already running (pid $($info.RootPid))."
  $url = Get-GameLinkFromLogs -LogDir $logDir
  if ($url) { "Tunnel URL: $url" } else { "See $log for the link." }
  exit 0
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
$node = if ($nodeCmd) { $nodeCmd.Source } else { 'C:\Program Files\nodejs\node.exe' }

# Make room for a fresh log. If the old log is locked, keep it, append the new
# output, and read only the part written after this point.
$append = $false
$offset = [long]0
if (Test-Path $log) {
  try {
    Remove-Item $log -Force -ErrorAction Stop
  } catch {
    $append = $true
    try { $offset = [long](Get-Item $log -ErrorAction Stop).Length } catch { $offset = 0 }
    $canAppend = $false
    try {
      $fs = [System.IO.File]::Open($log, 'Append', 'Write', 'ReadWrite')
      $fs.Dispose()
      $canAppend = $true
    } catch { }
    if ($canAppend) {
      "The old $log is locked; new output will be added to it."
    } else {
      $log = Join-Path $logDir ("friend-{0}.log" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
      $append = $false
      $offset = 0
      "The old log is locked; using $log instead."
    }
  }
}

$redir = if ($append) { '>>' } else { '>' }
$cmdline = 'cmd.exe /c ""' + $node + '" "' + $entry + '" ' + $redir + ' "' + $log + '" 2>&1"'
$startup = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly
$res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
  CommandLine = $cmdline
  CurrentDirectory = $root
  ProcessStartupInformation = $startup
}
if ($res.ReturnValue -ne 0) {
  "Could not start the tunnel process (return code $($res.ReturnValue))."
  exit 1
}
"Started, process id $($res.ProcessId), return code $($res.ReturnValue)"

$url = $null
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 500
  $text = Read-LogSince -Path $log -Offset $offset
  if (-not $text) { continue }
  $m = [regex]::Match($text, 'GAME_URL=(https://\S+)')
  if ($m.Success) { $url = $m.Groups[1].Value; break }
  $m = [regex]::Match($text, 'https://[a-z0-9-]+\.trycloudflare\.com')
  if ($m.Success) { $url = $m.Value; break }
}
if ($url) { "Tunnel URL: $url" } else { "No tunnel URL yet. See $log" }
