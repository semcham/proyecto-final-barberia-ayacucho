#!/usr/bin/env bash
# T031 de 009: envoltorio de bash de registrar-entorno.mjs. El guardián va primero (código 6 sin hacer nada).
# Uso: ./evidencia/scripts/registrar-entorno.sh --carpeta evidencia/carga/<fecha>-<escenario> --herramienta k6 ...
set -u
dir="$(cd "$(dirname "$0")" && pwd)"
"$dir/../../scripts/lib/proyecto.sh" || exit $?
if command -v node >/dev/null 2>&1; then
  exec node "$dir/registrar-entorno.mjs" "$@"
fi
echo "Falta Node 22: registrar-entorno necesita leer docker info y docker compose exec desde el equipo." >&2
exit 1
