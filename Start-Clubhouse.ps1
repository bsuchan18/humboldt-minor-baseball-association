$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:WRANGLER_SEND_METRICS = 'false'
$env:WRANGLER_LOG_PATH = Join-Path $PSScriptRoot '.wrangler\logs'
$env:XDG_CONFIG_HOME = Join-Path $PSScriptRoot '.wrangler\config'
$env:APPDATA = Join-Path $PSScriptRoot '.wrangler\appdata'
if (!(Test-Path 'node_modules/.bin/wrangler.cmd')) {
  npm.cmd ci
  if ($LASTEXITCODE) { throw 'Dependency installation failed' }
}
if (!(Test-Path '.wrangler/state/v3/r2/hmba-media-local')) {
  npm.cmd run setup
  if ($LASTEXITCODE) { throw 'Local setup failed' }
}
npm.cmd run migrate
if ($LASTEXITCODE) { throw 'Local migration failed' }
npm.cmd run dev
