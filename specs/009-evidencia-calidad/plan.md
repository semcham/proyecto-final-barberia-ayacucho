# Implementation Plan: Evidencia de calidad y despliegue

**Branch**: `009-evidencia-calidad` | **Date**: 2026-11-19 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-evidencia-calidad/spec.md` (aclarada el 2026-11-19)

## Summary

009 produce **evidencia medida y guardada** de lo ya construido. No agrega reglas de negocio, tablas ni módulos.

- **US1:** k6 en su imagen oficial, como servicio de Compose, contra Nginx con dos réplicas.
- **US2:** Playwright, axe y Lighthouse en la imagen oficial de Playwright, desde un paquete `e2e/` propio.
- **US3:** un script de arranque (un solo generador en Node con envoltorios para bash y PowerShell) y una semilla
  idempotente **por la API pública**. La carga normal no cambia contraseñas. La demo local usa contraseñas de
  desarrollo documentadas; la demo publicada usa contraseñas al azar en un archivo no versionado, y se reinicia
  recreando solo su propia base (research R04).
- **US4:** la interfaz compilada servida por el mismo Nginx en el 8080, y una tercera instancia agregada con una
  recarga de Nginx.
- **US5:** planes reales con `auto_explain` (sin valores de parámetros), el pool, volúmenes de 52 000, 130 000 y
  260 000 citas sembrados en menos de una hora (con la extrapolación marcada como estimación) y un simulacro
  `pg_dump` / `pg_restore` con la excepción acotada del superusuario.
- **US6:** cobertura, insignia y metas medidas como mediana.
- **US7:** la interfaz y la API **en el mismo origen por un túnel con nombre desde Nginx**, con el proxy y la CDN de
  Cloudflare delante y CD por extracción (pull-based) del artefacto de la CI.
  > **Desviación 2026-12-10 (spec, Desviaciones; ADR-037):** el túnel se sustituye por **una EC2 única con Docker
  > Compose y Caddy** (HTTPS automático, `reverse_proxy` al Nginx del 8080). Cloudflare queda **solo como DNS**, sin
  > proxy ni CDN. El CD sigue siendo por extracción, pero el actualizador corre **en la EC2** (temporizador de systemd
  > o cron) con un token de GitHub de solo lectura y ejecuta `despliegue-aws/desplegar.sh`. La CI no despliega.
- **US8:** el subdominio por barbería resuelto **solo en Nginx**, con una redirección a `/b/slug`.
- **US9 (fase 10, agregada el 2026-12-11; desviación en la spec):**
  - **Parte A, rendimiento:** Lighthouse repetido (mediana de 5): las 4 pantallas en local y solo el catálogo contra
    el dominio. Además, la auditoría de la carga inicial y solo cambios de bajo riesgo en `frontend/`.
  - **Parte B, rediseño:** estilo oscuro elegante con los tokens que ya existen (`frontend/src/styles/tokens.css`) y
    un logo SVG propio con el nombre "Barberías Ayacucho". La paleta de abajo está **aprobada** (2026-12-11) y es el
    tema oscuro, que pasa a ser el tema por defecto. El claro y "sistema" se conservan, y la tipografía no cambia.

Todo lo medido queda en `tecnologia/plataforma-barberias/evidencia/`. Las decisiones están en
[research.md](research.md), de R01 a R14 (R01b: copia de verificación aislada; R14: tiempo de la suite).

## Technical Context

**Language/Version**: TypeScript 5.9.3 (backend NestJS 11 y frontend React 19 con Vite 6) y Node 22. Scripts nuevos
en JavaScript ESM sin dependencias (`node:crypto`, `fetch`) y envoltorios en bash y PowerShell 5.1/7. Escenarios de
k6 en JavaScript. Plantillas de Nginx 1.27.

**Primary Dependencies**: las de siempre, sin cambios en las de producción. Nuevas:
- imágenes `grafana/k6`, `mcr.microsoft.com/playwright` y `cloudflare/cloudflared`, con etiquetas exactas que se
  fijan en cada fase;
  > **Desviación 2026-12-10:** `cloudflare/cloudflared` ya no se usa. En su lugar, la imagen oficial `caddy` (con
  > etiqueta exacta) solo para `caddy validate` en la CI y para la copia de verificación con `tls internal`; en la
  > EC2, Caddy ya está instalado (archivo `despliegue-aws/Caddyfile`).
- en el paquete `e2e/` (de desarrollo): `@playwright/test`, `@axe-core/playwright` y `lighthouse`;
- en el frontend (de desarrollo): `@vitest/coverage-v8`, en la versión que acompaña a `vitest@3.2.7`.

**Storage**: PostgreSQL 16 sin cambios de esquema. Solo `auto_explain` en el archivo de Compose de medición. Archivos
de evidencia en el repositorio.

**Testing**: Jest (unidad, integración con Testcontainers y arquitectura), Vitest, `node --test` para el generador de
`.env`, Playwright para los recorridos y k6 para la carga.

**Target Platform**: Docker Compose en el equipo del responsable (Windows, 8 GB) y GitHub Actions (`ubuntu-latest`).
Publicación de demostración por Cloudflare (plan gratuito) con un túnel.
**Desviación 2026-12-10:** publicación de demostración en una EC2 única de AWS (Ubuntu 24.04, Docker Compose y Caddy),
con el DNS en Cloudflare sin proxy. No es el despliegue objetivo (ALB con varias instancias) ni producción.

**Project Type**: aplicación web (monolito modular más una SPA). 009 agrega herramientas, configuración y evidencia.

**Performance Goals**: las de la spec, medidas y no cambiadas:
- EQ-01: p95 ≤ 800 ms con 50 usuarios y 0 % de 5xx;
- EQ-02: 20 reservas por segundo durante 5 minutos, p95 ≤ 1 500 ms y error técnico < 1 %;
- EQ-03: ≥ 1,6 veces y 0 solicitudes perdidas;
- EQ-22: RPO ≤ 24 h y RTO ≤ 4 h;
- metas de las pruebas frágiles: ≤ 3 s, ≤ 3 s, ≤ 3 s y p95 ≤ 2 s;
- publicación en menos de 15 minutos contados desde el fin de la corrida verde de la CI.

**Constraints**:
- Ningún cambio de comportamiento (FR-001). La única conducta nueva, la de US8, vive en Nginx.
- Ningún secreto en el repositorio ni en la CI.
- No se lee ni se muestra el `.env` del responsable.
- Proveedor de IA falso.
- 8 GB de RAM: Nginx sigue siendo uno solo y los perfiles evitan levantar todo junto. Una demo a la vez.
- **Ningún script toca el proyecto, el `.env` ni el volumen del responsable:** `COMPOSE_PROJECT_NAME` es obligatorio y
  distinto de `plataforma-barberias`, y cada proyecto tiene su propia subred (research R01b).
- Entrega a fines de noviembre: unos 11 días. Hay unas 15,5 h de máquina en local, 7 de ellas en la fase 5, además
  de la espera de la CI (research R14).

**Scale/Scope**: 3 escenarios de carga, 5 recorridos, 4 pantallas × 2 tamaños, 2 barberías de semilla, hasta 260 000
citas de volumen y 11 pruebas frágiles.

## Constitution Check

_GATE: antes del research y otra vez tras el diseño._ Se evaluó contra la constitución **v1.7.1**. **Desde la fase 0
(2026-11-19) rige la v1.7.2**: el responsable aprobó la aclaración PATCH del principio XII, con sus dos aclaraciones de
"Restricciones", y quedó aplicada. Los ✅ "pendientes de aprobación" de XI, XII y "Restricciones" quedan aprobados.
ADR-034 y ADR-035 están aprobados y se aplican en `07-decisiones` en las fases 2 y 7.

| Principio | Antes | Después del diseño | Nota |
| --- | --- | --- | --- |
| I. Seis módulos | ✅ | ✅ | No hay módulos ni dependencias nuevas en `backend/src`. La semilla, la carga y los recorridos usan la API pública, no el código interno |
| II. Cuatro capas | ✅ | ✅ | No se toca `backend/src`. Las pruebas frágiles cambian solo esperas y la forma de medir las metas |
| III. Aislamiento | ✅ | ✅ | La semilla y los datos de carga pasan por la API (RLS y token), sin `BYPASSRLS`. En US8 el host solo produce una redirección a una ruta pública (excepción 1, ADR-021). El backend no lee el host de la solicitud y una prueba de arquitectura lo vigila. Hay prueba de sesión cruzada. El volumen de US5 inserta citas como `barberias_app` con el tenant fijado por `set_config` (RLS con `WITH CHECK`). El simulacro verifica que RLS sigue activa tras restaurar. **Excepción acotada aprobada por el responsable:** el superusuario `postgres` solo dentro del contenedor `db` y solo para el simulacro (ver abajo) |
| IV. Citas sin duplicados | ✅ | ✅ | Sin cambios. La carga de reservas cuenta los 409 aparte |
| V. Pagos | ✅ | ✅ | Solo la pasarela simulada; no se expone por el túnel. **2026-12-10:** tampoco por Caddy en la EC2 (puerto 3100 sin publicar) |
| VI. IA | ✅ | ✅ | `IA_PROVEEDOR=falso` en Compose, el CI y los recorridos |
| VII. Notificaciones | ✅ | ✅ | Sin cambios. Mailpit y WhatsApp simulado no se exponen |
| VIII. Redis | ✅ | ✅ | Sin cambios. La caché de la CDN es solo de estáticos públicos. **2026-12-10:** no hay CDN (Cloudflare solo DNS) |
| IX. Solo web | ✅ | ✅ | Se mide a 360 px y en escritorio |
| X. Pruebas | ✅ | ✅ | Hay pruebas por historia: el generador de `.env`, la prueba de idempotencia de la semilla, los recorridos, la carga con umbrales, la prueba `nginx-publicacion` (sesión cruzada y reservados), la prueba de arquitectura del host y las 11 pruebas frágiles con sus aserciones intactas |
| XI. ADR | ⚠️ | ✅ (pendiente de aprobación) | ADR-034 (k6, cambia R13 de 006) y ADR-035 (publicación, aclara ADR-006) están en **borrador** ([borradores/](borradores/)). Se aprueban en la fase 0 y se aplican en `07-decisiones` en su fase: ADR-034 en la fase 2 y ADR-035 en la fase 7 |
| XII. Ubicación | ⚠️ | ✅ (pendiente de aprobación) | Todo el código nuevo va en `tecnologia/plataforma-barberias/`. En `.github/workflows/`: la cobertura y el trabajo `herramientas` (pruebas de Node, Prettier, ESLint, auditoría y revisión de secretos) caben en "probar" y "verificar". El trabajo manual `e2e` y el `artefacto-frontend` necesitan la **aclaración PATCH 1.7.2** en borrador. No hay despliegue desde la CI. Si la aclaración no se aprueba, esos dos trabajos no se agregan (ver "Contradicciones"). **Desviación 2026-12-10:** se mantiene ✅ con la vía a (ADR-037): el actualizador corre en la EC2 y consulta a GitHub con un token de solo lectura; ningún flujo de `.github/workflows/` despliega ni guarda credenciales. El flujo `despliegue-aws.yml` con runner self-hosted **violaría** XII (un flujo de `.github/workflows/` que despliega), por eso no se versiona |
| Restricciones · Despliegue objetivo AWS | ⚠️ | ✅ (pendiente de aprobación) | La publicación por el túnel no es el despliegue objetivo. La aclaración en borrador lo dice de forma explícita, y ADR-006 no cambia. **Desviación 2026-12-10:** la demo está en AWS, pero en **una EC2 única** con Caddy, sin ALB, sin servidores separados y sin respaldos: sigue sin ser el despliegue objetivo y no se presenta como producción (FR-039 reescrito). ADR-006 no cambia |

**Fase 10 (US9, 2026-12-11), revisión previa.** No hay violaciones:
- I a V, VII y VIII: solo cambia `frontend/` (CSS, SVG y la carga de recursos). No se tocan `backend/src` ni la API.
- VI: las mediciones y los recorridos siguen con `IA_PROVEEDOR=falso`.
- IX: se mide a 360 px y en escritorio, y el área táctil de 44 px no cambia.
- X: las pruebas existentes se mantienen. Se agregan las de los tokens y el contraste (T180), la del foco en el
  frontend (T181), la del tema "sistema" guardado (T184) y la del nombre accesible del logo (T185b), cada una antes
  de su cambio.
- XI: no hace falta un ADR nuevo, porque ADR-016 (tokens propios y Radix, con tema claro y oscuro) se conserva:
  los dos temas siguen existiendo (Q1). El cambio del tema por defecto y la identidad nueva se anotan en ADR-016.
- XII: el script de medición vive en `e2e/` y la evidencia en `evidencia/`.

### Contradicciones con la constitución (aviso antes de seguir)

1. **El trabajo `artefacto-frontend` y el trabajo manual `e2e` en `.github/workflows/`.** Hoy la excepción del
   principio XII dice "instalar, verificar, probar y construir". El trabajo `e2e` es "probar" y el artefacto es parte
   de "construir", pero conservar el artefacto para que otro lo publique puede leerse como el primer paso de un
   despliegue. **No se construyen sin la aclaración PATCH aprobada.** Esa aclaración reemplaza a la enmienda MINOR
   de la versión 1 del borrador, que ya no hace falta porque la CI no publica en ninguna CDN (R09).
2. **La publicación fuera de AWS** frente a "Despliegue objetivo: AWS con ALB". No es una violación si la demo no se
   presenta como el despliegue objetivo. La aclaración de "Restricciones" y ADR-035 lo dejan escrito. **Sin la
   aprobación, US7 no se construye** y se aplica el criterio de corte (FR-040).

### Excepción acotada aprobada por el responsable (2026-11-19)

**Superusuario `postgres` solo para el simulacro de respaldo y restauración (PR22).**

- **Por qué:** con FORCE RLS en todas las tablas de negocio, ningún rol sin `BYPASSRLS` puede respaldar la base
  completa. Con `barberias_owner`, el respaldo sale vacío o parcial.
- **Límites:**
  - solo dentro del contenedor `db` (`docker compose exec db …`);
  - solo en `evidencia/scripts/simulacro-respaldo.*`;
  - nunca en la aplicación, en la semilla, en el volumen ni en ningún script que lea o escriba datos de negocio;
  - no se crea ni se concede ningún rol con `BYPASSRLS`.
- **Comprobación en la CI:** el trabajo `herramientas` falla si `postgres` aparece como usuario de conexión fuera de
  ese script y de la configuración que ya existe.
- **Constitución:** no la viola, porque el principio III regula los roles de la aplicación. Para dejarlo registrado, se
  agrega una frase en "Restricciones" (privacidad y respaldo) en la misma aclaración PATCH en borrador.
- **Detalle:** research R07.

### Aislamiento de la copia de verificación (research R01b)

- **Proyecto:** todo script de 009 que llama a `docker compose` exige `COMPOSE_PROJECT_NAME`, y se niega (código 6) si
  falta o vale `plataforma-barberias`. La copia se crea en una carpeta llamada `barberias-verificacion`.
- **Subredes:** la copia usa `172.29.0.0/24` y la demo publicada `172.30.0.0/24`, con las variables `RED_SUBRED` e
  `IP_*` que ya existen.
  > **Desviación 2026-12-10:** la subred `172.30.0.0/24` de la demo publicada **ya no aplica**: no hay proyecto
  > `barberias-publicacion` en el equipo del responsable. La demo publicada corre en la EC2 con la red de su propio
  > Compose (puerta del puente `172.28.0.1`, ver `04-pruebas.md` §5). La copia de verificación sigue en `172.29.0.0/24`.
- **Antes de la primera medición:** una tarea comprueba que el volumen y la red del responsable no se tocan.

No hay otras contradicciones. **No se cambió la constitución.** Los textos están en
[borradores/enmienda-xii-y-adr-publicacion.md](borradores/enmienda-xii-y-adr-publicacion.md) (versión 2) y
[borradores/adr-034-k6.md](borradores/adr-034-k6.md).

## Project Structure

### Documentation (this feature)

```text
specs/009-evidencia-calidad/
├── spec.md
├── plan.md                 # este archivo
├── research.md             # R01–R14 (con R01b)
├── data-model.md           # evidencia, semilla, escenarios, nombres de host
├── quickstart.md           # validación por historia
├── contracts/
│   ├── comandos.md         # comandos, entradas, salidas y códigos de salida
│   ├── nginx-y-publicacion.md  # 8080, 8081, túnel, CI y actualizador
│   └── evidencia.md        # reglas y criterios 6, 8, 9, 10, 12, 13, 14 → evidencia
├── borradores/
│   ├── enmienda-xii-y-adr-publicacion.md   # aclaración PATCH 1.7.2 y ADR-035 (versión 2)
│   └── adr-034-k6.md
├── checklists/requirements.md
└── tasks.md                # /speckit-tasks (no lo crea este comando)
```

### Source Code (repository root)

```text
tecnologia/plataforma-barberias/
├── herramientas.eslint.config.mjs · .prettierignore   # ESLint y Prettier de las carpetas nuevas (sin evidencia/)
├── scripts/                         # US3 (nuevo)
│   ├── preparar-entorno.mjs         # generador único (node:crypto), con --subred
│   ├── preparar-entorno.sh / .ps1   # envoltorios (Node del equipo o imagen node:22)
│   ├── lib/proyecto.mjs / .sh / .ps1 # guardián de COMPOSE_PROJECT_NAME (código 6)
│   └── test/ (preparar-entorno y guardián; node --test)
├── semilla/                         # US3 (nuevo); la usan US1, US2, US5 y US7
│   ├── datos.json · README.md (cuentas de la demo LOCAL, con contraseñas de desarrollo)
│   ├── cargar-semilla.mjs (--modo local|publicacion, --reiniciar-contrasenas)
│   ├── volumen.mjs · volumen.sql · volumen.sh / .ps1   # US5: barberías por la API y citas por conjuntos como barberias_app
│   ├── reiniciar-publicacion.sh / .ps1   # US7: recrea solo la base del proyecto barberias-publicacion
│   └── lib/ (cliente de la API, lectura de Mailpit, idempotencia, contraseñas al azar)
├── carga/                           # US1 y US4 (nuevo)
│   ├── escenarios/{catalogo,horarios,reserva}.js · lib/
│   ├── medir.sh / .ps1
│   └── escalado/agregar-instancia.sh / .ps1
├── e2e/                             # US2 y US8 (nuevo, paquete propio)
│   ├── package.json · package-lock.json · playwright.config.ts
│   ├── recorridos/*.spec.ts · calidad-web/ (axe y Lighthouse) · informe-filtrado.mjs
│   └── estabilidad.sh / .ps1
├── evidencia/                       # resultados medidos (R01); **/no-versionado/ fuera de git
│   ├── carga/ e2e/ accesibilidad/ rendimiento-web/ base-de-datos/ cobertura/ pruebas-fragiles/ despliegue/
│   └── scripts/ (registrar-entorno, revisar-secretos, extraer-planes, pool, simulacro-respaldo, guardar-cobertura, evidencia-despliegue, test/)
├── publicacion/                     # US7 (nuevo)
│   ├── cloudflared/config.yml       # reglas de entrada, sin identificadores
│   ├── actualizador/actualizar.mjs  # CD por extracción (pull-based)
│   ├── levantar.sh / .ps1           # proyecto -p barberias-publicacion y subred 172.30; comprueba que la demo local no corre
│   ├── red-publicacion.env          # RED_SUBRED=172.30.0.0/24 y las IP fijas (sin secretos)
│   ├── publicacion.env.example      # nombres sin valores
│   ├── cuentas-publicadas.example.json  # forma del archivo de cuentas, con marcadores "<generada>"
│   ├── test/ (gitignore, actualizador; node --test)
│   └── secretos/                    # NO versionado (.gitignore): tunel.json (nombre fijo) y cuentas-publicadas.json
├── nginx/
│   ├── templates/default.conf.template   # +1 línea: include upstream-extra (US4)
│   ├── templates/web.conf.template       # 8080 (US4, nuevo)
│   ├── templates/publicacion.conf.template # 8081, real_ip y US8 (US7 y US8, nuevo)
│   └── upstream-extra/.gitkeep
├── docker-compose.yml               # servicios con perfiles: semilla, k6, e2e, preparar-frontend, backend-3; nginx 8080 y volúmenes
├── docker-compose.medicion.yml      # US5 (nuevo): auto_explain con log_parameter_max_length=0
├── docker-compose.publicacion.yml   # US7 (nuevo)
├── backend/
│   ├── test/integration/escalado/web-estaticos.spec.ts       # US4 (nuevo)
│   ├── test/helpers/nginx-web.ts                             # US4 (nuevo)
│   ├── test/integration/escalado/nginx-publicacion.spec.ts   # US7 y US8 (nuevo)
│   ├── test/helpers/nginx-publicacion.ts                     # US7 (nuevo)
│   ├── test/architecture/sin-host.spec.ts                    # US8 (nuevo; patrones acotados a la solicitud)
│   ├── test/helpers/medir-meta.ts                            # US6 (nuevo; mediana y COBERTURA=1)
│   ├── test/integration/** (11 pruebas frágiles)            # US6: márgenes y medianas
│   └── package.json                 # US6: test:cobertura
└── frontend/package.json            # US6: test:cobertura y @vitest/coverage-v8
.github/workflows/plataforma-barberias.yml   # US3 (trabajo herramientas, que cada fase amplía), US6 (cobertura), US2 (e2e manual) y US7 (artefacto)
tecnologia/plataforma-barberias/.gitignore   # US2: evidencia/**/no-versionado/; US7: publicacion/publicacion.env, publicacion/secretos/ y **/cuentas-publicadas.json (comprobado en el CI con git check-ignore)
```

> **Desviación 2026-12-10 (árbol de US7):** en lugar de `publicacion/` (con `cloudflared/config.yml`, `levantar`,
> `red-publicacion.env` y `secretos/tunel.json`), `publicacion.conf.template` (8081) y `docker-compose.publicacion.yml`,
> la US7 se apoya en la carpeta que ya existe:
>
> ```text
> tecnologia/plataforma-barberias/despliegue-aws/
> ├── Caddyfile                    # raíz → reverse_proxy 127.0.0.1:8080; www → 301 a la raíz (ya versionado)
> ├── docker-compose.aws.yml       # override: nginx solo en 127.0.0.1:8080, db y redis sin puertos (ya versionado)
> ├── desplegar.sh                 # rsync, config -q, preparar-frontend, up -d y salud (ya versionado; T145b lo endurece)
> ├── nginx/web.conf.template      # override solo de la EC2 con set_real_ip_from (T137, adaptada)
> ├── actualizador/                # CD por extracción en la EC2: script + unidad y temporizador de systemd (T135, T142)
> ├── aws.env.example              # solo nombres (SMTP_AWS_*, token de GitHub), sin valores (T139)
> ├── cuentas-publicadas.example.json
> └── test/                        # pruebas de Node y de configuración (T136b)
> ```
>
> No hay `tunel.json` ni credencial del túnel. Los secretos (token de GitHub, SMTP y cuentas publicadas) viven en la
> EC2, fuera del repositorio. `.github/workflows/despliegue-aws.yml` no se versiona.

**Structure Decision**: todo el código y la evidencia nuevos van en `tecnologia/plataforma-barberias/` (principio
XII). `backend/src` y `frontend/src` **no cambian**: la única excepción posible son las correcciones de accesibilidad
que exija axe en US2, y esas no pueden cambiar el comportamiento. No hacen falta reglas nuevas de
dependency-cruiser: no hay módulos ni dependencias nuevas. US8 agrega una prueba de arquitectura en Jest
(`test:arch`) que prohíbe leer el host **de la solicitud** en `backend/src` (sin falsos positivos por el `host` de
SMTP), y PR14 sigue igual. Las carpetas nuevas (`scripts/`, `semilla/`, `carga/`, `e2e/`, `publicacion/` y
`evidencia/scripts/`) pasan por Prettier, ESLint y sus pruebas de Node en el trabajo `herramientas` de la CI. `e2e/`
pasa además por una auditoría de dependencias.

## Fases (una por commit; cada una con su CI en verde)

| Fase | Historia | Entregables | Documentos que actualiza en **su** commit | Verificación |
| --- | --- | --- | --- | --- |
| 0 | Gobierno | Revisión del responsable de la aclaración PATCH 1.7.2 (que incluye la frase del superusuario solo para el respaldo), ADR-034 y ADR-035. Al aprobarlos, solo con aviso: la constitución y la plantilla del plan. **Los ADR no se aplican aquí:** ADR-034 se aplica en la fase 2 y ADR-035 en la fase 7 | Constitución (Sync Impact Report), `plan-template.md` y los borradores (estado) | Revisión del responsable |
| 1 | US3 | `scripts/preparar-entorno.*`, `semilla/` en el modo local (idempotente, sin cambiar contraseñas), el servicio `semilla`, el guardián de `COMPOSE_PROJECT_NAME`, `revisar-secretos`, la configuración de Prettier y ESLint de las carpetas nuevas y el trabajo `herramientas` de la CI | README raíz y de la plataforma (arranque en bash y PowerShell, cuentas de demostración), `04-pruebas`, `trazabilidad` y `02-backlog` | Prueba del generador, segunda carga de la semilla con 0 creadas, CI en verde, y SC-001 con el cronómetro del responsable |
| 2 | US1 | `carga/`, el servicio `k6` y 3 resultados medidos | `04-pruebas` (PR01, PR02), `08-escenarios` (EQ-01, EQ-02 con su cifra y su enlace), `despliegue §2.1`, `tecnologias`, ADR-034 aplicado, `trazabilidad` y README | 3 carpetas en `evidencia/carga/` y CI en verde |
| 3 | US2 | `e2e/`, 5 recorridos, axe y Lighthouse, el trabajo `e2e` manual (si se aprobó la aclaración), 5 corridas locales y 3 en el CI | `04-pruebas` (PR23, PR29, PR30, evaluación de estabilidad), `08-escenarios` (AC05, AC06), `tecnologias`, `trazabilidad` y README | 5 + 3 corridas y 16 informes |
| 4 | US4 | `web.conf.template` (`WEB_PUERTO`), `preparar-frontend`, `include upstream-extra`, `backend-3`, la medición de PR03 (PR02 se cita de US1) y Lighthouse otra vez contra el 8080 | `despliegue §2.1, §4.1, §8`, `08-escenarios` (EQ-03), C4 Nivel 2, `trazabilidad` y README | `balanceador` en verde, cabeceras con `curl` y PR03 medido |
| 5 | US6 | Cobertura (CI y local), insignia, 11 pruebas frágiles y medianas | `04-pruebas` (cobertura, tabla de pruebas frágiles con el valor anterior, el nuevo y el motivo), `trazabilidad` y README (insignia) | 3 corridas completas seguidas sin fallas de tiempo y la CI en verde |
| 6 | US5 | `docker-compose.medicion.yml` (sin parámetros), planes, pool, volúmenes de 52 000, 130 000 y 260 000 citas (< 1 h, con la extrapolación) y simulacro PR22 (superusuario solo en `db`) | `multi-tenancy-y-datos` (pool, respaldo y lo no construido), `despliegue §6, §8`, `08-escenarios` (EQ-22), `04-pruebas` (PR22) y `trazabilidad` | Acta del simulacro y planes guardados |
| 7 | US7 | `docker-compose.publicacion.yml`, `publicacion.conf.template`, `publicacion/` (con `levantar` y el ejemplo de las cuentas), el modo `--modo publicacion` de la semilla y `reiniciar-publicacion`, las reglas de `.gitignore` con su comprobación en el CI, el trabajo `artefacto-frontend` y la evidencia del despliegue | `despliegue` (nueva §2.3, publicación de demostración, y §5 HTTPS), `seguridad-y-privacidad` (túnel, IP real, lo no expuesto, datos fuera del país), C4 Niveles 1 y 2 (Cloudflare), ADR-035 aplicado, `05-riesgos`, `trazabilidad` y README (limitaciones) | Dominio con HTTPS, `cf-cache-status: HIT` y una publicación medida |
| 8 | US8 | Subdominio en `publicacion.conf.template`, reglas `*` del túnel, `nginx-publicacion.spec.ts`, `sin-host.spec.ts` y un recorrido | `multi-tenancy-y-datos` (el host no es tenant), `seguridad-y-privacidad`, `despliegue`, `api-rest` (nota de los subdominios), `trazabilidad` y README | Pruebas de integración y de arquitectura en verde y subdominio publicado |
| 7 y 8 · desviación 2026-12-10 | US7 y US8 | Fase 7: `despliegue-aws/` (Caddyfile validado, override de Nginx con IP real, `desplegar.sh` endurecido, actualizador con temporizador en la EC2) en lugar del túnel. Fase 8: el comodín exige reto DNS-01 en Caddy con el plugin de Cloudflare y un token de API | Los mismos documentos, con EC2, Caddy y Cloudflare solo DNS en lugar de túnel y CDN; ADR-035 revisado y ADR-037 | Fase 7: dominio con HTTPS, redirecciones, `version.json` y una publicación medida; **sin** `cf-cache-status` (CDN no cumplida) |
| 9 | Cierre | Solo estados y totales | `trazabilidad`, `03-requisitos` (si aplica), `06-mvp`, `03-sdd-spec-kit`, `07-guion`, `02-backlog`, `spec.md` (estado y desviaciones) y `tasks.md` | Totales de la última corrida completa |
| 10 · ampliación 2026-12-11 | US9 | Parte A: el script de Lighthouse repetido (`performance` y `accessibility`), la línea base local (4 pantallas) y del dominio (solo el catálogo), la auditoría de la carga inicial, la investigación del catálogo en escritorio, los cambios de bajo riesgo y la medición posterior. Parte B: la paleta aprobada en `tokens.css` (tema oscuro por defecto; claro y "sistema" conservados), la revisión de los colores sueltos, la prueba de tokens y contraste, el logo y el favicon nuevos, y las capturas de antes y después | `04-pruebas` (PR29, PR30, antes y después), `08-escenarios` (AC05 y AC06), ADR-016 (nota de la identidad nueva y del tema por defecto), `frontend/public/img/README.md` (autoría del logo), `trazabilidad`, los dos README y `spec.md` | Medianas de 5 guardadas antes y después, axe en 0 en los dos temas, contraste AA, las pruebas en verde con la cobertura sin bajar, y la CI en verde. **Dos pushes** completos y verdes (ver abajo) |

**Fase 10 en dos pushes (análisis H5).** Cada push a `main` se publica solo en la EC2 por el actualizador. Por eso la
fase 10 se sube en **dos pushes completos y en verde**, y **nunca** con el diseño a medias:

1. **Push A, rendimiento:** solo la parte A (T170 a T178), con su suite, su cobertura, sus documentos y su revisión.
   No lleva ninguna prueba de la parte B, porque T180 falla hasta T184 y dejaría la CI en rojo. Después del push y
   de comprobar `version.json`, se mide el catálogo en el dominio.
2. **Push B, rediseño:** la parte B entera (T179 a T187, con T183 y T183b aprobadas): la paleta en todos los tokens,
   el tema por defecto, el logo y el favicon juntos. Igual: suite, cobertura, documentos, revisión, push y medición
   del dominio.

Si la parte B no se termina, no se sube nada de ella: el push A queda como entrega y lo no construido se registra como
desviación.

**Orden de recorte** (spec): US8, luego US7, US5, US6 y US4. El orden de construcción es el inverso, así lo que se
recorta es lo último. US1, US2 y US3 no se recortan. Las dependencias y el efecto de cada recorte están en el
research R13. **Si se recorta US6**, una CI roja en las fases 6 a 8 solo se acepta si la falla es de una de las 11
pruebas frágiles, pasa sola en local y pasa al relanzar la corrida (R13, análisis M1).

**Cada fase, además:**
- amplía el trabajo `herramientas` de la CI con sus pruebas de Node y sus carpetas nuevas (Prettier y ESLint);
- ejecuta `revisar-secretos` sobre `evidencia/` antes del commit;
- verifica en local solo lo que toca y deja la suite completa a la CI, salvo las fases 5 y 9 (R14).

## Tiempo de suite y espera de la CI (research R14)

| Fase | Total local aproximado | Suite completa local |
| --- | --- | --- |
| 0 | 0 h | No |
| 1 · US3 | 0,5 h | No (la CI) |
| 2 · US1 | 1 h | No (la CI) |
| 3 · US2 | 1,5 h | No (la CI) |
| 4 · US4 | 1 h (`escalado` y `test:arch`, PR03 y Lighthouse contra el 8080) | No |
| 5 · US6 | **7 h** (11 pruebas solas × 3, 3 suites completas, cobertura de integración aparte sin metas) | Sí |
| 6 · US5 | 1,5 h (volumen < 1 h) | No (la CI) |
| 7 · US7 | 1 h | No |
| 8 · US8 | 0,5 h | No |
| 9 · Cierre | 1,5 h | Sí |
| 10 · US9 | 4 h (Lighthouse: 4 pantallas × 2 configuraciones × 5 corridas, en tema oscuro, antes y después, en local; axe en los dos temas; 10 corridas del catálogo contra el dominio por medición, tres veces: línea base, tras el push A y tras el push B) más la suite completa y la cobertura dos veces (una por push) | Sí, antes de cada push |

- **Total:** unas 15,5 h de máquina en local, más 10 esperas de la CI. La duración de la CI se mide en la fase 1.
- **En paralelo con la espera de la CI** se puede escribir la fase siguiente (la 1 con la 2, la 2 con la 3, la 4 con
  las pruebas de la 5, y la 6 con la viabilidad de la 7). No se hace push de la fase N+1 hasta que la N esté en
  verde.
- **Nunca** se mide (k6, Lighthouse, PR03, volumen) mientras corre una suite: comparten la CPU.

## Fase 10: auditoría del diseño actual (2026-12-11, solo lectura del código)

- **Tokens ya centralizados:** `frontend/src/styles/tokens.css` define todos los colores, la tipografía, el
  espaciado, los radios, las sombras y el foco. Cada color se declara una vez con `light-dark(claro, oscuro)`. Los
  **49 módulos CSS** de `src/` y `global.css` no escriben ningún color hex, `rgb()` ni `hsl()`: solo usan variables. Por eso el
  rediseño cambia los valores de los tokens, no las pantallas una por una (FR-054 ya se cumple en los módulos CSS).
- **Identidad actual:** marfil y azul noche con acento dorado (rediseño de 2026-11). Hay tema claro, oscuro y
  "sistema", con el conmutador `ConmutadorTema` y `src/tema.ts`. El oscuro de hoy es **azul noche** (`#0b1b3a`), no
  carbón.
