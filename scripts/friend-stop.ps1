# Stops the detached game share server and Cloudflare tunnel started by
# scripts/friend-stay.ps1.
# Usage: bun run friend:stop        (Windows only)
$patterns = @('scripts\\friend\.mjs', 'scripts\\share\.mjs', 'scripts/friend\.mjs', 'scripts/share\.mjs')
$procs = Get-CimInstance Win32_Process | Where-Object {
  $_.CommandLine -and (
    ($patterns | Where-Object { $_.CommandLine -match $_ }) -or
    ($_.Name -eq 'cloudflared.exe' -and $_.CommandLine -match 'tunnel')
  )
}
if (-not $procs) { 'Nothing to stop: the tunnel is not running.'; exit 0 }
foreach ($p in $procs) {
  $null = & taskkill.exe /PID $p.ProcessId /T /F 2>&1
  "Stopped $($p.Name) (pid $($p.ProcessId))"
}
