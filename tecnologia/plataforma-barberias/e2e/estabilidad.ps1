# T061 de 009 (US2, FR-015; research R05): N corridas seguidas de los 5 recorridos E2E y su evaluación.
#
#   $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\e2e\estabilidad.ps1 <N>     (N=1: una sola corrida)
#
# Mismos pasos que estabilidad.sh: guardián (código 6), /salud/listo, IA_PROVEEDOR de backend-1 con printenv, N
# corridas con su informe filtrado y su entorno, y evidencia/e2e/<fecha>-evaluacion.md. Código 0 solo si todas pasan.
param([Parameter(Position = 0)][int]$N)

$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

if ($N -lt 1) {
  [Console]::Error.WriteLine('Uso: $env:COMPOSE_PROJECT_NAME = ''<proyecto propio>''; .\e2e\estabilidad.ps1 <N>')
  exit 2
}

& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$imagen = 'mcr.microsoft.com/playwright:v1.65.1-noble'

docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo
if ($LASTEXITCODE -ne 0) {
  [Console]::Error.WriteLine('La API no responde /salud/listo a través de Nginx: levanta la demo con docker compose up -d.')
  exit 1
}
$env:E2E_IA_PROVEEDOR = ((docker compose exec -T backend-1 printenv IA_PROVEEDOR) | Out-String).Trim()
Write-Output "IA_PROVEEDOR en backend-1: $($env:E2E_IA_PROVEEDOR)"

$fecha = Get-Date -Format 'yyyy-MM-dd-HHmm'
$sellos = @()
$fallidas = 0
try {
  for ($i = 1; $i -le $N; $i++) {
    $sello = "$fecha-estabilidad-$i"
    $sellos += $sello
    Write-Output "== Corrida $i de $N ($sello)"
    $env:E2E_SELLO = $sello
    docker compose --profile e2e run --rm e2e
    if ($LASTEXITCODE -ne 0) { $fallidas++ }
    if (Test-Path "evidencia/e2e/$sello-corrida") {
      node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/e2e/$sello-corrida" --herramienta playwright `
        --version '1.65.1' --imagen $imagen --objetivo 'frontend:5173 (servidor de desarrollo) y nginx:80' `
        --comando "e2e/estabilidad.ps1 $N (corrida $i)"
    }
  }
}
finally {
  Remove-Item Env:E2E_SELLO -ErrorAction SilentlyContinue
  Remove-Item Env:E2E_IA_PROVEEDOR -ErrorAction SilentlyContinue
}

node e2e/evaluacion.mjs $fecha @sellos
Write-Output "Corridas fallidas: $fallidas de $N."
if ($fallidas -eq 0) { exit 0 } else { exit 1 }