- **Colores fuera de los tokens (excepciones que el rediseño revisa):**
  - `src/components/marca/IlustracionBarberia.tsx`: 6 paradas de degradado (`#fff`, `#000`, `#f1ece4`, `#a9a39a`);
  - `public/favicon.svg`: dorado `#e2b462` a `#b98a3a` y trazo `#1a1209`;
  - `index.html`: `theme-color` `#f7f3ec` (claro) y `#0f0d0b` (oscuro);
  - `tokens.css`: los iconos en CSS (`--icono-select`, `--icono-casilla`) llevan el color dentro del SVG, porque no
    admiten variables;
  - `--color-fondo-qr: #ffffff`, fijo a propósito: el lector de QR necesita fondo claro.

  En los `*.tsx` de `src/`, la única excepción encontrada son las paradas de `IlustracionBarberia.tsx`; el QR toma su
  fondo del token. La prueba de T180 recorre también `src/**/*.tsx` con esa lista de excepciones, que T182 confirma.
- **Tipografía:** Fraunces (títulos) e Inter (cuerpo), variables y locales (`@fontsource-variable` 5.3.0, importadas
  en `src/main.tsx`), sin servicios externos. La precarga de fuentes es una de las causas que la auditoría de la
  parte A debe medir.
- **Logo:** `src/components/Logo.tsx`, el icono "tijeras" de `Icono.tsx` dentro de un sello, más el texto "Barberías
  Ayacucho" (solo para lectores de pantalla en la variante compacta).
