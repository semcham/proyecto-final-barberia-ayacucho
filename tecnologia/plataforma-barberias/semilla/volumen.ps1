# T118 de 009 (US5, FR-026; research R07): envoltorio de PowerShell de semilla/volumen.mjs. El guardián va primero
# (código 6 sin hacer nada). Uso: $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\semilla\volumen.ps1 --citas 52000
# Códigos: 0 cargado; 1 error; 6 guardián; 7 la proyección de la muestra supera los 45 min (propone un tamaño menor).
$raiz = Split-Path -Parent $PSScriptRoot
& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location $raiz
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  [Console]::Error.WriteLine('Falta Node 22: volumen crea las barberías por la API y ejecuta psql con docker compose exec.')
  exit 1
}
node semilla/volumen.mjs @args
exit $LASTEXITCODE
