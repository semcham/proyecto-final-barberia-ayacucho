# T079 de 009 (US4, FR-023; research R06; EQ-03, PR03): agrega una tercera réplica con tráfico y mide el throughput antes
# y después y las solicitudes perdidas durante el alta.
#
#   $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\carga\escalado\agregar-instancia.ps1
#   (K6_TASA=40, K6_DURACION=4m, ESPERA_ALTA=60 y LIMITE_MEDICION=100000 por defecto, como variables de entorno)
#
# Mismos pasos que agregar-instancia.sh: guardián (código 6), réplicas con el límite de medición, k6 en segundo plano,
# backend-3 a los ESPERA_ALTA s, espera de /salud/listo, nginx/upstream-extra/backend-3.conf y `nginx -s reload`; al
# terminar (finally, también si algo falla) borra el .conf, recarga, detiene backend-3 y restaura el límite. Guarda
# entorno.json, crudo.json, eventos.json y resumen.md en evidencia/carga/<fecha>-escalado-pr03/.
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $raiz

& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$imagenK6 = 'grafana/k6:2.4.0'
$limiteMedicion = if ($env:LIMITE_MEDICION) { $env:LIMITE_MEDICION } else { '100000' }
if (-not $env:K6_TASA) { $env:K6_TASA = '40' }
if (-not $env:K6_DURACION) { $env:K6_DURACION = '4m' }
$esperaAlta = if ($env:ESPERA_ALTA) { [int]$env:ESPERA_ALTA } else { 60 }
$confExtra = Join-Path $raiz 'nginx/upstream-extra/backend-3.conf'

docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo
if ($LASTEXITCODE -ne 0) {
  [Console]::Error.WriteLine('La API no responde /salud/listo a través de Nginx: levanta la copia con docker compose up -d.')
  exit 1
}

function Get-Reloj { [long]((docker compose exec -T nginx date +%s) -join '').Trim() }

