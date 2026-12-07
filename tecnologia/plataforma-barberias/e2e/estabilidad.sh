#!/usr/bin/env bash
# T061 de 009 (US2, FR-015; research R05): N corridas seguidas de los 5 recorridos E2E y su evaluación.
#
#   COMPOSE_PROJECT_NAME=barberias-verificacion ./e2e/estabilidad.sh <N>     (N=1: una sola corrida)
#
# 1. El guardián del proyecto: sin COMPOSE_PROJECT_NAME o con el del responsable, código 6 y no toca nada.
# 2. Comprueba /salud/listo y lee IA_PROVEEDOR de backend-1 con printenv (el recorrido del asistente exige "falso").
# 3. Ejecuta N veces `docker compose --profile e2e run --rm e2e` (recorridos e informe filtrado) y registra el entorno
#    de cada corrida.
# 4. Escribe evidencia/e2e/<fecha>-evaluacion.md con las pasadas, las fallas y su motivo.
# Termina con 0 solo si todas las corridas pasaron.
set -u
cd "$(dirname "$0")/.." || exit 1
export MSYS_NO_PATHCONV=1

n="${1:-}"
case "$n" in
  '' | *[!0-9]* | 0)
    echo "Uso: COMPOSE_PROJECT_NAME=<proyecto propio> ./e2e/estabilidad.sh <N>" >&2
    exit 2
    ;;
esac

./scripts/lib/proyecto.sh || exit $?

IMAGEN="mcr.microsoft.com/playwright:v1.65.1-noble"

if ! docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo; then
  echo "La API no responde /salud/listo a través de Nginx: levanta la demo con docker compose up -d." >&2
  exit 1
fi
E2E_IA_PROVEEDOR="$(docker compose exec -T backend-1 printenv IA_PROVEEDOR | tr -d '\r')"
export E2E_IA_PROVEEDOR
echo "IA_PROVEEDOR en backend-1: ${E2E_IA_PROVEEDOR:-sin valor}"

fecha="$(date +%Y-%m-%d-%H%M)"
sellos=()
fallidas=0
for i in $(seq 1 "$n"); do
  sello="${fecha}-estabilidad-${i}"
  sellos+=("$sello")
  echo "== Corrida ${i} de ${n} (${sello})"
  E2E_SELLO="$sello" docker compose --profile e2e run --rm e2e || fallidas=$((fallidas + 1))
  if [ -d "evidencia/e2e/${sello}-corrida" ]; then
    node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/e2e/${sello}-corrida" --herramienta playwright \
      --version "1.65.1" --imagen "$IMAGEN" --objetivo "frontend:5173 (servidor de desarrollo) y nginx:80" \
      --comando "e2e/estabilidad.sh ${n} (corrida ${i})" || true
  fi
done

node e2e/evaluacion.mjs "$fecha" "${sellos[@]}"
echo "Corridas fallidas: ${fallidas} de ${n}."
[ "$fallidas" -eq 0 ]
