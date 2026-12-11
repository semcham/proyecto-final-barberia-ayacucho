# Tasks: Evidencia de calidad y despliegue (009)

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/), [quickstart.md](quickstart.md) y los [borradores/](borradores/).

**Rutas**: salvo que empiecen por `docs/`, `specs/`, `.github/`, `.specify/` o `README.md` (el raíz), las rutas son
relativas a `tecnologia/plataforma-barberias/`. El `.gitignore` que se cambia es `tecnologia/plataforma-barberias/.gitignore`.

**Pruebas**: son obligatorias (principio X). En cada fase se escriben primero y se comprueba que fallan por la razón
correcta antes de implementar. Todo lo que toque la IA usa el proveedor falso (`IA_PROVEEDOR=falso`, FR-002).

**Reglas para quien implementa**:

- **Nunca leer, abrir, mostrar ni copiar el `.env` del responsable**, ni `publicacion/publicacion.env`,
  `publicacion/secretos/*` o `cuentas-publicadas.json`. Un script solo puede leer los **nombres** de las variables de un
  `.env` existente (FR-003).
- **Ningún secreto real** (tokens de Cloudflare o de GitHub, credenciales del túnel, identificadores de cuenta, zona
  o túnel, contraseñas de la demo publicada) en el repositorio ni en ningún archivo que se genere. Solo marcadores.
- **Copia de verificación** (research R01b): toda verificación o medición que ejecute el agente se hace en una copia,
  nunca en la carpeta ni en el proyecto de Compose del responsable. Pasos:
  1. copiar `tecnologia/plataforma-barberias/` a una carpeta del directorio temporal llamada **`barberias-verificacion`**,
     **excluyendo** `.env`, `node_modules/`, `dist/`, `publicacion/secretos/` y `publicacion/publicacion.env`;
  2. exportar `COMPOSE_PROJECT_NAME=barberias-verificacion` y `EVIDENCIA_GIT_SHA=$(git rev-parse HEAD)` del
     repositorio original;
  3. crear su `.env` con `./scripts/preparar-entorno.sh --subred 172.29.0` (subred propia; desde la fase 1);
  4. traer de vuelta **solo** `evidencia/`, después de `revisar-secretos`.

  Todos los scripts de 009 que llaman a `docker compose` se niegan (código 6) si `COMPOSE_PROJECT_NAME` falta o vale
  `plataforma-barberias`. La demo del responsable debe estar detenida mientras tanto: una demo a la vez, porque
  comparten los puertos del equipo y hay 8 GB.

- **Verificación por fase** (research R14):
  - las fases con cambios en `backend/` (4, 5, 7 y 8) ejecutan en local solo las pruebas que tocan (`test:int --
escalado`, `test:arch`), salvo la fase 5, que ejecuta la suite completa;
  - las demás se verifican en local con sus pruebas de Node y del frontend, si lo tocan, y dejan la suite completa del
    backend a la CI.
  - **Nunca** se mide (k6, Lighthouse, PR03, volumen) mientras corre una suite.
- Antes de cada commit de fase: `node evidencia/scripts/revisar-secretos.mjs` en verde.
- Una prueba que falle de forma intermitente se ejecuta **sola** antes de tocar nada, y se informa.
- Las tareas de verificación se marcan `[X]` solo si se comprobaron de verdad. **Las tareas "Del responsable" no
  las marca el agente.**
- **No hacer commit, push ni `git stash`.**

**Formato**: `- [ ] Tnnn [P] [USn] descripción`. `[P]` significa que se puede hacer en paralelo (archivos distintos y
sin dependencias pendientes).

## Mapa de fases

| Fase | Historia                                     | Prioridad | ¿Recortable? | Orden de recorte                | Criterios                                          | Tiempo local aproximado (R14) |
| ---- | -------------------------------------------- | --------- | ------------ | ------------------------------- | -------------------------------------------------- | ----------------------------- |
| 0    | Gobierno (borradores)                        | —         | No           | —                               | 12 (habilita la CI ampliada y el CD), 13 (ADR-034) | 0 h                           |
| 1    | US3 · Arranque y semilla                     | P1        | **No**       | —                               | **14**                                             | 0,5 h                         |
| 2    | US1 · Carga con k6                           | P1        | **No**       | —                               | **13**, 8 (PR02)                                   | 1 h                           |
| 3    | US2 · E2E, axe y Lighthouse                  | P1        | **No**       | —                               | **6**, 8, 12 (trabajo `e2e`)                       | 1,5 h                         |
| 4    | US4 · Interfaz de producción y PR03          | P2        | Sí           | 5.º (último en recortarse)      | **8**                                              | 1 h                           |
| 5    | US6 · Cobertura, insignia y pruebas frágiles | P2        | Sí           | 4.º                             | **12**, 6                                          | **7 h**                       |
| 6    | US5 · Base de datos                          | P2        | Sí           | 3.º                             | **9**                                              | 1,5 h                         |
| 7    | US7 · Dominio, CDN y CD por extracción       | P3        | Sí           | 2.º                             | **10**, **12**                                     | 1 h                           |
| 8    | US8 · Subdominio por barbería                | P3        | Sí           | **1.º (primero en recortarse)** | **10**                                             | 0,5 h                         |
| 9    | Cierre                                       | —         | No           | —                               | Todos (estados y totales)                          | 1,5 h                         |
| 10   | US9 · Rendimiento móvil y rediseño visual (ampliación del 2026-12-11) | P3 | Sí | Partes A y B por separado, en dos pushes completos y verdes (A y luego B) | **8**, 6, 12 | 4 h más la suite completa dos veces |

- **Tiempo:** en total, unas 15,5 h de máquina en local, más la espera de la CI de cada push (su duración se mide en
  la fase 1).
- **Orden de recorte:** US8, luego US7, US5, US6 y US4. Si se recorta una fase, se registra como desviación en
  `spec.md` ("Desviaciones") y en `docs/trazabilidad.md`, y lo no construido se documenta como no construido
  (FR-005).
- **Si se recorta US6**, una CI roja en las fases 6 a 8 solo se acepta si la falla es de una de las 11 pruebas
  frágiles, pasa sola en local y pasa al relanzar la corrida (research R13).

---

## Fase 0: Gobierno (borradores)

**Objetivo:** que el responsable revise y apruebe la aclaración PATCH del principio XII, ADR-034 y ADR-035 antes de
construir lo que depende de ellos. Los ADR se aplican después, en su fase: ADR-034 en la fase 2 (T045) y ADR-035 en
la fase 7 (T151).

**Bloquea:**

- T004 bloquea los trabajos `e2e` (T063) y `artefacto-frontend` (T141) de la CI.
- T002 bloquea T045.
- T003 bloquea la fase 7.

- [x] T001 **Del responsable** (aprobado el 2026-11-19): revisar y aprobar (o corregir) la aclaración PATCH 1.7.2 del principio XII y las dos
      aclaraciones de "Restricciones" (publicación de demostración, y superusuario solo para el respaldo) en
      [borradores/enmienda-xii-y-adr-publicacion.md](borradores/enmienda-xii-y-adr-publicacion.md) §1.
- [x] T002 **Del responsable** (aprobado el 2026-11-19): aprobar ADR-034 en [borradores/adr-034-k6.md](borradores/adr-034-k6.md), que ya está
      marcado como revisado.
- [x] T003 **Del responsable** (aprobado el 2026-11-19): revisar y aprobar ADR-035 en
      [borradores/enmienda-xii-y-adr-publicacion.md](borradores/enmienda-xii-y-adr-publicacion.md) §2.
- [x] T004 Tras T001, y **solo con el aviso al responsable**, aplicar la aclaración PATCH (aplicada el 2026-11-19;
      también se actualizó la versión en `docs/05-gestion/03-sdd-spec-kit.md`, por ser un documento afectado):
  - en `.specify/memory/constitution.md`: el texto de §1 en el principio XII y las dos aclaraciones en "Restricciones
    tecnológicas y de alcance" ("Despliegue objetivo" y "Privacidad"); el Sync Impact Report; la versión **1.7.2** y
    la fecha de "Last Amended";
  - en `.specify/templates/plan-template.md`: la puerta XII ("workflows may keep the built frontend artifact (main,
    after tests) and have manual test jobs; may use only ephemeral test databases; never deploy or hold deploy
    credentials").

  Si T001 no se aprueba, no se aplica nada, y T063 y T141 quedan como no construidos.

