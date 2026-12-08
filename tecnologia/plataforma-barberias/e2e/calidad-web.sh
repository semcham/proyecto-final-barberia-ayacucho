#!/usr/bin/env bash
# T058 a T060 de 009 (US2, FR-016; research R05): accesibilidad (axe) y rendimiento (Lighthouse) de las 4 pantallas.
#
#   COMPOSE_PROJECT_NAME=barberias-verificacion ./e2e/calidad-web.sh
#
# 1. El guardián del proyecto (código 6) y /salud/listo.
# 2. Si Nginx sirve la interfaz de producción en el 8080 (fase 4), mide esa. Si no, levanta `vite preview` (vite build y
#    preview en el puerto 4173) en el contenedor frontend si no responde. Nunca se mide el servidor de desarrollo.
# 3. Crea un administrador de la plataforma para esta corrida con `npm run plataforma:crear-admin --
#    --contrasena-desde-entorno` (contraseña al azar por la variable de entorno, nunca como argumento) y toma de su
#    salida la URI otpauth://. La salida, la contraseña y la URI SOLO viven en variables de este proceso: se pasan por
#    la entrada estándar al contenedor e2e y nunca se imprimen ni se guardan.
# 4. `npm run calidad-web` en el contenedor e2e: 8 informes de axe, 8 de Lighthouse y resumen.md.
# 5. Registra el entorno de las dos carpetas.
set -u
cd "$(dirname "$0")/.." || exit 1
export MSYS_NO_PATHCONV=1

./scripts/lib/proyecto.sh || exit $?

IMAGEN="mcr.microsoft.com/playwright:v1.65.1-noble"

if ! docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1/api/v1/salud/listo; then
  echo "La API no responde /salud/listo a través de Nginx: levanta la demo con docker compose up -d." >&2
  exit 1
fi

preview_responde() {
  docker compose exec -T frontend node -e \
    "fetch('http://127.0.0.1:4173/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1
}
# 009 (US4): si Nginx ya sirve la interfaz de producción en el 8080 (preparar-frontend), se mide esa y no hace falta
# vite preview (ni el contenedor frontend).
if docker compose exec -T nginx wget -q -O /dev/null http://127.0.0.1:8080/ 2>/dev/null; then
  echo "Nginx sirve la interfaz de producción en el 8080: se mide esa (no vite preview)."
elif ! preview_responde; then
  echo "Construyendo la interfaz y levantando vite preview en el contenedor frontend (puerto 4173)..."
  # Solo `vite build`: `npm run build` también corre `tsc --noEmit`, que no cabe en los 512 MiB del contenedor
  # (la comprobación de tipos ya la hacen la CI y el frontend). El heap se acota por debajo de ese límite.
  docker compose exec -d frontend sh -c \
    "NODE_OPTIONS=--max-old-space-size=384 npx vite build > /tmp/vite-preview.log 2>&1 && npx vite preview --host --port 4173 --strictPort >> /tmp/vite-preview.log 2>&1"
  for _ in $(seq 1 120); do
    preview_responde && break
    sleep 5
  done
  preview_responde || {
    echo "vite preview no respondió en 10 minutos (ver /tmp/vite-preview.log en el contenedor frontend)." >&2
    exit 1
  }
fi

sello="$(date +%Y-%m-%d-%H%M)"
correo="admin.e2e-$(date +%s)@ejemplo.test"
clave="Adm-$(node -e "process.stdout.write(require('crypto').randomBytes(18).toString('base64url'))")"
salida="$(PLATAFORMA_ADMIN_CONTRASENA="$clave" docker compose run --rm --no-deps -T -e PLATAFORMA_ADMIN_CONTRASENA \
  preparar-backend npm run --silent plataforma:crear-admin -- --correo "$correo" --nombre "Administrador E2E" \
  --contrasena-desde-entorno 2>/dev/null)"
uri="$(printf '%s\n' "$salida" | grep -o 'otpauth://[^[:space:]]*' | head -n 1)"
unset salida
if [ -z "$uri" ]; then
  echo "No se pudo crear el administrador de la plataforma para la corrida." >&2
  exit 1
fi
echo "Administrador de la plataforma creado para la corrida (sus credenciales no se muestran)."

printf '%s\n%s\n%s\n' "$correo" "$clave" "$uri" |
  E2E_SELLO="$sello" docker compose --profile e2e run --rm -T e2e npm run --silent calidad-web
codigo=$?
unset clave uri

# Las dos herramientas miden el mismo objetivo: el que dice el nombre de la carpeta de Lighthouse (vite-preview o
# nginx-8080).
objetivo="sin informes de Lighthouse"
for carpeta in evidencia/rendimiento-web/"${sello}"-*; do
  [ -d "$carpeta" ] || continue
  objetivo="${carpeta##*"${sello}"-}"
  node evidencia/scripts/registrar-entorno.mjs --carpeta "$carpeta" --herramienta lighthouse --version "13.6.0" \
    --imagen "$IMAGEN" --objetivo "$objetivo" --comando "e2e/calidad-web.sh" || true
done
if [ -d "evidencia/accesibilidad/${sello}" ]; then
  node evidencia/scripts/registrar-entorno.mjs --carpeta "evidencia/accesibilidad/${sello}" --herramienta axe \
    --version "@axe-core/playwright 4.14.0" --imagen "$IMAGEN" --objetivo "$objetivo" --comando "e2e/calidad-web.sh" ||
    true
fi
echo "Resultado en evidencia/accesibilidad/${sello}/ y evidencia/rendimiento-web/${sello}-*/ (código: ${codigo})."
exit "$codigo"