- **Pruebas que dependen de colores o del logo:** en `frontend/test/` no hay ninguna aserción sobre colores hex ni
  sobre `tokens.css`, ni sobre el texto del logo. Se vuelve a comprobar en T185.
- **Rendimiento:** las páginas ya se cargan en diferido por ruta (`lazy()` en `src/routes.tsx`). La parte A mide
  qué falta (tamaño de los trozos, fuentes, imágenes y peticiones), en lugar de suponerlo.

## Paleta aprobada (fase 10)

> **APROBADA por el responsable el 2026-12-11** (spec, Q3), tal como se propuso. Solo se ajusta si el responsable lo
> pide después; en ese caso se vuelve a medir el contraste y se anota el cambio aquí. Es el **tema oscuro**, que pasa
> a ser el tema por defecto (Q1).
>
> Estilo oscuro elegante: carbón cálido casi negro, superficies un tono más claras, dorado viejo como acento y cobre
> solo decorativo. Contraste calculado con la fórmula de WCAG 2.x (luminancia relativa), con los valores hex de la
> tabla. Al aplicarla (T184), se vuelve a medir con la prueba de T180.

| Función | Token | Valor | Par medido | Contraste | Mínimo WCAG AA |
| --- | --- | --- | --- | --- | --- |
| Fondo | `--color-fondo` | `#0e0d0c` | — | — | — |
| Superficie (tarjetas) | `--color-superficie` | `#171513` | — | — | — |
| Superficie elevada | `--color-superficie-elevada` | `#211e1a` | — | — | — |
| Superficie hundida y menú | `--color-superficie-hundida`, `--color-menu` | `#0a0908` | — | — | — |
| Borde decorativo | `--color-borde` | `#2e2a25` | decorativo | — | sin mínimo |
| Borde fuerte | `--color-borde-fuerte` | `#453f37` | decorativo | — | sin mínimo |
| Borde de control | `--color-borde-control` | `#7d7366` | sobre fondo / superficie / elevada | 4,18 / 3,92 / 3,57:1 | 3:1 (1.4.11) |
| Texto | `--color-texto` | `#f3eee6` | sobre fondo / superficie / elevada | 16,81 / 15,77 / 14,37:1 | 4,5:1 |
| Texto suave | `--color-texto-suave` | `#c9c0b3` | sobre superficie / elevada | 10,12 / 9,23:1 | 4,5:1 |
| Texto tenue (y placeholder) | `--color-texto-tenue` | `#a39887` | sobre fondo / superficie / elevada | 6,84 / 6,42 / 5,85:1 | 4,5:1 |
| Texto del menú | `--color-menu-texto` | `#c9c0b3` | sobre menú `#0a0908` | 11,06:1 | 4,5:1 |
| Acento dorado (relleno y borde) | `--color-acento` | `#c9a45c` | sobre fondo / superficie | 8,27 / 7,76:1 | 3:1 (componente) |
| Acento al pasar el cursor | `--color-acento-hover` | `#d8b672` | texto `#14110d` encima | 9,73:1 | 4,5:1 |
| Acento activo | `--color-acento-activo` | `#b08d47` | texto `#14110d` encima | 6,05:1 | 4,5:1 |
| Texto sobre el acento | `--color-acento-texto` | `#14110d` | sobre `#c9a45c` | 8,02:1 | 4,5:1 |
| Enlace | `--color-enlace` | `#e3c27f` | sobre superficie / elevada | 10,66 / 9,71:1 | 4,5:1 |
| Cobre (solo decorativo: filetes, ilustración y logo) | `--color-cobre` (nuevo) | `#b87333` | sobre fondo / superficie | 5,12 / 4,80:1 | 3:1 si es gráfico; no se usa para texto pequeño |
| Éxito | `--color-exito` / `--color-exito-fondo` | `#7cc9a5` / `#12261d` | texto sobre su fondo / sobre superficie | 8,14 / 9,33:1 | 4,5:1 |
| Aviso | `--color-aviso` / `--color-aviso-fondo` | `#e9b44c` / `#2a2110` | texto sobre su fondo / sobre superficie | 8,39 / 9,62:1 | 4,5:1 |
| Error | `--color-error` / `--color-error-fondo` | `#f28b81` / `#2d1513` | texto sobre su fondo / sobre superficie | 7,15 / 7,62:1 | 4,5:1 |
| Botón de peligro | `--color-peligro` / `--color-peligro-texto` | `#f28b81` / `#1f0b09` | texto sobre el relleno | 7,91:1 | 4,5:1 |
| Foco | `--color-foco` | `#f0cd7a` | sobre fondo / superficie / elevada | 12,68 / 11,90 / 10,84:1 | 3:1 (1.4.11 y 2.4.7) |
| Deshabilitado | `--color-deshabilitado-texto` / `--color-deshabilitado-fondo` (nuevos) | `#7a7165` / `#1c1a17` | texto sobre su fondo | 3,62:1 | exento (WCAG 1.4.3); se acompaña de `aria-disabled` o `disabled` |

