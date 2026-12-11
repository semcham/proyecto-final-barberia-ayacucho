#!/usr/bin/env bash
# T146 de 009: envoltorio de bash de evidencia-despliegue.mjs (solo lecturas HTTP públicas; no usa Docker).
# Uso: ./evidencia/scripts/evidencia-despliegue.sh [--dominio ayacuchobarber.shop] [--etiqueta publicacion]
set -u
dir="$(cd "$(dirname "$0")" && pwd)"
if command -v node >/dev/null 2>&1; then
  exec node "$dir/evidencia-despliegue.mjs" "$@"
fi
echo "Falta Node 22: evidencia-despliegue lo necesita para las solicitudes y el certificado." >&2
exit 1
