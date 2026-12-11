# Plataforma de barberías: aplicación

[![CI plataforma-barberias](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/workflows/plataforma-barberias.yml/badge.svg?branch=main)](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/workflows/plataforma-barberias.yml)

Código de la plataforma, construido con desarrollo guiado por especificaciones (Spec Kit). Hoy contiene las
funcionalidades:

- [001 · Registro de barbería, acceso con roles y aislamiento](../../specs/001-registro-acceso-barberia/spec.md);
- [002 · Catálogo, citas y cuenta de cliente](../../specs/002-catalogo-citas-cliente/spec.md);
- [003 · Suscripciones y pagos](../../specs/003-suscripciones-pagos/spec.md) (con una pasarela simulada:
  ningún cobro real);
- [004 · Notificaciones y reprogramación](../../specs/004-notificaciones-reprogramacion/spec.md) (correo
  contra Mailpit y WhatsApp simulado: ningún proveedor real);
- [006 · Escalabilidad: balanceador Nginx, dos réplicas y Redis](../../specs/006-escalado-cache-balanceo/spec.md);
- [008 · Adelanto de reserva con QR](../../specs/008-adelanto-reserva-qr/spec.md) (QR de Yape o Plin de la barbería con verificación
  manual del propietario: la plataforma no recibe el dinero);
- [005 · Asistente de IA y reportes](../../specs/005-asistente-ia-reportes/spec.md) (el asistente usa el proveedor de IA
  **falso** en las pruebas y en Docker Compose; OpenRouter solo en desarrollo, fuera de Compose);
- [007 · Indicadores y datos personales](../../specs/007-indicadores-datos-personales/spec.md), **construida en
  parte**: las solicitudes sobre datos personales (fase 1), los indicadores de la plataforma (barberías por estado,
  citas por mes y usuarios; fases 2b y 2c) y `login_attempt` sin IP legible (fase 3). **RF32 queda parcial:** el
  propietario no puede registrar solicitudes sobre su propia cuenta, y la oposición, la anonimización y los avisos al
  solicitante no se construyeron (ver su sección, abajo).