- [x] T005 [P] En los dos borradores, actualizar la cabecera de estado ("aprobado el AAAA-MM-DD; se aplica en la fase
      N") según T001 a T003. No cambiar nada más.
- [x] T006 Verificación de la fase 0:
  - las referencias a "1.7.1" que deban pasar a "1.7.2" están actualizadas (por ejemplo, la puerta del plan de 009);
  - `git diff` solo toca la constitución, la plantilla y los borradores.

  **Resultado (2026-11-19):**
  - Las menciones vigentes pasaron a 1.7.2: la versión, la puerta de la plantilla, las 5 de `03-sdd-spec-kit.md` y el
    Constitution Check del plan de 009.
  - Las 1.7.1 que quedan son historia: el historial del Sync Impact Report, `trazabilidad` y `04-pruebas` sobre 007, el
    backlog y los archivos de 007.
  - `git status` muestra la constitución, la plantilla, los dos borradores, `docs/05-gestion/03-sdd-spec-kit.md` y
    `specs/009-evidencia-calidad/plan.md` y `tasks.md`. Los tres últimos son documentos afectados (la versión, y el
    estado de la fase). No se tocó código ni `07-decisiones-arquitectonicas.md`.

- [x] T007 (commit `966a9a6`) **Del responsable:** commit y push de la fase 0: `docs(009): aclaración PATCH 1.7.2 del principio XII y
borradores de ADR-034 y ADR-035 aprobados (fase 0)`.

---

## Fase 1: US3 · Arranque reproducible y semilla (P1, no recortable) · Criterio 14

**Objetivo:** que un tercero clone el repositorio, genere `.env` con un script (bash o PowerShell) y cargue una
semilla idempotente por la API. Además, dejar listas las herramientas comunes de 009: el guardián del proyecto,
`revisar-secretos`, Prettier y ESLint de las carpetas nuevas, y el trabajo `herramientas` de la CI.

**Prueba independiente:** en una copia limpia, el README completo termina con las dos barberías visibles en
`/b/<slug>`, y una segunda carga de la semilla dice "0 creadas".

### Pruebas (primero; deben fallar)

- [x] T008 [P] [US3] Crear `scripts/test/preparar-entorno.test.mjs` (`node --test`, sin dependencias; FR-003,
      FR-017, FR-018; research R03). Cada caso usa un directorio temporal con una copia de `.env.example` y comprueba:
  - sin `.env`: crea el archivo con código 0;
  - `JWT_PRIVATE_KEY` y `JWT_PUBLIC_KEYS["dev-1"]` firman y verifican un JWT ES256 con `node:crypto`;
  - `PLATAFORMA_LLAVE_TOTP` y `ENLACES_LLAVE` decodifican a 32 bytes;
  - `ENLACES_SAL_IP` e `INTENTOS_SAL_IP` tienen 32 caracteres o más y son distintas;
  - con `--subred 172.29.0`: `RED_SUBRED=172.29.0.0/24` y `IP_NGINX=172.29.0.10` … `IP_BACKEND_3=172.29.0.18`;
    un prefijo inválido da código 1 sin crear nada;
  - con un `.env` existente al que le falta una variable: el hash SHA-256 no cambia (también con `--subred`), el
    código es 2, la salida contiene el **nombre** que falta y **ningún** valor del archivo;
  - con un `.env` completo: código 0 y "no falta ninguna variable";
  - ninguna salida contiene `BEGIN PRIVATE KEY` ni un valor generado.
- [x] T009 [P] [US3] Crear `scripts/test/proyecto.test.mjs` (guardián, research R01b):
  - con `COMPOSE_PROJECT_NAME` vacío, el código es 6;
  - con `plataforma-barberias`, el código es 6;
  - con `barberias-verificacion`, la comprobación pasa;
  - el mensaje explica cómo fijar el proyecto.
  - Además, los envoltorios `.sh` y `.ps1` devuelven lo mismo que el `.mjs`.
- [x] T010 [P] [US3] Crear `semilla/test/semilla.test.mjs` (`node --test`, con un `fetch` falso; FR-019; research
      R04). Comprueba:
  - una barbería cuyo slug ya responde en la vía pública se salta;
  - un correo ya registrado inicia sesión en vez de registrarse;
  - un 409 en una cita cuenta como "existente";
  - una segunda corrida informa "0 creadas";
  - `--reiniciar-contrasenas` en el modo local termina con código 3 sin llamar a la API;
  - `datos.json` tiene solo correos `@ejemplo.test`, teléfonos `+51 900 000 0NN`, ningún administrador de la
    plataforma, dos barberías y los conteos de [data-model.md](data-model.md) §4;
  - la carga normal nunca llama a una ruta que cambie contraseñas.
- [x] T011 [P] [US3] Crear `evidencia/scripts/test/revisar-secretos.test.mjs` (research R01). Comprueba que se
      detectan, cada uno en un archivo de prueba:
  - un JWT;
  - `otpauth://`;
  - `Bearer x`;
  - `set-cookie:`;
  - `-----BEGIN`;
  - `ghp_…` y `github_pat_…`;
  - `TunnelSecret` y `AccountTag`.

  También comprueba que `evidencia/**/no-versionado/` se ignora, que el código es 1 con hallazgos y 0 sin ellos, y que
  la salida muestra la ruta y el patrón, pero **nunca** el valor encontrado.

### Implementación

- [x] T012 [US3] Crear `scripts/preparar-entorno.mjs` (Node 22, solo `node:crypto` y `node:fs`), según R03:
  - genera las claves EC P-256 en PEM PKCS#8 y SPKI, escapadas con `\n`, y `JWT_ACTIVE_KID=dev-1`;
  - 32 bytes en base64 para `PLATAFORMA_LLAVE_TOTP` y `ENLACES_LLAVE`;
  - sales distintas para `ENLACES_SAL_IP` e `INTENTOS_SAL_IP`;
  - `--subred` (solo al crear);
  - escritura atómica (temporal y renombrado, con `wx`);
  - si `.env` existe, compara **solo los nombres**, sin guardar ni imprimir valores;
  - códigos de salida 0, 1 y 2.

  Debe hacer pasar T008.

- [x] T013 [P] [US3] Crear `scripts/preparar-entorno.sh` (bash):
  - si hay `node` (versión 22 o mayor), ejecuta el `.mjs`;
  - si no, ejecuta `docker run --rm -v "$PWD":/w -w /w node:22 node scripts/preparar-entorno.mjs "$@"`;
  - propaga el código de salida.
- [x] T014 [P] [US3] Crear `scripts/preparar-entorno.ps1` (PowerShell 5.1 y 7), con el mismo comportamiento que T013
      y el parámetro `-Subred`.
- [x] T015 [US3] Crear `scripts/lib/proyecto.mjs`, `proyecto.sh` y `proyecto.ps1` (`exigirProyectoAparte`, código 6),
      según research R01b. Debe hacer pasar T009.
- [x] T016 [US3] Crear `evidencia/scripts/revisar-secretos.mjs` (Node 22, sin dependencias), con los patrones de T011.
      Recorre `evidencia/` salvo `**/no-versionado/`. Debe hacer pasar T011.
- [x] T017 [P] [US3] Crear `semilla/datos.json` según [data-model.md](data-model.md) §4:
  - `barberia-demo-centro` y `barberia-demo-huamanga`;
  - servicios, barberos (uno con usuario vinculado), horarios y clientes;
  - citas futuras, expresadas como días relativos a la fecha de carga;
  - contraseñas de desarrollo **solo para el modo local**.
- [x] T018 [US3] Crear `semilla/lib/`:
  - `api.mjs`: cliente `fetch` con la URL base, manejo de errores e `Idempotency-Key`;
  - `buzon.mjs`: lee el enlace de activación de la API HTTP de Mailpit, con espera acotada y un mensaje claro si no
    llega;
  - `idempotencia.mjs`;
  - `contrasenas.mjs`: genera contraseñas al azar con `node:crypto`, 20 caracteres que cumplen la política de 001.
    Lo usa la fase 7.

  Las rutas exactas salen de `specs/001-*/contracts/openapi.yaml` y `specs/002-*/contracts/openapi.yaml`.

- [x] T019 [US3] Crear `semilla/cargar-semilla.mjs` (`--api`, `--buzon`, `--modo local`, por defecto):
  - registro y activación de cada barbería;
  - inicio de sesión;
  - servicios, barberos, horario;
  - clientes por `/b/<slug>`;
  - citas, algunas canceladas y otras confirmadas;
  - resumen "N creadas, M existentes";
  - rechaza `--reiniciar-contrasenas` en el modo local con código 3.

  Debe hacer pasar T010.

- [x] T020 [US3] En `docker-compose.yml`, agregar el servicio `semilla`:
  - perfil `herramientas`, `node:22`, red `plataforma`;
  - monta `./semilla:/semilla:ro`;
  - `SEMILLA_API=http://nginx/api/v1` y `SEMILLA_BUZON=http://${IP_MAILPIT:-172.28.0.15}:8025`;
  - **sin** `env_file`.

  Comentario con el uso.

- [x] T021 [P] [US3] Crear `semilla/README.md`:
  - cuentas de la **demo local** con sus contraseñas de desarrollo, que solo sirven en el equipo de quien clona;
  - aviso de que la demo publicada usa otras contraseñas, que no están en el repositorio;
  - qué no se siembra (historial atendido, administrador) y por qué.
- [x] T022 [US3] Crear `herramientas.eslint.config.mjs` (ESLint 9, configuración plana) y `.prettierignore`:
  - ESLint cubre `scripts/`, `semilla/`, `carga/`, `e2e/`, `publicacion/` y `evidencia/scripts/`, con los globales de
    Node y, solo para `carga/`, los de k6 (`__ENV`, `__VU`, `__ITER`);
  - el `.prettierignore` excluye `evidencia/**` salvo `evidencia/scripts/**`, `node_modules/`, `dist/` y
    `publicacion/secretos/`.

  Sin dependencias nuevas en `backend/` ni en `frontend/` (análisis A2 y M9).

- [x] T023 [US3] En `.github/workflows/plataforma-barberias.yml`, agregar el trabajo `herramientas`:
  - `ubuntu-latest` y Node 22;
  - `working-directory: tecnologia/plataforma-barberias`;
  - `node --test "scripts/test/*.test.mjs" "semilla/test/*.test.mjs" "evidencia/scripts/test/*.test.mjs"` (desde Node 22, `node --test` recibe patrones, no carpetas);
  - `npx prettier@3.9.10 --check scripts semilla evidencia/scripts herramientas.eslint.config.mjs`;
  - `npx eslint@9.39.5 -c herramientas.eslint.config.mjs scripts semilla evidencia/scripts`;
  - `node evidencia/scripts/revisar-secretos.mjs`;
  - `node scripts/validar-compose.mjs docker-compose.yml` (claves duplicadas) y `docker compose config -q`, sin y con
    el perfil `herramientas`, con un `.env` del runner copiado de `.env.example` (agregado el 2026-11-19);
  - sin secretos y sin base de datos;
  - agregarlo a `needs` de `notificar_telegram`.

  Comentario: cabe en "verificar" y "probar" (principio XII). Cada fase siguiente amplía este trabajo con sus
  carpetas y pruebas.

- [x] T024 [US3] Actualizar **en este commit** los documentos (FR-042):
  - `README.md` raíz y `README.md` de la plataforma: arranque con `preparar-entorno` en bash y PowerShell, semilla,
    cuentas locales, "una demo a la vez" y `COMPOSE_PROJECT_NAME` para los scripts de medición;
  - `docs/05-gestion/04-pruebas.md`: pruebas nuevas y el trabajo `herramientas`;
  - `docs/trazabilidad.md`: fila de 009, fase 1;
  - `docs/05-gestion/02-backlog-y-sprints.md`.
- [x] T025 [US3] Verificación de la fase 1, con la copia aislada. **Hecha el 2026-11-19 con Docker real:**
  - la copia `barberias-verificacion` (sin `.env`, `node_modules` ni `dist`) con su `.env` generado por
    `preparar-entorno --subred 172.29.0`;
  - el guardián se negó (código 6) con `plataforma-barberias` y sin proyecto, y aceptó `barberias-verificacion`;
  - red `172.29.0.0/24`; dos réplicas sanas; `IA_PROVEEDOR=falso`;
  - semilla contra la API real: la primera carga creó 47 elementos (2 barberías, 2 horarios, 7 servicios, 1 usuario
    barbero, 5 barberos, 10 clientes y 20 citas) y la segunda dio "0 creadas" con código 0. **No hizo falta corregir
    la semilla:** rutas y cuerpos coinciden con el backend;
  - `/b/barberia-demo-centro` y `/b/barberia-demo-huamanga` responden 200, y sus catálogos públicos, 4 y 3 servicios;
  - aislamiento: cada propietario ve solo sus barberos y sus clientes (6 y 4); la disponibilidad de un barbero de la
    otra barbería da 404; en 10 días, las agendas tienen 12 y 8 citas y ninguna ajena; un cliente de A ve solo sus
    citas de A, y desde el enlace de B recibe 409 `UNIRSE_REQUIERE_CONSENTIMIENTO`, sin sesión en B;
  - los cuatro volúmenes `plataforma-barberias_*` del responsable conservan su fecha de creación antes y después;
  - la copia se bajó con `down -v` tras confirmarla el guardián; no quedaron contenedores, red ni volúmenes de la copia,
    y su carpeta temporal se borró.

  Pasos previstos de la tarea:
  - `node --test scripts/test/ semilla/test/ evidencia/scripts/test/` en verde, y Prettier y ESLint en verde con la
    configuración de T022;
  - crear la **copia de verificación** según las reglas, con la carpeta `barberias-verificacion`, `--subred 172.29.0`
    y `COMPOSE_PROJECT_NAME=barberias-verificacion`;
  - **antes** de levantarla, anotar la fecha de creación (`docker volume inspect -f '{{.CreatedAt}}'`) de los
    volúmenes del proyecto `plataforma-barberias`, sin leer su contenido;
  - en la copia:
    1. una segunda ejecución de `preparar-entorno` da código 0 con el hash igual;
    2. `docker compose up -d`;
    3. la semilla dice "creadas" y luego "0 creadas";
    4. `/b/barberia-demo-centro` y `/b/barberia-demo-huamanga` responden;
    5. el propietario de una barbería no ve datos de la otra (US3-5);
  - `docker network inspect` de la copia muestra `172.29.0.0/24`, y los volúmenes de la copia llevan el prefijo
    `barberias-verificacion_`;
  - al terminar, los volúmenes del responsable conservan su fecha de creación;
  - `preparar-entorno.ps1` se ejecuta en esta máquina, solo en la copia;
  - `revisar-secretos` en verde.

- [ ] T026 [US3] **Del responsable:** cronometrar el arranque desde el README en una copia limpia, en **bash** (Linux
      o WSL) y en **PowerShell**, sin contar descargas. Anotar los dos tiempos (SC-001: menos de 30 minutos).
- [ ] T027 [US3] Verificación de la CI: en la corrida del push de la fase, `herramientas`, `backend` y `frontend`
      están en verde. Anotar la duración del trabajo `backend` y de la corrida completa: se escribe en
      `docs/05-gestion/04-pruebas.md` en el commit de la fase 2 (research R14).
- [x] T028 (commit `d808ea2`) [US3] **Del responsable:** commit y push de la fase 1: `feat(009): arranque reproducible, semilla
idempotente por la API y herramientas comunes (fase 1, US3)`.

---

## Fase 2: US1 · Carga con k6 (P1, no recortable) · Criterios 13 y 8

**Objetivo:** tres escenarios de k6 en la imagen oficial, con umbrales de EQ-01 y EQ-02 y resultados medidos y
guardados. La medición `reserva` es también PR02.

**Prueba independiente:** `carga/medir` deja por escenario `crudo.json`, `entorno.json` y un `resumen.md` con
"cumple" o "no cumple".

**Depende de:** US3 (`semilla/lib`, `preparar-entorno`, el guardián y `revisar-secretos`) y de T002 para T045.

### Pruebas (primero)

- [x] T029 [P] [US1] Crear `carga/test/resumen.test.mjs` (`node --test`):
  - la función pura de `carga/lib/resumen.mjs`, aplicada a un `summary.json` de ejemplo, genera la tabla con la meta,
    la cifra y "cumple" o "no cumple";
  - un 409 se cuenta en `ocupado` y no en `error_tecnico`;
  - un 429 o un 5xx sí cuentan como error técnico;
  - el reparto por `instancia` suma el total;
  - un umbral incumplido produce "no cumple" y nunca se omite.
- [x] T030 [P] [US1] Crear `evidencia/scripts/test/entorno.test.mjs`:
  - `registrar-entorno` solo escribe variables de la lista blanca, y una variable sensible simulada
    (`JWT_PRIVATE_KEY`, `INTENTOS_SAL_IP`) no aparece en `entorno.json`;
  - sin `.git`, toma `EVIDENCIA_GIT_SHA`;
  - sin `.git` y sin esa variable, escribe `"desconocido"` (análisis M2);
  - con el proyecto por defecto, termina con el código 6.

### Implementación

- [x] T031 [US1] Crear `evidencia/scripts/registrar-entorno.mjs` y sus envoltorios `.sh` y `.ps1` (R01). Primero
      ejecuta el guardián (T015). Registra:
  - fecha, SHA (git o `EVIDENCIA_GIT_SHA`) y si el árbol está sucio;
  - `proyecto`;
  - CPU, núcleos, memoria y carga (`docker info` y `os`);
  - imagen y versión de la herramienta;
  - las variables de la **lista blanca**, leídas con `docker compose exec -T <servicio> printenv <VAR>` una por una:
    `PUBLICO_LIMITE_POR_MINUTO`, `CACHE_CATALOGO_ACTIVA`, `CACHE_HORARIOS_ACTIVA`, `DB_POOL_APP_MAX`,
    `DB_POOL_PUBLICO_MAX`, `IA_PROVEEDOR`, `IA_FALSO_MODO` e `INSTANCIA_ID`.

  Nunca `docker compose config` ni el `.env`. Debe hacer pasar T030.

- [x] T032 [P] [US1] Crear `carga/lib/opciones.js` (análisis B2): con `K6_HUMO=1`, 1 VU durante 10 s en los tres
      escenarios. Lee también `K6_API`, `K6_BUZON` y `K6_SLUG`. Ningún escenario define opciones de humo propias.
- [x] T033 [P] [US1] Crear `carga/lib/preparar.js` (k6). `setup()` crea por la API la barbería `carga-<sello>`:
      registro, activación leyendo Mailpit con `http.get`, inicio de sesión, servicios, barberos, horario amplio y
      suficientes clientes con su token para 6 000 reservas en horarios distintos. Si algo falla, aborta antes de medir.
- [x] T034 [P] [US1] Crear `carga/lib/metricas.js`:
  - `error_tecnico` (Rate): 5xx, error de red, 429 o un estado no previsto;
  - `ocupado` (Counter): 409;
  - `por_instancia` (Counter con la etiqueta `instancia` de `X-Instancia`).
- [x] T035 [US1] Crear `carga/lib/resumen.mjs` (función pura, la que prueba T029) y `handleSummary`. Escriben
      `crudo.json` y `resumen.md` en `/evidencia/carga/<fecha>-<escenario>/`, se cumplan o no los umbrales.
- [x] T036 [P] [US1] Crear `carga/escenarios/catalogo.js`: 50 VU durante 2 minutos, `GET` del catálogo público por
      slug, umbrales `p(95)<800` y 5xx = 0 (EQ-01). Usa `carga/lib/opciones.js`.
- [x] T037 [P] [US1] Crear `carga/escenarios/horarios.js`: 50 VU durante 2 minutos, horarios libres de días
      distintos, umbrales `p(95)<800` y 5xx = 0 (EQ-01).
- [x] T038 [P] [US1] Crear `carga/escenarios/reserva.js`: `constant-arrival-rate` de 20 por segundo durante 5
      minutos, horarios distintos con `Idempotency-Key`, umbrales `p(95)<1500` y `error_tecnico<0.01` (EQ-02). Es también
      la medición de PR02 (FR-023).
- [x] T039 [US1] En `docker-compose.yml`, agregar el servicio `k6`:
  - perfil `carga`, imagen `grafana/k6:<etiqueta exacta con al menos dos semanas de antigüedad>`, red `plataforma`;
  - monta `./carga:/carga:ro` y `./evidencia/carga:/evidencia/carga`;
  - **sin** `env_file`.
- [x] T040 [US1] Crear `carga/medir.sh` y `carga/medir.ps1`:
  1. el guardián del proyecto (código 6);
  2. comprueban `/salud/listo`;
  3. recrean `backend-1` y `backend-2` con `PUBLICO_LIMITE_POR_MINUTO` de medición, por la variable del shell que
     Compose interpola (`--no-deps`);
  4. ejecutan `registrar-entorno`, k6 y el escenario;
  5. restauran el límite **siempre**, también si falla (`trap` y `finally`);
  6. propagan el código de k6.
- [x] T041 [US1] Ampliar el trabajo `herramientas` de la CI con `carga/test/` en `node --test`, y con `carga` en
      Prettier y ESLint (globales de k6).
- [x] T042 [US1] **Comprobación antes de la primera medición** (análisis C1):
  - en la copia de verificación, `COMPOSE_PROJECT_NAME= ./carga/medir.sh horarios` y
    `COMPOSE_PROJECT_NAME=plataforma-barberias ./carga/medir.sh horarios` terminan con el código 6 sin crear
    contenedores (`docker ps -a` sin cambios);
  - con `barberias-verificacion`, `docker volume ls` y `docker network ls` muestran solo recursos con ese prefijo y la
    subred `172.29.0.0/24`;
  - los volúmenes de `plataforma-barberias` conservan su fecha de creación (T025).

  Si algo falla, no se mide.

- [x] T043 [US1] Prueba de humo en la copia de verificación: los tres escenarios con `K6_HUMO=1` terminan, escriben
      sus tres archivos y crean solo barberías `carga-*`. Comprobar que el usuario de la imagen de k6 puede escribir en
      `evidencia/carga/`; si no, agregar `user:` al servicio y documentarlo (análisis B3).
- [x] T044 [US1] Medición real en la copia de verificación, con la semilla cargada, dos réplicas y ninguna otra
      suite ni medición en marcha: `catalogo`, `horarios` y `reserva`.
  - Guardar las tres carpetas en `evidencia/carga/` **tal como salgan**.
  - Si una no cumple, no se repite hasta que cumpla. Si se repite, se guardan todas las corridas.
  - Comprobar que después el límite volvió a 120 y que las citas de la prueba están solo en barberías `carga-*`
    (US1-5).
- [x] T045 [US1] Tras T002, aplicar ADR-034 en `docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`: la
      fila de la tabla resumen y la sección, con el texto aprobado. Comprobar que el número sigue libre.
- [x] T046 [US1] Actualizar **en este commit** (2026-12-07; la duración de la CI quedó escrita como "pendiente (T027)",
      porque T027 depende del push del responsable):
  - `docs/05-gestion/04-pruebas.md`: PR01 y PR02 con su cifra, su enlace y la comparabilidad con 006 (FR-012); la
    duración de la CI anotada en T027;
  - `docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md`: EQ-01 y EQ-02 medidos, con su enlace;
  - `docs/02-arquitectura-software/despliegue-y-escalabilidad.md` §2.1: el límite durante la medición;
  - `docs/02-arquitectura-software/tecnologias.md`: k6;
  - `docs/trazabilidad.md`;
  - README de la plataforma: el comando `medir` y `COMPOSE_PROJECT_NAME`.
- [ ] T047 [US1] Verificación de la fase 2:
  - `node --test` en verde;
  - cada cifra citada en `docs/` enlaza su carpeta de `evidencia/carga/` (SC-002);
  - `revisar-secretos`, Prettier y ESLint en verde;
  - CI en verde tras el push.

  > 2026-12-07: hecho en local lo que no depende del push: `node --test` 59 de 59, los 26 enlaces a
  > `evidencia/carga/` de los archivos cambiados se resuelven, `revisar-secretos`, Prettier y ESLint en verde,
  > `validar-compose` y `docker compose --profile carga config -q` (en la copia) con código 0. Falta la CI tras el
  > push del responsable: por eso queda sin marcar.

- [x] T048 (commit `e14e4b5`) [US1] **Del responsable:** commit y push de la fase 2: `feat(009): pruebas de carga con k6 en contenedor
y resultados medidos (fase 2, US1)`.

---

## Fase 3: US2 · E2E, accesibilidad y rendimiento de la interfaz (P1, no recortable) · Criterios 6, 8 y 12

**Objetivo:** 5 recorridos con Playwright contra la demo, 8 informes de axe, 8 de Lighthouse (con `vite preview`) y
la evaluación de estabilidad (5 corridas locales y 3 en el CI). De Playwright solo se versiona el JSON filtrado.

**Prueba independiente:** el comando de E2E informa 5 de 5 recorridos, y existen 16 informes.

**Depende de:** US3. T063 depende de T004.

- [X] T049 [US2] Crear el paquete `e2e/`:
  - `package.json`, con `@playwright/test`, `@axe-core/playwright` y `lighthouse` en versiones exactas con al menos
    dos semanas de antigüedad, y la misma versión de Playwright que la imagen;
  - `package-lock.json` (`npm install` en la imagen de Playwright);
  - `tsconfig.json`;
  - `playwright.config.ts`:
    - `retries: 0` y `workers: 1`;
    - `baseURL` de `E2E_BASE_URL` (por defecto `http://frontend:5173`);
    - `trace: 'retain-on-failure'`, capturas y videos solo en las fallas;
    - `outputDir` y el informe HTML en `/evidencia/e2e/no-versionado/<fecha>/`;
    - el informe JSON crudo también en `no-versionado/`, para que `informe-filtrado.mjs` genere el versionado
      (análisis A6).
- [X] T050 [US2] En `.gitignore`, agregar `evidencia/**/no-versionado/`. Comprobar con `git check-ignore` que una
      traza de ejemplo queda ignorada.
- [X] T051 [US2] En `docker-compose.yml`, agregar el servicio `e2e`:
  - perfil `e2e`, imagen `mcr.microsoft.com/playwright:v<misma versión>-noble`, red `plataforma`;
  - monta `./e2e`, `./semilla:ro` y `./evidencia`;
  - volumen `e2e-node-modules`;
  - variables de las URL de la API, del buzón y del frontend;
  - **sin** `env_file`.
- [X] T052 [P] [US2] Crear `e2e/informe-filtrado.mjs` y `e2e/test/informe-filtrado.test.mjs` (`node --test`).
  - A partir del JSON crudo, el versionado conserva solo el título, el archivo, el estado, la duración y el mensaje de
    error.
  - Enmascara los JWT, `Bearer …`, `otpauth://…` y los correos.
  - Quita los adjuntos, las cabeceras, los cuerpos, `stdout` y `stderr`.
  - Escribe en `evidencia/e2e/<fecha>-corrida/informe.json`.

### Recorridos (cada uno es su propia prueba; FR-013)

- [X] T053 [P] [US2] Crear `e2e/recorridos/registro-activacion.spec.ts`:
  1. registra una barbería `e2e-<sufijo>`;
  2. lee el enlace en Mailpit;
  3. activa la cuenta;
  4. comprueba que el propietario ve su panel (US2-1).
- [X] T054 [P] [US2] Crear `e2e/recorridos/reserva-cancelacion.spec.ts`:
  1. un cliente `e2e-<sufijo>@ejemplo.test` se registra en `/b/barberia-demo-centro`;
  2. reserva y ve la cita en "Mis citas";
  3. cancela, y el horario vuelve a estar libre (US2-2).
- [X] T055 [P] [US2] Crear `e2e/recorridos/agenda-propietario.spec.ts`: con la cuenta local de la barbería A, ve
      sus citas del día, y una cita conocida de B no aparece (US2-3).
- [X] T056 [P] [US2] Crear `e2e/recorridos/asistente-falso.spec.ts`: un cliente pregunta por los servicios y la
      respuesta lista los del catálogo. Primero comprueba `IA_PROVEEDOR=falso` en la réplica con `printenv` (US2-4,
      FR-002).
- [X] T057 [P] [US2] Crear `e2e/recorridos/pago-suscripcion.spec.ts`: el propietario de `e2e-<sufijo>` paga en la
      pasarela simulada, el simulador aprueba, y la suscripción queda activa con el período nuevo (US2-5).

### Accesibilidad y rendimiento (FR-016)

- [X] T058 [P] [US2] Crear `e2e/calidad-web/axe.spec.ts`:
  - las 4 pantallas (catálogo público, reserva, panel del propietario y panel de la plataforma), a 360 × 800 y a
    1 366 × 768;
  - etiquetas `wcag2a`, `wcag2aa`, `wcag21a` y `wcag21aa`;
  - guarda el JSON completo por pantalla y tamaño en `evidencia/accesibilidad/<fecha>/`;
  - **no** falla por incumplimientos: los lista.
  - Para el panel de la plataforma, crea un administrador con `npm run plataforma:crear-admin --
--contrasena-desde-entorno` (en la réplica, con `docker compose exec`) y calcula el TOTP desde la URI impresa. La
    URI solo vive en memoria: nunca se registra, nunca se adjunta y nunca se guarda.
- [X] T059 [P] [US2] Crear `e2e/calidad-web/lighthouse.mjs`:
  - Playwright lanza Chromium con `--remote-debugging-port`, inicia la sesión donde haga falta y ejecuta Lighthouse
    (solo `performance`) con `disableStorageReset`;
  - configuración móvil (`screenEmulation` a 360 px, con limitación simulada) y `desktop`;
  - las 4 pantallas;
  - guarda el JSON completo en `evidencia/rendimiento-web/<fecha>-<objetivo>/`. Si un archivo supera los 5 MB, lo
    guarda como `.json.gz` (análisis B5);
  - objetivo: `http://nginx:8080` si responde (existe a partir de la fase 4); si no, `vite preview`, levantado con
    `docker compose exec frontend sh -c "npm run build && npx vite preview --host --port 4173"` (el proxy de `/api`
    de `preview` toma el de `server`). **Nunca** el servidor de desarrollo. Lo registra en `entorno.json`.
- [X] T060 [US2] Crear `e2e/calidad-web/resumen.mjs`: genera un `resumen.md` con los incumplimientos de axe por
      gravedad y las puntuaciones de Lighthouse **tal como salieron**. Agregar el script `calidad-web` al
      `package.json` de `e2e/`.
- [X] T061 [US2] Crear `e2e/estabilidad.sh` y `e2e/estabilidad.ps1` (argumento N):
  - primero, el guardián del proyecto (código 6);
  - ejecutan N corridas seguidas y guardan cada una con su JSON filtrado;
  - escriben `evidencia/e2e/<fecha>-evaluacion.md` con las pasadas, las fallas y su motivo.

### CI y evaluación

- [X] T062 [US2] Ampliar el trabajo `herramientas` de la CI (análisis A2 y M9):
  - `node --test e2e/test/`;
  - `e2e` en Prettier y ESLint;
  - un paso con `working-directory: tecnologia/plataforma-barberias/e2e`, `npm ci` y `npm audit --audit-level=high`;
  - `tsc --noEmit` del paquete `e2e`.
- [X] T063 [US2] Tras T004 (aclaración aprobada), agregar a `.github/workflows/plataforma-barberias.yml` el trabajo
      `e2e`, **solo con `workflow_dispatch`**, que hace lo siguiente:
  1. `preparar-entorno.sh` crea `.env` en el runner;
  2. `docker compose up -d`, con espera de `/salud/listo`;
  3. carga la semilla;
  4. `docker compose --profile e2e run --rm e2e npx playwright test`;
  5. `informe-filtrado`;
  6. `upload-artifact` **solo** del informe JSON filtrado;
  7. `docker compose down -v` en el runner (base efímera).

  Sin secretos. Si T001 no se aprueba, esta tarea no se hace y se documenta en T068.

- [X] T064 [US2] Ejecutar los 5 recorridos en la copia de verificación hasta que pasen. Corregir solo los recorridos
      o los datos de prueba, **nunca** el comportamiento de la aplicación.
- [X] T065 [US2] Ejecutar `e2e/estabilidad.sh 5` en la copia de verificación y guardar las 5 corridas y la
      evaluación.
- [X] T066 [US2] Ejecutar `calidad-web` (objetivo `vite preview`) y guardar los 16 informes.
  - Si hay incumplimientos `serious` o `critical`, corregir en `frontend/src` **solo** marcado accesible (etiquetas,
    contraste, roles, nombres), sin cambiar el comportamiento, con la prueba de Vitest que corresponda. Después,
    medir otra vez y guardar las dos corridas.
  - Lo que no se corrija queda en `resumen.md` con su motivo (SC-004).
- [ ] T067 [US2] **Del responsable:** lanzar a mano 3 veces el trabajo `e2e` en GitHub Actions y anotar los enlaces
      y el resultado de cada corrida en `evidencia/e2e/<fecha>-evaluacion.md`.
- [X] T068 [US2] Escribir la decisión en `evidencia/e2e/<fecha>-evaluacion.md` y en `docs/05-gestion/04-pruebas.md`:
  - si las 5 corridas locales y las 3 del CI pasaron, preparar el cambio (en un commit aparte del responsable) que
    agrega `push` a los disparadores del trabajo `e2e`;
  - si no, explicar el motivo, y los recorridos quedan como comando manual (FR-015).
- [X] T069 [US2] Actualizar **en este commit**:
  - `docs/05-gestion/04-pruebas.md`: PR23, PR29 y PR30, estabilidad, comandos y qué se versiona;
  - `docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md`: AC05 y AC06, con sus enlaces y el objetivo
    medido (`vite preview`);
  - `docs/02-arquitectura-software/tecnologias.md`: Playwright, axe y Lighthouse;
  - `docs/trazabilidad.md`;
  - README de la plataforma: comandos de E2E y de calidad web.
- [ ] T070 [US2] Verificación de la fase 3:
  - 5 de 5 recorridos;
  - 16 informes;
  - `git status` no muestra nada de `no-versionado/`;
  - `revisar-secretos` en verde (sin JWT, `otpauth` ni `Bearer` en `evidencia/`);
  - si se tocó `frontend/src`: `npm run lint`, `npm run build` y `npm test` del frontend en verde;
  - Prettier y ESLint en verde;
  - CI en verde tras el push.

  > 2026-12-07: hecho en local lo que no depende del push: 5 de 5 recorridos en 5 corridas seguidas; 16 informes
  > (axe y Lighthouse, segunda corrida `2026-12-07-1750`; la primera, `2026-12-07-1730`, con 12); `git status` no
  > muestra `no-versionado/`; `revisar-secretos` sin hallazgos; frontend `lint`, `build` y 424 de 424 pruebas en verde;
  > `node --test` 75 de 75, Prettier y ESLint en verde; `tsc --noEmit` y `npm audit --audit-level=high` del paquete
  > `e2e` en verde; `validar-compose` y `docker compose --profile e2e config -q` con código 0. Falta la CI tras el
  > push (del responsable).

- [x] T071 (commit `f5f1985`) [US2] **Del responsable:** commit y push de la fase 3: `feat(009): recorridos E2E con Playwright,
accesibilidad y rendimiento de la interfaz (fase 3, US2)`.

---

## Fase 4: US4 · Interfaz de producción y PR03 (P2, recortable, el 5.º y último en recortarse) · Criterio 8

**Objetivo:** Nginx sirve el build en el 8080 con las cabeceras de §4.1. Se mide PR03 (agregar una tercera
instancia), PR02 se cita de US1, y Lighthouse se mide otra vez contra el 8080.

**Prueba independiente:** las cabeceras esperadas con `curl`, `balanceador` en verde, y la carpeta de PR03 con el
throughput con 2 y 3 instancias y las solicitudes perdidas.

**Depende de:** US1 (k6). **Si se recorta:** Lighthouse queda solo con `vite preview`, y US7 no puede servir la
interfaz, así que se recorta con ella.

### Pruebas (primero)

- [X] T072 [P] [US4] Crear `backend/test/helpers/nginx-web.ts`, con el patrón de `test/helpers/nginx.ts`: copia
      `nginx.conf`, `default.conf.template` y `web.conf.template`, más un `dist` de prueba con `index.html` y
      `assets/app-<hash>.js`.
- [X] T073 [US4] Crear `backend/test/integration/escalado/web-estaticos.spec.ts` (FR-021):
  - `/assets/app-<hash>.js` responde con `public, max-age=31536000, immutable`;
  - `/` y `/index.html` responden con `no-cache`;
  - `/app/agenda` responde con el `index.html`;
  - gzip si se acepta;
  - `/api/v1/salud/listo` pasa al `upstream`.

### Implementación

- [X] T074 [US4] Crear `nginx/templates/web.conf.template` según
      [contracts/nginx-y-publicacion.md](contracts/nginx-y-publicacion.md) §1: escucha en el 8080 dentro del contenedor,
      con el mismo bloque `/api/` que `default.conf.template` (las cabeceras de IP, los tiempos y `@sin_servicio`) y un
      comentario de cabecera.
- [X] T075 [US4] En `nginx/templates/default.conf.template`, agregar **solo** la línea
      `include /etc/nginx/upstream-extra/*.conf;` dentro de `upstream api`, con un comentario (R06). Crear
      `nginx/upstream-extra/.gitkeep`.
- [X] T076 [US4] Ejecutar **sola** la prueba `escalado/balanceador.spec.ts`. Debe seguir en verde con la línea nueva,
      lo que confirma el "por verificar" de R06.
  - Si nginx no acepta un comodín sin coincidencias, montar en la prueba un directorio vacío y documentarlo, sin
    cambiar las aserciones.

  > 2026-12-07: nginx acepta el comodín sin coincidencias (comprobado con `nginx -t`), así que no hizo falta el
  > directorio vacío. `balanceador` sola: la primera corrida dio 6 de 8 (PR16 y la de conexiones cortadas bajo carga,
  > por tiempo); la segunda, sin cambiar nada, 8 de 8. Se registra como intermitente (ya era una prueba frágil).
- [X] T077 [US4] En `docker-compose.yml`:
  - servicio `preparar-frontend` (perfil `produccion`, `node:22`, `npm ci && npm run build`, copia `dist/` al
    volumen `frontend-dist`);
  - en `nginx`: monta `frontend-dist:/usr/share/nginx/html:ro` y `./nginx/upstream-extra:/etc/nginx/upstream-extra`,
    y publica `${WEB_PUERTO:-8080}:8080`, con un comentario sobre el posible choque de puertos (análisis B4);
  - servicio `backend-3` (perfil `escalado`, `<<: *backend`, `INSTANCIA_ID: backend-3`, IP
    `${IP_BACKEND_3:-172.28.0.18}`);
  - declarar los volúmenes;
  - `IP_BACKEND_3` y `WEB_PUERTO` en `.env.example`, **sin tocar el `.env`**.

  El modo de desarrollo (5173) no cambia (FR-022).

- [X] T078 [US4] Hacer pasar T073, y en la copia de verificación comprobar las cabeceras de `http://localhost:8080`
      con `curl -sI`. Guardar la salida en `evidencia/despliegue/<fecha>-cabeceras-local/`, sin cookies.
- [X] T079 [US4] Crear `carga/escalado/agregar-instancia.sh` y `.ps1`:
  1. el guardián del proyecto;
  2. k6 con carga constante (escenario `horarios` en el modo `constant-arrival-rate`, por variable);
  3. a los 60 s, `docker compose --profile escalado up -d --no-deps backend-3`;
  4. espera a que `/salud/listo` responda en `${IP_BACKEND_3}`;
  5. escribe `nginx/upstream-extra/backend-3.conf`;
  6. `docker compose exec nginx nginx -s reload`;
  7. al terminar, borra el `.conf`, recarga y detiene `backend-3`;
  8. guarda el throughput antes y después, las solicitudes perdidas (errores de red y 5xx) durante el alta y el
     reparto por instancia en `evidencia/carga/<fecha>-escalado-pr03/`, con la nota "las instancias comparten la
     CPU de un solo equipo" (US4-2).
- [X] T080 [US4] Medir PR03 en la copia de verificación, sin ninguna suite en marcha, y guardar el resultado tal como
      salga, frente a EQ-03 (≥ 1,6 veces y 0 perdidas).

  > 2026-12-07: dos corridas, guardadas las dos. `2026-12-07-1906` (40/s): 36,74 → 39,99 por segundo, 1,09×, el
  > "después" topado por la tasa enviada; `2026-12-07-1912` (80/s, repetida solo por ese motivo de método):
  > 47,12 → 63,51 por segundo, 1,35×. 0 perdidas en las dos. **No cumple** el throughput; las réplicas comparten la
  > CPU de un solo equipo.
  - **PR02 no se mide otra vez** (análisis M11): el resumen de PR03 y la documentación citan la carpeta `reserva` de
    T044, porque `/api/` va al mismo `upstream api`. Una medición a través del 8080 mediría lo mismo con otro puerto.
- [X] T081 [US4] Volver a ejecutar `calidad-web` con el objetivo `http://nginx:8080` (análisis M6) y guardar los 8
      informes de Lighthouse en una carpeta nueva, junto a los de `vite preview` de T066. Comparar las dos en
      `resumen.md`.
- [X] T082 [US4] Confirmar que la CI incluye lo nuevo: `web-estaticos` corre en `test:int` (sin cambios en el flujo),
      y `carga/escalado` en Prettier y ESLint del trabajo `herramientas` (ampliar las rutas si hace falta).

  > 2026-12-07: sin cambios en el flujo. `test:int` recoge `web-estaticos` por su ruta; el trabajo `herramientas` ya
  > pasa `carga` (y `e2e`) a `node --test`, Prettier y ESLint, así que cubre `carga/escalado/` y
  > `carga/test/escalado.test.mjs`, y también `e2e/test/objetivo.test.mjs`.
- [X] T083 [US4] Actualizar **en este commit**:
  - `docs/02-arquitectura-software/despliegue-y-escalabilidad.md`: §2.1 (8080, `WEB_PUERTO`, `backend-3`,
    `upstream-extra`), §4.1 (implementado en local) y §8;
  - `docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md`: EQ-03, y EQ-02/PR02 citado de US1;
  - `docs/05-gestion/04-pruebas.md`: PR03, la prueba nueva y la segunda medición de Lighthouse;
  - `docs/04-modelo-c4/Nivel2-DiagramadeContenedores.md`: Nginx sirve los estáticos;
  - `docs/trazabilidad.md`;
  - README de la plataforma: el modo de producción local y el aviso del puerto 8080.
- [ ] T084 [US4] Verificación de la fase 4:
  - `npm run test:int -- escalado` en verde, incluidos `balanceador` y `web-estaticos`;
  - `npm run test:arch` en verde;
  - `revisar-secretos`, Prettier y ESLint en verde;
  - CI en verde tras el push.

  > 2026-12-07: hecho en local lo que no depende del push: `npm run test:int -- escalado` 7 archivos y 64 de 64
  > (con `balanceador` y `web-estaticos`); `npm run test:arch` 52 de 52; `revisar-secretos` sin hallazgos;
  > `node --test` 86 de 86; Prettier y ESLint en verde (herramientas y los archivos nuevos del backend, más
  > `tsc --noEmit` del backend); `validar-compose` y `docker compose config -q` con los perfiles `produccion` y
  > `escalado` con código 0. Falta la CI tras el push (del responsable).

- [x] T085 (commit `0c7b51d`) [US4] **Del responsable:** commit y push de la fase 4: `feat(009): interfaz de producción en Nginx y
escalado medido con una tercera instancia (fase 4, US4)`.

---

## Fase 5: US6 · Cobertura, insignia y pruebas frágiles (P2, recortable, el 4.º en recortarse) · Criterios 12 y 6

**Objetivo:** un informe de cobertura guardado (la de integración, en una corrida aparte sin metas), la insignia de la
CI, y las 11 pruebas frágiles estables sin quitar aserciones de comportamiento, con las metas medidas como mediana
(FR-034).

**Prueba independiente:** 3 corridas completas seguidas sin fallas de tiempo, y `evidencia/cobertura/` con los
porcentajes y las exclusiones.

**Tiempo:** unas 7 h de máquina. Las suites largas se pueden dejar corriendo de noche, sin mediciones en paralelo.

### Cobertura e insignia

- [X] T086 [P] [US6] En `backend/package.json`, agregar el script `test:cobertura`: Jest con `--coverage`, los
      reportes `json-summary`, `text-summary` y `lcov`, y `collectCoverageFrom` sobre `src/**/*.ts`, excluyendo
      `**/*.d.ts`. Declarar las exclusiones (simuladores, scripts, migraciones y pruebas) en `jest.config.ts` y en
      `jest.int.config.ts`, o en un archivo de cobertura compartido. Sin umbral (FR-030).
- [X] T087 [P] [US6] En `frontend/package.json`, agregar `@vitest/coverage-v8` en la versión exacta que corresponde
      a `vitest@3.2.7` y el script `test:cobertura` (`vitest run --coverage`). En `vite.config.ts`, agregar
      `test.coverage` con `provider: 'v8'`, los reportes `json-summary`, `text-summary` y `lcov`, y las exclusiones
      `src/api/schema*.d.ts` y `test/**`. Sin umbral.
- [X] T088 [US6] En `.github/workflows/plataforma-barberias.yml`:
  - el trabajo `backend` usa `npm test -- --coverage` en lugar de `npm test`;
  - el trabajo `frontend` usa `npm run test:cobertura` en lugar de `npm test`;
  - cada uno hace `upload-artifact` del `coverage-summary.json`;
  - sin secretos y sin umbral.

  La integración no lleva cobertura en la CI.

- [X] T089 [P] [US6] Crear `evidencia/scripts/test/guardar-cobertura.test.mjs`: a partir de un `coverage-summary.json`
      de ejemplo, el resumen tiene las líneas y ramas, las exclusiones y la fecha, y no inventa un total si falta un
      lado.
- [X] T090 [US6] Crear `evidencia/scripts/guardar-cobertura.mjs`: copia el `coverage-summary.json` y escribe
      `resumen.md` con las líneas y ramas por backend y frontend, más las exclusiones y si la corrida fue con
      `COBERTURA=1`, en `evidencia/cobertura/<fecha>-<lado>/`. Debe hacer pasar T089.
- [X] T091 [US6] Insignia del flujo
      (`https://github.com/<dueño>/<repo>/actions/workflows/plataforma-barberias.yml/badge.svg?branch=main`, con el
      dueño y el repositorio tomados de `git remote get-url origin`) en el `README.md` raíz y en el de la plataforma
      (FR-031).
- [X] T092 [US6] Confirmar que el trabajo `herramientas` de la CI ejecuta `guardar-cobertura.test.mjs` (lo cubre
      `evidencia/scripts/test/`) y que Prettier y ESLint cubren `guardar-cobertura.mjs`.

### Pruebas frágiles (FR-032 a FR-034): primero se confirma la causa

- [X] T093 [US6] Ejecutar **sola**, 3 veces, cada una de las 11 pruebas frágiles y anotar la duración y el resultado
      en una tabla de trabajo. Confirmar que cada falla es de tiempo, y no de comportamiento, antes de tocarla. Si una
      falla por comportamiento, detenerse e informar.

#### Metas de un requisito (mediana de 5 repeticiones; la meta no cambia)

- [X] T094 [US6] Crear `backend/test/helpers/medir-meta.ts`:
  - `medirMeta(fn, { repeticiones: 5, meta, techo: 2 * meta, percentil })` devuelve la mediana (o el p95) y cada
    repetición;
  - aserciones: mediana ≤ meta (o p95 ≤ meta) y cada repetición ≤ techo;
  - con `COBERTURA=1`, **no** comprueba los tiempos (solo los registra), porque la instrumentación los falsea. Las
    aserciones de comportamiento de cada prueba siguen activas;
  - con `MEDIR_METAS=1`, guarda las repeticiones en `evidencia/pruebas-fragiles/<fecha>-<prueba>.json`.

  Prueba unitaria en `backend/test/unit/helpers/medir-meta.spec.ts`, que incluye el caso `COBERTURA=1`.

- [X] T095 [P] [US6] `backend/test/integration/asistente/degradacion-asistente.spec.ts`: la meta ≤ 3 s (005 FR-008,
      SC-003) pasa a medirse con `medirMeta` (mediana de 5 y techo de 6 s). Conservar **todas** las aserciones de
      comportamiento (mensaje "no disponible", alternativa manual, el resto de la plataforma igual, el circuito).
- [X] T096 [P] [US6] `backend/test/integration/pagos/proveedor-caido.spec.ts`: la meta ≤ 3 s (003 FR-044, SC-005)
      pasa a `medirMeta`. Conservar la cota inferior de ≥ 1 900 ms, la respuesta inmediata con el circuito abierto
      (< 100 ms; subir su margen solo si T093 lo muestra frágil) y la anulación del pago.
- [X] T097 [P] [US6] `backend/test/integration/plataforma/indicadores-plataforma.spec.ts`: la meta ≤ 3 s con volumen
      (007 SC-005) pasa a `medirMeta`. Conservar los conteos exactos, el borde del mes y el mínimo de citas del volumen.
- [X] T098 [P] [US6] `backend/test/integration/escalado/redis-caido.spec.ts`:
  - el límite de 2 s con la caché caída (006 SC-005, p95 ≤ 2 s) pasa a `medirMeta` con `percentil: 95`;
  - los límites de 1 s y los derivados de `CACHE_TIMEOUT_MS` son márgenes: se suben según T093 sin quitar el
    `>= limiteMs * 0.9`;
  - conservar el TTL ≤ 10 y "0 reservas incorrectas".

#### Resto de las frágiles (solo márgenes; se registra el valor anterior, el nuevo y el motivo)

- [X] T099 [P] [US6] `backend/test/integration/escalado/balanceador.spec.ts`: subir solo los `AbortSignal.timeout` y
      las esperas que T093 señale. Conservar el reparto, la caída de una réplica y `cortadas.length >= 1`.
- [X] T100 [P] [US6] `backend/test/integration/adelantos/confirmacion-adelanto.spec.ts` (y
      `confirmacion-adelanto-concurrencia.spec.ts` si T093 lo señala): solo las esperas y el `testTimeout`. Conservar los
      estados de la cita y del adelanto y el recordatorio.
- [X] T101 [P] [US6] `backend/test/integration/pagos/conciliacion.spec.ts`: solo las esperas. Conservar
      `fallidos >= 1` y "el dinero recibido nunca se ignora".
- [X] T102 [P] [US6] `backend/test/integration/escalado/cache-catalogo.spec.ts`: solo las esperas. Conservar el TTL
      `> 0` y `≤ 10` y los casos de invalidación.
- [X] T103 [P] [US6] `backend/test/integration/shared/cache-compartida.spec.ts`: subir los márgenes de respuesta
      (`< 50` ms y `< 600` ms) solo si T093 lo muestra. Conservar los TTL (110 a 120, > 86 000, 50 000 a 60 000).
- [X] T104 [P] [US6] `frontend/test/pages/historial-pagos.spec.tsx`: solo las esperas de Testing Library y el
      tiempo límite por prueba, si T093 lo muestra. `vite.config.ts` ya tiene `testTimeout: 30_000`: comprobar si eso ya
      lo resolvió. Conservar las aserciones de los textos de estado.
- [X] T105 [P] [US6] `frontend/test/pages/transferencia.spec.tsx`: igual que T104. Conservar el flujo "elegir un plan
      y pagar por transferencia".
- [X] T106 [US6] Comprobar que ninguna aserción de comportamiento se quitó. Comparar con `git diff` el número de
      `expect(` por archivo, antes y después: solo puede igualarse o subir, salvo los `expect` de tiempo reemplazados por
      `medirMeta`, que se anotan uno por uno.
- [X] T107 [US6] Tres corridas completas seguidas, **sin cobertura**, del backend (`test`, `test:int` y `test:arch`) y
      del frontend. Las 11 no fallan por tiempo (SC-009). Una de ellas, con `MEDIR_METAS=1`, guarda las repeticiones.
  - Si una meta sigue inestable con la mediana, pasarla a la suite aparte `test:metas` (un `jest.metas.config.ts` y
    un paso `continue-on-error` en la CI) y documentarlo. **La meta no cambia.**
- [X] T108 [US6] **Corrida aparte de cobertura** (análisis A4): `test:cobertura` del backend (unidad e integración) con
      `COBERTURA=1`, sin exigir las metas de tiempo, y la del frontend. Guardar con T090 en `evidencia/cobertura/`. Esta
      corrida no cuenta para SC-009, y así se escribe.
- [X] T109 [US6] Actualizar **en este commit**:
  - `docs/05-gestion/04-pruebas.md`:
    - cobertura con su enlace y la nota de la corrida aparte;
    - tabla de las 11 pruebas con el valor anterior, el nuevo, el motivo y si es meta o margen (FR-033);
    - totales;
  - `docs/trazabilidad.md`;
  - README: la insignia.
- [ ] T110 [US6] Verificación de la fase 5:
  - las 3 corridas de T107 en verde;
  - `revisar-secretos` en verde;
  - la CI en verde, con la cobertura subida como artefacto;
  - la insignia muestra la corrida de `main` tras el push.

  Estado (2026-12-08): en local, `revisar-secretos`, `node --test` (92), Prettier y ESLint en verde. En las 3 corridas
  de T107 las 11 no fallaron, pero no las 3 en verde del todo: 2, 0 y 1 fallas de tiempo en `carga-barberos`,
  `carga-servicios` y `registro-indicadores`, que pasan 3 de 3 solas (`04-pruebas.md` §2.9). Falta la CI tras el push
  (del responsable).
- [x] T111 (commit `0067de2`) [US6] **Del responsable:** commit y push de la fase 5: `test(009): cobertura, insignia de CI y pruebas de
tiempo estabilizadas sin quitar aserciones (fase 5, US6)`.

---

## Fase 6: US5 · Base de datos con evidencia (P2, recortable, el 3.º en recortarse) · Criterio 9

**Objetivo:** guardar los planes reales de las consultas críticas (sin valores de parámetros), el pool calculado,
mediciones con 52 000, 130 000 y 260 000 citas (con la extrapolación marcada como estimación) y el simulacro de
respaldo y restauración (PR22), con la excepción acotada del superusuario.

**Prueba independiente:** `evidencia/base-de-datos/` con los planes, el pool, el volumen y el acta, con sus
fechas, comandos y tiempos.

**Depende de:** US1 (k6 con poca carga).

### Pruebas (primero)

- [x] T112 [P] [US5] Crear `evidencia/scripts/test/planes.test.mjs`: `extraer-planes`, con un registro de ejemplo de
      `auto_explain` en JSON:
  - separa las consultas críticas por patrón (horarios libres, agenda, reserva, reportes e indicadores);
  - indica el índice usado o "Seq Scan";
  - **nunca** descarta un plan sin índice;
  - **descarta** cualquier `Query Parameters` o valor literal que aparezca, y conserva solo el texto con `$1`, `$2`…
    (análisis A7).
  - **Hecho (2026-12-10):** 6 casos en verde (5 de la tarea y 1 del `INSERT` y el redondeo, agregado al ejecutar).
- [x] T113 [P] [US5] Crear `evidencia/scripts/test/simulacro.test.mjs`: la comparación de conteos detecta una
      diferencia de una fila, y el acta marca "no cumple" si RLS no está activa o si los conteos difieren.
  - **Hecho (2026-12-10):** 9 casos en verde; uno comprueba la lista cerrada de tablas sin RLS por diseño
    (`provider_event`) y que cualquier otra tabla sin RLS no cumple.
- [x] T114 [P] [US5] Crear `semilla/test/volumen.test.mjs`:
  - el generador de franjas no solapa las citas de un mismo barbero ni de un mismo cliente dentro de un tenant
    (restricciones de exclusión de la migración 0011);
  - reparte el total pedido entre las barberías;
  - con una muestra cuyo ritmo proyecta más de 45 minutos, termina con el código 7 y propone el mayor múltiplo de
    52 000 que quepa (análisis M4).
  - **Hecho (2026-12-10):** 7 casos en verde.
- [x] T115 [P] [US5] Crear `evidencia/scripts/test/superusuario.test.mjs`: `revisar-superusuario` falla si `postgres`
      aparece como usuario de conexión (`-U postgres`, `postgres://postgres:`, `PGUSER=postgres`) en un archivo que no sea
      `evidencia/scripts/simulacro-respaldo.*`, `docker-compose.yml` (servicio `db`) o `db/init/`. Pasa con el simulacro
      (análisis C2).
  - **Hecho (2026-12-10):** 6 casos en verde. **Desviación:** el repositorio ya tenía 5 archivos con el superusuario
    antes de 009 (`README.md` y `backend/scripts/demo-avisos.ts`, `demo-caida.ts`, `demo-vencimiento.ts` y
    `medir-horarios.ts`); quedan en una lista cerrada `EXCEPCIONES_PREVIAS`, cada uno con su motivo, y un test
    comprueba que cualquier otro archivo falla.

### Implementación

- [x] T116 [US5] Crear `docker-compose.medicion.yml`, que sobrescribe el `command` de `db` con
      `shared_preload_libraries=auto_explain`, `auto_explain.log_min_duration=0`, `auto_explain.log_analyze=on`,
      `auto_explain.log_buffers=on`, `auto_explain.log_format=json`, **`auto_explain.log_parameter_max_length=0`** y
      `max_connections=100`. Comentario: nunca para medir las cifras de US1, y por qué no se registran los parámetros.
  - **Hecho (2026-12-10):** `docker compose -f docker-compose.yml -f docker-compose.medicion.yml config -q` con código
    0; usado en las tres capturas de planes y retirado después de cada una (`shared_preload_libraries` vacío al final).
- [x] T117 [US5] Crear `evidencia/scripts/extraer-planes.mjs` y `.sh`/`.ps1`:
  - primero, el guardián del proyecto;
  - leen `docker compose logs db`, extraen los planes y guardan cada uno en
    `evidencia/base-de-datos/<fecha>-planes/`, con el texto con marcadores;
  - escriben un `resumen.md` que dice qué índice usa cada consulta (FR-024).

  Debe hacer pasar T112.
  - **Hecho (2026-12-10):** T112 en verde; las carpetas llevan el volumen en el nombre (`<fecha>-planes-52k`, etc.).

- [x] T118 [US5] Crear `semilla/volumen.mjs`, `semilla/volumen.sql` y `semilla/volumen.sh`/`.ps1` (research R07,
      análisis M4):
  - el guardián del proyecto;
  - crea por la API las barberías `volumen-*`, con sus barberos, servicios y clientes;
  - inserta las citas **dentro de la base, por conjuntos**, con `psql` en el contenedor `db` como `barberias_app`
    (con la URL de desarrollo de Compose; **nunca** `postgres` ni el dueño). Por cada barbería, en una transacción:
    - `select set_config('app.tenant_id', <tenant>, true)`;
    - `INSERT INTO appointment … SELECT … FROM generate_series(…)` en franjas que no se solapan;
    - el historial de estados, en `appointment_status_history`;
  - no usa `COPY FROM`, que no se admite con RLS;
  - mide primero una muestra de 10 000 citas y proyecta el tiempo. Si supera los 45 minutos, termina con el código 7.
  - `--citas` acumula: se llama con 52 000, luego hasta 130 000 y luego hasta 260 000.

  Debe hacer pasar T114.
  - **Hecho (2026-12-10):** T114 en verde; en la copia, 52 000, 130 000 y 260 000 citas (proyecciones de 0,8, 1,6 y
    2,1 min). Los clientes se crean con el alta presencial del propietario, para no chocar con el límite de registros.

- [x] T119 [US5] Crear `evidencia/scripts/pool.mjs`:
  - el guardián del proyecto;
  - lee de la lista blanca los tamaños de los pools (`DB_POOL_APP_MAX`, `DB_POOL_PUBLICO_MAX`, los de plataforma y
    dueño, desde la configuración del backend);
  - calcula `N × Σ pools + migraciones + reserva` frente a `max_connections`, para 2 y 3 instancias;
  - muestrea `pg_stat_activity` (como `barberias_app`, solo los conteos por estado) durante un escenario de k6;
  - guarda en `evidencia/base-de-datos/<fecha>-pool/` (FR-025).
  - **Hecho (2026-12-10):** 4 casos en `evidencia/scripts/test/pool.test.mjs` (en verde) y
    `evidencia/base-de-datos/2026-12-10-2226-pool/`.
- [x] T120 [US5] Crear `evidencia/scripts/simulacro-respaldo.sh` y `.ps1` (PR22, FR-027; research R07, excepción
      acotada C2):
  1. el guardián del proyecto;
  2. `docker compose exec db pg_dump -U postgres -Fc barberias` (superusuario **solo dentro del contenedor `db`**);
  3. `createdb barberias_restaurada`;
  4. `pg_restore`;
  5. conteos por tabla en las dos bases;
  6. `relrowsecurity` y `relforcerowsecurity` en las tablas de negocio;
  7. una consulta con `barberias_app` sin tenant devuelve 0 filas;
  8. tiempos de respaldo y de restauración frente a RPO ≤ 24 h y RTO ≤ 4 h;
  9. `dropdb barberias_restaurada` **siempre**;
  10. acta en `evidencia/base-de-datos/<fecha>-simulacro-pr22/`, con un apartado "Excepción acotada" que explica por
      qué se usa el superusuario y dónde no se usa.

  Nunca toca el volumen ni la base `barberias`, salvo para leerla. No crea roles. Debe hacer pasar T113.
  - **Hecho (2026-12-10):** además detiene las dos réplicas durante el respaldo y los conteos (para que los conteos
    del origen correspondan al respaldo) y las vuelve a iniciar siempre. Ejecutado en la copia con las dos variantes,
    las dos **cumplen**: `.ps1` (acta `2026-12-10-2235`) y `.sh` con Git Bash (acta `2026-12-10-2254`). Al ejecutarlos
    aparecieron dos fallas, ya corregidas: el `.ps1` no se podía analizar en Windows PowerShell 5.1 (la "Ó" de UTF-8
    sin BOM se lee como una comilla), y el `.sh` en Git Bash le pasaba a Node una ruta `/tmp/…` que este no encuentra
    (ahora se convierte con `cygpath` si existe). En los dos casos la limpieza funcionó: no quedó `barberias_restaurada`
    y las réplicas volvieron a iniciar.

- [x] T121 [US5] Crear `evidencia/scripts/revisar-superusuario.mjs`, que debe hacer pasar T115.
  - **Hecho (2026-12-10):** T115 en verde; código 0 sobre el repositorio.
- [x] T122 [US5] Ampliar el trabajo `herramientas` de la CI: `semilla/test/volumen.test.mjs` (lo cubre
      `semilla/test/`), los tests nuevos de `evidencia/scripts/test/`, `node evidencia/scripts/revisar-superusuario.mjs`, y
      `semilla/volumen.*` en Prettier y ESLint.
  - **Hecho (2026-12-10):** los patrones existentes ya cubrían las pruebas y los archivos nuevos; se agregaron
    `node evidencia/scripts/revisar-superusuario.mjs` y `docker compose -f docker-compose.yml -f
    docker-compose.medicion.yml config -q`. La CI en verde se comprueba tras el push (T125).
- [x] T123 [US5] En la copia de verificación, sin ninguna suite en marcha:
  1. planes con `docker-compose.medicion.yml` y un escenario de k6 con poca carga;
  2. volumen de 52 000 citas y medición de horarios y reportes (k6 apuntando a una barbería `volumen-*`), luego hasta
     130 000 y luego hasta 260 000, midiendo en cada punto;
  3. extrapolación a 1 000 000 en `resumen.md` (recta del p95 y del costo del plan, marcada "estimación, no
     medición");
  4. el pool;
  5. el simulacro.

  Guardar todo **tal como salga**. Volver a levantar `db` sin el archivo de medición.

  - **Hecho (2026-12-10)** en `barberias-verificacion` (SHA `4d8162f`), con el frontend de la copia detenido desde la
    tercera corrida. Resultados en `evidencia/base-de-datos/` y `evidencia/carga/` (carpetas `2026-12-10-2126` a
    `2026-12-10-2235`) y en `docs/02-arquitectura-software/multi-tenancy-y-datos.md` §9:
    - volumen: horarios p95 408,5 / 431,7 / 714,4 ms y reportes p95 456,9 / 467,9 / 883,6 ms, **cumplen** en la
      segunda corrida de cada punto; **las primeras no cumplen** (1 027,7 ms con Vite encendido; 1 347,8 y 841,7 ms
      con la caché fría) y quedan guardadas;
    - extrapolación a 1 000 000, **estimación**: 1 833 ms y 2 452 ms, no cumpliría;
    - planes de las 5 consultas; los indicadores hacen `Seq Scan` de `appointment`;
    - pool: caben 4 instancias, 11 conexiones vistas como mucho;
    - simulacro: **cumple** (2235). El de las 2228 dijo "no cumple" por un error de la comprobación
      (`provider_event`), corregido;
    - `db` sin `auto_explain` al terminar; `evidencia/` traída tras `revisar-secretos` en verde.

- [x] T124 [US5] Actualizar **en este commit**:
  - `docs/02-arquitectura-software/multi-tenancy-y-datos.md`: pool, respaldo y restauración (con la excepción acotada
    y su motivo), el volumen con su extrapolación, y lo no construido (réplicas de lectura, particionado, PgBouncer)
    con su motivo y la condición para construirlos, FR-028;
  - `docs/02-arquitectura-software/despliegue-y-escalabilidad.md`: §6, "respaldos restaurados con éxito", con el
    enlace; §8;
  - `docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md`: EQ-22;
  - `docs/05-gestion/04-pruebas.md`: PR22;
  - `docs/trazabilidad.md`.
  - **Hecho (2026-12-10):** los cinco documentos; en `multi-tenancy-y-datos.md`, la §9 nueva (pool, volumen,
    planes, superusuario, simulacro y lo no construido con su condición).
- [ ] T125 [US5] Verificación de la fase 6:
  - `node --test` de las carpetas de herramientas en verde;
  - `revisar-superusuario` y `revisar-secretos` en verde;
  - acta y planes guardados, sin valores de parámetros;
  - la base `barberias_restaurada` ya no existe;
  - Prettier y ESLint en verde;
  - CI en verde tras el push. Si US6 se recortó, se aplica la regla de R13.
  - **Comprobado en local (2026-12-10):** `node --test` de las 5 carpetas, 130 de 130; `revisar-superusuario` y
    `revisar-secretos` con código 0; planes sin valores de parámetros (sin UUID, correos, teléfonos, fechas ni
    `Query Parameters` en los 35 archivos); `barberias_restaurada` y el archivo del respaldo ya no existen; Prettier y
    ESLint en verde. **Queda sin marcar** hasta la CI en verde tras el push del responsable.
- [ ] T126 [US5] **Del responsable:** commit y push de la fase 6: `feat(009): evidencia de escalabilidad de la base
de datos y simulacro de respaldo (fase 6, US5)`.

---

## Fase 7: US7 · Dominio, CDN y CD por extracción (P3, recortable, el 2.º en recortarse) · Criterios 10 y 12

**Objetivo:** la demo en `https://ayacuchobarber.shop` por un túnel con nombre desde el Nginx de Compose (mismo
origen), con la CDN de Cloudflare, en el proyecto `barberias-publicacion` con la subred `172.30.0.0/24`, con
contraseñas al azar no versionadas y CD por extracción (pull-based).

**Prueba independiente:** HTTPS válido, `cf-cache-status: HIT` en `assets`, y una publicación medida desde el fin de
la CI verde hasta el nuevo `version.json`.

**Depende de:** US4 (8080 y `frontend-dist`), T003 (ADR-035) y T004 (aclaración PATCH, para T141).

> **Replanteo de la fase 7 (desviación 2026-12-10; spec "Desviaciones", ADR-037).** Decisiones del responsable:
> (1) CD por extracción **en la EC2** (vía a): un temporizador de systemd o cron consulta a GitHub con un token de solo
> lectura y ejecuta `despliegue-aws/desplegar.sh`; ningún flujo de `.github/workflows/` despliega ni guarda
> credenciales (principio XII), y `.github/workflows/despliegue-aws.yml` no se versiona; (2) Cloudflare **solo DNS**,
> sin proxy ni CDN; (3) EC2 única con Caddy, sin ALB, sin servidores separados y sin respaldos.
>
> - **Objetivo, tal como queda:** la demo en `https://ayacuchobarber.shop` servida por Caddy en la EC2 hacia el Nginx
>   del 8080, con la IP real del visitante, contraseñas al azar no versionadas y CD por extracción en la EC2.
> - **Prueba independiente, tal como queda:** HTTPS válido (Let's Encrypt), redirecciones HTTP → HTTPS y `www` →
>   raíz, `cache-control` inmutable en `assets` servido por Caddy, y una publicación medida desde el fin de la CI verde
>   hasta el nuevo `version.json` de la EC2. **`cf-cache-status: HIT` no se puede comprobar: CDN no cumplida.**
> - T127, T128, T130, T136, T138 y T145 **no aplican** y se sustituyen por T127b, T128b, T130b, T136b, T138b y T145b.
>   Las demás tareas de la fase se reescriben abajo con una nota fechada; su texto original se conserva. Ninguna
>   tarea se marca como hecha en este replanteo.

### Viabilidad (tiempo limitado; decide el corte)

- [ ] T127 [US7] **Comprobación de viabilidad, con un límite de 3 horas** (las cuentas y el DNS los opera el
      responsable; el agente solo prepara y ejecuta pruebas sin secretos y documenta). Comprobar lo siguiente:
  1. que `cloudflared` **gestionado localmente** acepte una regla de entrada comodín (`*.ayacuchobarber.shop`) y el
     dominio raíz en `config.yml`;
  2. que el Universal SSL de la zona cubra `ayacuchobarber.shop` y `*.ayacuchobarber.shop` (se ve en el panel y con
     `openssl s_client` contra un subdominio una vez creado el DNS);
  3. cómo pasar el identificador del túnel **sin versionarlo**: por nombre con el archivo de credenciales
     `tunel.json` (nombre fijo), o por una variable de `publicacion/publicacion.env`.

  Resultado en `evidencia/despliegue/<fecha>-viabilidad.md`, sin identificadores ni secretos.
  - **Si 1 o 3 fallan** o se agota el tiempo, el corte queda **decidido en esta tarea**: US7 y US8 no se construyen.
    Se documenta el motivo en `spec.md` ("Desviaciones"), en `docs/trazabilidad.md` y en el despliegue, y la
    evidencia de despliegue es la demo local de US4 (FR-040). Se saltan T128 a T153 y toda la fase 8.
  - **Si solo falla 2**, US7 sigue con el raíz y `www`, y se recorta US8.

  > **No aplica (2026-12-10), sustituida por T127b:** no hay túnel ni `cloudflared`.

- [ ] T127b [US7] **Viabilidad de la vía real (EC2 con Caddy y Cloudflare solo DNS)**, con un límite de 3 horas. El
      agente prepara los comandos y el responsable los ejecuta contra el dominio, sin secretos:
  1. `dig A` (o `nslookup`) de la raíz y de `www`: registros A, **sin** proxy de Cloudflare;
  2. `openssl s_client` contra la raíz y `www`: emisor (Let's Encrypt) y nombres del certificado;
  3. `curl -sI http://…` → 301/308 a `https://`, y `https://www.…` → 301 a la raíz;
  4. puertos abiertos según el grupo de seguridad (80 y 443; 22 restringido), sin publicar la IP;
  5. costo mensual estimado de la EC2, región (datos personales fuera del país) y dónde viven los secretos (FR-035);
  6. **decisión para la fase 8:** el comodín `*.ayacuchobarber.shop` exige el reto **DNS-01**: Caddy compilado con el
     plugin de Cloudflare y un token de API de Cloudflare limitado a editar la zona. Si no es viable en el plazo, US8
     se recorta (FR-047).

  Evidencia: `evidencia/despliegue/<fecha>-viabilidad.md`, **sin IPs públicas, sin identificadores de instancia, de
  cuenta ni de zona** y sin secretos.

- [ ] T128 [US7] **Del responsable:** crear el túnel con nombre (con `cloudflared tunnel login` y `tunnel create`, en
      su equipo), guardar el archivo de credenciales como **`publicacion/secretos/tunel.json`** (nombre fijo, análisis
      M5) y no compartir su contenido.

  > **No aplica (2026-12-10), sustituida por T128b:** no hay túnel ni `tunel.json`.

- [ ] T128b [US7] **Del responsable:** inventario de la EC2 **sin identificadores**: tipo de instancia, sistema,
      región, puertos del grupo de seguridad (80, 443 y 22 restringido), versión de Docker y de Caddy, y memoria
      disponible para construir el frontend. Evidencia: una sección de `evidencia/despliegue/<fecha>-viabilidad.md`
      (T127b), sin IP, ID de instancia ni de cuenta.
- [ ] T129 [US7] **Del responsable:** crear un token de GitHub **de grano fino, de solo lectura (Actions: read) y
      limitado a este repositorio**, y guardarlo en `publicacion/publicacion.env` (a partir del ejemplo de T139).

  > **Reescrita (2026-12-10):** el token se guarda **en la EC2**, fuera del repositorio, en un archivo propio con
  > permisos `600` y separado del `.env` de la aplicación (a partir del ejemplo de T139). No en el equipo del
  > responsable.

- [ ] T130 [US7] **Del responsable:** en Cloudflare, crear los registros DNS **proxied** del dominio raíz y de `www`
      hacia el túnel, y activar **Always Use HTTPS**. El comodín `*` se crea en la fase 8 (T154).

  > **No aplica (2026-12-10), sustituida por T130b:** Cloudflare queda solo como DNS, sin proxy.

- [ ] T130b [US7] **Del responsable:** confirmar que los registros A de la raíz y de `www` siguen **solo DNS** (nube
      gris) hacia la EC2, y que la redirección HTTP → HTTPS y `www` → raíz la hace Caddy. Ya está configurado desde el
      despliegue del 2026-12-08; la evidencia sale de T127b y T146.

### Pruebas (primero)

- [x] T131 [P] [US7] Crear `backend/test/helpers/nginx-publicacion.ts`: levanta Nginx con `nginx.conf`,
      `default.conf.template`, `web.conf.template` y `publicacion.conf.template`, con un `dist` de prueba, delante de dos
      instancias en proceso. Simula `cloudflared` con la variable de plantilla `IP_CLOUDFLARED` apuntando al cliente de
      la prueba.

  > **Reescrita (2026-12-10):** el ayudante levanta Nginx con el override de la EC2 de T137 (en lugar de
  > `publicacion.conf.template`) y **simula Caddy**: el cliente de la prueba hace de proxy de confianza
  > (`set_real_ip_from` con su IP, por variable) y envía `X-Forwarded-For`. Directivas esperadas:
  > `real_ip_header X-Forwarded-For` y `real_ip_recursive on`.

- [x] T132 [US7] Crear `backend/test/integration/escalado/nginx-publicacion.spec.ts` (parte de US7):
  - con `CF-Connecting-IP: 203.0.113.7` desde la IP de `cloudflared`, el backend ve esa IP: el límite de
    solicitudes cuenta por ella, y dos IP distintas no comparten el contador;
  - desde otra IP, la cabecera se **ignora**;
  - un `Host` reservado (`api.`) responde 301 al raíz;
  - `/assets/*` sale con la caché inmutable y `/` con `no-cache`.

  > **Reescrita (2026-12-10):** primero, **confirmar el hallazgo** de `04-pruebas.md` §5.6 con la configuración
  > actual (sin `set_real_ip_from`): dos visitantes distintos detrás del proxy comparten el contador del límite por
  > IP. Después, con el override de T137:
  > - con `X-Forwarded-For: 203.0.113.7` desde la IP del proxy de confianza, el backend ve `203.0.113.7`, y dos IP
  >   distintas no comparten el contador;
  > - desde una IP que no es de confianza, `X-Forwarded-For` se **ignora**;
  > - `/assets/*` sale con la caché inmutable y `/` con `no-cache`.
  >
  > El caso del `Host` reservado pasa a la fase 8 (lo resuelve Caddy, no Nginx).
  >
  > **Hecho (2026-12-11), T131 y T132:** `backend/test/helpers/nginx-publicacion.ts` y
  > `nginx-publicacion.spec.ts`, **16 de 16 en verde**. Hallazgo confirmado sin el override: todos los visitantes
  > llegan con la IP del puente y, tras 5 fallos de A, el ingreso correcto de B recibe 429. Con el override: el backend
  > ve la IP de `X-Forwarded-For`, la suplantación por la izquierda se descarta, B recibe 200 y A 429; desde una IP no
  > confiable la cabecera se ignora. Además (no exigido): Nginx responde 301 a los `Host` reservados, como defensa si
  > Caddy llegara a reenviarlos.
- [x] T133 [P] [US7] Crear `publicacion/test/gitignore.test.mjs` (`node --test`, con `git check-ignore`):
      `publicacion/publicacion.env`, `publicacion/secretos/tunel.json` y `publicacion/secretos/cuentas-publicadas.json`
      están ignorados; `publicacion/publicacion.env.example`, `publicacion/cuentas-publicadas.example.json` y
      `publicacion/red-publicacion.env` **no** lo están.

  > **Reescrita (2026-12-10):** sin `tunel.json` ni `red-publicacion.env`. Rutas ignoradas: el archivo del token y el
  > de variables de la EC2 (por ejemplo `despliegue-aws/aws.env`) y `**/cuentas-publicadas.json`. No ignoradas:
  > `despliegue-aws/aws.env.example` y `despliegue-aws/cuentas-publicadas.example.json`. La prueba vive en
  > `despliegue-aws/test/`.
  >
  > **Hecho (2026-12-11):** `despliegue-aws/test/gitignore.test.mjs` en verde (`git check-ignore --no-index`).

- [x] T134 [P] [US7] Ampliar `semilla/test/semilla.test.mjs` con el modo publicación:
  - genera contraseñas distintas por cuenta, que cumplen la política;
  - las escribe solo en la ruta de salida indicada, de forma atómica;
  - **no** las imprime (se captura `stdout` y `stderr`);
  - con una cuenta existente y una contraseña guardada que no sirve, termina con código 4;
  - `--reiniciar-contrasenas` sin `--modo publicacion` termina con código 3.

  > **Hecho (2026-12-11), T134 y T143:** `semilla/test/semilla.test.mjs`, 33 de 33 en verde (también: permisos 600
  > en POSIX, sin archivo temporal sobrante, segunda corrida con 0 creadas y las mismas contraseñas). Contra la API
  > real en local, con base nueva: 47 creadas, luego 0; las cuentas generadas entran (200).
- [x] T135 [P] [US7] Crear `publicacion/test/actualizador.test.mjs` con una API de GitHub falsa:
  - publica solo una corrida `success` de `push` en `main`;
  - rechaza un artefacto cuyo `version.json` no coincide con el `head_sha`;
  - copia `assets/` sin borrar los de las últimas 24 h;
  - escribe `index.html` y `version.json` al final;
  - registra la publicación;
  - si falla, conserva la versión anterior;
  - nunca registra el token;
  - **sin token, o con un 401 o un 403** (análisis M10): registra el error, no publica, y tras 3 errores seguidos
    espera 1 hora y lo registra una sola vez.

  > **Reescrita (2026-12-10), vía a:** el actualizador corre en la EC2. En lugar de copiar `assets/`, ante una corrida
  > verde nueva de `push` en `main` hace checkout de ese SHA y ejecuta `desplegar.sh` (simulado en la prueba); luego
  > comprueba que el `version.json` servido coincide con el `head_sha`. Se mantienen: solo corridas verdes de `main`,
  > registro en `publicaciones.jsonl`, conservar la versión anterior si falla, nunca registrar el token y la espera
  > tras 401 o 403. Vive en `despliegue-aws/test/`.
  >
  > **Hecho (2026-12-11), T135 y T142:** `despliegue-aws/test/actualizador.test.mjs`, 15 de 15 en verde con una API
  > de GitHub, un Nginx y un `ejecutar` falsos. No se instaló nada en la EC2.

- [ ] T136 [P] [US7] Crear `publicacion/test/configuracion.test.mjs` (análisis M5 y A1):
  - `publicacion/cloudflared/config.yml` no contiene ningún UUID ni identificador de cuenta o zona, y su
    `credentials-file` termina en `/tunel.json`;
  - `publicacion/red-publicacion.env` define `RED_SUBRED=172.30.0.0/24` y todas las `IP_*` dentro de esa subred, sin
    repetirse.

  > **No aplica (2026-12-10), sustituida por T136b:** no hay `config.yml` del túnel ni subred `172.30`.

- [x] T136b [P] [US7] Crear `despliegue-aws/test/configuracion.test.mjs` (`node --test`):
  - `despliegue-aws/Caddyfile` y `despliegue-aws/docker-compose.aws.yml` no contienen tokens, claves, correos reales,
    IPs públicas ni identificadores de cuenta (solo referencias `${VARIABLE}`);
  - en `docker-compose.aws.yml`, `nginx` publica solo en `127.0.0.1`, y `db` y `redis` no publican puertos;
  - `caddy validate` del `Caddyfile` con la imagen oficial `caddy` en Docker (etiqueta exacta) termina en 0.

  Sin subred `172.30`. Evidencia: la salida de `node --test` en la verificación de la fase (T152).

  > **Hecho (2026-12-11):** en verde con `caddy:2.10.2-alpine`. Comprueba además que **todos** los puertos del
  > override salen en `127.0.0.1` (se encontraron `pasarela-simulada`, `whatsapp-simulado` y `frontend` en `0.0.0.0` y
  > se corrigieron), que no hay montajes anidados de Nginx y que `PROXIES_CONFIABLES` es la IP de Nginx.

### Implementación

- [x] T137 [US7] Crear `nginx/templates/publicacion.conf.template` según
      [contracts/nginx-y-publicacion.md](contracts/nginx-y-publicacion.md) §2:
  - puerto 8081 (no publicado);
  - `set_real_ip_from ${IP_CLOUDFLARED}` y `real_ip_header CF-Connecting-IP`;
  - `server_name` para `${DOMINIO_PUBLICO}` y `www.${DOMINIO_PUBLICO}`, y para los reservados con un 301;
  - la misma interfaz y `/api/` que el 8080.

  Debe hacer pasar T132.

  > **Reescrita (2026-12-10):** sin 8081. Crear un override de `web.conf.template` **solo para la EC2** (montado desde
  > `despliegue-aws/docker-compose.aws.yml`) con `set_real_ip_from ${IP_PROXY_CONFIABLE}` (la puerta del puente de
  > Docker, hoy `172.28.0.1`), `real_ip_header X-Forwarded-For` y `real_ip_recursive on`, de modo que
  > `proxy_set_header X-Forwarded-For $remote_addr` lleve la IP del visitante. La plantilla local no cambia. Debe
  > hacer pasar T132 reescrita. **Efecto en la demo publicada:** cambia cómo cuentan los límites por IP en vivo.
  >
  > **Hecho (2026-12-11):** `despliegue-aws/nginx/web.ec2.conf.template` (las directivas a nivel `http`, sin
  > duplicar `web.conf.template`, más el 301 de los `Host` reservados). **Defecto hallado en T148 y corregido:** montar
  > el archivo dentro del directorio `nginx/templates` (de solo lectura) impedía arrancar Nginx ("read-only file
  > system"); ahora `docker-compose.aws.yml` monta las plantillas archivo por archivo y T136b lo comprueba.

- [ ] T138 [US7] Crear `publicacion/cloudflared/config.yml`:
  - reglas para el raíz y `www` hacia `http://nginx:8081`, y al final `http_status:404`;
  - `credentials-file: /etc/cloudflared/secretos/tunel.json`;
  - **sin** identificadores: el modo de pasar el túnel sale de T127.

  > **No aplica (2026-12-10), sustituida por T138b:** no hay túnel.

- [x] T138b [US7] Dejar `despliegue-aws/Caddyfile` (ya versionado) como la configuración de entrada: raíz →
      `reverse_proxy 127.0.0.1:8080`, `www` → 301 a la raíz, sin secretos. Agregar al trabajo `herramientas` de la CI
      `caddy validate --config despliegue-aws/Caddyfile` con la imagen oficial `caddy` (etiqueta exacta), sin
      secretos ni despliegue. Evidencia: el paso en verde en la CI.

  > **Hecho en local (2026-12-11):** el mismo comando de la CI (`caddy:2.10.2-alpine`, `--network none`) dice "Valid
  > configuration". El paso de la CI se ve tras el push del responsable.
- [x] T139 [US7] Crear:
  - `publicacion/publicacion.env.example`: los nombres sin valores (token de GitHub de solo lectura, dueño y
    repositorio, nombre del túnel y, si T127 lo exige, la variable del identificador);
  - `publicacion/cuentas-publicadas.example.json`: con marcadores `"<generada>"`;
  - `publicacion/red-publicacion.env`: `RED_SUBRED=172.30.0.0/24` y `IP_NGINX=172.30.0.10` …
    `IP_CLOUDFLARED=172.30.0.17` e `IP_BACKEND_3=172.30.0.18`.

  En `.gitignore`, agregar `publicacion/publicacion.env`, `publicacion/secretos/` y `**/cuentas-publicadas.json`.
  Debe hacer pasar T133 y T136.

  > **Reescrita (2026-12-10):** crear `despliegue-aws/aws.env.example` (solo nombres: `SMTP_AWS_USUARIO`,
  > `SMTP_AWS_CLAVE`, el token de GitHub de solo lectura, dueño y repositorio) y
  > `despliegue-aws/cuentas-publicadas.example.json` con marcadores `"<generada>"`. **Sin** `red-publicacion.env`. En
  > `.gitignore`, los archivos reales de la EC2 y `**/cuentas-publicadas.json`. Debe hacer pasar T133 y T136b.
  >
  > **Hecho (2026-12-11):** más `actualizador/actualizador.env.example`; en la EC2 los secretos viven en
  > `~/barberias-secretos` (fuera de `~/app`, que `desplegar.sh` sincroniza con `rsync --delete`).

- [x] T140 [US7] Crear `docker-compose.publicacion.yml`:
  - servicio `cloudflared` (perfil `publicacion`, `cloudflare/cloudflared:<etiqueta exacta>`, IP
    `${IP_CLOUDFLARED:-172.30.0.17}`, monta `config.yml` y `publicacion/secretos/` de solo lectura, `env_file:
publicacion/publicacion.env`, **nunca** `.env`);
  - servicio `actualizador-frontend` (perfil `publicacion`, `node:22`, monta `publicacion/actualizador`, el volumen
    `frontend-dist` y `evidencia/despliegue`, `env_file: publicacion/publicacion.env`);
  - en `backend-1` y `backend-2`, `environment` con `CORS_ORIGIN`, `FRONTEND_BASE_URL`, `URL_PUBLICA` y
    `PAGOS_URL_RETORNO` igual a `https://${DOMINIO_PUBLICO:-ayacuchobarber.shop}`;
  - en `nginx`, las variables `DOMINIO_PUBLICO`, `DOMINIO_PUBLICO_REGEX` (`ayacuchobarber\.shop`) e
    `IP_CLOUDFLARED`.

  Comentario: siempre con `-p barberias-publicacion` y `red-publicacion.env` exportado.

  > **Reescrita (2026-12-10):** no se crea `docker-compose.publicacion.yml` ni el servicio `cloudflared`. Las variables
  > `CORS_ORIGIN`, `FRONTEND_BASE_URL`, `URL_PUBLICA` y `PAGOS_URL_RETORNO` (igual a
  > `https://${DOMINIO_PUBLICO:-ayacuchobarber.shop}`) se integran en `despliegue-aws/docker-compose.aws.yml`, junto
  > con el montaje del override de T137. El actualizador no es un servicio de Compose: corre en la EC2 (T142).
  >
  > **Hecho (2026-12-11):** con `IP_PROXY_CONFIABLE` (por omisión `172.28.0.1`) y `DOMINIO_PUBLICO` en `nginx`; `db`
  > y `redis` sin puertos; SMTP de Gmail con `SMTP_AWS_*`. `docker-compose.semilla-mailpit.yml` dirige el correo a
  > Mailpit mientras corre la semilla. `docker compose config -q` en verde con `.env.example`.

- [ ] T141 [US7] Tras T004, agregar a `.github/workflows/plataforma-barberias.yml` el trabajo `artefacto-frontend`:
  - `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`;
  - `needs: [backend, frontend, herramientas]`;
  - `npm ci && npm run build` en `frontend/`;
  - `version.json` con `${{ github.sha }}` y la fecha;
  - `actions/upload-artifact` con el nombre `frontend-dist` y 7 días de retención.

  Sin secretos y sin base de datos. Comentario con la referencia a la aclaración PATCH 1.7.2. Si T001 no se aprobó,
  no se hace: el CD queda como publicación manual con el mismo actualizador, y se documenta.

  > **Construido (2026-12-11), sin marcar:** el trabajo está en el flujo; solo corre en un `push` a `main`, así que
  > se comprueba tras el push del responsable (artefacto `frontend-dist` con `version.json`).

- [x] T142 [US7] Crear `publicacion/actualizador/actualizar.mjs` (Node 22, sin dependencias) según
      [contracts/nginx-y-publicacion.md](contracts/nginx-y-publicacion.md) §5:
  - sondea cada 5 minutos (`ACTUALIZADOR_INTERVALO_MS`);
  - descomprime con `node:zlib` o con el `unzip` de la imagen;
  - aplica la espera por errores de autenticación (M10);
  - escribe `evidencia/despliegue/publicaciones.jsonl`.

  Debe hacer pasar T135.

  > **Reescrita (2026-12-10), vía a:** crear `despliegue-aws/actualizador/actualizar.mjs` más una unidad y un
  > temporizador de systemd (o la línea de cron documentada) para la EC2. Cada 5 minutos consulta la API de runs de
  > `main`; ante un SHA verde nuevo hace checkout y ejecuta `desplegar.sh`, comprueba `version.json` y escribe
  > `publicaciones.jsonl` en la EC2. Lee el token de su archivo propio en la EC2. La instalación en la EC2 la hace el
  > responsable. Debe hacer pasar T135 reescrita.

- [x] T143 [US7] Completar en `semilla/cargar-semilla.mjs` el modo `--modo publicacion` y `--salida-cuentas`, con
      contraseñas al azar de `semilla/lib/contrasenas.mjs`, escritura atómica con permisos de solo el usuario, ninguna
      impresión y los códigos 3 y 4. Debe hacer pasar T134.
- [ ] T144 [US7] Crear `semilla/reiniciar-publicacion.sh` y `.ps1` (R04):
  1. exportan `publicacion/red-publicacion.env`;
  2. se niegan si el proyecto no es exactamente `barberias-publicacion` (código 5);
  3. detienen ese proyecto;
  4. borran **solo** el volumen `barberias-publicacion_datos-postgres`, nombrado de forma explícita;
  5. lo levantan y esperan a `/salud/listo`;
  6. ejecutan la semilla con `--modo publicacion --reiniciar-contrasenas --salida-cuentas
publicacion/secretos/cuentas-publicadas.json`.

  Nunca usan `down -v` ni tocan otro proyecto.

  > **Reescrita (2026-12-10):** se ejecuta **en la EC2**, con guardián del nombre exacto del proyecto de Compose de la
  > EC2 y una bandera de confirmación explícita (por ejemplo `--confirmar-borrado`). **Es destructiva: borra los datos
  > de la demo publicada** y solo la ejecuta el responsable. Sin `red-publicacion.env`. Las cuentas se escriben en la
  > EC2, fuera del repositorio.
  >
  > **Construido (2026-12-11), sin marcar y NO ejecutado:** `despliegue-aws/reiniciar-publicacion.sh` (solo bash:
  > corre en la EC2, sin `.ps1`). Exige `--confirmar-borrado-de-la-demo` (si no, código 5), el `.env`, el nombre del
  > proyecto y la carpeta de secretos fuera de `~/app`; borra solo `${PROYECTO}_datos-postgres`; nunca `down -v`.
  > `bash -n` y `shellcheck` en verde. Lo ejecuta el responsable solo si acepta la pérdida de datos.

- [ ] T145 [US7] Crear `publicacion/levantar.sh` y `.ps1`:
  - exportan `publicacion/red-publicacion.env` y `COMPOSE_PROJECT_NAME=barberias-publicacion`;
  - se niegan (código 8) si la demo de desarrollo (el proyecto `plataforma-barberias`) tiene contenedores
    corriendo;
  - comprueban que existen `publicacion/publicacion.env` y `publicacion/secretos/tunel.json` **sin leer su
    contenido**;
  - ejecutan `docker compose -p barberias-publicacion -f docker-compose.yml -f docker-compose.publicacion.yml
--profile produccion --profile publicacion up -d`.

  > **No aplica (2026-12-10), sustituida por T145b:** la demo no se levanta en el equipo del responsable.

- [x] T145b [US7] Endurecer `despliegue-aws/desplegar.sh` (ya versionado):
  - guardián: se niega si no corre en la carpeta de la EC2 esperada o si el nombre del proyecto no coincide;
  - comprueba que el `.env` **existe** sin leer su contenido (`test -f`);
  - escribe `version.json` con el SHA desplegado y, tras levantar, comprueba que el servido coincide;
  - nunca usa `down -v`.

  En la CI, `bash -n despliegue-aws/desplegar.sh` (o shellcheck) en el trabajo `herramientas`. Evidencia: el paso en
  verde en la CI y la salida del siguiente despliegue.

  > **Construido (2026-12-11), sin marcar:** guardianes (código 6) del origen, del `.env` (`test -f`), del SHA y del
  > nombre del proyecto (`plataforma-barberias` o `DESPLIEGUE_PROYECTO`); `version.json` con el SHA y comprobación del
  > servido. `bash -n` y `shellcheck` v0.10.0 en verde en local; la línea de `version.json` se probó en local. Falta
  > la salida del siguiente despliegue en la EC2 (responsable).
  >
  > **Hecho (2026-12-11):** el actualizador ejecutó `desplegar.sh` en la corrida 135 (`ea7d7b0`) y lo publicó sin
  > intervención; `version.json` sirve `ea7d7b0`, así que la comprobación del SHA servido pasó. Los datos vienen del
  > registro `publicaciones.jsonl` de la EC2
  > ([extracto](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-cd/resumen.md)). `bash -n` y `shellcheck` corren en la CI, que
  > estuvo en verde en `ea7d7b0` (ver T168).

- [x] T145c [US7] **Corrección (hallazgo del primer despliegue real, 2026-12-11):**
  - **Problema:** el actualizador encontró la corrida verde 133 (`fa14d88`) y `desplegar.sh` falló en la etapa
    `desplegar` con `rsync` código 23.
  - **Causa:**
    - `preparar-backend` monta `./backend` en `/app` y corre `npm run build` como root, así que en cada despliegue
      vuelve a crear `~/app/tecnologia/plataforma-barberias/backend/dist` con dueño root;
    - esa carpeta no viene en el origen (está en `.gitignore`);
    - `rsync --delete`, que corre como `ubuntu`, intenta borrarla y no tiene permiso.
  - **Arreglo:**
    - añadir `--exclude '/backend/dist'` al `rsync` de `desplegar.sh`, igual que `node_modules`, sin
      `--delete-excluded`;
    - nada más del comportamiento cambia.
  - **Prueba:** `despliegue-aws/test/configuracion.test.mjs`
    - comprueba que la línea de `rsync` conserva las exclusiones y no usa `--delete-excluded`;
    - ejecuta esa misma línea con `rsync` sobre carpetas temporales y comprueba que `backend/dist` sobrevive y que lo
      demás sí se sincroniza. Esta parte se salta si el equipo no tiene `rsync`.
  - **Evidencia:** la salida del siguiente despliegue del actualizador con resultado `desplegado`.

  > **Construido (2026-12-11), sin marcar:**
  > - **Causa reproducida:** en un contenedor `node:22` con `backend/dist` de dueño root y `rsync` corriendo como
  >   usuario normal, sin la exclusión `rsync` devuelve 23 ("cannot delete non-empty directory: backend/dist"); con la
  >   exclusión, devuelve 0.
  > - **Las dos pruebas:**
  >   - en Linux como usuario no root, con `rsync`: 2 de 2 en verde;
  >   - con `desplegar.sh` sin la exclusión: 0 de 2;
  >   - en este equipo con Windows, la prueba con `rsync` se salta porque no lo tiene. En la CI (ubuntu-latest) corre.
  > - `bash -n` y shellcheck v0.10.0 en verde.
  > - **Falta:**
  >   - el despliegue en la EC2 con resultado `desplegado` (responsable);
  >   - SC-010, que sigue sin medir.
  >
  > **Verificado en la EC2 (2026-12-11).** Datos del registro `publicaciones.jsonl` de la EC2; extracto y enlaces a
  > las corridas en
  > [`evidencia/despliegue/2026-12-11-cd/`](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-cd/resumen.md):
  >
  > | Corrida | Commit | Resultado | Desde el fin de la CI | Intervención manual |
  > | ------- | ------ | --------- | --------------------- | ------------------- |
  > | 133 | `fa14d88` | **fallido**, etapa `desplegar`: `rsync` código 23 (`backend/dist` de root) | — | — |
  > | 134 | `67a2a8d` (fase 8) | publicado | 267 s | **Sí**: el responsable había devuelto `backend/dist` a su usuario a mano |
  > | 135 | `ea7d7b0` (incluye la corrección `e8276b7`) | publicado | 291 s | **Ninguna** |
  >
  > La corrida 135 es la evidencia de esta tarea: el primer despliegue automático que funciona sin intervención, con
  > `version.json` sirviendo `ea7d7b0`. La 134 no prueba la corrección porque se publicó tras arreglar los permisos a
  > mano.

- [ ] T145d [US7] Aviso por Telegram del despliegue automático, en `despliegue-aws/actualizador/actualizar.mjs`:
  - tras cada resultado que se registra (`publicado`, `fallido`, `error-api`, `error-autenticacion`), enviar un
    mensaje usando las variables opcionales `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`. Sin ellas, no hace nada y no
    es un error;
  - el mensaje lleva el resultado, el SHA corto, el n.º de corrida, los segundos desde el fin de la CI y, si falló, la
    etapa y el motivo. Nunca tokens, rutas privadas ni contenido del `.env`;
  - un envío fallido solo se anota en el registro del servicio, sin cambiar el resultado ni el código de salida;
  - `desplegar.sh` no recibe las variables de Telegram;
  - en `actualizador.env.example`, las dos variables vacías con su comentario;
  - pruebas con un fetch falso y sin red;
  - documentarlo en el despliegue, en seguridad y en una nota en ADR-037.

  > **Construido (2026-12-11), sin marcar:**
  > - `mensajeTelegram` y `avisarTelegram` en `actualizar.mjs`. El aviso se envía al final de la ejecución, por cada
  >   línea registrada, y el motivo pasa por un filtro de tokens y rutas absolutas;
  > - `entornoSinSecretos` también quita `TELEGRAM_*`;
  > - en `actualizador.test.mjs`, 8 casos nuevos con un fetch falso y tokens inventados:
  >   - el mensaje exacto en publicado, fallido y error (API y autenticación);
  >   - sin las dos variables no envía nada;
  >   - con un 401 o sin red, el resultado y el código no cambian y el registro no muestra el token;
  >   - `desplegar.sh` no recibe `TELEGRAM_*`;
  >   - el filtro del motivo;
  > - en `configuracion.test.mjs`, el patrón de token de bot de Telegram y `CHAT_ID` vacío en los ejemplos;
  > - `node --test` de despliegue-aws: 50 pasan, 0 fallan y 1 se salta (`rsync`);
  > - documentado en `despliegue-y-escalabilidad.md` §2.3, en `seguridad-y-privacidad.md` §4.6 y en una nota en
  >   ADR-037.
  >
  > **Falta (responsable):** crear el bot y poner las dos variables en la EC2, y luego un despliegue real que envíe el
  > aviso. Ninguna llave real se usó aquí.
- [ ] T146 [US7] Crear `evidencia/scripts/evidencia-despliegue.sh` y `.ps1`:
  - `curl -sI` a la raíz, a un `assets/*` (dos veces, para ver `MISS` y `HIT`), a `/api/v1/salud/listo` y a
    `/version.json`;
  - `nslookup` o `dig` del raíz y de `www`;
  - emisor y nombres del certificado (`openssl s_client`);
  - filtra `set-cookie`, `cf-ray` y cualquier cabecera con un token antes de guardar en
    `evidencia/despliegue/<fecha>/`.

  > **Reescrita (2026-12-10), parte sin CDN:** `curl -sI` a la raíz, a un `assets/*` (cabecera `cache-control`
  > inmutable y compresión servida a través de Caddy), a `/api/v1/salud/listo` y a `/version.json`; redirecciones
  > HTTP → HTTPS y `www` → raíz; `dig` de la raíz y `www`; emisor y nombres del certificado. Filtra `set-cookie` y
  > cualquier cabecera con un token, y **no guarda IPs públicas**.
  >
  > **Parte de CDN (separada): no cumplida.** La comprobación de `MISS`/`HIT` en `cf-cache-status` no se puede
  > ejecutar porque Cloudflare no hace de proxy (decisión del responsable). Se registra como "CDN no cumplida" en la
  > evidencia, sin simularla.
  >
  > **Script construido (2026-12-11), sin marcar:** `evidencia-despliegue.mjs`, `.sh` y `.ps1`; 6 de 6 pruebas en
  > verde; corrida local contra Caddy con `tls internal` en
  > `evidencia/despliegue/2026-12-11-0949-verificacion-local-caddy/` (todo cumple; CDN "no cumple"). Falta la corrida
  > contra `ayacuchobarber.shop` (responsable).
- [x] T147 [US7] Ampliar el trabajo `herramientas` de la CI: `node --test publicacion/test/` (incluido
      `gitignore.test.mjs` con `git check-ignore`), y `publicacion` en Prettier y ESLint.

  > **Ajuste (2026-12-10):** la carpeta es `despliegue-aws/` en lugar de `publicacion/` (`node --test
  > despliegue-aws/test/`, Prettier y ESLint); los pasos `caddy validate` y `bash -n` son de T138b y T145b.
  >
  > **Hecho (2026-12-11):** más `shellcheck` y `docker compose config -q` de los overrides de la EC2. Los mismos
  > comandos, en verde en local.

- [x] T148 [US7] Hacer pasar T131 a T136 y `test:arch`. En la copia de verificación, sin túnel real, levantar la
      publicación con el perfil, salvo `cloudflared`, y comprobar el 8081 desde la red con `docker compose exec` y un
      `Host` de prueba.

  > **Reescrita (2026-12-10):** hacer pasar T131 a T135 y T136b, y `test:arch`. En la copia de verificación
  > (`barberias-verificacion`), poner delante del 8080 un Caddy local con `tls internal` y el override de T137, y
  > comprobar con `curl -k` que el backend ve la IP enviada en `X-Forwarded-For` y que `www` redirige. No toca la EC2.
  >
  > **Hecho (2026-12-11):** `test:int -- escalado` 8 suites, **80 de 80**; `test:arch` 3 suites, **52 de 52**;
  > `node --test` **179 de 179**. Copia aislada (proyecto `barberias-ec2-local`, base nueva) con
  > `docker-compose.aws.yml` y un Caddy local con `tls internal`:
  > [acta](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-0949-verificacion-local-caddy/verificacion-ip-real.md).
  > El log de Nginx registra la IP que ve Caddy (no la suplantada ni la del puente); el bloqueo de A no alcanza a B;
  > `www.`, `api.` y `admin.` → 301; la cuenta generada por la semilla entra a través de Caddy. Aquí se halló el
  > defecto del montaje anidado (ver T137).

- [ ] T149 [US7] **Del responsable:** con la demo de desarrollo detenida, ejecutar `publicacion/levantar` y la
      semilla en el modo publicación. Comprobar que `https://ayacuchobarber.shop` responde y que entra con una cuenta de
      `publicacion/secretos/cuentas-publicadas.json`. Ejecutar una vez `reiniciar-publicacion` y comprobar que las
      contraseñas anteriores dejan de servir.

  > **Reescrita (2026-12-10):** **en la EC2**: ejecutar la semilla en el modo publicación, comprobar que
  > `https://ayacuchobarber.shop` responde y que entra con una cuenta generada. `reiniciar-publicacion` **borra los
  > datos de la demo** (incluida la cita y el administrador creados a mano el 2026-12-08); ejecutarla solo si se
  > acepta esa pérdida, porque no hay respaldos.

- [ ] T150 [US7] Con el sitio publicado por el responsable, ejecutar `evidencia-despliegue` y guardar la evidencia.
      Tras el siguiente push a `main` con la CI en verde, comprobar en `publicaciones.jsonl` el tiempo **desde el fin de
      la corrida verde** hasta la publicación (SC-010), y que una corrida roja no publicó nada.

  > **Reescrita (2026-12-10):** SC-010 se mide **contra la EC2** y solo cuando el actualizador de T142 esté instalado
  > en ella; hasta entonces queda "sin medir". **Parte de CDN (separada): no cumplida**: no hay `cf-cache-status` que
  > guardar.
  >
  > **Avance (2026-12-11), sin marcar:**
  > - **Hecho:**
  >   - la corrida de `evidencia-despliegue` contra el sitio:
  >     [2026-12-11-1200-ec2](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md),
  >     9 de 10 (la CDN no cumple);
  >   - **el tiempo de SC-010 medido en dos publicaciones**: 267 s (corrida 134) y 291 s (corrida 135, sin
  >     intervención manual), ambos por debajo de 15 min (900 s). Detalle en T145c.
  > - **Falta:**
  >   - comprobar en la EC2 que una corrida roja no publicó nada. Las pruebas del actualizador cubren una corrida
  >     fallida y una de otra rama, pero no hay un caso observado en producción.
  >
  > Las evidencias ya están versionadas: `2026-12-11-1200-ec2/` y, para SC-010, el extracto de `publicaciones.jsonl`
  > en [`2026-12-11-cd/`](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-cd/resumen.md).
- [x] T151 [US7] Actualizar **en este commit**:
  - `docs/02-arquitectura-software/despliegue-y-escalabilidad.md`: nueva §2.3, "Publicación de demostración":
    - el diagrama;
    - **el análisis de FR-035** (análisis M7): las alternativas (a) a (d) de ADR-035 y la tabla de research R09
      (Pages frente al túnel), con costos, secretos, RLS y datos personales fuera del país;
    - las limitaciones tal cual (equipo encendido, no es producción, producción real necesita un backend alojado y
      una base administrada);
    - "una demo a la vez" y las subredes;
    - el CD por extracción (pull-based);
    - además, §5 HTTPS;
  - `docs/02-arquitectura-software/seguridad-y-privacidad.md`: túnel, IP real, lo no expuesto, contraseñas no
    publicadas, datos fuera del país;
  - `docs/04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md` y `Nivel2-DiagramadeContenedores.md`: Cloudflare (DNS,
    CDN y túnel);
  - ADR-035 aplicado en `docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`, tras T003;
  - `docs/05-gestion/05-riesgos.md`: equipo apagado, demo pública, credenciales;
  - `docs/trazabilidad.md`;
  - README raíz y de la plataforma: la URL, las limitaciones y que las contraseñas de la demo publicada no están en
    el repositorio.

  > **Reescrita (2026-12-10):** los documentos reflejan lo real: EC2 única con Caddy, Cloudflare solo DNS, sin CDN,
  > sin ALB y sin respaldos; el CD por extracción en la EC2; la IP real detrás de Caddy; los secretos en la EC2; los
  > datos fuera del país; y que la demo no es el despliegue objetivo ni producción (FR-039 reescrito). En
  > `07-decisiones`: ADR-035 registrado como aprobado y revisado, y ADR-037 (ya registrados el 2026-12-10). En
  > `05-riesgos`: sin respaldos, migraciones sin vuelta atrás, corte breve en cada despliegue, secretos SMTP en la EC2,
  > costo de la EC2 y límites de Let's Encrypt.
  >
  > **Hecho (2026-12-11):** `despliegue-y-escalabilidad.md` §2.3 y nota en §5; `seguridad-y-privacidad.md` §4.6;
  > notas en los niveles 1 y 2 del C4; `05-riesgos.md` R20 a R23; `04-pruebas.md` §5.6; `trazabilidad.md` §4.9;
  > `tecnologias.md` (Caddy); README raíz y de la plataforma. ADR-037 ya estaba registrado (2026-12-10).

- [ ] T152 [US7] Verificación de la fase 7:
  - `npm run test:int -- escalado`, `test:arch` y `node --test` en verde;
  - `git status` sin `publicacion/publicacion.env`, `publicacion/secretos/` ni `cuentas-publicadas.json`;
  - `config.yml` sin ningún UUID (T136);
  - `revisar-secretos` en verde, y una búsqueda en el repositorio de los patrones de token y de identificadores de
    Cloudflare sin resultados;
  - Prettier y ESLint en verde;
  - CI en verde tras el push, con `artefacto-frontend` subido. Si US6 se recortó, se aplica la regla de R13.

  > **Reescrita (2026-12-10):** `git status` sin el `.env`, el archivo del token, el de variables de la EC2 ni
  > `cuentas-publicadas.json`; `Caddyfile` y `docker-compose.aws.yml` sin secretos ni IPs públicas (T136b);
  > `caddy validate` y `bash -n desplegar.sh` en verde; `.github/workflows/despliegue-aws.yml` **no** versionado y
  > ningún flujo con credenciales de despliegue; búsqueda de patrones de token sin resultados; el resto igual.
  >
  > **Parte local hecha (2026-12-11), sin marcar hasta la CI:** `test:int -- escalado` 80/80, `test:arch` 52/52,
  > `node --test` 179/179; Prettier 3.9.10 y ESLint 9.39.5 en verde (con `despliegue-aws`); `revisar-secretos` y
  > `revisar-superusuario` en verde; `validar-compose` y los 7 `docker compose config -q` de la CI con `.env.example`
  > en una copia temporal, en 0; `caddy validate` "Valid configuration"; `bash -n` y `shellcheck` v0.10.0 de los dos
  > scripts en 0; `git status` sin `.env`, `aws.env`, `actualizador.env` ni `cuentas-publicadas.json`;
  > `.github/workflows/despliegue-aws.yml` sin versionar; búsqueda de tokens de GitHub, llaves de AWS y llaves
  > privadas: solo el marcador de desarrollo ya existente de `.env.example`. Falta la CI en verde con
  > `artefacto-frontend` tras el push del responsable.

- [ ] T153 [US7] **Del responsable:** commit y push de la fase 7: `feat(009): demo publicada en ayacuchobarber.shop
por túnel con CDN y CD por extracción (fase 7, US7)`.

  > **Mensaje nuevo (2026-12-10):** `feat(009): demo en ayacuchobarber.shop con EC2, Caddy y CD por extracción
  > (fase 7, US7)`.

---

## Fase 8: US8 · Subdominio por barbería (P3, recortable, el 1.º en recortarse) · Criterio 10

**Objetivo:** `slug.ayacuchobarber.shop` abre la página pública de la barbería por medio de una redirección a
`/b/slug`, solo en Nginx. El aislamiento no depende del host.

**Prueba independiente:** la prueba de sesión cruzada y la prueba de arquitectura en verde, y el subdominio
publicado muestra la barbería.

**Depende de:** US7 y del punto 2 de T127 (certificado comodín).

> **Dependencia nueva (2026-12-10):** con Caddy en la EC2 y Cloudflare solo DNS, el certificado comodín
> `*.ayacuchobarber.shop` solo se obtiene con el **reto DNS-01**: Caddy compilado con el plugin de Cloudflare
> (`xcaddy` o una imagen con el módulo `dns.providers.cloudflare`) y un **token de API de Cloudflare** limitado a
> editar la zona, guardado en la EC2. Lo decide el punto 6 de T127b. T154 pasa a ser un registro `*` **solo DNS** hacia
> la EC2; T159 (regla del túnel) no aplica y su lugar lo ocupa un bloque `*.ayacuchobarber.shop` en el `Caddyfile`
> hacia el 8080; T158 se apoya en el override de la EC2 (no en `publicacion.conf.template`). Si DNS-01 no es viable en
> el plazo, US8 se recorta (FR-047).

- [ ] T154 [US8] **Del responsable:** en Cloudflare, crear el registro DNS **proxied comodín `*`** hacia el túnel.
      Comprobar con T127 que el certificado lo cubre.

  > **Sin ejecutar (2026-12-11), externa:** hoy el sitio usa un solo dominio (más `www`) con el HTTPS automático de
  > Caddy, sin comodín. Falta el registro `*` solo DNS hacia la EC2 y el certificado comodín por DNS-01 (Caddy con el
  > plugin de Cloudflare y un token de API de la zona en la EC2). Procedimiento en
  > `despliegue-aws/Caddyfile.comodin.example` y en despliegue §2.3.1.

### Pruebas (primero)

- [x] T155 [P] [US8] Crear `backend/test/architecture/sin-host.spec.ts` (FR-045; análisis M3): recorre
      `backend/src/**/*.ts` y falla si encuentra lecturas del host **de la solicitud**, con los patrones acotados de
      research R11: `(req|request|solicitud)\.(hostname|host)\b`, `headers\.host\b`, `headers\[['"]host['"]\]`,
      `['"]x-forwarded-host['"]` y `\.get\(['"]host['"]\)`.
  - **No** busca `.host` a secas.
  - Incluye casos de control con dos textos de ejemplo en la propia prueba: el `host` de SMTP (como en
    `canal-correo-smtp.ts` y `configuracion.ts`) **no** da falso positivo, y `req.hostname` **sí** falla.

  > **Hecho (2026-12-11):** 4 casos de control que no deben fallar y 7 que sí, más el recorrido de `backend/src`
  > (0 hallazgos). `test:arch`: 4 suites, 64 de 64 en verde.
- [x] T156 [US8] Ampliar `backend/test/integration/escalado/nginx-publicacion.spec.ts` con la sesión cruzada
      (FR-045, FR-046; SC-011):
  1. se crean las barberías A y B y se inicia sesión como propietario de A;
  2. con `Host: <slug-b>.ayacuchobarber.shop` y el token de A, la agenda, los clientes y los reportes devuelven solo
     datos de A y nunca de B;
  3. con ese host y sin token, la ruta privada responde 401;
  4. `GET /` con `Host: <slug>.ayacuchobarber.shop` responde 302 a `/b/<slug>`;
  5. un reservado (`api`, `www`, `admin`) **no** redirige a `/b/`;
  6. un host con mayúsculas o con puerto no rompe nada;
  7. un slug de 64 caracteres o más no coincide;
  8. `ayacuchobarberXshop` (un punto reemplazado) no coincide (análisis B1);
  9. `/b/<slug>` en el raíz responde igual que antes.

  > **Hecho (2026-12-11):** `nginx-publicacion.spec.ts`, 36 de 36 en verde (16 de la fase 7 y 20 nuevas). Con el
  > token de A desde el subdominio de B, la agenda, los clientes y los reportes son idénticos a los de la raíz y no
  > contienen ningún id ni nombre de B; sin token, 401; 302 relativo; reservados → 301 a la raíz; mayúsculas y puerto;
  > 63 sí y 64 no; `ayacuchobarberXshop`, guion inicial, guiones dobles y un nivel de más no coinciden. El caso del
  > subdominio que antes esperaba 200 (fase 7) ahora espera el 302.
- [x] T157 [P] [US8] Crear `e2e/recorridos/subdominio.spec.ts`: Chromium con
      `--host-resolver-rules="MAP *.ayacuchobarber.shop nginx"` hacia el 8081; el subdominio de
      `barberia-demo-centro` muestra su página pública.

  > **Hecho en local (2026-12-11), con un ajuste:** vive en `e2e/subdominio/subdominio.spec.ts`, como proyecto
  > `subdominio` de Playwright y no en `recorridos/`, para no cambiar los 5 recorridos de US2 ni su evaluación "5 de
  > 5"; necesita el Nginx con el override de la EC2. Va al puente del 8080 (no hay 8081). Ninguna solicitud sale al
  > dominio real. 2 de 2 en verde en la copia aislada `barberias-ec2-local`
  > ([evidencia](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1126-subdominio-local/resumen.md)).

### Implementación

- [x] T158 [US8] En `nginx/templates/publicacion.conf.template`:
  - un `server` con
    `server_name ~^(?![a-z0-9-]{64})(?<slug>[a-z0-9]+(-[a-z0-9]+)*)\.${DOMINIO_PUBLICO_REGEX}$;`, con los puntos
    del dominio ya escapados en la variable (análisis B1) y la etiqueta limitada a 63 caracteres;
  - `location = / { return 302 /b/$slug; }`;
  - el resto, igual que el raíz;
  - los reservados ya tienen su `server_name` exacto (T137).

  Debe hacer pasar T156.

  > **Hecho (2026-12-11), adaptado a la EC2:** en `despliegue-aws/nginx/web.ec2.conf.template` (no hay
  > `publicacion.conf.template`), con `absolute_redirect off` (detrás de Caddy, una redirección absoluta llevaría el
  > 8080), `DOMINIO_PUBLICO_REGEX` en `docker-compose.aws.yml` y `aws.env.example`, y los reservados ampliados a la
  > lista de research R11. El resto del server es una copia del de `web.conf.template` que `configuracion.test.mjs`
  > compara línea a línea. **Inerte en producción:** Caddy no acepta todavía esos nombres.

- [ ] T159 [US8] En `publicacion/cloudflared/config.yml`, agregar la regla `*.ayacuchobarber.shop` hacia
      `http://nginx:8081` antes del `http_status:404`. T136 sigue en verde: sin UUID.

  > **No aplica (2026-12-11):** no hay túnel. Su lugar lo ocupa el bloque `*.ayacuchobarber.shop` de
  > `despliegue-aws/Caddyfile.comodin.example`, preparado e **inactivo** (el `Caddyfile` real no cambia). Su
  > estructura se valida con `caddy:2.10.2-alpine` cambiando el bloque DNS-01 por `tls internal`, porque el Caddy
  > oficial no trae el plugin de Cloudflare. Activarlo depende de T154 y del token de la zona.
- [x] T160 [US8] Confirmar que la CI incluye lo nuevo: `sin-host` en `test:arch`, el recorrido del subdominio en el
      paquete `e2e` (Prettier, ESLint y `tsc` del trabajo `herramientas`) y `nginx-publicacion` en `test:int`.

  > **Hecho (2026-12-11):** `sin-host.spec.ts` entra solo en `test:arch` (`testMatch` de `test/architecture/`);
  > `nginx-publicacion` ya estaba en `test:int`; `e2e/subdominio/` entra en Prettier y ESLint de `herramientas` y,
  > tras agregarlo a `e2e/tsconfig.json`, en el `tsc` del paquete. El recorrido no corre en la CI (necesita el override
  > de la EC2), igual que los recorridos de US2, que solo corren con `workflow_dispatch`. Sin cambios al flujo.
- [ ] T161 [US8] Hacer pasar T155 a T157. Tras el push y con el túnel del responsable activo, comprobar con `curl -sI`
      que `https://barberia-demo-centro.ayacuchobarber.shop/` responde 302 a `/b/barberia-demo-centro` y que
      `https://api.ayacuchobarber.shop/` redirige al raíz. Guardar en `evidencia/despliegue/<fecha>-subdominios/`.

  > **Parte local hecha, sin marcar (2026-12-11):** T155 a T157 en verde. La comprobación con `curl -sI` contra
  > `https://barberia-demo-centro.ayacuchobarber.shop/` **no se ejecutó**: ese nombre no tiene DNS ni certificado
  > (hoy, un solo dominio con el HTTPS automático de Caddy, sin comodín). Depende de T154 y del certificado DNS-01.
- [x] T162 [US8] Actualizar **en este commit**:
  - `docs/02-arquitectura-software/multi-tenancy-y-datos.md`: el host no es el tenant; la prueba de arquitectura;
  - `docs/02-arquitectura-software/seguridad-y-privacidad.md`: host falsificado y reservados;
  - `docs/02-arquitectura-software/despliegue-y-escalabilidad.md` §2.3;
  - `docs/02-arquitectura-software/api-rest.md`: nota de los subdominios;
  - `docs/trazabilidad.md`;
  - README.

  > **Hecho (2026-12-11):** `despliegue-y-escalabilidad.md` §2.3.1, `05-riesgos.md` R24, `trazabilidad.md` §4.9,
  > las desviaciones de `spec.md`, `multi-tenancy-y-datos.md` §2 (el host no es el tenant), `seguridad-y-privacidad.md`
  > §4.7 (el backend no confía en el Host; T155 y T156; Host falsificado y reservados), `api-rest.md` (sin rutas
  > nuevas) y los dos README. Todos dicen que el subdominio está preparado y probado en local, **no publicado** (falta el
  > DNS comodín y el certificado DNS-01), y que `/b/slug` sigue siendo la única dirección en producción.
- [ ] T163 [US8] Verificación de la fase 8:
  - `test:arch` (incluida `sin-host`) y `npm run test:int -- escalado` en verde;
  - el recorrido del subdominio en verde;
  - `revisar-secretos`, Prettier y ESLint en verde;
  - CI en verde tras el push. Si US6 se recortó, se aplica la regla de R13.

  > **Parte local hecha, sin marcar hasta la CI (2026-12-11):** `test:arch` 64 de 64; `test:int -- nginx-publicacion`
  > 36 de 36; recorrido `subdominio` 2 de 2; `node --test` 184 de 184; Prettier 3.9.10, ESLint 9.39.5,
  > `revisar-secretos` y `revisar-superusuario` en verde; `lint` y `tsc` del backend y `typecheck` de `e2e` en verde.
  > Falta la CI tras el push del responsable.
- [ ] T164 [US8] **Del responsable:** commit y push de la fase 8: `feat(009): subdominio por barbería resuelto en
Nginx sin depender del host para el aislamiento (fase 8, US8)`.

---

## Fase 9: Cierre (solo estados y totales)

> **Cierre reducido (2026-12-07), sin marcar estas tareas como hechas.** Por decisión del responsable, las fases 2 a 8 no
> se construían entonces (la fase 2 se construyó después, el mismo día, por otra decisión del responsable; las fases 3 a
> 8 siguen sin construir) (ver [Desviaciones](spec.md#desviaciones)). Se hizo solo la parte documental de T166 y T167:
> estados en `spec.md`, la tabla de [contracts/evidencia.md](contracts/evidencia.md) §2, la trazabilidad, los documentos
> de gestión, los de atributos y escenarios de calidad y los dos README, con la revisión de que nada se presente como
> construido, medido o desplegado y de que los enlaces de los archivos cambiados se resuelvan. **No se hizo:** T165
> (corrida final con totales), la parte de T166 sobre totales, la revisión de cifras con su carpeta de `evidencia/` (no
> hay cifras de 009), `revisar-superusuario` (no existe; es de la fase 6) ni T168 y T169.

- [x] T165 Corrida completa final del backend (`test`, `test:int` y `test:arch`) y del frontend, sin cobertura ni
      mediciones en paralelo, con totales reales (archivos y pruebas, omitidas y fallas con su motivo). Una prueba
      intermitente se ejecuta sola antes de reportar.

  > **Hecho (2026-12-11, en local):**
  > - unitarias: 63 archivos, 1 242 pasan;
  > - integración: 178 archivos (175 pasan y 3 omitidos), 2 408 pasan y 3 omitidas, en 52,6 min;
  > - arquitectura: 4 archivos y 64 pruebas, con `depcruise` sin violaciones;
  > - frontend: 46 archivos y 424 pruebas;
  > - **4 138 pasan, 0 fallan.**
  >
  > Las 3 omitidas son `canal-sandbox`, `gateway-sandbox` y `ai-provider-openrouter`: `describe.skip` sin credenciales
  > ni llave. Sin fallas, no hubo que repetir ninguna sola. Totales en `docs/05-gestion/04-pruebas.md` §5.
- [x] T166 Actualizar **solo estados y totales**:
  - `docs/trazabilidad.md`: fila de 009 con lo construido y lo recortado, y su motivo;
  - `docs/05-gestion/04-pruebas.md`: totales;
  - `docs/05-gestion/06-mvp-y-evolucion.md`, `docs/05-gestion/03-sdd-spec-kit.md`,
    `docs/05-gestion/07-guion-exposicion-y-defensa.md` y `docs/05-gestion/02-backlog-y-sprints.md`;
  - `specs/009-evidencia-calidad/spec.md`: estado y "Desviaciones";
  - la tabla de [contracts/evidencia.md](contracts/evidencia.md) §2, con los criterios marcados "construido" o "no
    construido", con su enlace.

  > **Hecho (2026-12-11), con el estado real del cierre:**
  > - `trazabilidad.md` §4.9: párrafo de cierre y estado de las filas de la fase 7;
  > - `04-pruebas.md`: totales de T165 y el despliegue de la IP real;
  > - `06-mvp-y-evolucion.md`, `03-sdd-spec-kit.md`, `07-guion-exposicion-y-defensa.md` y `02-backlog-y-sprints.md`;
  > - `spec.md`: estado y una desviación "2026-12-11: cierre";
  > - `contracts/evidencia.md`: criterios 8, 9, 10 y 12, y la nueva §3 "Limitaciones conocidas".
  >
  > Además corregí afirmaciones viejas ("nada está desplegado", "009 parcial", "despliegue documentado, no
  > ejecutado") en los dos README, `05-riesgos.md` (R22 desplegado, R23 materializado, R25 nuevo),
  > `despliegue-y-escalabilidad.md`, `seguridad-y-privacidad.md`, `03-requisitos-funcionales.md`,
  > `04-atributos-de-calidad.md` y `08-escenarios-atributos-calidad.md`.
  >
  > Fuentes: la [evidencia de la EC2](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md)
  > y los hechos que el responsable comprobó el 2026-12-11 (commit `fa14d88`, IP real, límite de 120, la corrida 133
  > fallida con `rsync` código 23). No se presenta ninguna cifra de SC-010, de AWS ni del celular: no hay.
- [x] T167 Revisar:
  - que ningún documento presente como construido o desplegado lo que no lo está (FR-039);
  - que cada cifra citada enlaza su carpeta de `evidencia/` (SC-002);
  - que todos los enlaces Markdown de los documentos cambiados se resuelven;
  - que `revisar-secretos`, `revisar-superusuario`, Prettier y ESLint están en verde.

  > **Hecho (2026-12-11):**
  > - Ningún documento dice ya que 009 es parcial, que nada está desplegado, ni que los subdominios funcionan.
  > - Las cifras nuevas enlazan su evidencia (EC2, base de datos, subdominio local) o, en el caso de T165, la tabla de
  >   `04-pruebas.md` §5. `PUBLICO_LIMITE_POR_MINUTO=120` es configuración, no una medición.
  > - Enlaces relativos y anclas de los 20 Markdown cambiados: 650 revisados, 0 rotos. Solo quedan 2 falsos positivos
  >   del revisor: las insignias `https` entre `<…>`. Se corrigió un ancla rota que ya existía antes, hacia
  >   `04-pruebas.md` §5, en 5 archivos.
  > - `revisar-secretos`, `revisar-superusuario`, Prettier 3.9.10 y ESLint 9.39.5 en verde.
- [x] T168 Verificación del cierre: CI en verde tras el push.

  > **Sin marcar (antes del push):** no había push del cierre ni corrida de la CI que revisar.
  >
  > **Hecho (2026-12-11):** el commit del cierre es `ea7d7b0` e incluye la corrección `e8276b7`. Su CI quedó en verde,
  > según comprobó el responsable:
  > - 5 trabajos correctos;
  > - `e2e` omitido, como se espera, porque solo corre con `workflow_dispatch`.
  >
  > Es la corrida 135 que publicó el actualizador. La CI de la fase 8 (`67a2a8d`, corrida 134) también fue verde.
- [ ] T169 **Del responsable:** commit y push del cierre: `docs(009): cierre de la documentación de evidencia de
calidad y despliegue (fase 9)`.

  > **Sin marcar:** el commit y el push los hace el responsable. Antes de hacerlo, falta decidir si se versiona la
  > evidencia `evidencia/despliegue/2026-12-11-1200-ec2/` (sin seguimiento) y qué hacer con
  > `.github/workflows/despliegue-aws.yml` (sin seguimiento; no lo toqué).

> **Cierre de la fase 9 (2026-12-11):** T165, T166 y T167 se marcaron con evidencia. T168 también: CI en verde de `ea7d7b0`. T169 queda
> sin marcar. La
> nota del 2026-12-07 de arriba queda como historia. Las limitaciones se listan en
> [contracts/evidencia.md §3](contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11).

---

## Fase 10: US9 · Rendimiento móvil y rediseño visual (P3, ampliación del 2026-12-11) · Criterios 8, 6 y 12

**Objetivo:** subir la nota de Lighthouse en celular con cambios de bajo riesgo (parte A) y aplicar un estilo oscuro
elegante con un logo propio nuevo (parte B), **sin cambiar el comportamiento**. Requisitos FR-048 a FR-059; metas
SC-012 a SC-014 (son metas, no resultados). Desviación "2026-12-11: fase 10" en
[spec.md](spec.md#desviaciones).

**Condiciones:**
- toda medición se hace en la copia de verificación (`barberias-verificacion`), con `IA_PROVEEDOR=falso`, la
  semilla cargada y sin ninguna suite en paralelo;
- contra el dominio, **solo el catálogo público**, sin cuenta (Q5); la reserva, el panel y la plataforma se miden en
  local;
- **el tema de cada corrida queda fijado** (análisis H3): Lighthouse se mide en **oscuro**, antes y después, para
  que la línea base y el cierre sean comparables; axe se pasa en **los dos temas**, antes y al cierre;
- Q1 a Q6 están respondidas (spec, Clarifications, Session 2026-12-11): oscuro por defecto con el claro y "sistema"
  conservados, logo "Barberías Ayacucho", paleta **aprobada**, Fraunces e Inter sin cambio, y las metas con el margen
  de 5 puntos aceptadas;
- en la parte B siguen esperando al responsable dos revisiones: el anexo de tokens derivados (T183), que bloquea
  T184, y el boceto del logo (T183b), que bloquea T186;
- **dos pushes completos y en verde** (análisis H5; ver el [plan](plan.md#fases-una-por-commit-cada-una-con-su-ci-en-verde)): el push A lleva solo la parte A y
  el push B lleva la parte B entera. Nunca se sube el diseño a medias. La parte B se empieza después del push A, para
  que ninguna prueba que falla a propósito (T180) entre en el push A.

**Independent Test:** medianas de 5 guardadas antes y después, en tema oscuro; axe en 0 en los dos temas; la prueba
de contraste en verde; las pruebas y la cobertura sin bajar; capturas de antes y después.

### Parte A: rendimiento (FR-048 a FR-052) · push A

- [ ] T170 [US9] Pruebas primero en `e2e/test/`: la mediana de 5 informes, las categorías `performance` y
      `accessibility` en el resumen, que un destino con usuario o contraseña en la URL se rechace, y que el tema
      pedido quede fijado. Después, ampliar `e2e/calidad-web/lighthouse.mjs` y `resumen.mjs`: `onlyCategories` con
      las dos categorías, `--corridas 5`, `--destino` (Nginx en el 8080 o `https://ayacuchobarber.shop`) y
      `--tema oscuro|claro`. El tema se fija guardando la preferencia `tema` antes de cargar la página (o, si no se
      puede, emulando `prefers-color-scheme`), y queda escrito en el entorno de cada informe. Hoy el script no lo fija
      y Lighthouse emula el tema claro. Lo mismo para axe (`--tema`). Ningún dato de sesión de la demo publicada entra
      en el script.
- [ ] T171 [US9] Línea base local (FR-048 y FR-049): 4 pantallas × celular y escritorio × 5 corridas, contra el
      8080, **en tema oscuro**, en `evidencia/rendimiento-web/<sello>-fase10-linea-base/`, con la mediana y el
      entorno. Incluye axe **en los dos temas**. Antes de T184, "oscuro" muestra los valores oscuros actuales.
- [ ] T172 [US9] Línea base del dominio: **solo el catálogo público** (Q5), en celular y en escritorio, 5 corridas
      cada uno (**10 corridas** en total), en tema oscuro y sin cuenta, en
      `evidencia/rendimiento-web/<sello>-dominio-linea-base/`. Anotar el SHA de `version.json` y que la red del origen
      influye.
- [ ] T173 [P] [US9] Línea base de cobertura del backend y del frontend con
      `evidencia/scripts/guardar-cobertura.mjs` (`evidencia/cobertura/`). Es la referencia de "la cobertura no baja"
      (FR-059, SC-014).
- [ ] T174 [US9] Auditoría de la carga inicial (FR-049), sin dependencias nuevas:
      - **por ruta:** el JS y el CSS que pide cada pantalla, sumando las peticiones de red de su informe de T171
        (transferido y sin comprimir);
      - **por trozo:** los tamaños de `npm run build` (comprimido y sin comprimir), con cada trozo asociado a su página
        diferida por el nombre del trozo;
      - de los informes de T171, las auditorías de recursos que bloquean el pintado, JS sin usar, fuentes e imágenes.

      Escribir en `evidencia/rendimiento-web/<sello>-auditoria/resumen.md` las **5 causas que más pesan**, cada una
      con su cifra.
- [ ] T175 [US9] Investigar el catálogo en escritorio (FR-050): comparar las medianas de T171 con la corrida única del
      2026-12-07 (96 con `vite preview` y 70 con el 8080). Registrar "real" o "variación" con las cifras y, si es
      real, la causa. Anotar que aquella corrida no fijaba el tema.
- [ ] T176 [US9] Pruebas primero para cada cambio de T177: por ejemplo, que la ruta siga cargándose en diferido, que
      `index.html` lleve la precarga elegida o que una imagen tenga sus dimensiones. Las pruebas de comportamiento
      existentes no cambian.
- [ ] T177 [US9] Aplicar **solo** cambios de bajo riesgo que ataquen las causas de T174 (FR-051): división por ruta,
      carga diferida, tamaño y formato de imágenes, precarga de fuentes y recursos críticos, y menos peticiones.
      Un cambio por vez, medido en la pantalla afectada (mediana de 5). Si un cambio no mejora, se revierte y se
      anota. **Precarga de fuentes:** los archivos de Fraunces e Inter salen con nombre con huella del build, así que
      la precarga tiene que usar esos nombres; si hacerlo pide una dependencia o un complemento nuevo, el cambio se
      revierte y se anota.
- [ ] T178 [US9] Medición tras la parte A, en local y en tema oscuro, con T171 como referencia: "cumple" o "no
      cumple" frente a SC-012, guardado igual si no cumple (FR-052).
- Luego, el **cierre de la ronda A** (T189 a T193 y T188b, abajo).

### Parte B: rediseño visual (FR-053 a FR-059) · push B, después del push A

- [ ] T179 [P] [US9] Capturas **antes** (FR-058): pantallas principales (portada, catálogo, reserva, Mis citas,
      agenda, panel, adelantos, reportes y plataforma), a 360 px y a 1366 px, con Playwright, solo con datos de la
      semilla, en `evidencia/interfaz-rediseno/<sello>-antes/`. Antes de cambiar ningún estilo.
- [ ] T180 [US9] Prueba de tokens y contraste en `frontend/test/` (FR-054 y FR-057):
      1. ningún `*.module.css` ni `global.css` contiene colores hex, `rgb()` ni `hsl()`;
      2. ningún `src/**/*.tsx` los contiene, salvo las excepciones de la auditoría del
         [plan](plan.md#paleta-aprobada-tokens-derivados-anexo-pendiente-de-revisión-del-responsable) (las paradas de
         `IlustracionBarberia.tsx` y el QR), confirmadas en T182;
      3. los pares de la paleta (texto sobre fondos, estados, texto sobre el acento, borde de control y los dos anillos
         del foco) cumplen su mínimo, calculado con la fórmula de WCAG desde los valores de `tokens.css`, en los dos
         lados de `light-dark()`: el oscuro aprobado y derivado, y el claro actual.

      Con los valores de la paleta aprobada como esperados, la parte 3 falla hasta T184.
- [ ] T181 [US9] Foco visible (FR-057), en dos partes:
      - **prueba en la CI**, en `frontend/test/`: toda regla `:focus-visible` de los `*.module.css` y de `global.css`
        usa `--anillo-foco`, y ningún `outline: none` (u `outline: 0`) queda sin un reemplazo en la misma regla;
      - **comprobación manual con Playwright** en `e2e/calidad-web/foco.spec.ts`: recorrer con Tab los controles de
        las 4 pantallas, en los dos temas, y comprobar que el elemento enfocado tiene contorno o sombra de foco. No es
        un recorrido: no entra en la cuenta de los 5 recorridos estables ni en la CI.
- [ ] T182 [US9] Boceto del logo: un SVG **original** en `specs/009-evidencia-calidad/borradores/logo-propuesta.svg`,
      sin partir de ningún logo existente. Lista de las excepciones de color (ilustración, marca, QR, favicon,
      `theme-color` e iconos en CSS) con lo que se propone para cada una, y las excepciones de `*.tsx` de T180.
- [ ] T183 **Del responsable:** revisar y aprobar (o ajustar) el anexo
      ["Paleta aprobada: tokens derivados"](plan.md#paleta-aprobada-tokens-derivados-anexo-pendiente-de-revisión-del-responsable)
      del plan: 22 valores oscuros derivados, cada uno con su contraste medido, y 10 excepciones declaradas. Sin esta
      tarea no se hace T184.
- [ ] T183b **Del responsable:** aprobar o ajustar el boceto del logo de T182, viéndolo en pantalla. Sin esta tarea
      no se hace T186.

  > **Ya resuelto el 2026-12-11** (no marca ninguna de las dos): Q1 a Q6 respondidas y la paleta del
  > [plan](plan.md#paleta-aprobada-fase-10) **aprobada**. T183 revisa solo los tokens que la paleta no cubría.
- [ ] T184 [US9] **Tokens y tema** (solo `tokens.css`, `index.html` y `src/tema.ts`):
      - **pruebas primero:** en `frontend/test/components/ui.spec.tsx`, la expectativa del tema por defecto pasa de
        "sistema" a "oscuro", con el motivo anotado (Q1), y conserva las demás aserciones; una prueba de que una
        preferencia guardada se respeta; y la prueba **"elige sistema, recarga y sigue en sistema"** (análisis H2);
      - la paleta aprobada y los tokens derivados aprobados en T183 como lado oscuro de cada `light-dark()`, incluidos
        los tokens nuevos (cobre y deshabilitado); el lado claro conserva sus valores (Q1). También `theme-color` de
        `index.html` y los iconos en CSS (por tema, con el selector de `data-theme` y la consulta de medios);
      - **tema por defecto oscuro (Q1):** el guion de `index.html` y `leerPreferenciaTema()` dan "oscuro" sin
        preferencia guardada;
      - **"sistema" se guarda como valor propio** (FR-055): hoy `cambiarTema('sistema')` borra la clave `tema`, y sin
        clave ahora se ve oscuro. Pasa a guardar `tema=sistema`, y el guion de `index.html` lo lee igual;
      - "sistema", "claro" y "oscuro" siguen en el conmutador. Fraunces e Inter no cambian (Q4). T180 pasa a verde.

      La única prueba conocida que se rompe es la de `ui.spec.tsx`; el riesgo real es axe, que se pasa en T188.
- [ ] T185 [US9] **Usos en los módulos:** cambiar en los `*.module.css` los usos que piden los tokens nuevos (el
      cobre, el deshabilitado y los que cambian de sentido, como el menú azul noche y el velo del panel de marca) y
      revisar las pantallas públicas, el panel y la plataforma, con sus estados. Buscar pruebas que dependan de un
      color o del texto del logo; ajustar solo esas, sin quitar aserciones de comportamiento, y anotar cada ajuste con
      su motivo (FR-059). Las paradas de `IlustracionBarberia.tsx` solo cambian si T183 lo aprueba.
- [ ] T185b [US9] Prueba primero del logo (FR-056), en `frontend/test/`: el logo tiene el nombre accesible
      **"Barberías Ayacucho"** en sus dos variantes (compacta y completa). Falla hasta T186.
- [ ] T186 [US9] Logo y favicon definitivos (FR-056): `Logo.tsx`, `Logo.module.css` y `public/favicon.svg`, SVG
      propio y ligero, según el boceto aprobado en T183b, con el nombre accesible "Barberías Ayacucho" (Q2). T185b
      pasa a verde. Registrar la autoría en `frontend/public/img/README.md`.
- [ ] T187 [P] [US9] Capturas **después**, con las mismas pantallas y tamaños que T179, en
      `evidencia/interfaz-rediseno/<sello>-despues/`.
- [ ] T188 [US9] **Medición final local**, antes de T189: Lighthouse (`performance` y `accessibility`) en tema oscuro
      con T170 (4 pantallas), frente a T171, y axe en los dos temas. "Cumple" o "no cumple" frente a SC-012 y
      SC-014.
- Luego, el **cierre de la ronda B** (T189 a T193, T188b y T194, abajo).

### Cierre de la fase 10 (dos rondas: A y B)

Las tareas T189 a T193 y T188b se hacen **dos veces**: una al terminar la parte A (ronda A, push A) y otra al
terminar la parte B (ronda B, push B). Cada ronda anota su resultado por separado en la misma tarea, y la tarea se
marca cuando las dos rondas están hechas. Si la parte B se recorta, la ronda B no se hace y queda como desviación.

- [ ] T189 [US9] Suite completa del backend y del frontend, y cobertura frente a T173 (no baja). Totales reales; una
      prueba intermitente se ejecuta sola antes de reportar. Ronda A: _pendiente_. Ronda B: _pendiente_.
- [ ] T190 [US9] Documentos en el mismo cambio (FR-042): `04-pruebas` (PR29 y PR30, antes y después),
      `08-escenarios` (AC05 y AC06), la nota de ADR-016, `tecnologias` (si aplica), `trazabilidad`, los dos README y
      el estado de `spec.md`. Cada ronda documenta solo lo que sube.
- [ ] T191 [US9] Revisar: que ninguna meta se presente como cumplida sin su carpeta de `evidencia/`; que los enlaces
      se resuelvan; y `revisar-secretos`, Prettier 3.9.10 y ESLint 9.39.5 en verde. En la ronda B, además, que no
      quede ningún token sin su valor oscuro aprobado (nada del diseño a medias).
- [ ] T192 **Del responsable:** commit y push de cada ronda, con la suite en verde: **push A** (rendimiento) y
      **push B** (rediseño completo). Cada push a `main` se publica en la EC2 por el actualizador. Nunca un push con
      el diseño a medias.
- [ ] T193 [US9] Verificación de cada push: la CI en verde y `version.json` de la EC2 con el SHA de ese push.
- [ ] T188b [US9] **Medición del dominio**, después de T193 en cada ronda: el catálogo público, en celular y en
      escritorio, 5 corridas cada uno (10 en total), en tema oscuro, frente a T172. "Cumple" o "no cumple" frente a
      SC-013, con el SHA de `version.json` anotado.
- [ ] T194 **Del responsable:** revisión visual del rediseño en un celular real, contra la demo publicada, después
      del push B. Es la misma prueba que el cierre de 009 dejó como limitación ("Sin hacer: la prueba desde un
      celular con datos móviles"); si se hace con datos móviles, cierra esa limitación también.

---

## Dependencias

```text
Fase 0 (gobierno) ─┬─ T002 → T045 (ADR-034 en la fase 2)
                   ├─ T004 → T063 (e2e en la CI) y T141 (artefacto)
                   └─ T003 → fase 7 (ADR-035 en T151)
Fase 1 US3 (guardián, revisar-secretos, herramientas) ──→ todas las demás
Fase 1 US3 ──→ Fase 2 US1 ──→ Fase 4 US4 ──→ Fase 7 US7 ──→ Fase 8 US8
         └──→ Fase 3 US2            └──→ Fase 6 US5
Fase 5 US6: independiente (después de la 4 por el orden de construcción)
Fase 9: al final, con lo que se haya construido
Fase 10 US9 (ampliación del 2026-12-11), después del cierre:
  Parte A: T170 → T171 ∥ T172 ∥ T173 → T174 → T175 → T176 → T177 → T178
  Ronda A: T178 → T189 → T190 → T191 → T192 (responsable, push A) → T193 → T188b
  Parte B (después del push A):
           T179 ∥ T180 ∥ T181 ∥ T182 → T183 (responsable, tokens derivados) → T184 → T185 ─┐
           T182 → T183b (responsable, boceto del logo) → T185b → T186 ────────────────────┴→ T187 → T188
  Ronda B: T188 → T189 → T190 → T191 → T192 (responsable, push B) → T193 → T188b → T194 (responsable)
  (Q1 a Q6 y la paleta, resueltas el 2026-12-11)
```

- Dentro de cada fase, las pruebas van antes que la implementación. Los documentos van en el mismo commit que la
  fase. La verificación (con `revisar-secretos`) va antes del commit del responsable.
- Recortar una fase posterior nunca rompe una anterior: cada fase solo agrega archivos o servicios con perfil, y los
  únicos cambios a archivos existentes son aditivos (una línea en `default.conf.template`, servicios con perfil en
  Compose y trabajos o pasos nuevos en la CI).
- **Espera de la CI en paralelo** (R14): mientras corre la CI de la fase N, se puede escribir la fase N+1 (la 1 con
  la 2, la 2 con la 3, la 4 con las pruebas de la 5, y la 6 con T127). No se hace push de N+1 hasta que N esté en
  verde, y nunca se mide mientras corre una suite.

## Paralelismo (ejemplos)

- **Fase 1:** T008 ∥ T009 ∥ T010 ∥ T011, luego T013 ∥ T014 ∥ T017 ∥ T021.
- **Fase 2:** T029 ∥ T030, luego T032 ∥ T033 ∥ T034 y T036 ∥ T037 ∥ T038.
- **Fase 3:** T052 a T059 en paralelo (archivos distintos).
- **Fase 5:** T086 ∥ T087 ∥ T089, y T095 a T105 en paralelo después de T093 y T094.
- **Fase 6:** T112 ∥ T113 ∥ T114 ∥ T115.
- **Fase 7:** T131, T133, T134, T135 y T136 en paralelo.
- **Fase 10:** la parte B **no** corre en paralelo con la parte A: empieza después del push A, para no mezclar el
  rediseño con el push de rendimiento. Dentro de la parte B, T179 ∥ T180 ∥ T181 ∥ T182. **Nunca** se mide (T171,
  T172, T178, T188 y T188b) mientras corre una suite o se toman capturas.

## Estrategia

1. **Mínimo entregable:** fases 0 a 3 (US3, US1 y US2). Cubren los criterios 6, 13 y 14, que hoy son "no".
2. Luego, en orden de construcción: US4 (8), US6 (12), US5 (9), US7 (10 y 12) y US8 (10).
3. Si el plazo aprieta, se recorta desde el final (US8, luego US7, US5, US6 y US4), y la fase 9 documenta el
   recorte.
4. **Fase 10 (ampliación del 2026-12-11, aclarada el mismo día):** primero las líneas base (T170 a T175), que no
   cambian nada. Luego la parte A y su push (ronda A). La parte B empieza después: los tokens (T184) esperan a T183 y
   el logo (T186) a T183b, y se sube entera en el push B (ronda B). Si falta tiempo, se recorta la parte B entera
   antes que la A, sin subir nada de ella, y lo no construido se registra como desviación.