Notas de la paleta:

- **El aviso y el acento son los dos dorados.** Los estados nunca se comunican solo por el color: cada aviso lleva
  icono y texto (WCAG 1.4.1). La paleta se aprobó así; el aviso solo pasa a ámbar si el responsable lo pide.
- **Temas (Q1):**
  - la tabla es el **lado oscuro** de cada `light-dark(claro, oscuro)` de `tokens.css`;
  - el **lado claro conserva sus valores actuales**: no hay paleta clara nueva ni hace falta otra aprobación;
  - los tokens que hoy valen lo mismo en los dos temas (acento, foco, texto del menú, velo de marca) pasan a
    `light-dark(valor actual, valor aprobado)`, y T180 mide el contraste de los dos lados;
  - el tema por defecto pasa a ser el oscuro: el guion de `index.html` y `src/tema.ts` dan "oscuro" sin preferencia
    guardada, y "sistema" sigue como opción del conmutador;
  - **"sistema" se guarda como valor propio** (análisis H2): hoy elegirlo borra la preferencia, y "sin preferencia"
    pasará a significar oscuro. Si no se guardara, quien elige "sistema" vería oscuro al recargar.
- **Tipografía:** no cambia (Q4): Fraunces (títulos) e Inter (cuerpo), locales.
- **Logo:** un emblema propio en SVG (por ejemplo, una navaja recta y un peine cruzados dentro de un sello con filete
  de cobre) con el nombre **"Barberías Ayacucho"** (Q2) en Fraunces. **Es una idea, no un diseño cerrado**, y debe ser
  original (FR-056): no se parte de ningún logo existente. El boceto (T182) se revisa en T183b, y su nombre accesible
  se prueba primero en T185b.
