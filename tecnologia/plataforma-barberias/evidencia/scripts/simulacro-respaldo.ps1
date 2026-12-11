# T120 de 009 (US5, PR22, FR-027; research R07, excepción acotada C2): simulacro de respaldo y restauración.
#
#   $env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'; .\evidencia\scripts\simulacro-respaldo.ps1
#
# Mismos pasos que simulacro-respaldo.sh: guardián (código 6), réplicas detenidas durante el respaldo y los conteos,
# pg_dump -Fc con el superusuario SOLO dentro del contenedor db (excepción acotada), createdb barberias_restaurada,
# pg_restore, conteos, RLS, consulta como barberias_app sin tenant, tiempos frente a RPO y RTO, dropdb SIEMPRE
# (finally) y acta en evidencia/base-de-datos/<fecha>-simulacro-pr22/. Nunca toca el volumen ni la base barberias,
# salvo para leerla. No crea roles.
$raiz = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $raiz
& "$raiz\scripts\lib\proyecto.ps1"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$restaurada = 'barberias_restaurada'
$respaldo = '/tmp/simulacro-pr22.dump'
$carpeta = "evidencia/base-de-datos/$(Get-Date -Format 'yyyy-MM-dd-HHmm')-simulacro-pr22"
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("simulacro-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null
$replicasDetenidas = $false
$conteos = "SELECT format('SELECT %L, count(*) FROM public.%I', tablename, tablename) FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename \gexec"
$rls = @"
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
  ORDER BY 1
"@

# Superusuario solo dentro del contenedor db (excepción acotada; revisar-superusuario lo vigila).
function Invoke-PsqlSu([string]$Base, [string]$Sql) {
  $Sql | docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -At -F '|' -d $Base
}

$codigo = 1
$codigoRestore = 0
try {
  if ((Invoke-PsqlSu 'postgres' "SELECT 1 FROM pg_database WHERE datname = '$restaurada'") -match '1') {
    [Console]::Error.WriteLine("Ya existe la base $restaurada (¿un simulacro anterior cortado?). Se borra antes de empezar.")
    docker compose exec -T db dropdb -U postgres $restaurada
    if ($LASTEXITCODE -ne 0) { throw "No se pudo borrar $restaurada." }
  }

  Write-Output 'Deteniendo backend-1 y backend-2 durante el respaldo y los conteos...'
  docker compose stop backend-1 backend-2 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'No se pudieron detener las réplicas.' }
  $replicasDetenidas = $true

  Write-Output 'Respaldo (pg_dump -Fc) de barberias...'
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  docker compose exec -T db pg_dump -U postgres -Fc -f $respaldo barberias
  if ($LASTEXITCODE -ne 0) { throw 'pg_dump falló.' }
  $respaldoMs = $reloj.ElapsedMilliseconds
  $tamano = (docker compose exec -T db stat -c %s $respaldo).Trim()
  Invoke-PsqlSu 'barberias' $conteos | Set-Content -Encoding utf8 "$tmp/origen.txt"
  if ($LASTEXITCODE -ne 0) { throw 'Los conteos del origen fallaron.' }

  Write-Output 'Iniciando de nuevo backend-1 y backend-2 (el respaldo ya está tomado)...'
  docker compose start backend-1 backend-2 | Out-Null
  $replicasDetenidas = $false

  Write-Output "Restauración en $restaurada (createdb + pg_restore)..."
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  docker compose exec -T db createdb -U postgres $restaurada
  if ($LASTEXITCODE -ne 0) { throw 'createdb falló.' }
  docker compose exec -T db pg_restore -U postgres -d $restaurada $respaldo 2> "$tmp/pg_restore.txt"
  $codigoRestore = $LASTEXITCODE
  $restauracionMs = $reloj.ElapsedMilliseconds
  if ($codigoRestore -ne 0) { [Console]::Error.WriteLine("pg_restore terminó con el código $codigoRestore (avisos en el acta).") }

  Invoke-PsqlSu $restaurada $conteos | Set-Content -Encoding utf8 "$tmp/restaurada.txt"
  Invoke-PsqlSu $restaurada $rls | Set-Content -Encoding utf8 "$tmp/rls.txt"
  # barberias_app (sin BYPASSRLS) y sin app.tenant_id: con RLS forzada no debe ver ninguna cita.
  $sinTenant = (docker compose exec -T db psql "postgresql://barberias_app:barberias_app_dev@localhost:5432/$restaurada" -At -c 'SELECT count(*) FROM appointment').Trim()

  New-Item -ItemType Directory -Force $carpeta | Out-Null
  $version = (docker compose exec -T db pg_dump --version).Trim()
  node evidencia/scripts/registrar-entorno.mjs --carpeta $carpeta --herramienta pg_dump --version $version `
    --imagen postgres:16 --objetivo db --comando 'evidencia/scripts/simulacro-respaldo.ps1'
  node evidencia/scripts/simulacro.mjs --carpeta $carpeta --origen "$tmp/origen.txt" --restaurada "$tmp/restaurada.txt" `
    --rls "$tmp/rls.txt" --sin-tenant $sinTenant --respaldo-ms $respaldoMs --restauracion-ms $restauracionMs `
    --tamano $tamano --comando 'evidencia/scripts/simulacro-respaldo.ps1' --aplicacion-detenida si
  $codigo = $LASTEXITCODE
  if ($codigoRestore -ne 0) { Copy-Item "$tmp/pg_restore.txt" "$carpeta/pg_restore-avisos.txt" }
}
catch {
  [Console]::Error.WriteLine("$_")
  $codigo = 1
}
finally {
  docker compose exec -T db dropdb -U postgres --if-exists $restaurada | Out-Null
  # Comillas simples: Windows PowerShell 5.1 lee este archivo (UTF-8 sin BOM) como ANSI, y la "Ó" de UTF-8 termina en
  # un byte que allí es una comilla doble tipográfica: dentro de comillas dobles cortaría la cadena.
  if ($LASTEXITCODE -ne 0) { [Console]::Error.WriteLine('ATENCIÓN: no se pudo borrar ' + $restaurada + '; bórrala a mano.') }
  docker compose exec -T db rm -f $respaldo | Out-Null
  if ($replicasDetenidas) {
    docker compose start backend-1 backend-2 | Out-Null
    if ($LASTEXITCODE -ne 0) { [Console]::Error.WriteLine('ATENCIÓN: no se pudieron iniciar backend-1 y backend-2; hazlo a mano.') }
  }
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
exit $codigo
