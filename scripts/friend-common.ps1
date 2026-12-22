# Shared helpers for scripts/friend-stay.ps1 and scripts/friend-stop.ps1.
# They find the share server without relying on Win32_Process.CommandLine
# (Windows can hide it) and read friend log files even while another process
# keeps them open.

function Get-PortOwnerIds {
  param([int]$Port = 8080)
  $ids = @()
  try {
    $ids = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction Stop | ForEach-Object { [int]$_.OwningProcess })
  } catch {
    try {
      foreach ($line in @(netstat.exe -ano -p tcp 2>$null)) {
        if ($line -match '^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$' -and [int]$Matches[1] -eq $Port) {
          $ids += [int]$Matches[2]
        }
      }
    } catch { }
  }
  return @($ids | Where-Object { $_ -gt 4 } | Select-Object -Unique)
}

# Returns $null when no share server or friend wrapper is running.
# Otherwise returns: Running, ServerPid (0 if only the wrapper was found),
# RootPid (the top node/bun process to stop) and RootName.
function Get-ShareServerInfo {
  param([int]$Port = 8080)
  $all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine)
  $byId = @{}
  foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }

  # 1. The share server listens on the port. This works even when the command
  # line is hidden.
  $owner = $null
  foreach ($id in @(Get-PortOwnerIds -Port $Port)) {
    if (-not $byId.ContainsKey($id)) { continue }
    $cand = $byId[$id]
    if ($cand.Name -match '^(node|bun)(\.exe)?$') { $owner = $cand; break }
  }

  # 2. Visible command line fallback: share.mjs is starting or its port is down.
  if (-not $owner) {
    foreach ($p in $all) {
      if ($p.Name -match '^(node|bun)(\.exe)?$' -and $p.CommandLine -and $p.CommandLine -match 'scripts[/\\]share\.mjs') {
        $owner = $p
        break
      }
    }
  }

  # 3. The friend wrapper runs even if the share server has not opened the port yet.
  if (-not $owner) {
    foreach ($p in $all) {
      if ($p.Name -match '^(node|bun)(\.exe)?$' -and $p.CommandLine -and $p.CommandLine -match 'scripts[/\\]friend\.mjs') {
        return [pscustomobject]@{ Running = $true; ServerPid = 0; RootPid = [int]$p.ProcessId; RootName = $p.Name }
      }
    }
    return $null
  }

  # Climb to the top node/bun parent (for example the friend.mjs wrapper that
  # owns both the share server and the tunnel) so stopping its tree stops all.
  $root = $owner
  for ($i = 0; $i -lt 4; $i++) {
    $parId = [int]$root.ParentProcessId
    if (-not $parId -or -not $byId.ContainsKey($parId)) { break }
    $par = $byId[$parId]
    if ($par.Name -match '^(node|bun)(\.exe)?$') {
      $root = $par
      continue
    }
    break
  }
  return [pscustomobject]@{ Running = $true; ServerPid = [int]$owner.ProcessId; RootPid = [int]$root.ProcessId; RootName = $root.Name }
}

# Reads a text file while other processes may still have it open for writing.
function Read-SharedText {
  param([string]$Path)
  try {
    $fs = [System.IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite')
    try {
      $sr = New-Object System.IO.StreamReader($fs, [System.Text.Encoding]::UTF8)
      return $sr.ReadToEnd()
    } finally {
      $fs.Dispose()
    }
  } catch {
    return ''
  }
}

# Reads only the text added to a log after $Offset.
function Read-LogSince {
  param([string]$Path, [long]$Offset = 0)
  try {
    $fs = [System.IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite')
    try {
      if ($Offset -lt 0 -or $Offset -gt $fs.Length) { $Offset = 0 }
      $null = $fs.Seek($Offset, [System.IO.SeekOrigin]::Begin)
      $sr = New-Object System.IO.StreamReader($fs, [System.Text.Encoding]::UTF8)
      return $sr.ReadToEnd()
    } finally {
      $fs.Dispose()
    }
  } catch {
    return ''
  }
}

# Finds the game link in friend.log or in a fallback friend-*.log file.
function Get-GameLinkFromLogs {
  param([string]$LogDir)
  if (-not (Test-Path $LogDir)) { return $null }
  $files = @(Get-ChildItem -Path $LogDir -File -Filter 'friend*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)
  foreach ($f in $files) {
    $text = Read-SharedText -Path $f.FullName
    if (-not $text) { continue }
    $m = [regex]::Match($text, 'GAME_URL=(https://\S+)')
    if ($m.Success) { return $m.Groups[1].Value }
    $m = [regex]::Match($text, 'https://[a-z0-9-]+\.trycloudflare\.com')
    if ($m.Success) { return $m.Value }
  }
  return $null
}