- Los valores salen del cálculo de contraste, no de una revisión visual. El responsable los aprobó con la tabla;
  la revisión en pantalla queda en T183b (boceto del logo) y T194 (celular real).

### Paleta aprobada: tokens derivados (anexo, pendiente de revisión del responsable)

> **Derivados, no aprobados todavía** (análisis H1, 2026-12-11). La paleta aprobada daba valor a 26 de los 58 tokens
> de color de `tokens.css`. Este anexo deriva el **lado oscuro** de otros 22, con la misma familia y los mismos
> criterios: carbón cálido, dorado viejo y estados con la intensidad de la paleta aprobada. Los 10 restantes quedan
> como excepciones declaradas. El responsable lo revisa en **T183**, y T184 no se aplica sin esa revisión.
>
> El contraste se calcula con la fórmula de WCAG 2.x. "Decorativo" significa que el token no lleva texto ni es el
> único límite de un control, así que WCAG no le exige mínimo; aun así se anota su contraste. El lado claro de
> todos estos tokens conserva su valor actual (Q1).

**Menú lateral del panel** (en el tema oscuro, un tono más oscuro que el contenido, como hoy):

| Token | Valor oscuro | Par medido | Contraste | Mínimo |
| --- | --- | --- | --- | --- |
| `--color-menu-borde` | `#221f1b` | sobre el menú `#0a0908` | 1,21:1 | decorativo |
| `--color-menu-texto-fuerte` | `#f3eee6` | sobre el menú / la tarjeta / el hover | 17,23 / 15,77 / 15,34:1 | 4,5:1 |
| `--color-menu-hover` | `#1a1815` | texto del menú `#c9c0b3` encima | 9,85:1 | 4,5:1 |
| `--color-menu-grupo` (etiquetas de grupo) | `#9c9283` | sobre el menú | 6,49:1 | 4,5:1 |
| `--color-menu-activo` | `#c9a45c` (el acento) | sobre el menú | 8,48:1 | 3:1 (componente) |
| `--color-menu-activo-texto` | `#14110d` | sobre el activo | 8,02:1 | 4,5:1 |
| `--color-menu-tarjeta` (nombre de la barbería) | `#171513` | texto fuerte encima | 15,77:1 | 4,5:1 |

