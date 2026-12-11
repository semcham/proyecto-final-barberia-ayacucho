#!/usr/bin/env bash
# Reinicio de la demo publicada en la EC2 (009, fase 7, T144 reescrita el 2026-12-10; research R04; ADR-037).
#
# ES DESTRUCTIVO: borra la base de datos de la demo publicada (todas las barberías, cuentas y citas, también lo creado a
# mano) y la vuelve a sembrar con contraseñas nuevas al azar. No hay respaldos (ADR-037): haz uno antes si lo necesitas.
# Solo lo ejecuta el responsable, en la EC2. Nunca lo ejecuta el agente ni el actualizador.
#
# Uso (en la EC2, desde cualquier carpeta):
#   bash ~/app/tecnologia/plataforma-barberias/despliegue-aws/reiniciar-publicacion.sh --confirmar-borrado-de-la-demo
#
# Pasos: 1) guardianes; 2) detiene las réplicas, Nginx y la base; 3) borra SOLO el volumen
# <proyecto>_datos-postgres, nombrado de forma explícita; 4) levanta todo con el correo hacia Mailpit
# (docker-compose.semilla-mailpit.yml) y espera /salud/listo; 5) carga la semilla con --modo publicacion
# --reiniciar-contrasenas, que escribe las cuentas en $CUENTAS (fuera del repositorio, permisos 600); 6) vuelve a
# levantar las réplicas con el correo por Gmail.
# Nunca usa `down -v` ni toca otro proyecto o volumen.
#
# Códigos: 0 reiniciado; 1 error; 5 guardián (no se tocó nada).
set -euo pipefail
DESTINO="${DESPLIEGUE_DESTINO:-$HOME/app/tecnologia/plataforma-barberias}"
PROYECTO_ESPERADO="${DESPLIEGUE_PROYECTO:-plataforma-barberias}"
SECRETOS="${DEMO_SECRETOS:-$HOME/barberias-secretos}"
CUENTAS="$SECRETOS/cuentas-publicadas.json"
DC="docker compose -f docker-compose.yml -f docker-compose.aws.yml"
DC_SEMILLA="$DC -f despliegue-aws/docker-compose.semilla-mailpit.yml"

if [ "${1:-}" != "--confirmar-borrado-de-la-demo" ]; then
  echo "Este script BORRA la base de datos de la demo publicada y la vuelve a sembrar con contraseñas nuevas."
  echo "No hay respaldos. Para hacerlo de verdad: $0 --confirmar-borrado-de-la-demo"
  exit 5
fi
if [ ! -f "$DESTINO/.env" ]; then
  echo "ERROR: falta el .env del servidor en $DESTINO: este equipo no es la EC2 de la demo. No se toca nada."
  exit 5
fi
cd "$DESTINO"
PROYECTO="$($DC config 2>/dev/null | sed -n 's/^name: *//p' | head -n 1)"
if [ "$PROYECTO" != "$PROYECTO_ESPERADO" ]; then
  echo "ERROR: el proyecto de Compose es \"$PROYECTO\" y se esperaba \"$PROYECTO_ESPERADO\". No se toca nada."
  exit 5
fi
case "$SECRETOS" in
  "$DESTINO"* | "$HOME/app"*)
    echo "ERROR: DEMO_SECRETOS no puede estar dentro de ~/app (desplegar.sh lo borraría con rsync --delete)."
    exit 5
    ;;
esac
VOLUMEN="${PROYECTO}_datos-postgres"
if ! docker volume inspect "$VOLUMEN" >/dev/null 2>&1; then
  echo "ERROR: no existe el volumen $VOLUMEN. No se toca nada."
  exit 5
fi
mkdir -p "$SECRETOS"
chmod 700 "$SECRETOS"

echo "==> 1/5 Deteniendo las réplicas, Nginx y la base del proyecto $PROYECTO"
$DC stop nginx backend-1 backend-2 db
$DC rm -f db

echo "==> 2/5 Borrando SOLO el volumen $VOLUMEN"
docker volume rm "$VOLUMEN"

echo "==> 3/5 Levantando con el correo hacia Mailpit (solo durante la semilla)"
$DC_SEMILLA up -d nginx backend-1 backend-2 mailpit pasarela-simulada whatsapp-simulado
for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8080/api/v1/salud/listo | grep -q listo; then break; fi
  sleep 5
done

echo "==> 4/5 Semilla en el modo publicación (contraseñas nuevas en $CUENTAS; no se imprimen)"
codigo=0
$DC_SEMILLA --profile herramientas run --rm -T --user "$(id -u):$(id -g)" -v "$SECRETOS:/secretos" semilla \
  --modo publicacion --reiniciar-contrasenas --salida-cuentas /secretos/cuentas-publicadas.json || codigo=$?

echo "==> 5/5 Volviendo a levantar las réplicas con el correo por Gmail"
$DC up -d backend-1 backend-2
if [ "$codigo" -ne 0 ]; then
  echo "ERROR: la semilla terminó con el código $codigo"
  exit 1
fi
echo "Demo reiniciada. Cuentas en $CUENTAS (compártelas por tu cuenta; no las subas al repositorio)."
