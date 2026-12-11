#!/usr/bin/env bash
# T040 de 009 (US1; research R02, contracts/comandos.md): una medición de carga con k6, de principio a fin.
#
#   COMPOSE_PROJECT_NAME=barberias-verificacion ./carga/medir.sh <catalogo|horarios|reserva|volumen>
#   (K6_HUMO=1 para la prueba de humo: 1 usuario virtual durante 10 s)
#
# 1. El guardián del proyecto: sin COMPOSE_PROJECT_NAME o con el del responsable, código 6 y no toca nada.
# 2. Comprueba que la API responde /salud/listo a través de Nginx.
# 3. Recrea backend-1 y backend-2 (--no-deps) con PUBLICO_LIMITE_POR_MINUTO de medición (LIMITE_MEDICION, por defecto
#    100000), por la variable del shell que Compose interpola.
# 4. Registra el entorno (entorno.json) y corre k6 con el escenario; k6 escribe crudo.json y resumen.md.
# 5. Restaura SIEMPRE el límite (trap EXIT), también si algo falla.
# 6. Termina con el código de k6 (99 si no se cumplen los umbrales; el resultado queda guardado igual).
set -u
cd "$(dirname "$0")/.." || exit 1
# En Git Bash (Windows), que no convierta /carga/... en una ruta de Windows al pasarla a docker. Sin efecto en Linux.
export MSYS_NO_PATHCONV=1

escenario="${1:-}"
case "$escenario" in
  catalogo | horarios | reserva | volumen) ;;
  *)
    echo "Uso: COMPOSE_PROJECT_NAME=<proyecto propio> ./carga/medir.sh <catalogo|horarios|reserva|volumen>" >&2
    exit 2
    ;;
esac

./scripts/lib/proyecto.sh || exit $?

# 009, fase 6 (US5): `volumen` mide una barbería volumen-* con la cuenta de prueba de esta copia, que escribe
# semilla/volumen.mjs (K6_SLUG, K6_CORREO y K6_CONTRASENA; no se imprimen). K6_ETIQUETA nombra la carpeta (52k…).
extra_k6=()
if [ "$escenario" = volumen ]; then
  eval "$(node semilla/volumen.mjs --exportar-k6)" || exit 1
  extra_k6=(-e K6_CORREO -e K6_CONTRASENA -e K6_RESERVAR)
fi

IMAGEN_K6="grafana/k6:2.4.0"
LIMITE_MEDICION="${LIMITE_MEDICION:-100000}"

if ! docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo; then
  echo "La API no responde /salud/listo a través de Nginx: levanta la copia con docker compose up -d." >&2
  exit 1
fi

limite_anterior="${PUBLICO_LIMITE_POR_MINUTO-__sin_valor__}"
restaurar() {
  echo "Restaurando el límite público de las réplicas..."
  if [ "$limite_anterior" = "__sin_valor__" ]; then unset PUBLICO_LIMITE_POR_MINUTO; else
    export PUBLICO_LIMITE_POR_MINUTO="$limite_anterior"
  fi
  unset K6_CARPETA
  docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 >/dev/null ||
    echo "ATENCIÓN: no se pudieron recrear las réplicas con el límite normal; hazlo a mano." >&2
}
trap restaurar EXIT

echo "Recreando las réplicas con PUBLICO_LIMITE_POR_MINUTO=$LIMITE_MEDICION (solo durante la medición)..."
export PUBLICO_LIMITE_POR_MINUTO="$LIMITE_MEDICION"
docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 >/dev/null || exit 1

carpeta="$(date +%Y-%m-%d-%H%M)-${escenario}"
if [ -n "${K6_ETIQUETA:-}" ]; then carpeta="${carpeta}-${K6_ETIQUETA}"; fi
if [ "${K6_HUMO:-}" = "1" ]; then carpeta="${carpeta}-humo"; fi
mkdir -p "evidencia/carga/${carpeta}"

node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/carga/${carpeta}" --herramienta k6 \
  --version "${IMAGEN_K6#*:}" --imagen "$IMAGEN_K6" --objetivo nginx:80 \
  --comando "carga/medir.sh ${escenario}${K6_HUMO:+ (K6_HUMO=$K6_HUMO)}" || exit $?

export K6_CARPETA="$carpeta"
docker compose --profile carga run --rm "${extra_k6[@]}" k6 run --quiet "/carga/escenarios/${escenario}.js"
codigo=$?
echo "Resultado en evidencia/carga/${carpeta}/ (código de k6: ${codigo})."
exit "$codigo"