**Superficies, enlaces y acento:**

| Token | Valor oscuro | Par medido | Contraste | Mínimo |
| --- | --- | --- | --- | --- |
| `--color-cabecera` (barra superior) | `#171513` (= superficie) | sobre el fondo | 1,07:1 | decorativo; el texto usa `--color-texto` (15,77:1) |
| `--color-velo` (detrás de los modales) | `rgb(5 4 3 / 0.72)` | — | — | decorativo |
| `--color-enlace-hover` | `#f0d49b` | sobre superficie / elevada | 12,66 / 11,54:1 | 4,5:1 |
| `--color-acento-suave` (opción elegida, círculos de icono) | `#2a2418` | texto / enlace / aviso encima | 13,33 / 9,01 / 8,14:1 | 4,5:1 |
| `--color-acento-borde` | `#8f7543` | sobre superficie / sobre acento suave | 4,16 / 3,51:1 | 3:1 frente a la superficie |
| `--color-acento-brillo` | `rgb(201 164 92 / 0.06)` | — | — | decorativo |
| `--color-brillo-boton` | `rgb(255 255 255 / 0.3)` (sin cambio) | — | — | decorativo |

**Foco:**

| Token | Valor oscuro | Par medido | Contraste | Mínimo |
| --- | --- | --- | --- | --- |
| `--color-foco-fuerte` (anillo interior de 2 px) | `#f5d995` | sobre fondo / superficie / elevada / menú / hover del menú / acento suave | 14,09 / 13,22 / 12,05 / 14,44 / 12,86 / 11,17:1 | **3:1** (WCAG 1.4.11 y 2.4.7) |
| Halo de `--anillo-foco` | `rgb(240 205 122 / 0.4)` (el foco aprobado `#f0cd7a`) | — | — | decorativo; el 3:1 lo da el anillo interior |

