<#

Author : Rajveer Sharma
Date : 08 Dec 2026
@ Nxtwave

Runs platform/db/migrate.sh against the live database from Windows PowerShell, through Docker Desktop
(the postgres:17 image brings bash and psql, so nothing else needs installing).

  .\platform\db\migrate-docker.ps1            list the missing migrations only (changes nothing)
  .\platform\db\migrate-docker.ps1 -Apply     list them, then apply them after you type APPLY

- The connection string is read from SUPABASE_DB_URL in modules\contest\backend\.env (git-ignored) and is
  never printed: it goes to the container by name only (docker -e DATABASE_URL), not on any command line.
- --check always runs first; nothing is applied without the typed confirmation.
- Use the postgres login on Supabase's SESSION pooler (port 5432); service logins can't create tables.
#>
param([switch]$Apply)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$envFile = Join-Path $root "modules\contest\backend\.env"
if (-not (Test-Path $envFile)) { throw "Not found: $envFile" }

$line = Get-Content $envFile | Where-Object { $_ -match '^\s*SUPABASE_DB_URL\s*=' } | Select-Object -First 1
if (-not $line) { throw "SUPABASE_DB_URL is not set in modules\contest\backend\.env" }
$url = ($line -replace '^\s*SUPABASE_DB_URL\s*=\s*', '').Trim().Trim("'").Trim('"')
if ($url -notmatch '^postgres(ql)?://') { throw "SUPABASE_DB_URL doesn't look like a postgres connection string" }
if ($url -notmatch ':5432/') { Write-Warning "SUPABASE_DB_URL isn't on port 5432 (the session pooler). Migrations should use the session pooler." }

function Invoke-Runner([string[]]$runnerArgs) {
  # -e DATABASE_URL with no value: Docker copies it from this process's environment, so it never appears in a command line.
  docker run --rm -e DATABASE_URL -v "${root}:/repo:ro" -w /repo postgres:17 bash platform/db/migrate.sh @runnerArgs
  if ($LASTEXITCODE -ne 0) { throw "The migration runner stopped with an error (exit $LASTEXITCODE). Nothing after the failing migration was applied." }
}

$env:DATABASE_URL = $url
try {
  Write-Host "Checking the live database for missing core migrations..." -ForegroundColor Cyan
  Invoke-Runner @("--check")
  if (-not $Apply) {
    Write-Host "Check only: nothing was changed. Run again with -Apply to apply them." -ForegroundColor Cyan
    return
  }
  $answer = Read-Host "Apply the migrations listed above to the LIVE database? Type APPLY to continue"
  if ($answer -cne "APPLY") {
    Write-Host "Not applied." -ForegroundColor Yellow
    return
  }
  Invoke-Runner @()
} finally {
  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  $url = $null
}
