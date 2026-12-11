# T117 de 009 (US5, FR-024): envoltorio de PowerShell de extraer-planes.mjs. El guardián va primero (código 6 sin
# hacer nada). Requiere db levantada con docker-compose.medicion.yml y un escenario de k6 corrido antes.
# Uso: $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\evidencia\scripts\extraer-planes.ps1 [--desde <instante>]
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location $raiz
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  [Console]::Error.WriteLine('Falta Node 22: extraer-planes lee docker compose logs db desde el equipo.')
  exit 1
}
node evidencia/scripts/extraer-planes.mjs @args
exit $LASTEXITCODE