$limiteAnterior = $env:PUBLICO_LIMITE_POR_MINUTO
$codigo = 1
try {
  Write-Output "Recreando las réplicas con PUBLICO_LIMITE_POR_MINUTO=$limiteMedicion (solo durante la medición)..."
  $env:PUBLICO_LIMITE_POR_MINUTO = $limiteMedicion
  docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'No se pudieron recrear las réplicas con el límite de medición.' }

  $carpeta = "$(Get-Date -Format 'yyyy-MM-dd-HHmm')-escalado-pr03"
  $dir = "evidencia/carga/$carpeta"
  New-Item -ItemType Directory -Force $dir | Out-Null
  node evidencia/scripts/registrar-entorno.mjs --carpeta $dir --herramienta k6 `
    --version $imagenK6.Split(':')[1] --imagen $imagenK6 --objetivo nginx:80 `
    --comando "carga/escalado/agregar-instancia.ps1 (K6_TASA=$($env:K6_TASA), K6_DURACION=$($env:K6_DURACION), ESPERA_ALTA=$esperaAlta)"
  if ($LASTEXITCODE -ne 0) { $codigo = $LASTEXITCODE; throw 'registrar-entorno falló.' }

  $origen = Get-Reloj
  $env:K6_ORIGEN = "$($origen * 1000)"
  $env:K6_CARPETA = $carpeta
  Write-Output "k6: $($env:K6_TASA) llegadas por segundo durante $($env:K6_DURACION); backend-3 se agrega a los $esperaAlta s."
  $argumentos = @('compose', '--profile', 'carga', 'run', '--rm', '-e', 'K6_ORIGEN', '-e', 'K6_TASA', '-e', 'K6_DURACION',
    '-e', 'K6_MAX_VUS', 'k6', 'run', '--quiet', '/carga/escalado/escalado.js')
  $k6 = Start-Process -FilePath docker -ArgumentList $argumentos -NoNewWindow -PassThru
  $null = $k6.Handle # sin esto, ExitCode puede quedar vacío al terminar

  Start-Sleep -Seconds $esperaAlta
  $alta = (Get-Reloj) - $origen
  Write-Output "Arrancando backend-3 (segundo $alta)..."
  $lista = $null
  $recarga = $null
  docker compose --profile escalado up -d --no-deps backend-3 | Out-Null
  if ($LASTEXITCODE -eq 0) {
    $id = (docker compose --profile escalado ps -q backend-3) -join ''
    $ip = ((docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' $id) -join '').Trim()
    for ($i = 0; $i -lt 180; $i++) {
      docker compose exec -T nginx wget -q -O /dev/null "http://${ip}:3000/api/v1/salud/listo" 2>$null
      if ($LASTEXITCODE -eq 0) { $lista = (Get-Reloj) - $origen; break }
      Start-Sleep -Seconds 1
    }
    if ($null -ne $lista) {
      Write-Output "backend-3 lista (segundo $lista); agregándola al upstream y recargando Nginx..."
      $conf = "# Escrito por carga/escalado/agregar-instancia.ps1 (PR03); se borra al terminar.`nserver ${ip}:3000 max_fails=3 fail_timeout=10s;`n"
      [IO.File]::WriteAllText($confExtra, $conf, (New-Object Text.UTF8Encoding $false))
      docker compose exec -T nginx nginx -t 2>$null | Out-Null
      if ($LASTEXITCODE -eq 0) { docker compose exec -T nginx nginx -s reload }
      if ($LASTEXITCODE -eq 0) {
        $recarga = (Get-Reloj) - $origen
        Write-Output "Nginx recargado con backend-3 (segundo $recarga)."
      }
      else { [Console]::Error.WriteLine('ATENCIÓN: Nginx no aceptó la configuración con backend-3; la medición sigue sin ella.') }
    }
    else { [Console]::Error.WriteLine('ATENCIÓN: backend-3 no respondió /salud/listo en 180 s.') }
  }
  else { [Console]::Error.WriteLine('ATENCIÓN: no se pudo arrancar backend-3.') }

  $k6.WaitForExit()
  $codigo = $k6.ExitCode
  $fin = (Get-Reloj) - $origen
  $eventos = [ordered]@{ origen = $origen; altaInicio = $alta; lista = $lista; recarga = $recarga; fin = $fin }
  [IO.File]::WriteAllText((Join-Path $raiz "$dir/eventos.json"), (($eventos | ConvertTo-Json) + "`n"),
    (New-Object Text.UTF8Encoding $false))

  node carga/escalado/escribir-resumen.mjs --carpeta $dir --tasa $env:K6_TASA --duracion $env:K6_DURACION
  if ($LASTEXITCODE -ne 0) { $codigo = 1 }
  Write-Output "Resultado en $dir/ (código de k6: $codigo)."
}
catch {
  [Console]::Error.WriteLine("$_")
}
finally {
  Write-Output 'Quitando backend-3 del upstream y deteniéndola...'
  Remove-Item -Force -ErrorAction SilentlyContinue $confExtra
  docker compose exec -T nginx nginx -s reload 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    [Console]::Error.WriteLine('ATENCIÓN: no se pudo recargar Nginx; hazlo a mano (docker compose exec nginx nginx -s reload).')
  }
  docker compose --profile escalado stop backend-3 2>$null | Out-Null
  Write-Output 'Restaurando el límite público de las réplicas...'
  if ($null -eq $limiteAnterior) { Remove-Item Env:PUBLICO_LIMITE_POR_MINUTO -ErrorAction SilentlyContinue }
  else { $env:PUBLICO_LIMITE_POR_MINUTO = $limiteAnterior }
  Remove-Item Env:K6_CARPETA, Env:K6_ORIGEN -ErrorAction SilentlyContinue
  docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    [Console]::Error.WriteLine('ATENCIÓN: no se pudieron recrear las réplicas con el límite normal; hazlo a mano.')
  }
}
exit $codigo