El anillo rodea el control por fuera, así que su contraste se mide contra lo que lo rodea (fondo, superficie,
menú), no contra el relleno del botón. Sobre un botón dorado, el anillo claro y el halo lo separan del fondo.

**Estados:**

| Token | Valor oscuro | Par medido | Contraste | Mínimo |
| --- | --- | --- | --- | --- |
| `--color-neutro` | `#bdb5a8` | sobre su fondo / sobre superficie | 7,89 / 8,97:1 | 4,5:1 |
| `--color-neutro-fondo` | `#24211d` | — | — | — |
| `--color-neutro-borde` | `#5a534a` | sobre superficie | 2,40:1 | decorativo |
| `--color-exito-borde` | `#3f7d62` | sobre superficie | 3,75:1 | decorativo |
| `--color-aviso-borde` | `#8a6a2a` | sobre superficie | 3,62:1 | decorativo |
| `--color-error-borde` | `#8f4a42` | sobre superficie | 2,80:1 | decorativo |
| `--color-peligro-hover` | `#f5a59c` | texto de peligro `#1f0b09` encima | 9,68:1 | 4,5:1 |

Los bordes de estado son decorativos porque cada estado lleva texto e icono (WCAG 1.4.1) con su color de texto, que
sí cumple 4,5:1. Si alguno pasara a ser el único límite de un control, tendría que subir a 3:1 (hoy no lo es).

**Excepciones declaradas (10 tokens, no se rigen por la tabla de contraste):**

| Tokens | Motivo | Qué pasa en la fase 10 |
| --- | --- | --- |
| `--color-fondo-qr` | El lector de QR necesita fondo blanco en los dos temas | Sigue en `#ffffff` |
| `--color-ilustracion-claro`, `-rojo`, `-madera`, `-madera-clara`, `-metal` (5) | Solo decorativos, sin texto encima | Conservan su valor. T182 propone si cambian con el logo nuevo |
| `--color-marca-velo`, `-velo-suave`, `-transparente`, `-fondo` (4) | Velo del panel de marca sobre una imagen: el contraste depende de la imagen, no del token | Conservan su valor (azul noche). T182 anota si conviene llevarlos a carbón para que combinen con el tema oscuro; cambiarlos pide la aprobación del responsable |

**Iconos en CSS** (`--icono-select` e `--icono-casilla`): llevan el color dentro del SVG y `light-dark()` no admite
imágenes. En T184 se resuelven con dos valores por tema (selector de `data-theme` y la consulta del esquema de
color). La marca de la casilla pasa a `#14110d` sobre el dorado (8,02:1) en el tema oscuro.

## Tareas del responsable (no las hace el agente)

- **Fase 0:** aprobar o corregir la aclaración PATCH del principio XII, ADR-034 y ADR-035.
- **Todas las fases:** commit y push de cada fase y revisión de la CI.
- **US3:** probar el README en una copia limpia en bash (Linux o WSL) y en PowerShell, con cronómetro (SC-001).
- **US2:** lanzar 3 veces el trabajo manual `e2e` en GitHub; revisar a ojo las correcciones de accesibilidad.
- **US7, fuera del repositorio:**
  - crear el túnel con nombre y guardar sus credenciales como `publicacion/secretos/tunel.json` (nombre fijo);
  - crear `publicacion/publicacion.env` con el token de GitHub de grano fino y solo lectura;
  - crear en Cloudflare los registros DNS proxied (raíz y `www`), activar "Always Use HTTPS" y revisar el Universal
    SSL;
  - levantar la demo publicada y ejecutar la semilla en el modo publicación, que genera las contraseñas al azar en
    `publicacion/secretos/cuentas-publicadas.json`. Compartirlas por su cuenta con quien evalúa y reiniciarlas con
    `reiniciar-publicacion` cuando haga falta;
  - dejar el equipo encendido durante la demostración.
  - El agente nunca ve, escribe ni pide esos valores, ni lee `cuentas-publicadas.json`.
- **US8:** agregar en Cloudflare el registro comodín `*` y la regla del túnel.