- [009 · Evidencia de calidad y despliegue](../../specs/009-evidencia-calidad/spec.md), **cerrada con limitaciones
  el 2026-12-11** ([limitaciones conocidas](../../specs/009-evidencia-calidad/contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11)): fases 0 y 1
  construidas (arranque reproducible y semilla, US3) y fase 2 (carga con k6, US1), medida en local el 2026-12-07 sin
  cumplir EQ-01 ni EQ-02 ([pruebas §2.9](../../docs/05-gestion/04-pruebas.md)), y fase 3 (E2E con Playwright, axe y
  Lighthouse, US2), ejecutada en local el 2026-12-07: 5 de 5 recorridos en 5 corridas seguidas, y fase 4 (interfaz de
  producción en Nginx en el 8080 y PR03, US4), medida en local el 2026-12-07: PR03 no cumple el throughput (1,35×
  frente a 1,6×) y tiene 0 solicitudes perdidas. Fase 5 (cobertura y pruebas frágiles) y fase 6 (base de datos con
  volumen, planes, pool y simulacro de respaldo), medidas en local. Fase 7 (publicación en una EC2 con Caddy en
  `https://ayacuchobarber.shop`, IP real del visitante y actualización por extracción), **publicada en la EC2 el
  2026-12-11** (commit `fa14d88`; 9 de 10 comprobaciones cumplen, la CDN no:
  [evidencia](evidencia/despliegue/2026-12-11-1200-ec2/resumen.md)). Su primer despliegue automático falló (`rsync`
  código 23, `backend/dist` de root). Con la corrección T145c, la corrida 135 (`ea7d7b0`) se publicó sin intervención
  en 291 s, y SC-010 cumple en tiempo: 267 s y 291 s, menos de 15 min
  ([evidencia del despliegue automático](evidencia/despliegue/2026-12-11-cd/resumen.md)). Desde T145d, el actualizador
  avisa cada resultado por Telegram si tiene `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` (opcionales). Fase 8 (subdominio
  `<slug>.ayacuchobarber.shop`), **preparada y probada en local el 2026-12-11, NO publicada**: falta el DNS comodín y
  el certificado DNS-01 (`despliegue-aws/Caddyfile.comodin.example` queda inactivo). En producción, `/b/slug` sigue
  siendo la única dirección de una barbería; el backend no lee el host
  ([desviaciones](../../specs/009-evidencia-calidad/spec.md#desviaciones)). **Fase 10** (US9, rendimiento móvil y
  rediseño visual oscuro con logo nuevo), agregada el 2026-12-11: **especificada y aclarada, sin construir**. Paleta
  aprobada; el oscuro será el tema por defecto, y se conservan el claro y "sistema". Sus metas son metas, no
  resultados.
- [010 · Acceso verificado](../../specs/010-acceso-verificado/spec.md) (verificación del correo del cliente,
  recuperación de la contraseña y textos legales; agregó RF36 a RF38);
- [011 · Carga masiva del catálogo](../../specs/011-carga-masiva-catalogo/spec.md) (hasta 50 servicios o barberos
  de una vez).

**Estado al 2026-12-11.** De los 38 requisitos funcionales (RF01–RF38), 37 están implementados y RF32 queda parcial.
Última corrida completa (T165 de 009): 4138 pruebas en verde, 1242 unitarias y 2408 de integración del backend (3
omitidas sin credenciales ni llave), 64 de arquitectura y 424 del frontend
([pruebas](../../docs/05-gestion/04-pruebas.md)).

**Demo publicada y sus limitaciones conocidas** (una EC2 en us-east-2, `https://ayacuchobarber.shop`):

- Caddy está **instalado en la EC2**, fuera de Compose: da el HTTPS automático y reenvía a Nginx en `127.0.0.1:8080`.
  Detrás van 2 réplicas del backend, PostgreSQL 16 con RLS y Redis
  ([`despliegue-aws/docker-compose.aws.yml`](despliegue-aws/docker-compose.aws.yml)). Cloudflare sirve **solo el
  DNS**, sin CDN.
- La CI corre en GitHub Actions ([`plataforma-barberias.yml`](../../.github/workflows/plataforma-barberias.yml)). El
  despliegue es **por extracción**: el actualizador (temporizador de systemd en la EC2) publica la última corrida verde
  de `main`. El flujo `despliegue-aws.yml` **no se versiona** en el repositorio.
- **Limitaciones conocidas:**
  - pagos y WhatsApp siguen **simulados** (`PAGOS_PROVEEDOR` y `WHATSAPP_PROVEEDOR`);
  - el asistente de IA usa el **proveedor simulado**, no un proveedor real: en producción `IA_PROVEEDOR=falso`
    (comprobación manual del 2026-12-11, sin archivo de evidencia). Además, OpenRouter no podría usarse allí: las
    réplicas corren con `NODE_ENV=production` y el backend no arranca con `IA_PROVEEDOR=openrouter` (ADR-027);
  - el correo está configurado por SMTP (`SMTP_AWS_USUARIO` y `SMTP_AWS_CLAVE`, en el `.env` del servidor), pero su
    entrega **no está validada**;
  - los subdominios están preparados, **no publicados**.

Las guías completas (requisitos, escenarios manuales, criterios de cierre y registro de ejecuciones) están en
[quickstart de 001](../../specs/001-registro-acceso-barberia/quickstart.md),
[quickstart de 002](../../specs/002-catalogo-citas-cliente/quickstart.md),
[quickstart de 003](../../specs/003-suscripciones-pagos/quickstart.md),
[quickstart de 004](../../specs/004-notificaciones-reprogramacion/quickstart.md),
[quickstart de 006](../../specs/006-escalado-cache-balanceo/quickstart.md),
[quickstart de 008](../../specs/008-adelanto-reserva-qr/quickstart.md),
[quickstart de 005](../../specs/005-asistente-ia-reportes/quickstart.md),
[quickstart de 007](../../specs/007-indicadores-datos-personales/quickstart.md),
[quickstart de 009](../../specs/009-evidencia-calidad/quickstart.md) (diseño previo a ADR-037; para la EC2, ver
[despliegue §2.3](../../docs/02-arquitectura-software/despliegue-y-escalabilidad.md)),
[quickstart de 010](../../specs/010-acceso-verificado/quickstart.md) y
[quickstart de 011](../../specs/011-carga-masiva-catalogo/quickstart.md). Este archivo es el resumen.

## Contenido

| Carpeta o archivo             | Qué es                                                                                                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/`                    | API REST en NestJS 11: módulos M01 a M06, 4 capas, PostgreSQL 16 con RLS (Kysely)                                                                                                                                                                               |
| `backend/simulador-pagos/`    | Simulador de la pasarela de pagos (servicio `pasarela-simulada`, ADR-022); fuera del monolito                                                                                                                                                                   |
| `backend/simulador-whatsapp/` | Simulador de WhatsApp (servicio `whatsapp-simulado`, ADR-026); fuera del monolito                                                                                                                                                                               |
| `frontend/`                   | Aplicación web en React 19 + Vite 6 con sistema de diseño propio y Radix UI (ADR-014, ADR-016)                                                                                                                                                                  |
| `db/init/`                    | Roles de PostgreSQL que crea el contenedor de la base al iniciar por primera vez                                                                                                                                                                                |
| `docker-compose.yml`          | Entorno de desarrollo escalado: `db`, `redis`, `preparar-backend`, `backend-1`, `backend-2`, `nginx`, `pasarela-simulada`, `mailpit`, `whatsapp-simulado` y `frontend`; con perfil: `semilla`, `k6`, `e2e`, `preparar-frontend` (`produccion`) y `backend-3` (`escalado`) |
| `nginx/`                      | Configuración del balanceador local (`nginx.conf` y la plantilla del upstream, ADR-030), la interfaz de producción en el 8080 (`templates/web.conf.template`, 009 fase 4) y `upstream-extra/` (réplicas extra de PR03)                                       |
| `despliegue-aws/`             | 009, fase 7: demo publicada en una EC2 (ADR-037). `docker-compose.aws.yml` (URL `https://`, Nginx solo en `127.0.0.1:8080`, `db` y `redis` sin puertos), `Caddyfile`, `nginx/web.ec2.conf.template` (IP real desde `X-Forwarded-For` solo si viene de Caddy), `desplegar.sh`, `reiniciar-publicacion.sh` (**borra la base de la demo**, pide `--confirmar-borrado-de-la-demo`), `actualizador/` (temporizador de systemd que publica la última corrida verde de `main` y, si se configura, avisa por Telegram; variables en `actualizador.env.example`), `aws.env.example` (solo nombres: `SMTP_AWS_USUARIO`, `SMTP_AWS_CLAVE`, `DOMINIO_PUBLICO`, `DOMINIO_PUBLICO_REGEX`, `IP_PROXY_CONFIABLE`), `docker-compose.semilla-mailpit.yml` (correo a Mailpit solo mientras se carga la semilla), `cuentas-publicadas.example.json` y `test/`. Caddy se instala en la EC2, fuera de Compose. Ver [despliegue §2.3](../../docs/02-arquitectura-software/despliegue-y-escalabilidad.md). Las contraseñas de las cuentas publicadas **no están en el repositorio**: las genera la semilla en un archivo fuera de `~/app` |
| `.env.example`                | Variables de entorno de desarrollo (`scripts/preparar-entorno` crea el `.env` a partir de él)                                                                                                                                                                   |
| `scripts/`                    | 009: `preparar-entorno` (genera el `.env` de desarrollo, en bash y PowerShell), el guardián de `COMPOSE_PROJECT_NAME` (`lib/proyecto`) y `validar-compose.mjs` (claves duplicadas en `docker-compose.yml`, lo usa la CI)                                         |
| `docker-compose.medicion.yml` | 009, fase 6 (T116): solo para capturar los planes de las consultas críticas con `auto_explain`; nunca para medir tiempos                                                                                                                                       |
| `herramientas.eslint.config.mjs` | Configuración de ESLint 9.39.5 para `scripts`, `semilla`, `evidencia/scripts`, `carga`, `e2e` y `despliegue-aws` (trabajo `herramientas` de la CI)                                                                                                          |
| `semilla/`                    | 009: semilla de demostración por la API pública (dos barberías inventadas), idempotente; ver su [README](semilla/README.md)                                                                                                                                     |
| `carga/`                      | 009, fase 2: escenarios de k6 (`escenarios/`), su preparación, métricas y resumen (`lib/`) y `medir.sh` / `medir.ps1` (ADR-034); fase 4: `escalado/` (PR03, `agregar-instancia.sh` / `.ps1`); `produccion/` (solo lectura del catálogo público contra la EC2) con sus resultados en [RESULTADOS-PRODUCCION.md](carga/RESULTADOS-PRODUCCION.md) |
| `e2e/`                        | 009, fase 3: paquete propio de Playwright, axe y Lighthouse: 5 recorridos (`recorridos/`), calidad web (`calidad-web/`), informe filtrado, `estabilidad` y `calidad-web` en bash y PowerShell                                                                   |
| `evidencia/`                  | Capturas de interfaz (`interfaz-cliente/`, `interfaz-carga-masiva/`), los scripts de 009 en `scripts/` (`revisar-secretos`, `revisar-superusuario`, `registrar-entorno`, `guardar-cobertura`, `extraer-planes`, `simulacro-respaldo` y `evidencia-despliegue`), los resultados de carga con k6 (`carga/`, fase 2) y, de la fase 3, los informes filtrados de E2E (`e2e/`), axe (`accesibilidad/`) y Lighthouse (`rendimiento-web/`) y, de la fase 4, las cabeceras del 8080 (`despliegue/`), PR03 (`carga/*-escalado-pr03/`) y Lighthouse contra el 8080 y, de la fase 5, la cobertura (`cobertura/`, con el script `guardar-cobertura`) y las repeticiones de las metas de tiempo (`pruebas-fragiles/`), de la fase 6, la base de datos (`base-de-datos/`) y, de la fase 7, el script `evidencia-despliegue` y la verificación local con Caddy (`despliegue/`); `no-versionado/` lo ignora git. De la fase 8, la verificación local del subdominio (`despliegue/*-subdominio-local/`; no publicado). De la publicación del 2026-12-11, la comprobación de la EC2 (`despliegue/2026-12-11-1200-ec2/`) y las corridas 133 a 135 del despliegue automático (`despliegue/2026-12-11-cd/`) |

## Ejecutar con Docker Compose

Requisitos: Docker Desktop con Compose v2, **3 GB de memoria asignados a Docker** y los puertos 5433, 6380,
3000, 3100, 3200, 1025, 8025, 5173 y **8080** libres.

> **Puerto 8080 (009, fase 4):** Nginx publica siempre la interfaz de producción en el 8080, también en la demo de
> desarrollo. Si otro programa del equipo ya usa el 8080, `nginx` no arranca (y con él, la API en el 3000): agrega
> `WEB_PUERTO=8081` (u otro libre) a tu `.env`. Sin la variable, el valor es 8080.

**Arranque reproducible (009, US3).** El script crea el `.env` de desarrollo a partir de `.env.example`, con claves
JWT (ES256) y sales nuevas, sin openssl y sin pegar nada a mano. **Nunca escribe en un `.env` que ya exista:** de
uno existente lee solo los **nombres** de las variables, sin guardar ni mostrar sus valores, e informa cuáles le
faltan (código 2). Usa el Node del equipo (22 o mayor) o, si no hay, la imagen `node:22` de Docker.

```bash
# bash (Linux, macOS o WSL)
cd tecnologia/plataforma-barberias
bash scripts/preparar-entorno.sh            # crea .env con claves y sales nuevas, solo de desarrollo
docker compose up -d                        # preparar-backend compila y migra una vez; luego arrancan las réplicas
docker compose --profile herramientas run --rm semilla   # dos barberías de ejemplo (idempotente)
```

```powershell
# PowerShell (Windows PowerShell 5.1 o PowerShell 7)
cd tecnologia/plataforma-barberias
.\scripts\preparar-entorno.ps1
docker compose up -d
docker compose --profile herramientas run --rm semilla
```

- Después, abre <http://localhost:5173/b/barberia-demo-centro> y `/b/barberia-demo-huamanga`. Las cuentas de la
  demo **local**, con sus contraseñas de desarrollo, están en [semilla/README.md](semilla/README.md).
- La semilla se carga **solo con ese comando**, nunca al levantar la demo. Una segunda carga dice "0 creadas".
- **Una demo a la vez:** la demo de desarrollo y una copia de verificación (la demo publicada de 009 vive en la EC2,
  no en este equipo) comparten los puertos del equipo y unos 1,9 GB de memoria cada una. Se levantan de una en una.
- **Scripts de medición de 009** (hoy, `carga/medir`, `carga/escalado/agregar-instancia`, `e2e/estabilidad`,
  `e2e/calidad-web` y `evidencia/scripts/registrar-entorno`): exigen
  `COMPOSE_PROJECT_NAME` con un proyecto propio y se niegan (código 6) con el proyecto por defecto,
  `plataforma-barberias`, para no tocar nunca el volumen de desarrollo.
- `--subred a.b.c` (`-Subred` en PowerShell) fija otra subred y otras IP fijas al **crear** un `.env` nuevo, para una
  copia que conviva con la red de esta demo. Con un `.env` existente no cambia nada.

**Pruebas de carga con k6 (009, fase 2; ADR-034).** k6 corre con su imagen oficial (`grafana/k6:2.4.0`, servicio `k6`
con el perfil `carga`) contra la API a través de Nginx; no se instala nada en el equipo. Se mide en una **copia de
verificación** con su propio proyecto (por ejemplo, `barberias-verificacion` y `--subred 172.29.0`), con la demo de
desarrollo detenida y sin ninguna suite en marcha:

```bash
export COMPOSE_PROJECT_NAME=barberias-verificacion
./carga/medir.sh catalogo     # o horarios, o reserva; K6_HUMO=1 para una prueba de humo de 10 s
```

```powershell
$env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'
.\carga\medir.ps1 catalogo
```

- `medir` comprueba `/salud/listo`, recrea las réplicas con `PUBLICO_LIMITE_POR_MINUTO=100000` (otro valor con
  `LIMITE_MEDICION`) **solo durante la medición**, registra el entorno, corre k6 y **siempre** restaura el límite.
  Termina con el código de k6: 0 si cumple, 99 si no cumple los umbrales (el resultado se guarda igual).
- Cada medición deja `evidencia/carga/<AAAA-MM-DD-HHMM>-<escenario>/` con `crudo.json`, `entorno.json` y
  `resumen.md` ("cumple" o "no cumple"). Cada escenario crea su propia barbería `carga-*` por la API.
- El límite general de 300 solicitudes por minuto y por IP no cambia: con k6 como único origen, `reserva` (20 por
  segundo) recibe 429. Resultados del 2026-12-07 en [pruebas §2.9](../../docs/05-gestion/04-pruebas.md).

**Recorridos E2E, accesibilidad y rendimiento de la interfaz (009, fase 3).** Playwright, axe y Lighthouse corren en
la imagen oficial de Playwright (`mcr.microsoft.com/playwright:v1.65.1-noble`, servicio `e2e` con el perfil `e2e`),
desde el paquete propio [`e2e/`](e2e/); no se descargan navegadores en el equipo. Necesitan la demo levantada, con la
semilla cargada y el proveedor de IA falso, en una **copia de verificación** con su propio proyecto:

```bash
export COMPOSE_PROJECT_NAME=barberias-verificacion
./e2e/estabilidad.sh 1        # los 5 recorridos una vez (5 para la evaluación de estabilidad)
./e2e/calidad-web.sh          # axe y Lighthouse de las 4 pantallas, a 360 px y en escritorio
```

```powershell
$env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'
.\e2e\estabilidad.ps1 1
.\e2e\calidad-web.ps1
```

- `estabilidad` comprueba `/salud/listo`, lee `IA_PROVEEDOR` de `backend-1` con `printenv` (el recorrido del
  asistente exige `falso`) y ejecuta N veces `docker compose --profile e2e run --rm e2e`. Cada corrida deja
  `evidencia/e2e/<sello>-corrida/informe.json` (el informe **filtrado**: título, archivo, estado, duración y error,
  con tokens y correos enmascarados) y `entorno.json`; al final, `evidencia/e2e/<fecha>-evaluacion.md`.
- Las trazas, capturas, videos, el informe HTML y el JSON crudo de Playwright quedan en `evidencia/e2e/no-versionado/`,
  que **ignora git**: guardan cabeceras y cuerpos.
- `calidad-web` construye la interfaz y levanta `vite preview` (puerto 4173) en el contenedor `frontend` si no
  responde, crea un administrador de la plataforma para la corrida con `npm run plataforma:crear-admin --
  --contrasena-desde-entorno` y pasa su URI `otpauth://` al contenedor por la entrada estándar: el código TOTP se
  calcula en memoria y la URI nunca se imprime ni se guarda. Deja 8 informes de axe en
  `evidencia/accesibilidad/<sello>/` y 8 de Lighthouse en `evidencia/rendimiento-web/<sello>-vite-preview/`, cada
  carpeta con su `resumen.md` y su `entorno.json`. Nunca se mide el servidor de desarrollo.
- Dentro del contenedor, el navegador ve la demo en `http://localhost:5173` (y `127.0.0.1:3100` para la pasarela) por
  puentes TCP ([`e2e/apoyo/puentes.mjs`](e2e/apoyo/puentes.mjs)): la cookie de renovación es `Secure` y Chromium solo la
  guarda en `localhost`, y Vite solo atiende `localhost` o una IP.
- Sin el lanzador: `E2E_IA_PROVEEDOR=$(docker compose exec -T backend-1 printenv IA_PROVEEDOR) docker compose --profile
e2e run --rm e2e`.
- Si Nginx ya sirve la interfaz de producción en el 8080 (abajo), `calidad-web` mide esa, no `vite preview`: el
  navegador la abre en `http://localhost:8080` por un puente TCP a `nginx:8080`, y los informes de Lighthouse quedan en
  `evidencia/rendimiento-web/<sello>-nginx-8080/`.

**Interfaz de producción en el 8080 (009, fase 4).** Además de Vite (5173, con recarga en caliente, que no cambia),
la demo puede servir la interfaz **compilada**, como en producción, desde el mismo Nginx:

```bash
docker compose --profile produccion run --rm preparar-frontend   # npm ci y npm run build; copia el build a frontend-dist
# abre http://localhost:8080 (o el puerto de WEB_PUERTO); /api/ va al mismo balanceador que el 3000
```

- `assets/*` (con hash en el nombre) se sirven con `Cache-Control: public, max-age=31536000, immutable` y gzip;
  `index.html` y las rutas de la aplicación (`/app/agenda`, `/b/{slug}`…), con `no-cache`; `favicon.svg` y
  `robots.txt`, con 1 hora. Plantilla: [`nginx/templates/web.conf.template`](nginx/templates/web.conf.template).
- Mientras no se ejecute `preparar-frontend`, el 8080 responde 404. Tras cambiar el frontend se vuelve a ejecutar; Nginx
  sirve lo nuevo sin reiniciarse.
- Para iniciar sesión en el 8080 usa `http://localhost:8080`, no la IP del equipo: la cookie de renovación es `Secure`
  y el navegador solo la guarda en `localhost` (o con HTTPS).

**Escalado con una tercera réplica: PR03 (009, fase 4).** En una copia de verificación, sin ninguna suite en marcha:

```bash
export COMPOSE_PROJECT_NAME=barberias-verificacion
./carga/escalado/agregar-instancia.sh     # K6_TASA=40, K6_DURACION=4m y ESPERA_ALTA=60 por defecto
```

```powershell
$env:COMPOSE_PROJECT_NAME = 'barberias-verificacion'
.\carga\escalado\agregar-instancia.ps1
```

- k6 envía una tasa constante de consultas de horarios; a los 60 s el script arranca `backend-3` (perfil `escalado`, IP
  `IP_BACKEND_3`), espera su `/salud/listo`, escribe `nginx/upstream-extra/backend-3.conf` y recarga Nginx sin cortar
  el tráfico. Al terminar (también si algo falla) borra ese archivo, recarga, detiene `backend-3` y restaura el límite.
- Deja `evidencia/carga/<AAAA-MM-DD-HHMM>-escalado-pr03/` con el throughput con 2 y 3 réplicas, las solicitudes
  perdidas durante el alta, el reparto por réplica y la serie por ventana de 10 s, frente a EQ-03 (≥ 1,6 veces y 0
  perdidas). Las réplicas comparten la CPU del equipo: el resultado no representa máquinas separadas.

| Servicio            | Puerto en el equipo | Memoria | Qué hace                                                                                                                          |
| ------------------- | ------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `nginx`             | **3000** y **8080** | 32 MB   | Balanceador: la API entra siempre por aquí y se reparte entre las dos réplicas. En el 8080 (`WEB_PUERTO`), la interfaz compilada (009, fase 4) |
| `preparar-frontend` | —                   | 1 GB    | Perfil `produccion`, una vez cuando se pide: `npm ci` y `npm run build`; copia el build al volumen `frontend-dist` que sirve Nginx |
| `backend-3`         | — (sin publicar)    | 384 MB  | Perfil `escalado`: tercera réplica, solo durante la medición de PR03 (`carga/escalado/agregar-instancia`)                          |
| `backend-1`, `-2`   | — (sin publicar)    | 384 MB  | Réplicas del backend; responden con `X-Instancia` para ver cuál atendió                                                           |
| `preparar-backend`  | —                   | 1 GB    | Una sola vez: `npm ci`, build y migraciones; copia el build a un volumen que leen las réplicas                                    |
| `redis`             | 6380 (para depurar) | 64 MB   | Caché del catálogo público y contadores del límite por IP; sin persistencia                                                       |
| `db`                | 5433                | 512 MB  | PostgreSQL 16                                                                                                                     |
| `pasarela-simulada` | **3100**            | 64 MB   | Pasarela de pagos simulada (003): página de pago con "Aprobar" y "Rechazar", notificaciones firmadas a Nginx y rutas `/control/*` |
| `mailpit`           | 1025 y **8025**     | 32 MB   | Buzón de desarrollo (004): recibe los correos por SMTP (1025); interfaz y API en <http://localhost:8025>                          |
| `whatsapp-simulado` | 3200                | 64 MB   | WhatsApp simulado (004): guarda los mensajes en memoria (`GET /mensajes?para=`) y tiene modos de falla en `/control/*`            |
| `frontend`          | 5173                | 512 MB  | Vite; reenvía `/api` a Nginx                                                                                                      |

- Aplicación web: <http://localhost:5173> · API (por Nginx): <http://localhost:3000/api/v1/salud> y
  `/api/v1/salud/listo`. Para ver el reparto: `curl.exe -si http://localhost:3000/api/v1/salud` dos veces y
  mirar `X-Instancia`.
- **Aplicar un cambio de código del backend:** `docker compose up -d --force-recreate preparar-backend
backend-1 backend-2` (vuelve a compilar y migrar una vez, y reinicia las réplicas). Lo mismo tras cambiar
  dependencias del backend.
- **Reiniciar una sola réplica:** siempre con `--no-deps`, p. ej. `docker compose up -d --no-deps backend-2`.
  Sin él, Compose vuelve a ejecutar `preparar-backend` (unos 2 minutos) y reescribe `node_modules` con la
  otra réplica en marcha.
- **Sin Redis:** las réplicas arrancan igual (no dependen de `redis`), quedan listas y funcionan sin caché y
  con el límite por instancia; cuando Redis responde, lo vuelven a usar solas, sin reiniciar.
- **Esto no es alta disponibilidad:** Nginx, PostgreSQL y Redis son únicos (ADR-006, ADR-030).
- **Página pública de una barbería (002):** <http://localhost:5173/b/{slug}> muestra el catálogo y los
  horarios libres sin sesión; desde ahí el cliente se registra (`/b/{slug}/registro`), ingresa
  (`/b/{slug}/ingresar`) y reserva (`/b/{slug}/reservar`). El `slug` es el enlace que el propietario ve y
  cambia en la pantalla Barbería del panel. Sus citas están en `/mis-citas`.
- **Migraciones:** las aplica `preparar-backend`, una sola vez antes de las réplicas; si una falla, las
  réplicas no arrancan y el error queda en `docker compose logs preparar-backend`. **Si llega una migración
  nueva** (por ejemplo, al bajar cambios), aplica el cambio de código como arriba. Mientras falten
  migraciones, `/salud/listo` responde 503 y Nginx no envía tráfico a esa réplica.
- La base se publica en `localhost:5433` (`DB_PUERTO` en `.env`); dentro de Compose es `db:5432`.
- `VITE_SONDEO` (por defecto `true`) hace que Vite revise los archivos periódicamente: en Windows y macOS
  el volumen montado no avisa los cambios. En Linux se puede poner `VITE_SONDEO=false` en `.env` para
  ahorrar CPU.
- **Tras agregar o actualizar dependencias** (`package.json`), reinicia el contenedor para que vuelva a
  ejecutar `npm ci` en su volumen de `node_modules`: `docker compose restart frontend` (el backend, con el
  comando de cambio de código de arriba). Si no, el contenedor sigue con las dependencias anteriores y la
  interfaz puede no reflejar los cambios.

## Ejecutar sin Docker (backend y frontend locales)

Con PostgreSQL 16 propio (o solo la base de Compose: `docker compose up -d db`) y Node.js 22:

```powershell
cd tecnologia/plataforma-barberias/backend
npm ci
npx tsx --env-file=../.env src/shared/persistence/migrate.ts   # migraciones con DATABASE_URL_OWNER
npm run build
node --env-file=../.env dist/src/main.js         # API en http://localhost:3000

cd ../frontend
npm ci
$env:VITE_API_PROXY = 'http://localhost:3000'    # por defecto el proxy apunta a http://nginx:80 (Compose)
npm run dev                                      # http://localhost:5173
```

`DATABASE_URL_APP`, `DATABASE_URL_OWNER` y `DATABASE_URL_PUBLICO` en `.env` deben usar el mismo puerto que
la base (5433 si es la de Compose).

**Redis es opcional en local:** con `REDIS_URL=redis://localhost:6380` usa el Redis de Compose
(`docker compose up -d redis`); con `REDIS_URL` vacía, el backend funciona sin caché y con el límite de
solicitudes en memoria, sin alertas.

## Funcionalidad 002: rol de base, variables y migraciones

- **Migraciones `0009`–`0012`:** cuenta de cliente (`customer_profile`, `consent_record`, membresía
  `CLIENTE`), catálogo (`business_hours`, `service`, `barber`, `working_hours`, `time_off` y RLS de
  `tenant`), citas (`appointment` con sus dos restricciones de exclusión e historial) y permisos por
  columna del rol público. En Compose las aplica `preparar-backend`; sin Compose, con el comando de
  migraciones de arriba.
- **Rol `barberias_publico`** (ADR-021, lecturas públicas por enlace): `LOGIN NOBYPASSRLS`, sin
  privilegios por defecto; la migración `0012` le concede `SELECT` solo sobre las columnas públicas. El
  contenedor de la base lo crea al iniciar **por primera vez** (`db/init/01-roles.sql`). En una base que ya
  existía (volumen de datos anterior a 002), créalo una vez como superusuario **antes** de migrar:

  ```sql
  CREATE ROLE barberias_publico LOGIN PASSWORD 'barberias_publico_dev'
    NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE;
  GRANT CONNECT ON DATABASE barberias TO barberias_publico;
  GRANT USAGE ON SCHEMA public TO barberias_publico;
  ```

  Con Compose: `docker compose exec db psql -U postgres -d barberias` y pegar esas líneas. La contraseña
  es solo de desarrollo.

- **`DATABASE_URL_PUBLICO`:** conexión del rol público (pool propio de la vía pública). Con Compose la
  define `docker-compose.yml`; sin Compose, en `.env`, por ejemplo
  `postgres://barberias_publico:barberias_publico_dev@localhost:5433/barberias`.
- **Otras variables nuevas** (`.env.example`): `HORARIOS_PASO_MINUTOS` (15), `RESERVA_HORIZONTE_DIAS` (30)
  y `PUBLICO_LIMITE_POR_MINUTO` (120 solicitudes por IP a la vía pública).
- **Medición de horarios (fuera de CI):** `npm run medir:horarios` en `backend/` (ver
  [quickstart de 002](../../specs/002-catalogo-citas-cliente/quickstart.md) §5).

## Funcionalidad 006: caché, límite compartido y balanceo

- **Decisiones:** ADR-029 (caché compartida con claves por barbería y límite general compartido) y ADR-030
  (balanceo local como representación de ADR-006). Contratos:
  [entorno de Compose](../../specs/006-escalado-cache-balanceo/contracts/entorno-compose.md) y
  [claves de caché](../../specs/006-escalado-cache-balanceo/contracts/cache-claves.md).
- **Migración `0013`:** permite al rol de la aplicación leer la tabla de migraciones para `/salud/listo`.
- **Variables nuevas** (`.env.example`): `REDIS_URL`, `REDIS_PUERTO`, `CACHE_CATALOGO_ACTIVA` (true),
  `CACHE_HORARIOS_ACTIVA` (false), `CACHE_CATALOGO_TTL_SEGUNDOS` (120), `CACHE_TIMEOUT_MS` (100),
  `CACHE_FALLOS_PARA_ABRIR` (5), `CACHE_PAUSA_MS` (10000), `PROXIES_CONFIABLES` (loopback en local; la IP
  de Nginx en Compose), `INSTANCIA_ID`, `DB_POOL_APP_MAX` y `DB_POOL_PUBLICO_MAX` (10), y la red de Compose
  (`RED_SUBRED`, `IP_NGINX`, `IP_BACKEND_1`, `IP_BACKEND_2`, `IP_REDIS`).
- **Medición de horarios (fuera de CI):** con el límite de la vía pública subido solo en la terminal,
  `$env:PUBLICO_LIMITE_POR_MINUTO='100000'; docker compose up -d`, y en `backend/`:
  `npm run medir:horarios -- --etiqueta D-2r-con-cache --salida ../../../tmp/medicion.json` (opciones
  `--url`, `--etiqueta`, `--salida` y `--no-precargar`). Variantes A–D en el
  [quickstart de 006](../../specs/006-escalado-cache-balanceo/quickstart.md) §4.3.
- **Demostración de caída (fuera de CI):** `npm run demo:caida -- --objetivo replica` o `--objetivo redis`
  (opciones `--url`, `--duracion`, `--parada`, `--arranque`, `--salida` y `--manual`). Detiene y vuelve a
  iniciar `backend-2` o `redis` con tráfico continuo e informa errores, reparto y p95. Fijar
  `PUBLICO_LIMITE_POR_MINUTO` en la **misma terminal**: la réplica que se reinicia toma sus variables.

## Comprobaciones

| Dónde                    | Comandos                                                                                                                                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `backend/`               | `npm audit --omit=dev --audit-level=high` · `npx prettier --check .` · `npm run lint` · `npm run build` · `npm test` · `npm run test:int` (Testcontainers) · `npm run test:arch`                             |
| `frontend/`              | `npx audit-ci --config audit-ci.jsonc` · `npx prettier --check .` · `npm run lint` · `npm run build` (incluye `tsc --noEmit`) · `npm test`                                                                    |
| `plataforma-barberias/`  | `node --test` de `scripts`, `semilla`, `evidencia/scripts`, `carga`, `e2e` y `despliegue-aws` · `npx --yes prettier@3.9.10 --check scripts semilla evidencia/scripts carga e2e despliegue-aws herramientas.eslint.config.mjs` · lo mismo con `npx --yes eslint@9.39.5 -c herramientas.eslint.config.mjs` · `node evidencia/scripts/revisar-secretos.mjs` · `node scripts/validar-compose.mjs docker-compose.yml` |

El CI ([`.github/workflows/plataforma-barberias.yml`](../../.github/workflows/plataforma-barberias.yml), Node 22)
tiene los trabajos `backend`, `frontend` y `herramientas` en cada push a `main` y en cada pull request que toque la
plataforma, `specs/` o el propio flujo, `artefacto-frontend` (el build con
`version.json`, solo en `main`) y `e2e` (los 5 recorridos contra Compose, **solo a mano**, con `workflow_dispatch`).
En la CI, el backend corre `npm test -- --coverage` y `npm run test:medicion` (no bloqueante), y el frontend
`npm run test:cobertura`. El trabajo `herramientas` además revisa `desplegar.sh` y `reiniciar-publicacion.sh` con
`bash -n` y `shellcheck`, valida el `Caddyfile`, ejecuta `revisar-superusuario` y `docker compose config -q` con los
perfiles y con los archivos de AWS. Otro flujo, [`avisos-telegram.yml`](../../.github/workflows/avisos-telegram.yml),
avisa por Telegram los eventos del repositorio (no es el aviso del actualizador).

**Cobertura (009, fase 5), sin umbral:** `npm run test:cobertura` en `backend/` (unidad e integración en una sola
corrida, con `COBERTURA=1`: los tiempos de las metas se registran sin exigirse) y en `frontend/` (Vitest con
`@vitest/coverage-v8`). Guardar el resumen con
`node evidencia/scripts/guardar-cobertura.mjs --lado backend --origen backend/coverage/coverage-summary.json --cobertura-1 --comando "npm run test:cobertura"`
(igual con `--lado frontend`). En el CI, `npm test -- --coverage` en `backend/` (sin la integración) y
`npm run test:cobertura` en `frontend/`, con el `coverage-summary.json` como artefacto. Con `MEDIR_METAS=1`, las
pruebas de metas guardan sus repeticiones en `evidencia/pruebas-fragiles/`.

## Funcionalidad 003: suscripciones y pagos

- **Decisiones:** ADR-022 (pasarela en sandbox o simulada detrás de `PaymentGateway`, y transferencia con
  comprobante), ADR-023 (comprobantes privados), ADR-024 (tareas programadas sin duplicados entre réplicas)
  y ADR-031 (administrador de la plataforma, sin barbería y con segundo factor), con la enmienda 1.3.0 de la
  constitución. Contratos: [openapi de 003](../../specs/003-suscripciones-pagos/contracts/openapi.yaml),
  [rbac de 003](../../specs/003-suscripciones-pagos/contracts/rbac.md),
  [pasarela simulada](../../specs/003-suscripciones-pagos/contracts/pasarela-simulada.md) y
  [restricciones por estado](../../specs/003-suscripciones-pagos/contracts/restricciones-estado.md).
- **Pasarela simulada:** el servicio `pasarela-simulada` (puerto 3100) hace de proveedor. Pasar al ambiente de
  pruebas del proveedor o a producción es solo configuración (`PAGOS_PROVEEDOR` y sus credenciales); el
  adaptador real está condicionado a obtener credenciales y a confirmar Yape (riesgo R15).
- **Administrador de la plataforma** (`/plataforma` en la interfaz): se crea **solo** con la orden
  `npm run plataforma:crear-admin -- --correo <correo> --nombre "<Nombre Apellido>"` en `backend/`, que pide la
  contraseña dos veces sin eco y muestra **una sola vez** la URI `otpauth://` (para la aplicación de
  autenticación) y los 10 códigos de recuperación. Usa `DATABASE_URL_OWNER` y la misma
  `PLATAFORMA_LLAVE_TOTP` que el servidor. Sin terminal, con `--contrasena-desde-entorno` toma la contraseña de
  `PLATAFORMA_ADMIN_CONTRASENA` (que se borra del proceso al leerla); nunca como argumento.
- **Scripts de demostración** (en `backend/`, fuera de CI):
  - `npm run simulador:modo -- <modo> [parámetro]`: cambia el comportamiento del simulador (`normal`,
    `lento <ms>`, `caido [ms]`, `colgado`, `duplicar <veces>`, `firma_invalida`, `sin_firma`, `fuera_de_orden`,
    `importe_distinto`, `aprobar_despues <ms>`, `rechazar` o `reiniciar`). Necesita `SIMULADOR_TOKEN_CONTROL`;
    `SIMULADOR_URL` es `http://localhost:3100` por defecto.
  - `npm run demo:vencimiento -- --barberias 50`: siembra 50 barberías con la prueba vencida hace una hora
    para ver el vencimiento con las dos réplicas; `--verificar` muestra el resultado y las corridas de la
    tarea, y `--limpiar` borra lo sembrado. Usa el superusuario de desarrollo (`MEDIR_DB_SUPERUSUARIO`).
- **Tareas programadas:** vencimiento, conciliación y expiración de transferencias, cada
  `TAREAS_INTERVALO_MS` (5 minutos por defecto; para la demostración, 60000). Corren en las dos réplicas y
  solo una procesa cada ciclo. `TAREAS_ACTIVAS=false` las apaga (lo usan las pruebas).
- **Nginx** acepta hasta 6 MB solo en las rutas de subida de archivos (el comprobante de 003 y, desde el 2026-12-02,
  el QR y el pago del adelanto de 008); en el resto, 16 KB.

- **Rol `barberias_plataforma`** (ADR-031, lecturas entre barberías del administrador de la plataforma, de
  las notificaciones de la pasarela y de las tareas programadas): `LOGIN NOBYPASSRLS`, sin privilegios por
  defecto y **sin ninguna escritura**; la migración `0016` le concede `SELECT` solo sobre las columnas
  permitidas. El contenedor de la base lo crea al iniciar **por primera vez** (`db/init/01-roles.sql`). En
  una base que ya existía (volumen de datos anterior a 003), créalo una vez como superusuario **antes** de
  migrar:

  ```sql
  CREATE ROLE barberias_plataforma LOGIN PASSWORD 'barberias_plataforma_dev'
    NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE;
  GRANT CONNECT ON DATABASE barberias TO barberias_plataforma;
  GRANT USAGE ON SCHEMA public TO barberias_plataforma;
  ```

  Con Compose: `docker compose exec db psql -U postgres -d barberias` y pegar esas líneas. La contraseña
  es solo de desarrollo.

- **Variables nuevas** (`.env.example`): `PAGOS_PROVEEDOR`, `PAGOS_URL_BASE`, `PAGOS_LLAVE_SECRETA`,
  `PAGOS_SECRETO_FIRMA`, `PAGOS_CUENTA_*` (datos bancarios para la transferencia: sin ellos, la
  transferencia no se ofrece), `PLATAFORMA_LLAVE_TOTP` (32 bytes en base64), `DATABASE_URL_PLATAFORMA`,
  `SIMULADOR_TOKEN_CONTROL`, `TAREAS_ACTIVAS` y `TAREAS_INTERVALO_MS`. Con Compose, `docker-compose.yml` da
  valores **solo de desarrollo** a las que falten en `.env`.
- **Limitaciones conocidas:**
  - las notificaciones del proveedor que no corresponden a ningún pago (`SIN_PAGO`) se listan 30 días en
    "Pagos por revisar", pero no se pueden marcar resueltas (no hay ruta en el contrato y el rol de la
    aplicación solo inserta en `provider_event`);
  - cambiar `PLATAFORMA_LLAVE_TOTP` deja ilegibles los secretos TOTP guardados: no hay rotación, hay que
    volver a dar de alta al administrador;
  - Jest avisa a veces, al terminar `npm test`, que un proceso no cerró a tiempo ("A worker process has
    failed to exit gracefully"); todas las pruebas pasan y el aviso no cambia el resultado.

## Funcionalidad 004: notificaciones y reprogramación

- **Decisiones:** ADR-013 (notificaciones multicanal, revisada), ADR-025 (salida transaccional de eventos),
  ADR-026 (correo y WhatsApp detrás de `NotificationChannel`) y ADR-032 (acciones por enlace firmado, con la
  enmienda 1.4.0 de la constitución). Contratos:
  [openapi de 004](../../specs/004-notificaciones-reprogramacion/contracts/openapi.yaml),
  [rbac de 004](../../specs/004-notificaciones-reprogramacion/contracts/rbac.md),
  [eventos](../../specs/004-notificaciones-reprogramacion/contracts/eventos.md),
  [puerto de envío](../../specs/004-notificaciones-reprogramacion/contracts/notification-channel.md) y
  [enlaces de acción](../../specs/004-notificaciones-reprogramacion/contracts/enlaces-de-accion.md).
- **Migraciones `0021`–`0027`:** salida de eventos (`outbox_event`), canal y consentimiento de WhatsApp
  (`customer_notification_preference`, `whatsapp_consent`), reprogramación de citas y usos de enlaces
  (`appointment_reschedule`, `appointment_link_use`), avisos (`notification`), intentos de enlaces
  (`action_link_attempt`), permiso de purga de los avisos y cambios de estado por enlace sin usuario
  (`appointment_status_history.changed_by` admite nulo).
- **Cómo llegan los avisos:** cada operación de la cita publica un evento en su misma transacción; la tarea
  `despachar-eventos` crea los avisos y `enviar-avisos` los envía (las dos cada `EVENTOS_INTERVALO_MS`, 15 s,
  con el candado de las tareas). Un fallo del correo o de WhatsApp nunca bloquea la cita: el aviso se
  reintenta y, si WhatsApp falla, sale por correo.
- **Ver los avisos:** los correos en <http://localhost:8025> (Mailpit); los mensajes de WhatsApp con
  `GET http://localhost:3200/mensajes?para=<número>` y el encabezado `X-Control` (`WHATSAPP_TOKEN_CONTROL`).
- **Variables nuevas** (`.env.example`): `SMTP_HOST`, `SMTP_PUERTO`, `SMTP_TLS`, `SMTP_USUARIO`, `SMTP_CLAVE`,
  `CORREO_REMITENTE`, `CORREO_TIEMPO_LIMITE_MS` (5000), `WHATSAPP_PROVEEDOR` (`simulado`, o `ninguno` si
  falta: los avisos van por correo), `WHATSAPP_URL_BASE`, `WHATSAPP_TOKEN`, `WHATSAPP_TOKEN_CONTROL`,
  `WHATSAPP_TIEMPO_LIMITE_MS` (3000), `ENLACES_LLAVE` (llave de los enlaces del recordatorio, 32 bytes en
  base64), `ENLACES_SAL_IP` (sal del hash de la IP de los intentos de enlaces; desde 007 hay además
  `INTENTOS_SAL_IP`, ver la sección de 007), `URL_PUBLICA` (base de los
  enlaces del recordatorio), `EVENTOS_INTERVALO_MS` (15000) y la red de Compose (`IP_MAILPIT`,
  `IP_WHATSAPP`). `MAILPIT_IMAGEN` permite usar la etiqueta de Mailpit que ya esté descargada. Con Compose,
  `docker-compose.yml` da valores **solo de desarrollo** a las que falten en `.env`.
- **Scripts de demostración** (en `backend/`, fuera de CI, con `docker compose up -d` en marcha):
  - `npm run demo:avisos`: siembra una barbería y un cliente, registra una cita (un correo de confirmación
    en Mailpit), detiene `mailpit`, reprograma (la cita responde igual) y lo vuelve a iniciar (llega un solo
    correo de reprogramación). Con `--caida`, detiene `backend-1` justo después de registrar la cita y la
    confirmación llega igual, enviada por `backend-2`. Opciones `--url`, `--mailpit`, `--espera`, `--salida`
    y `--manual`; usa el superusuario de desarrollo (`MEDIR_DB_SUPERUSUARIO`).
  - `npm run whatsapp:modo -- <modo> [parámetro]`: cambia el comportamiento del WhatsApp simulado (`normal`,
    `lento <ms>`, `caido [ms]`, `colgado`, `rechazar`, `limite`, `fallar_n <veces>` o `reiniciar`). Necesita
    `WHATSAPP_TOKEN_CONTROL`; `WHATSAPP_SIMULADO_URL` es `http://localhost:3200` por defecto.
- **Pantallas nuevas:** reprogramar desde Mis citas y desde la Agenda, la página del enlace del recordatorio
  (`/e`) y "Cómo recibo mis avisos" (`/mis-avisos`, solo cliente).

## Funcionalidad 008: adelanto de reserva con QR

- **Decisión:** ADR-033 (adelanto por QR de la barbería con verificación manual), con la enmienda 1.5.0 del
  principio V de la constitución. Contratos:
  [openapi de 008](../../specs/008-adelanto-reserva-qr/contracts/openapi.yaml),
  [rbac de 008](../../specs/008-adelanto-reserva-qr/contracts/rbac.md) y
  [eventos de 008](../../specs/008-adelanto-reserva-qr/contracts/eventos.md).
- **La plataforma no recibe dinero:** el cliente paga el adelanto con el QR de Yape o Plin de la propia
  barbería, y el propietario comprueba el pago **a mano** en su aplicación antes de confirmarlo. La plataforma no
  cobra comisión, no maneja datos de tarjeta y no consulta a Yape ni a Plin; "devuelto" es solo la marca que pone
  el propietario. Los avisos del adelanto salen por correo (Mailpit en desarrollo) y por el WhatsApp **simulado**.
- **Migraciones `0028`–`0030`:** configuración y archivos del adelanto (`booking_deposit_settings`,
  `booking_deposit_file`), el adelanto de cada cita y sus registros de pago (`booking_deposit`,
  `booking_deposit_payment`, con el número de operación único en la barbería y cinco columnas técnicas
  legibles por `barberias_plataforma`) y los cinco tipos de aviso del adelanto (`notification.kind`).
- **Migración `0038_qr_adelanto_5mb` (2026-12-02):** el QR de la barbería admite hasta 5 MB (antes 1 MB), igual que la
  captura. En Compose se aplica al recrear `preparar-backend` y las réplicas (ver "Aplicar un cambio de código del
  backend"); Nginx se recrea para tomar su plantilla nueva.
- **Código:** el submódulo `adelantos` de M03 (`backend/src/modules/suscripciones-pagos/adelantos/`), al que M02
  llega solo por su interfaz `AdelantosApi` (regla `adelantos-solo-por-api` de PR14); la cita `PENDIENTE`, su
  confirmación y su vencimiento en M02; los avisos en M05.
- **Tarea `vencer-adelantos`** (cada 60 s, con el candado de las tareas): cancela sola la cita sin pago a la hora
  límite (adelanto vencido) y la que tiene el pago sin revisar al llegar su límite máximo (2 h antes del inicio o
  24 h después de la hora límite, lo que llegue antes; el adelanto queda por devolver). Ninguna variable nueva.
- **Pantallas nuevas:** configuración del adelanto (`/app/adelanto`, propietario), pagar el adelanto
  (`/mis-citas/:citaId/adelanto`, cliente) y la bandeja **Adelantos por revisar** (`/app/adelantos`, propietario),
  con las pestañas "Por revisar" (confirmar o rechazar con motivo) y "Por devolver" (marcar devuelto). La Agenda y
  Mis citas muestran el estado del adelanto y el saldo a pagar el día de la cita.
- **Pendientes del responsable:** las revisiones manuales de interfaz, SC-001 y SC-002 con cronómetro y el
  recorrido de la [guía rápida de 008](../../specs/008-adelanto-reserva-qr/quickstart.md) con Docker Compose.

## Funcionalidad 005: asistente de IA y reportes

- **Decisiones:** ADR-027 (proveedor de IA: OpenRouter solo en desarrollo) y ADR-028 (contrato del asistente:
  intención estructurada, cuotas y defensa ante inyección); ADR-008 y ADR-012, aceptados solo en lo construido.
  Contratos: [openapi de 005](../../specs/005-asistente-ia-reportes/contracts/openapi.yaml),
  [rbac de 005](../../specs/005-asistente-ia-reportes/contracts/rbac.md) y
  [contrato del asistente](../../specs/005-asistente-ia-reportes/contracts/asistente.md).
- **Cómo funciona el asistente:** el modelo de IA **solo clasifica** la pregunta en una intención cerrada de su rol;
  el backend ejecuta la herramienta (solo lecturas, dentro de la barbería del token) y compone la respuesta con
  plantillas y esos datos. El texto del modelo nunca llega al usuario. **No reserva ni cambia nada:** ofrece ir a
  Reservar con el servicio, el barbero y la hora elegidos. La conversación vive solo en el navegador (sin historial
  en el servidor) y se envían como mucho las últimas 6 intervenciones.
- **Migración `0031`:** `assistant_quota` (cuotas por usuario y por barbería y por día local de la barbería, con
  suma atómica) y `assistant_question` (una fila por pregunta, **sin el texto**), las dos con RLS.
- **Código:** el módulo M04 (`backend/src/modules/asistente-reportes/`, submódulos `reportes`, `asistente` y
  `comun`), que lee M02 solo por `CatalogoCitasApi` y M03 por `SuscripcionesApi`. Los reportes no usan IA.
- **Pantallas nuevas:** el asistente del cliente (`/asistente`, con el enlace "Preguntar al asistente" en Mis citas y
  en el catálogo de su barbería) y los reportes del propietario (`/app/reportes`), con las pestañas **Tablas** (citas
  por estado, servicios más solicitados y actividad, sin gráficos) y **Preguntar** (resumen de citas y servicios más
  pedidos, con las mismas cifras que las tablas).
- **Variables nuevas** (`.env.example`):
  - `IA_PROVEEDOR`: `falso` (pruebas, CI y Docker Compose), `openrouter` (**solo desarrollo**) o `ninguno` (el valor
    si falta: el asistente responde "no disponible" y los reportes siguen igual);
  - `IA_OPENROUTER_LLAVE`, `IA_OPENROUTER_MODELO` e `IA_OPENROUTER_URL_BASE` (por defecto
    `https://openrouter.ai/api/v1`). **La llave nunca entra al repositorio:** va solo en tu `.env` local, que no está
    en git; `.env.example` y `docker-compose.yml` la llevan vacía, y no aparece en los registros;
  - `IA_TIEMPO_LIMITE_MS` (2500, de 500 a 2800; la llamada termina igual a más tardar 2,1 s después de la pregunta,
    para responder siempre en 3 s);
  - `IA_CUOTA_USUARIO_DIA` (20) e `IA_CUOTA_BARBERIA_DIA` (200), fijas e iguales para todos los planes y reiniciadas a
    la medianoche de la barbería;
  - `IA_FALSO_MODO` (`normal`, `caido` o `lento`), solo con el proveedor falso.
- **Probar con el proveedor falso (Docker Compose):** es el de siempre en Compose (`IA_PROVEEDOR=falso`,
  `IA_FALSO_MODO=normal`). Para ver la degradación, pon `IA_FALSO_MODO=caido` en `.env` y recrea las réplicas con
  `docker compose up -d` (después, vuelve a `normal`); para la cuota, baja `IA_CUOTA_USUARIO_DIA` (por ejemplo, a 3).
  Las pruebas automáticas fijan el falso solas: no necesitan red ni llave.
- **Probar con OpenRouter (solo desarrollo, fuera de Compose):** las réplicas de Compose corren con
  `NODE_ENV: production` y el servidor **no arranca** con `IA_PROVEEDOR=openrouter` en producción. Se compila y se
  arranca el backend a mano, como en "Ejecutar sin Docker" (`npm run start:dev` **no** sirve: es
  `nest start --watch` y no carga el `.env`), con la base y Redis de Compose:

  ```powershell
  # En tu .env local (no en git): IA_PROVEEDOR=openrouter, IA_OPENROUTER_LLAVE=<tu llave> e IA_OPENROUTER_MODELO=<modelo>
  docker compose up -d db redis      # sin las réplicas ni Nginx, que usan el puerto 3000
  cd backend
  npm run build
  node --env-file=../.env dist/src/main.js
  ```

  `NODE_ENV` no debe ser `production`: el `.env.example` no lo define y el backend solo lo usa para esa guardia, así
  que basta con no definirlo (o `NODE_ENV=development`). El `.env` tiene que traer todas las variables obligatorias:
  fuera de Compose, `docker-compose.yml` no completa las que falten. Usa solo datos de prueba, nunca datos reales de clientes (ADR-027). La suite del puerto contra OpenRouter real
  (`ai-provider-openrouter`) se omite si `IA_OPENROUTER_LLAVE` no está en la consola.

- **Limitaciones:** el proveedor de IA de producción está **por decidir**: la demo publicada en la EC2 usa el
  proveedor simulado (`IA_PROVEEDOR=falso`, comprobación manual del 2026-12-11, sin archivo de evidencia); las cuotas no dependen del plan
  (evolución futura); no hay métricas por proveedor.
- **Pendientes del responsable:** las revisiones manuales de interfaz, la prueba con OpenRouter real, SC-003 y SC-005
  medidos en Docker Compose y el recorrido de la [guía rápida de 005](../../specs/005-asistente-ia-reportes/quickstart.md).

## Funcionalidad 007: indicadores y datos personales (construida en parte, 2026-11-16 a 2026-11-18; RF32 parcial)

- **Especificación:** [spec de 007](../../specs/007-indicadores-datos-personales/spec.md) · [plan](../../specs/007-indicadores-datos-personales/plan.md) ·
  [tareas](../../specs/007-indicadores-datos-personales/tasks.md). Contratos:
  [openapi de 007](../../specs/007-indicadores-datos-personales/contracts/openapi.yaml) y
  [rbac de 007](../../specs/007-indicadores-datos-personales/contracts/rbac.md).
- **Fase 1, construida (US1, RF32):** solicitudes de acceso, rectificación y eliminación de datos personales, con
  estado, plazo interno de 10 días hábiles (por validar contra el plazo legal) y respuesta. Las atiende **a mano** el
  propietario: el sistema solo registra la respuesta, **no exporta ni borra nada**. Cada paso se audita sin el texto.
  Código en `backend/src/modules/acceso-barberias/solicitudes-datos/` y la migración `0032_solicitudes_datos`.
- **Pantallas nuevas:** "Mis datos" del cliente (`/mis-datos`, con el enlace "Mis datos" en Mis citas), "Mis datos"
  del barbero (`/app/mis-datos`) y la bandeja "Solicitudes de datos" del propietario (`/app/solicitudes-datos`), donde
  también registra una solicitud en nombre de un cliente.
- **Fase 2b, construida (US2, RF31, mínimo):** la pantalla **Indicadores** del administrador de la plataforma
  (`/plataforma/indicadores`, en su menú) muestra las barberías activas, suspendidas y por estado de la suscripción,
  con la hora del cálculo; solo números, sin datos de barberías ni de personas. Cada consulta queda en
  `platform_audit_log` (migración `0033_auditoria_indicadores`).
- **Fase 2c, construida (US2, RF31 completo):** la misma pantalla suma las **citas registradas por mes** de los
  últimos 12 meses (hora de Lima, con su total y cada estado) y los **usuarios por tipo** (personal y clientes con
  membresía activa). Salen de dos **vistas de solo conteo** (`platform_appointment_counts` y
  `platform_membership_counts`, migración `0034_vistas_de_conteo`), ya agregadas y sin ninguna columna de barbería ni
  de persona (enmienda 1.7.0 de la constitución, revisión de ADR-031). El rol de la plataforma lee solo esas dos vistas
  y no tiene ningún permiso sobre las tablas de citas, clientes ni usuarios.
- **Rol de base nuevo `barberias_conteos`** (fase 2c): dueño de las dos vistas, `NOLOGIN NOBYPASSRLS NOINHERIT`
  (nadie se conecta con él) y con `SELECT` solo sobre las columnas que cuentan. Se concede a `barberias_owner` con
  `WITH INHERIT FALSE, SET TRUE`: puede asignarle la propiedad de las vistas, pero no hereda sus políticas. El
  contenedor de la base lo crea solo al iniciar **por primera vez** (`db/init/01-roles.sql`), y la base de las pruebas
  también. En una base que **ya existía** (volumen anterior a la fase 2c de 007), créalo una vez como superusuario
  **antes** de aplicar la migración `0034_vistas_de_conteo`:

  ```sql
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'barberias_conteos') THEN
      CREATE ROLE barberias_conteos NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE;
    END IF;
  END
  $$;
  GRANT barberias_conteos TO barberias_owner WITH INHERIT FALSE, SET TRUE;
  ```

  Con Compose: `docker compose exec db psql -U postgres -d barberias`, pegar esas líneas y luego recrear las réplicas
  (`docker compose up -d --force-recreate preparar-backend backend-1 backend-2`). El rol no tiene contraseña: no se
  puede iniciar sesión con él. Las comprobaciones están en la
  [guía rápida de 007](../../specs/007-indicadores-datos-personales/quickstart.md) §0.

  **Si se olvida:** la migración `0034_vistas_de_conteo` falla con el mensaje "falta el rol barberias_conteos: ver
  README" y, como con cualquier migración fallida, `preparar-backend` termina con error y las réplicas no quedan
  listas. Basta con crear el rol y volver a levantar `preparar-backend`.

- **No construido (decidido en la aclaración), por lo que RF32 queda parcial:** las solicitudes del propietario sobre su propia cuenta (las
  atendería el administrador, que no puede ver datos de una barbería), la oposición, la anonimización del perfil, los
  avisos al solicitante y la vista de la auditoría para el administrador.
- **Sin variables nuevas** en las fases 1, 2b y 2c.
- **Fase 3, construida (US3):** `login_attempt` ya **no guarda la IP en claro**: guarda el origen solo como
  `SHA-256(INTENTOS_SAL_IP ‖ ip)` (columna `ip_hash`, migración `0035_intentos_con_hash`, que borra las filas
  existentes: valen 24 h). El límite de intentos funciona igual.
- **Variable nueva obligatoria `INTENTOS_SAL_IP`** (fase 3): sal del origen de los intentos de inicio de sesión, de
  al menos 16 caracteres y **distinta de `ENLACES_SAL_IP`**. `docker-compose.yml` y `.env.example` traen un valor
  **solo de desarrollo**; en cualquier otro entorno va un secreto propio, fuera del repositorio.
  - **Con Compose**, si tu `.env` no la tiene, se usa el valor de desarrollo de `docker-compose.yml`.
  - **Sin Compose** (backend local con `node --env-file=../.env dist/src/main.js`), **añádela tú a mano a tu
    `.env`** (el `.env` no está en git). Sin ella, el backend no arranca: `Configuracion` lo rechaza al iniciar con
    "Falta la variable de entorno obligatoria INTENTOS_SAL_IP", sin mostrar ningún valor. Lo mismo le pasa a
    **cualquier proceso que construya `Configuracion`** (el backend y las pruebas, que la toman de
    `backend/test/helpers/entorno.ts`). Hoy ningún script de `backend/scripts/` construye `Configuracion` completa:
    `plataforma:crear-admin` usa solo `DATABASE_URL_OWNER` y `PLATAFORMA_LLAVE_TOTP`, así que no la necesita.
  - **Al aplicar la migración en Compose**, recrea las réplicas a la vez
    (`docker compose up -d --force-recreate preparar-backend backend-1 backend-2`): una réplica vieja que siguiera
    escribiendo la columna `ip` fallaría cerrada (el ingreso responde error) en lugar de guardar la IP. Es un
    procedimiento, sin prueba automática.
- **Totales al cerrar 007** (2026-11-18, fase 3; la fase 4 solo cambió documentos; los totales actuales están al
  inicio de este archivo): backend,
  unitarias 1 148, integración 2 190 de 2 202 (3 omitidas sin credenciales ni llave y 9 fallas de tiempo y carga en 5
  archivos que la fase 3 no toca, todas en verde al repetirlas solas) y arquitectura 50; frontend 263. Detalle en
  [pruebas §2.4](../../docs/05-gestion/04-pruebas.md).
- **Pendientes del responsable:** las revisiones manuales de interfaz y SC-003 con cronómetro, el paso manual del rol
  `barberias_conteos` en un volumen existente, `INTENTOS_SAL_IP` en su `.env`, la comprobación en Compose de que un
  ingreso fallido deja solo `ip_hash`, el recorrido de la
  [guía rápida de 007](../../specs/007-indicadores-datos-personales/quickstart.md) y la CI en verde tras cada push.

## Funcionalidad 010: acceso verificado

- **Especificación y contratos:** [spec de 010](../../specs/010-acceso-verificado/spec.md) ·
  [openapi de 010](../../specs/010-acceso-verificado/contracts/openapi.yaml) ·
  [eventos y avisos](../../specs/010-acceso-verificado/contracts/eventos-y-avisos.md) ·
  [pantallas](../../specs/010-acceso-verificado/contracts/pantallas.md). Decisión: ADR-036.
- **Qué agrega:** la verificación del correo del cliente (el registro envía un enlace; sin verificar no puede
  reservar, preguntar al asistente ni pagar el adelanto: `403 CORREO_NO_VERIFICADO`), la recuperación de la contraseña
  por correo y los textos legales publicados. Rutas `POST /cuenta/verificacion`, `/cuenta/verificacion/reenvio`,
  `/cuenta/recuperacion` y `/cuenta/recuperacion/contrasena` ([api-rest.md](../../docs/02-arquitectura-software/api-rest.md)).
- **Migración `0036_acceso_verificado`:** `account_link`, `account_link_attempt` y las columnas
  `user_account.email_verified_at` y `email_verified_via`
  ([multi-tenancy-y-datos.md §3.6](../../docs/02-arquitectura-software/multi-tenancy-y-datos.md)).
- **Variable nueva** (`.env.example`): `CUENTA_RESPUESTA_MINIMA_MS` (400; de 100 a 2000), el tiempo mínimo de las
  respuestas neutras.
- **Pantallas nuevas:** `/verificar`, `/recuperar`, `/restablecer`, `/terminos` y `/privacidad`. Los correos llegan a
  Mailpit (<http://localhost:8025>); la semilla verifica a sus clientes leyendo ese buzón. Las pantallas del cliente
  (`/mis-citas`, `/asistente`, `/mis-avisos`, `/mis-datos`, `/mi-cuenta` y el pago del adelanto) muestran, sin sesión,
  cómo ingresar desde su barbería (`ClienteSinSesion`) en vez de llevar a `/ingresar`. `/mi-cuenta` (rediseño del
  2026-11-24) reúne "Mis datos" y "Cómo recibo mis avisos".
- **Guía:** [quickstart de 010](../../specs/010-acceso-verificado/quickstart.md); pruebas en
  [pruebas §2.10](../../docs/05-gestion/04-pruebas.md).

## Funcionalidad 011: carga masiva del catálogo

- **Especificación y contratos:** [spec de 011](../../specs/011-carga-masiva-catalogo/spec.md) ·
  [openapi de 011](../../specs/011-carga-masiva-catalogo/contracts/openapi.yaml) ·
  [pantallas](../../specs/011-carga-masiva-catalogo/contracts/pantallas.md).
- **Qué agrega:** el propietario revisa y guarda hasta 50 servicios o barberos de una vez, todo o nada, con
  `Idempotency-Key`. Rutas `POST /servicios/lote/revision`, `/servicios/lote`, `/barberos/lote/revision` y
  `/barberos/lote`.
- **Migración `0037_carga_lote`:** `catalog_batch` ([multi-tenancy-y-datos.md §3.7](../../docs/02-arquitectura-software/multi-tenancy-y-datos.md)).
  Ninguna variable nueva.
- **Pantallas nuevas:** `/app/servicios/agregar-varios` y `/app/barberos/agregar-varios`.
- **Guía:** [quickstart de 011](../../specs/011-carga-masiva-catalogo/quickstart.md); pruebas en
  [pruebas §2.11](../../docs/05-gestion/04-pruebas.md).

## Variables de entorno

La referencia es [`.env.example`](.env.example): cada variable lleva un comentario con su significado y su rango, y los
valores que trae son **solo de desarrollo** (los secretos reales nunca entran al repositorio). `scripts/preparar-entorno`
crea el `.env` a partir de él con claves y sales nuevas. Con Docker Compose, `docker-compose.yml` completa las que falten.

El código lee además estas variables, que `.env.example` no trae porque tienen un valor por defecto o son de scripts
y pruebas:

| Variable                                          | Por defecto                                      | Para qué                                                                                    |
| ------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `DB_POOL_PLATAFORMA_MAX`                          | 4 (de 2 a 20)                                    | Conexiones máximas del pool del rol `barberias_plataforma`                                  |
| `ENLACES_LIMITE_POR_MINUTO`                       | 30                                               | Solicitudes por IP y minuto a `/enlaces/accion*` (004)                                      |
| `PUBLICO_VENTANA_MS`                              | 60000                                            | Ventana del límite de la vía pública; las pruebas la acortan                                |
| `NODE_ENV`                                        | sin definir                                      | Con `production` (réplicas de Compose), el backend no arranca con `IA_PROVEEDOR=openrouter` |
| `MEDIR_API`, `MEDIR_RONDAS`, `MEDIR_CONCURRENCIA` | `http://localhost:3000/api/v1`, 10, 50           | `npm run medir:horarios`                                                                    |
| `MEDIR_DB_SUPERUSUARIO`                           | superusuario de desarrollo de Compose            | Scripts de demostración y medición (`demo:*`, `medir:horarios`)                             |
| `SIMULADOR_URL`, `WHATSAPP_SIMULADO_URL`          | `http://localhost:3100`, `http://localhost:3200` | `npm run simulador:modo` y `npm run whatsapp:modo`                                          |
| `PUERTO`                                          | 3100 y 3200                                      | Puerto de los simuladores de pagos y de WhatsApp                                            |
| `POSTGRES_SUPERUSER_PASSWORD`                     | `postgres_dev` (solo desarrollo)                 | Contraseña del superusuario `postgres` del servicio `db` de Compose (no la lee el backend)  |

Y al revés, `DB_PUERTO`, `VITE_SONDEO`, `REDIS_PUERTO`, `RED_SUBRED` y las `IP_*` no las lee el backend: son de
`docker-compose.yml`.

## Referencias

- Plan técnico: [plan de 001](../../specs/001-registro-acceso-barberia/plan.md),
  [plan de 002](../../specs/002-catalogo-citas-cliente/plan.md),
  [plan de 003](../../specs/003-suscripciones-pagos/plan.md),
  [plan de 004](../../specs/004-notificaciones-reprogramacion/plan.md),
  [plan de 005](../../specs/005-asistente-ia-reportes/plan.md),
  [plan de 006](../../specs/006-escalado-cache-balanceo/plan.md),
  [plan de 007](../../specs/007-indicadores-datos-personales/plan.md),
  [plan de 008](../../specs/008-adelanto-reserva-qr/plan.md),
  [plan de 009](../../specs/009-evidencia-calidad/plan.md),
  [plan de 010](../../specs/010-acceso-verificado/plan.md) y
  [plan de 011](../../specs/011-carga-masiva-catalogo/plan.md) · contratos:
  [openapi de 001](../../specs/001-registro-acceso-barberia/contracts/openapi.yaml),
  [openapi de 002](../../specs/002-catalogo-citas-cliente/contracts/openapi.yaml),
  [openapi de 003](../../specs/003-suscripciones-pagos/contracts/openapi.yaml),
  [openapi de 004](../../specs/004-notificaciones-reprogramacion/contracts/openapi.yaml),
  [openapi de 008](../../specs/008-adelanto-reserva-qr/contracts/openapi.yaml),
  [openapi de 010](../../specs/010-acceso-verificado/contracts/openapi.yaml) y
  [openapi de 011](../../specs/011-carga-masiva-catalogo/contracts/openapi.yaml) (los de 005, 006 y 007, en sus
  secciones) · permisos:
  [rbac de 001](../../specs/001-registro-acceso-barberia/contracts/rbac.md),
  [rbac de 002](../../specs/002-catalogo-citas-cliente/contracts/rbac.md),
  [rbac de 003](../../specs/003-suscripciones-pagos/contracts/rbac.md),
  [rbac de 004](../../specs/004-notificaciones-reprogramacion/contracts/rbac.md) y
  [rbac de 008](../../specs/008-adelanto-reserva-qr/contracts/rbac.md).
- Decisiones: [ADR-014 a ADR-021](../../docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
  (frontend, autenticación sin tenant, sistema de diseño, indicador de sesión, carga diferida, período de
  gracia en la renovación, cuenta de cliente en varias barberías y lecturas públicas por enlace), y
  ADR-029 y ADR-030 (caché compartida y balanceo local, funcionalidad 006), ADR-022 a ADR-024 y ADR-031
  (pagos, comprobantes, tareas programadas y administrador de la plataforma, funcionalidad 003), y ADR-013,
  ADR-025, ADR-026 y ADR-032 (notificaciones, eventos, canales y enlaces de acción, funcionalidad 004), ADR-033
  (adelanto de reserva por QR de la barbería, funcionalidad 008), y ADR-027 y ADR-028 (proveedor de IA y contrato
  del asistente, funcionalidad 005), ADR-034 (carga con k6 en contenedor, 009), ADR-035 (dominio propio y CDN,
  revisado por ADR-037), ADR-036 (enlaces de la cuenta por correo, 010) y ADR-037 (demo en una EC2 con Caddy y CD por
  extracción, 009).
- Librerías, versiones, licencias y mediciones: [tecnologias.md](../../docs/02-arquitectura-software/tecnologias.md).
- Imágenes de marca (formato, peso máximo, licencia y autoría): [frontend/public/img/README.md](frontend/public/img/README.md).
