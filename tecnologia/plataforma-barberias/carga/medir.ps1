# T040 de 009 (US1; research R02, contracts/comandos.md): una medición de carga con k6, de principio a fin.
#
#   $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\carga\medir.ps1 <catalogo|horarios|reserva>
#   ($env:K6_HUMO = '1' para la prueba de humo: 1 usuario virtual durante 10 s)
#
# Mismos pasos que medir.sh: guardián (código 6), /salud/listo, réplicas recreadas con el límite de medición
# (LIMITE_MEDICION, por defecto 100000), entorno.json, k6, restauración SIEMPRE del límite (finally) y el código de k6.
param([Parameter(Position = 0)][string]$Escenario)

$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

if (@('catalogo', 'horarios', 'reserva') -notcontains $Escenario) {
  [Console]::Error.WriteLine('Uso: $env:COMPOSE_PROJECT_NAME = ''<proyecto propio>''; .\carga\medir.ps1 <catalogo|horarios|reserva>')
  exit 2
}

& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$imagenK6 = 'grafana/k6:2.4.0'
$limiteMedicion = if ($env:LIMITE_MEDICION) { $env:LIMITE_MEDICION } else { '100000' }

docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo
if ($LASTEXITCODE -ne 0) {
  [Console]::Error.WriteLine('La API no responde /salud/listo a través de Nginx: levanta la copia con docker compose up -d.')
  exit 1
}

$limiteAnterior = $env:PUBLICO_LIMITE_POR_MINUTO
$codigo = 1
try {
  Write-Output "Recreando las réplicas con PUBLICO_LIMITE_POR_MINUTO=$limiteMedicion (solo durante la medición)..."
  $env:PUBLICO_LIMITE_POR_MINUTO = $limiteMedicion
  docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'No se pudieron recrear las réplicas con el límite de medición.' }

  $carpeta = "$(Get-Date -Format 'yyyy-MM-dd-HHmm')-$Escenario"
  if ($env:K6_HUMO -eq '1') { $carpeta = "$carpeta-humo" }
  New-Item -ItemType Directory -Force "evidencia/carga/$carpeta" | Out-Null

  $comando = "carga/medir.ps1 $Escenario"
  if ($env:K6_HUMO) { $comando = "$comando (K6_HUMO=$($env:K6_HUMO))" }
  node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/carga/$carpeta" --herramienta k6 `
    --version $imagenK6.Split(':')[1] --imagen $imagenK6 --objetivo nginx:80 --comando $comando
  if ($LASTEXITCODE -ne 0) { $codigo = $LASTEXITCODE; throw 'registrar-entorno falló.' }

  $env:K6_CARPETA = $carpeta
  docker compose --profile carga run --rm k6 run --quiet "/carga/escenarios/$Escenario.js"
  $codigo = $LASTEXITCODE
  Write-Output "Resultado en evidencia/carga/$carpeta/ (código de k6: $codigo)."
}
catch {
  [Console]::Error.WriteLine("$_")
}
finally {
  Write-Output 'Restaurando el límite público de las réplicas...'
  if ($null -eq $limiteAnterior) { Remove-Item Env:PUBLICO_LIMITE_POR_MINUTO -ErrorAction SilentlyContinue }
  else { $env:PUBLICO_LIMITE_POR_MINUTO = $limiteAnterior }
  Remove-Item Env:K6_CARPETA -ErrorAction SilentlyContinue
  docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    [Console]::Error.WriteLine('ATENCIÓN: no se pudieron recrear las réplicas con el límite normal; hazlo a mano.')
  }
}
exit $codigo
