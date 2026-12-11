#!/usr/bin/env bash
# CD de la plataforma en la EC2 de la demo publicada (009, fase 7; ADR-037).
# Lo ejecuta el actualizador de la EC2 (despliegue-aws/actualizador/actualizar.mjs, CD por extracción) con el SHA de la
# última corrida verde de main, o el responsable a mano. Ningún flujo de .github/workflows/ lo ejecuta (principio XII).
# Historia: la primera versión (2026-12-08) la iba a lanzar un runner self-hosted; esa vía se descartó en ADR-037.
#
# Uso: DESPLIEGUE_SHA=<sha> bash desplegar.sh <ruta de tecnologia/plataforma-barberias en la copia de trabajo>
#
# Guardianes (T145b): se niega sin tocar nada si
#   - el destino no tiene ya el .env del servidor (se comprueba que EXISTE, sin leerlo): así no corre en otro equipo;
#   - el nombre del proyecto de Compose no es el esperado (DESPLIEGUE_PROYECTO, plataforma-barberias por defecto): otro
#     nombre crearía volúmenes nuevos y vacíos;
#   - el origen no es la carpeta de la plataforma.
# Nunca usa `down` ni borra volúmenes. Cada despliegue aplica las migraciones al arrancar el backend (sin vuelta atrás
# automática) y deja la demo unos segundos sin servicio. No hay respaldos previos: ver ADR-037.
#
# Códigos: 0 desplegado; 1 error; 6 guardián (no se tocó nada).
set -euo pipefail
ORIGEN="${1:?falta la ruta de tecnologia/plataforma-barberias}"
DESTINO="${DESPLIEGUE_DESTINO:-$HOME/app/tecnologia/plataforma-barberias}"
PROYECTO_ESPERADO="${DESPLIEGUE_PROYECTO:-plataforma-barberias}"
SHA="${DESPLIEGUE_SHA:-}"
DC="docker compose -f docker-compose.yml -f docker-compose.aws.yml"

echo "==> 0/6 Guardianes"
if [ ! -f "$ORIGEN/docker-compose.yml" ] || [ ! -f "$ORIGEN/despliegue-aws/docker-compose.aws.yml" ]; then
  echo "ERROR: $ORIGEN no es la carpeta tecnologia/plataforma-barberias (falta docker-compose.yml o despliegue-aws/)."
  exit 6
fi
if [ ! -f "$DESTINO/.env" ]; then
  echo "ERROR: falta el .env del servidor en $DESTINO: este equipo no es la EC2 de la demo. No se toca nada."
  exit 6
fi
if [ -n "$SHA" ] && ! [[ "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERROR: DESPLIEGUE_SHA no es un SHA de 40 caracteres."
  exit 6
fi
# El nombre del proyecto se resuelve con el .env del servidor; solo se lee la línea `name:` (nunca se imprime el resto,
# que lleva los valores interpolados).
PROYECTO="$(cd "$DESTINO" && $DC config 2>/dev/null | sed -n 's/^name: *//p' | head -n 1)"
if [ "$PROYECTO" != "$PROYECTO_ESPERADO" ]; then
  echo "ERROR: el proyecto de Compose es \"$PROYECTO\" y se esperaba \"$PROYECTO_ESPERADO\" (DESPLIEGUE_PROYECTO)."
  exit 6
fi

echo "==> 1/6 Copiando el codigo (se conserva el .env del servidor)"
# /backend/dist no viene en el origen (está en .gitignore) y lo escribe como root preparar-backend (./backend montado
# en /app, `npm run build`). Sin excluirlo, --delete intenta borrarlo como ubuntu y rsync termina con código 23
# (corrida 133, 2026-12-11; T145c). Excluido, rsync no lo toca y preparar-backend lo recompila en cada despliegue.
rsync -a --delete --exclude '.env' --exclude 'node_modules' --exclude '/backend/dist' \
  --exclude 'docker-compose.aws.yml' "$ORIGEN/" "$DESTINO/"
cp "$ORIGEN/despliegue-aws/docker-compose.aws.yml" "$DESTINO/docker-compose.aws.yml"
cd "$DESTINO"

echo "==> 2/6 Validando la configuracion"
$DC --profile produccion config -q

echo "==> 3/6 Compilando la interfaz de produccion"
$DC --profile produccion run --rm preparar-frontend

echo "==> 4/6 Escribiendo version.json"
# Lo sirve Nginx en /version.json con no-cache; el actualizador lo compara con el SHA de la corrida verde.
VERSION="{\"sha\":\"${SHA:-sin-sha}\",\"fecha\":\"$(date -u +%FT%TZ)\"}"
# shellcheck disable=SC2016 # $VERSION_JSON se expande dentro del contenedor, no aquí.
$DC --profile produccion run --rm --no-deps --entrypoint sh -e VERSION_JSON="$VERSION" preparar-frontend \
  -c 'printf "%s\n" "$VERSION_JSON" > /srv/dist/version.json'

echo "==> 5/6 Levantando el stack"
$DC up -d nginx backend-1 backend-2 mailpit pasarela-simulada whatsapp-simulado

echo "==> 6/6 Verificando salud y version"
for _ in $(seq 1 40); do
  if curl -fsS http://127.0.0.1:8080/api/v1/salud/listo | grep -q listo; then
    if [ -n "$SHA" ] && ! curl -fsS http://127.0.0.1:8080/version.json | grep -q "\"sha\":\"$SHA\""; then
      echo "ERROR: /version.json no muestra el SHA desplegado"
      exit 1
    fi
    echo "DESPLIEGUE OK ${SHA:-sin-sha} ($(date -u +%FT%TZ))"
    exit 0
  fi
  sleep 5
done
echo "ERROR: la API no quedo lista en 200 s"
$DC ps
exit 1
