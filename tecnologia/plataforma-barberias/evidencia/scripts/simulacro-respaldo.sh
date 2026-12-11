#!/usr/bin/env bash
# T120 de 009 (US5, PR22, FR-027; research R07, excepción acotada C2): simulacro de respaldo y restauración.
#
#   COMPOSE_PROJECT_NAME=barberias-verificacion ./evidencia/scripts/simulacro-respaldo.sh
#
# 1. Guardián del proyecto (código 6 sin hacer nada).
# 2. Detiene backend-1 y backend-2 mientras se respalda y se cuenta (así los conteos del origen son los del instante
#    del respaldo; la salida de eventos y las tareas escriben todo el tiempo). Las vuelve a iniciar SIEMPRE.
# 3. pg_dump -Fc de `barberias` con el superusuario, SOLO dentro del contenedor db (excepción acotada).
# 4. createdb barberias_restaurada y pg_restore.
# 5. Conteos por tabla en las dos bases; relrowsecurity y relforcerowsecurity en las tablas con tenant_id.
# 6. Una consulta como barberias_app sin tenant en la restaurada (debe dar 0 filas).
# 7. Tiempos del respaldo y de la restauración frente a RPO ≤ 24 h y RTO ≤ 4 h.
# 8. dropdb barberias_restaurada SIEMPRE (trap EXIT), también si un paso falla.
# 9. Acta en evidencia/base-de-datos/<fecha>-simulacro-pr22/ (acta.md, crudo.json, entorno.json).
#
# Nunca toca el volumen ni la base `barberias`, salvo para leerla. No crea roles. Código: 0 si el acta dice "cumple";
# 2 si dice "no cumple" (se escribe igual); 1 si un paso falla; 6 guardián.
set -u
cd "$(dirname "$0")/../.." || exit 1
export MSYS_NO_PATHCONV=1
./scripts/lib/proyecto.sh || exit $?

RESTAURADA=barberias_restaurada
RESPALDO=/tmp/simulacro-pr22.dump
carpeta="evidencia/base-de-datos/$(date +%Y-%m-%d-%H%M)-simulacro-pr22"
tmp="$(mktemp -d)"
# En Git Bash (Windows), mktemp da /tmp/…, que Node de Windows lee como C:\tmp\…: se le pasa la ruta de Windows.
tmp_node="$tmp"
if command -v cygpath >/dev/null 2>&1; then tmp_node="$(cygpath -m "$tmp")"; fi
replicas_detenidas=no

# Superusuario solo dentro del contenedor db (excepción acotada; revisar-superusuario lo vigila).
psql_su() { docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -At -F '|' "$@"; }
ms() { date +%s%3N; }

limpiar() {
  docker compose exec -T db dropdb -U postgres --if-exists "$RESTAURADA" >/dev/null 2>&1 ||
    echo "ATENCIÓN: no se pudo borrar $RESTAURADA; bórrala a mano." >&2
  docker compose exec -T db rm -f "$RESPALDO" >/dev/null 2>&1
  if [ "$replicas_detenidas" = si ]; then
    docker compose start backend-1 backend-2 >/dev/null ||
      echo "ATENCIÓN: no se pudieron iniciar backend-1 y backend-2; hazlo a mano." >&2
  fi
  rm -rf "$tmp"
  if docker compose exec -T db psql -U postgres -At -c "SELECT 1 FROM pg_database WHERE datname = '$RESTAURADA'" | grep -q 1; then
    echo "ATENCIÓN: $RESTAURADA sigue existiendo." >&2
  fi
}
trap limpiar EXIT

if psql_su -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$RESTAURADA'" | grep -q 1; then
  echo "Ya existe la base $RESTAURADA (¿un simulacro anterior cortado?). Se borra antes de empezar." >&2
  docker compose exec -T db dropdb -U postgres "$RESTAURADA" || exit 1
fi

# Conteo exacto de cada tabla del esquema public, como "tabla|n".
CONTEOS="SELECT format('SELECT %L, count(*) FROM public.%I', tablename, tablename) FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename \\gexec"

echo "Deteniendo backend-1 y backend-2 durante el respaldo y los conteos..."
docker compose stop backend-1 backend-2 >/dev/null || exit 1
replicas_detenidas=si

echo "Respaldo (pg_dump -Fc) de barberias..."
t0=$(ms)
docker compose exec -T db pg_dump -U postgres -Fc -f "$RESPALDO" barberias || exit 1
t1=$(ms)
tamano="$(docker compose exec -T db stat -c %s "$RESPALDO" | tr -d '\r')"
printf '%s\n' "$CONTEOS" | psql_su -d barberias >"$tmp/origen.txt" || exit 1

echo "Iniciando de nuevo backend-1 y backend-2 (el respaldo ya está tomado)..."
docker compose start backend-1 backend-2 >/dev/null || exit 1
replicas_detenidas=no

echo "Restauración en $RESTAURADA (createdb + pg_restore)..."
t2=$(ms)
docker compose exec -T db createdb -U postgres "$RESTAURADA" || exit 1
docker compose exec -T db pg_restore -U postgres -d "$RESTAURADA" "$RESPALDO" 2>"$tmp/pg_restore.txt"
codigo_restore=$?
t3=$(ms)
if [ "$codigo_restore" -ne 0 ]; then
  echo "pg_restore terminó con el código $codigo_restore (avisos en el acta):" >&2
  cat "$tmp/pg_restore.txt" >&2
fi

printf '%s\n' "$CONTEOS" | psql_su -d "$RESTAURADA" >"$tmp/restaurada.txt" || exit 1
psql_su -d "$RESTAURADA" -c "SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
  ORDER BY 1" >"$tmp/rls.txt" || exit 1

# barberias_app (sin BYPASSRLS) y sin app.tenant_id: con RLS forzada no debe ver ninguna cita.
sin_tenant="$(docker compose exec -T db psql "postgresql://barberias_app:barberias_app_dev@localhost:5432/$RESTAURADA" \
  -At -c 'SELECT count(*) FROM appointment' | tr -d '\r')" || exit 1

mkdir -p "$carpeta"
node evidencia/scripts/registrar-entorno.mjs --carpeta "$carpeta" --herramienta pg_dump \
  --version "$(docker compose exec -T db pg_dump --version | tr -d '\r')" --imagen postgres:16 --objetivo db \
  --comando "evidencia/scripts/simulacro-respaldo.sh" || exit $?
node evidencia/scripts/simulacro.mjs --carpeta "$carpeta" --origen "$tmp_node/origen.txt" \
  --restaurada "$tmp_node/restaurada.txt" --rls "$tmp_node/rls.txt" --sin-tenant "$sin_tenant" --respaldo-ms "$((t1 - t0))" --restauracion-ms "$((t3 - t2))" \
  --tamano "$tamano" --comando "evidencia/scripts/simulacro-respaldo.sh" --aplicacion-detenida si
codigo=$?
if [ "$codigo_restore" -ne 0 ]; then cp "$tmp/pg_restore.txt" "$carpeta/pg_restore-avisos.txt"; fi
exit "$codigo"