> **Desviación 2026-12-10: pasos manuales del responsable con la vía real** (sustituyen a los de US7 y US8 de arriba,
> que se conservan como texto original):
>
> - **US7, en la EC2 y fuera del repositorio:**
>   - crear el token de GitHub de grano fino, de solo lectura y limitado a este repositorio, y guardarlo en la EC2 en
>     un archivo propio con permisos `600`, separado del `.env` de la aplicación;
>   - instalar en la EC2 la unidad y el temporizador de systemd (o la entrada de cron) del actualizador;
>   - mantener en Cloudflare los registros A de la raíz y `www` **solo DNS** (sin proxy) y revisar que Caddy renueve
>     el certificado;
>   - revisar el grupo de seguridad (80 y 443 abiertos; 22 solo desde su IP);
>   - ejecutar la semilla en el modo publicación en la EC2 y compartir las cuentas por su cuenta;
>   - ya no hace falta dejar su equipo encendido: la EC2 está siempre encendida (y cuesta mientras lo esté).
>   - El agente nunca ve, escribe ni pide esos valores.
> - **US8:** registro comodín `*` en Cloudflare (solo DNS), un token de API de Cloudflare limitado a editar la zona,
>   guardado en la EC2, y Caddy compilado con el plugin de Cloudflare para el reto DNS-01.

- **US9 (fase 10):**
  - Q1 a Q6 respondidas y paleta aprobada el 2026-12-11;
  - revisar el anexo de tokens derivados (T183) y el boceto del logo (T183b), viéndolos en pantalla;
  - commit y **dos pushes** (A, rendimiento; B, rediseño), cada uno con la CI en verde. Cada push se publica solo en
    la EC2 por el actualizador;
  - revisión visual en un celular real (T194).
  - Ya no hace falta que mida nada con su cuenta: en producción solo se mide el catálogo, sin cuenta (Q5).

## Documentos de `docs/` que se actualizan (a lo largo de las fases; la fase 9 solo cambia estados y totales)

- `docs/trazabilidad.md`: la fila de 009, por fase.
- `docs/05-gestion/04-pruebas.md`: PR01, PR02, PR03, PR22, PR23, PR29 y PR30; cobertura; estabilidad de E2E; la tabla
  de las pruebas frágiles; los totales.
- `docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md`: EQ-01, EQ-02, EQ-03 y EQ-22, y AC05 y AC06, con
  la cifra medida y su enlace.
- `docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`: ADR-034 y ADR-035 (tras la aprobación).
- `docs/02-arquitectura-software/despliegue-y-escalabilidad.md`: §2.1, §2.3 (nueva), §4.1, §5, §6 y §8.
- `docs/02-arquitectura-software/multi-tenancy-y-datos.md`: pool, respaldo y restauración, lo no construido, y el host
  no es tenant.
- `docs/02-arquitectura-software/seguridad-y-privacidad.md`: túnel, IP real, lo no expuesto y datos fuera del país.
- `docs/02-arquitectura-software/tecnologias.md`: k6, Playwright, axe, Lighthouse y cloudflared. **Desviación
  2026-12-10:** Caddy en lugar de cloudflared (HTTPS automático en la EC2) y Cloudflare solo como DNS.
- `docs/02-arquitectura-software/api-rest.md`: nota de los subdominios de US8.
- `docs/04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md` y `Nivel2-DiagramadeContenedores.md`: Cloudflare (DNS,
  CDN y túnel). **Desviación 2026-12-10:** Cloudflare solo DNS, y la EC2 con Caddy delante del Nginx.
- **Desviación 2026-12-10:** `07-decisiones-arquitectonicas.md` registra ADR-035 (aprobado, no aplicado tal cual) y
  ADR-037 (EC2 con Caddy y CD por extracción en la EC2).
- `docs/05-gestion/02-backlog-y-sprints.md`, `05-riesgos.md`, `06-mvp-y-evolucion.md`, `03-sdd-spec-kit.md` y
  `07-guion-exposicion-y-defensa.md`.
- `README.md` raíz y `tecnologia/plataforma-barberias/README.md`.
- **Fase 10 (US9):**
  - `04-pruebas.md`: PR29 y PR30, antes y después;
  - `08-escenarios-atributos-calidad.md`: AC05 y AC06;
  - `07-decisiones-arquitectonicas.md`: nota de ADR-016 con la identidad nueva y el tema oscuro por defecto;
  - `tecnologias.md`: solo si se agrega una herramienta (las fuentes no cambian, Q4);
  - `frontend/public/img/README.md`: autoría del logo y del favicon;
  - `trazabilidad.md` y los dos README.

## Criterios de evaluación → evidencia

Tabla completa en [contracts/evidencia.md](contracts/evidencia.md) §2. En resumen:

| Criterio | Evidencia principal |
| --- | --- |
| 6. E2E | `e2e/recorridos/` y `evidencia/e2e/` (5 corridas locales, 3 en el CI y la evaluación) |
| 8. Escalabilidad del frontend y backend | Caché inmutable en el 8080, PR03 (2 frente a 3 instancias), PR02 (citado de US1) y Lighthouse (con `vite preview` y contra el 8080) |
| 9. Escalabilidad de base de datos | Planes con índices (sin parámetros), pool calculado, volúmenes de 52 000, 130 000 y 260 000 citas con la extrapolación marcada como estimación, y simulacro PR22 |
| 10. Dominio, DNS y CDN | `config.yml` del túnel, plantilla 8081, DNS, certificado y `cf-cache-status`, y subdominios con US8 |
| 10 · desviación 2026-12-10 | **Dominio, DNS y HTTPS, sin CDN:** `Caddyfile` validado, registros A (solo DNS), emisor del certificado, redirecciones HTTP → HTTPS y `www` → raíz, y `cache-control` inmutable servido por Caddy (T127b, T146). **CDN: no cumplida** (Cloudflare sin proxy, decisión del responsable). Subdominios con US8 solo si se resuelve el reto DNS-01 |
| 12. CI/CD | Cobertura e insignia en el CI, `artefacto-frontend` y actualizador con `publicaciones.jsonl` |
| 12 · desviación 2026-12-10 | Igual, con el actualizador en la EC2 (temporizador de systemd) que ejecuta `desplegar.sh`; la CI añade `caddy validate` y la revisión de `desplegar.sh` (`bash -n` o shellcheck), sin desplegar |
| 13. k6 | 3 escenarios con umbrales y resultados medidos, y ADR-034 |
| 14. GitHub (código y base) | Migraciones, semilla idempotente, `preparar-entorno` y el README probado en bash y PowerShell |
| 8 · fase 10 | Lighthouse en celular antes y después (mediana de 5, en local y contra el dominio) y la auditoría de la carga inicial |
| 6 y 12 · fase 10 | axe en 0, contraste AA medido por una prueba, las pruebas en verde y la cobertura sin bajar tras el rediseño |

## Complexity Tracking

No hay violaciones que justificar si se aprueba la aclaración PATCH del principio XII. Si no se aprueba, los trabajos
`e2e` (manual) y `artefacto-frontend` **no** se agregan, en lugar de justificarlos. El CD queda como publicación
manual con el mismo actualizador, y así se documenta.

La excepción acotada del superusuario para el simulacro no es una violación de la constitución (el principio III
regula los roles de la aplicación), pero contradice la regla general del responsable de no usar roles que se salten
RLS. Por eso queda escrita arriba con su motivo, sus límites y su comprobación en la CI, y aprobada el 2026-11-19.
