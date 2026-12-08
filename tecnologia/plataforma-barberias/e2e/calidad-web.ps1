# T058 a T060 de 009 (US2, FR-016; research R05): accesibilidad (axe) y rendimiento (Lighthouse) de las 4 pantallas.
#
#   $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\e2e\calidad-web.ps1
#
# Mismos pasos que calidad-web.sh: guardián (código 6), /salud/listo, el 8080 de Nginx si sirve la interfaz de
# producción (fase 4) o, si no, vite preview en el contenedor frontend, un
# administrador de la plataforma para la corrida (contraseña al azar por la variable de entorno, nunca como argumento;
# la salida, la contraseña y la URI otpauth:// solo viven en variables de este proceso y se pasan por la entrada
# estándar al contenedor e2e, sin imprimirse ni guardarse), `npm run calidad-web` y el entorno de las dos carpetas.

$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$imagen = 'mcr.microsoft.com/playwright:v1.65.1-noble'

docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo
if ($LASTEXITCODE -ne 0) {
  [Console]::Error.WriteLine('La API no responde /salud/listo a través de Nginx: levanta la demo con docker compose up -d.')
  exit 1
}

function Test-Preview {
  docker compose exec -T frontend node -e "fetch('http://127.0.0.1:4173/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>$null | Out-Null
  return ($LASTEXITCODE -eq 0)
}
# 009 (US4): si Nginx ya sirve la interfaz de producción en el 8080 (preparar-frontend), se mide esa y no hace falta
# vite preview (ni el contenedor frontend).
docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/ 2>$null
if ($LASTEXITCODE -eq 0) {
  Write-Output 'Nginx sirve la interfaz de producción en el 8080: se mide esa (no vite preview).'
}
elseif (-not (Test-Preview)) {
  Write-Output 'Construyendo la interfaz y levantando vite preview en el contenedor frontend (puerto 4173)...'
  # Solo `vite build`: `npm run build` también corre `tsc --noEmit`, que no cabe en los 512 MiB del contenedor
  # (la comprobación de tipos ya la hacen la CI y el frontend). El heap se acota por debajo de ese límite.
  docker compose exec -d frontend sh -c 'NODE_OPTIONS=--max-old-space-size=384 npx vite build > /tmp/vite-preview.log 2>&1 && npx vite preview --host --port 4173 --strictPort >> /tmp/vite-preview.log 2>&1'
  $listo = $false
  for ($i = 0; $i -lt 120 -and -not $listo; $i++) {
    $listo = Test-Preview
    if (-not $listo) { Start-Sleep -Seconds 5 }
  }
  if (-not $listo) {
    [Console]::Error.WriteLine('vite preview no respondió en 10 minutos (ver /tmp/vite-preview.log en el contenedor frontend).')
    exit 1
  }
}

$sello = Get-Date -Format 'yyyy-MM-dd-HHmm'
$correo = "admin.e2e-$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())@ejemplo.test"
$bytes = New-Object byte[] 18
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$clave = 'Adm-' + ([Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_'))
$codigo = 1
try {
  $env:PLATAFORMA_ADMIN_CONTRASENA = $clave
  $salida = docker compose run --rm --no-deps -T -e PLATAFORMA_ADMIN_CONTRASENA preparar-backend `
    npm run --silent plataforma:crear-admin -- --correo $correo --nombre 'Administrador E2E' --contrasena-desde-entorno 2>$null
  Remove-Item Env:PLATAFORMA_ADMIN_CONTRASENA -ErrorAction SilentlyContinue
  $uri = ($salida | Select-String -Pattern 'otpauth://\S+' | Select-Object -First 1).Matches.Value
  $salida = $null
  if (-not $uri) { throw 'No se pudo crear el administrador de la plataforma para la corrida.' }
  Write-Output 'Administrador de la plataforma creado para la corrida (sus credenciales no se muestran).'

  $env:E2E_SELLO = $sello
  "$correo`n$clave`n$uri`n" | docker compose --profile e2e run --rm -T e2e npm run --silent calidad-web
  $codigo = $LASTEXITCODE
}
catch {
  [Console]::Error.WriteLine("$_")
}
finally {
  Remove-Item Env:PLATAFORMA_ADMIN_CONTRASENA -ErrorAction SilentlyContinue
  Remove-Item Env:E2E_SELLO -ErrorAction SilentlyContinue
  $clave = $null
  $uri = $null
}

$objetivo = 'sin informes de Lighthouse'
foreach ($carpeta in Get-ChildItem -Directory "evidencia/rendimiento-web" -Filter "$sello-*" -ErrorAction SilentlyContinue) {
  $objetivo = $carpeta.Name.Substring($sello.Length + 1)
  node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/rendimiento-web/$($carpeta.Name)" --herramienta lighthouse `
    --version '13.6.0' --imagen $imagen --objetivo $objetivo --comando 'e2e/calidad-web.ps1'
}
if (Test-Path "evidencia/accesibilidad/$sello") {
  node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/accesibilidad/$sello" --herramienta axe `
    --version '@axe-core/playwright 4.14.0' --imagen $imagen --objetivo $objetivo --comando 'e2e/calidad-web.ps1'
}
Write-Output "Resultado en evidencia/accesibilidad/$sello/ y evidencia/rendimiento-web/$sello-*/ (código: $codigo)."
exit $codigo
