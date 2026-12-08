#!/usr/bin/env bash
# CD de la plataforma: lo ejecuta el runner de GitHub instalado en el EC2 cuando el CI termina en verde en main.
# Uso: bash desplegar.sh <ruta de tecnologia/plataforma-barberias en el checkout>
set -euo pipefail
ORIGEN="${1:?falta la ruta de tecnologia/plataforma-barberias}"
DESTINO="$HOME/app/tecnologia/plataforma-barberias"
DC="docker compose -f docker-compose.yml -f docker-compose.aws.yml"

echo "==> 1/5 Copiando el codigo (se conserva el .env del servidor)"
mkdir -p "$DESTINO"
rsync -a --delete --exclude '.env' --exclude 'node_modules' --exclude 'docker-compose.aws.yml' "$ORIGEN/" "$DESTINO/"
cp "$ORIGEN/despliegue-aws/docker-compose.aws.yml" "$DESTINO/docker-compose.aws.yml"
cd "$DESTINO"
test -f .env || { echo "ERROR: falta el .env del servidor"; exit 1; }

echo "==> 2/5 Validando la configuracion"
$DC --profile produccion config -q

echo "==> 3/5 Compilando la interfaz de produccion"
$DC --profile produccion run --rm preparar-frontend

echo "==> 4/5 Levantando el stack"
$DC up -d nginx backend-1 backend-2 mailpit pasarela-simulada whatsapp-simulado

echo "==> 5/5 Verificando salud"
for i in $(seq 1 40); do
  if curl -fsS http://127.0.0.1:8080/api/v1/salud/listo | grep -q listo; then
    echo "DESPLIEGUE OK ($(date -u +%FT%TZ))"
    exit 0
  fi
  sleep 5
done
echo "ERROR: la API no quedo lista en 200 s"
$DC ps
exit 1
