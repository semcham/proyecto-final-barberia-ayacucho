#!/usr/bin/env bash
# T079 de 009 (US4, FR-023; research R06; EQ-03, PR03): agrega una tercera réplica con tráfico y mide el throughput antes
# y después y las solicitudes perdidas durante el alta.
#
#   COMPOSE_PROJECT_NAME=barberias-verificacion ./carga/escalado/agregar-instancia.sh
#   (K6_TASA=40, K6_DURACION=4m, ESPERA_ALTA=60 y LIMITE_MEDICION=100000 por defecto)
#
# 1. El guardián del proyecto: sin COMPOSE_PROJECT_NAME o con el del responsable, código 6 y no toca nada.
# 2. Recrea backend-1 y backend-2 con PUBLICO_LIMITE_POR_MINUTO de medición (como carga/medir.sh); backend-3 lo hereda.
# 3. Arranca k6 con carga constante (carga/escalado/escalado.js, constant-arrival-rate) en segundo plano.
# 4. A los ESPERA_ALTA s: `docker compose --profile escalado up -d --no-deps backend-3`, espera a que responda
#    /salud/listo en su IP, escribe nginx/upstream-extra/backend-3.conf y recarga Nginx (`nginx -s reload`).
# 5. Al terminar (trap EXIT, también si algo falla): borra el .conf, recarga Nginx, detiene backend-3 y restaura el
#    límite de backend-1 y backend-2.
# 6. Guarda en evidencia/carga/<fecha>-escalado-pr03/: entorno.json, crudo.json (k6), eventos.json (instantes del alta) y
#    resumen.md, con la nota "las instancias comparten la CPU de un solo equipo".
#
# Los instantes se toman con `date` dentro del contenedor de Nginx: el mismo reloj (la máquina virtual de Docker) que usa
# k6 para las ventanas.
set -u
cd "$(dirname "$0")/../.." || exit 1
export MSYS_NO_PATHCONV=1

./scripts/lib/proyecto.sh || exit $?

IMAGEN_K6="grafana/k6:2.4.0"
LIMITE_MEDICION="${LIMITE_MEDICION:-100000}"
export K6_TASA="${K6_TASA:-40}"
export K6_DURACION="${K6_DURACION:-4m}"
ESPERA_ALTA="${ESPERA_ALTA:-60}"
CONF_EXTRA="nginx/upstream-extra/backend-3.conf"

if ! docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo; then
  echo "La API no responde /salud/listo a través de Nginx: levanta la copia con docker compose up -d." >&2
  exit 1
fi

reloj() { docker compose exec -T nginx date +%s | tr -d '\r'; }

limite_anterior="${PUBLICO_LIMITE_POR_MINUTO-__sin_valor__}"
restaurar() {
  echo "Quitando backend-3 del upstream y deteniéndola..."
  rm -f "$CONF_EXTRA"
  docker compose exec -T nginx nginx -s reload >/dev/null 2>&1 ||
    echo "ATENCIÓN: no se pudo recargar Nginx; hazlo a mano (docker compose exec nginx nginx -s reload)." >&2
  docker compose --profile escalado stop backend-3 >/dev/null 2>&1
  echo "Restaurando el límite público de las réplicas..."
  if [ "$limite_anterior" = "__sin_valor__" ]; then unset PUBLICO_LIMITE_POR_MINUTO; else
    export PUBLICO_LIMITE_POR_MINUTO="$limite_anterior"
  fi
  unset K6_CARPETA K6_ORIGEN
  docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 >/dev/null ||
    echo "ATENCIÓN: no se pudieron recrear las réplicas con el límite normal; hazlo a mano." >&2
}
trap restaurar EXIT

echo "Recreando las réplicas con PUBLICO_LIMITE_POR_MINUTO=$LIMITE_MEDICION (solo durante la medición)..."
export PUBLICO_LIMITE_POR_MINUTO="$LIMITE_MEDICION"
docker compose up -d --no-deps --force-recreate --wait backend-1 backend-2 >/dev/null || exit 1

carpeta="$(date +%Y-%m-%d-%H%M)-escalado-pr03"
mkdir -p "evidencia/carga/${carpeta}"
node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/carga/${carpeta}" --herramienta k6 \
  --version "${IMAGEN_K6#*:}" --imagen "$IMAGEN_K6" --objetivo nginx:80 \
  --comando "carga/escalado/agregar-instancia.sh (K6_TASA=${K6_TASA}, K6_DURACION=${K6_DURACION}, ESPERA_ALTA=${ESPERA_ALTA})" ||
  exit $?

origen="$(reloj)"
export K6_ORIGEN="$((origen * 1000))"
export K6_CARPETA="$carpeta"
echo "k6: ${K6_TASA} llegadas por segundo durante ${K6_DURACION}; backend-3 se agrega a los ${ESPERA_ALTA} s."
docker compose --profile carga run --rm -e K6_ORIGEN -e K6_TASA -e K6_DURACION -e K6_MAX_VUS k6 \
  run --quiet /carga/escalado/escalado.js &
pid_k6=$!

sleep "$ESPERA_ALTA"
alta=$(($(reloj) - origen))
echo "Arrancando backend-3 (segundo ${alta})..."
lista=null
recarga=null
if docker compose --profile escalado up -d --no-deps backend-3 >/dev/null; then
  ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' \
    "$(docker compose --profile escalado ps -q backend-3)")"
  for _ in $(seq 1 180); do
    if docker compose exec -T nginx wget -q -O /dev/null "http://${ip}:3000/api/v1/salud/listo" 2>/dev/null; then
      lista=$(($(reloj) - origen))
      break
    fi
    sleep 1
  done
  if [ "$lista" != "null" ]; then
    echo "backend-3 lista (segundo ${lista}); agregándola al upstream y recargando Nginx..."
    printf '# Escrito por carga/escalado/agregar-instancia.sh (PR03); se borra al terminar.\nserver %s:3000 max_fails=3 fail_timeout=10s;\n' \
      "$ip" >"$CONF_EXTRA"
    if docker compose exec -T nginx nginx -t >/dev/null 2>&1 && docker compose exec -T nginx nginx -s reload; then
      recarga=$(($(reloj) - origen))
      echo "Nginx recargado con backend-3 (segundo ${recarga})."
    else
      echo "ATENCIÓN: Nginx no aceptó la configuración con backend-3; la medición sigue sin ella." >&2
    fi
  else
    echo "ATENCIÓN: backend-3 no respondió /salud/listo en 180 s." >&2
  fi
else
  echo "ATENCIÓN: no se pudo arrancar backend-3." >&2
fi

wait "$pid_k6"
codigo=$?
fin=$(($(reloj) - origen))
printf '{\n  "origen": %s,\n  "altaInicio": %s,\n  "lista": %s,\n  "recarga": %s,\n  "fin": %s\n}\n' \
  "$origen" "$alta" "$lista" "$recarga" "$fin" >"evidencia/carga/${carpeta}/eventos.json"

node carga/escalado/escribir-resumen.mjs --carpeta "evidencia/carga/${carpeta}" --tasa "$K6_TASA" \
  --duracion "$K6_DURACION" || codigo=1
echo "Resultado en evidencia/carga/${carpeta}/ (código de k6: ${codigo})."
exit "$codigo"
