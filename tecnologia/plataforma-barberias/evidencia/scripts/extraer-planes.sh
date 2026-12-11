#!/usr/bin/env bash
# T117 de 009 (US5, FR-024): envoltorio de bash de extraer-planes.mjs. El guardián va primero (código 6 sin hacer
# nada). Requiere db levantada con docker-compose.medicion.yml y un escenario de k6 corrido antes (quickstart US5).
# Uso: COMPOSE_PROJECT_NAME=barberias-verificacion ./evidencia/scripts/extraer-planes.sh [--desde <instante>]
set -u
dir="$(cd "$(dirname "$0")" && pwd)"
"$dir/../../scripts/lib/proyecto.sh" || exit $?
cd "$dir/../.." || exit 1
if command -v node >/dev/null 2>&1; then
  exec node evidencia/scripts/extraer-planes.mjs "$@"
fi
echo "Falta Node 22: extraer-planes lee docker compose logs db desde el equipo." >&2
exit 1
