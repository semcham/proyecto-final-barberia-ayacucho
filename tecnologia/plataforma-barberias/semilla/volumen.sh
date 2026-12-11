#!/usr/bin/env bash
# T118 de 009 (US5, FR-026; research R07): envoltorio de bash de semilla/volumen.mjs. El guardián va primero (código 6
# sin hacer nada). Uso: COMPOSE_PROJECT_NAME=barberias-verificacion ./semilla/volumen.sh --citas 52000
# Códigos: 0 cargado; 1 error; 6 guardián; 7 la proyección de la muestra supera los 45 min (propone un tamaño menor).
set -u
dir="$(cd "$(dirname "$0")" && pwd)"
"$dir/../scripts/lib/proyecto.sh" || exit $?
cd "$dir/.." || exit 1
if command -v node >/dev/null 2>&1; then
  exec node semilla/volumen.mjs "$@"
fi
echo "Falta Node 22: volumen crea las barberías por la API y ejecuta psql con docker compose exec." >&2
exit 1
