# Despliegue, balanceo y escalabilidad

Decisión: [ADR-006](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-006-balanceador-de-carga-y-escalado-horizontal). Escenarios EQ-03 y EQ-04. Este documento distingue la **arquitectura objetivo** de la **implementación inicial**. El despliegue se planifica en la nube de **Amazon Web Services (AWS)**, y el balanceador de carga es el **Application Load Balancer (ALB)** del proveedor. Los servicios, la región y los costos son una **propuesta por validar** (ver [tecnologías](tecnologias.md)).

## 1. Diagrama de despliegue (arquitectura objetivo, planificada)

Este diagrama sigue **planificado** (ALB, réplicas en servidores separados, CDN y respaldos). El despliegue continuo sí existe, por extracción en la EC2 (sección 2.3). Lo desplegado hoy en AWS es más simple: una sola EC2 con Docker Compose, Caddy con HTTPS y el dominio `ayacuchobarber.shop` con DNS en Cloudflare, sin CDN, sin balanceador externo y sin respaldos ([pruebas §5](../05-gestion/04-pruebas.md#5-despliegue-de-demostración-en-aws-ec2-única-y-pruebas-contra-la-demo-publicada-2026-12-08)); su diseño, con la IP real y el CD por extracción de la fase 7 de 009, está en la sección 2.3. El entorno local está en la sección 2.1.

![Despliegue objetivo en AWS (planificado)](../../img/despliegue-escalabilidad.png)

_Figura 1. Despliegue objetivo en AWS (planificado)._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart TB
    USR["Navegador"]
    PAY["Proveedor de pagos"]
    subgraph AWS["AWS (despliegue objetivo)"]
        CDN["CloudFront + S3<br/>interfaz web"]
        ALB["Balanceador ALB<br/>HTTPS"]
        I1["Backend 1"]
        I2["Backend 2…N"]
        PG[("RDS PostgreSQL")]
        RD[("ElastiCache Redis")]
    end
    USR -->|"páginas"| CDN
    USR -->|"/api"| ALB
    PAY -->|"notificación firmada"| ALB
    ALB --> I1
    ALB --> I2
    I1 --> PG
    I2 --> PG
    I1 -.->|"caché"| RD
    I2 -.->|"caché"| RD
    I1 -->|"sesión de pago"| PAY

    classDef planificado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    class CDN,ALB,I1,I2 planificado
    class PG,RD datos
    class PAY externo
```

</details>

Leyenda: azul grisáceo = sistema propio; azul claro = datos; naranja = sistema externo. Los proveedores de IA, correo y WhatsApp (en local: el proveedor de IA falso u OpenRouter en desarrollo, 005; Mailpit y el WhatsApp simulado, 004) se omiten para que el diagrama se lea de un vistazo; están en el [C4 nivel 1](../04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md).

Evidencia: decisión [ADR-006](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-006-balanceador-de-carga-y-escalado-horizontal) (Propuesto); equivalencias local ↔ nube en [ADR-030](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-030-balanceo-local-con-nginx-como-representación-de-adr-006). No hay código de despliegue en la nube.

## 2. Implementación inicial frente a arquitectura objetivo

| Elemento               | Implementación inicial (MVP)                                                                          | Arquitectura objetivo                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Instancias del backend | **1**                                                                                                 | 2 o más, sin estado                                                              |
| Balanceador            | **ALB** delante de una instancia (el ALB se configura desde el inicio en dos zonas de disponibilidad) | ALB con grupo de destino, verificación de salud y varias instancias en dos zonas |
| Cómputo                | Un contenedor del backend (servicio de contenedores de AWS o máquina virtual; por decidir)            | Varias réplicas con escalado automático según carga                              |
| PostgreSQL             | Amazon RDS for PostgreSQL, una instancia con respaldos automáticos                                    | Multi-AZ y réplica de lectura a evaluar                                          |
| Redis                  | Amazon ElastiCache for Redis, un nodo                                                                 | Réplica y conmutación a evaluar                                                  |
| Interfaz web           | Archivos estáticos en S3                                                                              | S3 con CloudFront (CDN)                                                          |
| Estado                 | Planificado en la nube; representado en local con Docker Compose (secciones 2.1 y 2.2)                | Planificado                                                                      |

Se empieza con una instancia y se evoluciona cuando una **necesidad justificada** (medida en pruebas de carga) lo requiera.

### 2.1 Entorno escalado local (funcionalidad 006)

La arquitectura objetivo se **representa localmente** con Docker Compose ([ADR-030](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md); contrato en [entorno-compose.md](../../specs/006-escalado-cache-balanceo/contracts/entorno-compose.md)). Este entorno no despliega nada en la nube; la demo publicada en la EC2 está en la sección 2.3.

La figura 2 muestra cómo se comunican las piezas que **funcionan hoy** en el equipo local. Los números siguen el orden de una reserva y de un pago.

![Comunicación en el entorno local](../../img/comunicacion-entorno-local.png)

_Figura 2. Comunicación en el entorno local (Docker Compose)._

> **Imagen anterior a la fase 4 de 009 (2026-10-30):** no muestra que el mismo Nginx sirve la interfaz compilada en
> el 8080. Queda pendiente regenerarla.

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart TB
    NAV["Navegador"]
    subgraph PC["Equipo local: Docker Compose"]
        FE["frontend<br/>Vite :5173"]
        PS["pasarela-simulada<br/>:3100"]
        NGX["nginx<br/>:3000"]
        B1["backend-1"]
        B2["backend-2"]
        PG[("PostgreSQL 16<br/>datos con RLS")]
        RD[("Redis<br/>caché y límites")]
    end
    NAV -->|"1 páginas"| FE
    FE -->|"2 llamadas /api"| NGX
    NGX -->|"3 reparte"| B1
    NGX -->|"3 reparte"| B2
    B1 -->|"4 consultas"| PG
    B2 -->|"4 consultas"| PG
    B1 -.->|"5 caché opcional"| RD
    B2 -.->|"5 caché opcional"| RD
    B1 -->|"6 crear sesión de pago"| PS
    NAV -->|"7 aprobar o rechazar"| PS
    PS -->|"8 notificación firmada"| NGX

    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    class FE,NGX,B1,B2 implementado
    class PG,RD datos
    class PS externo
```

</details>

Leyenda: azul grisáceo = sistema propio; azul = datos; naranja = sistema externo (aquí, simulado). La línea discontinua indica que el sistema funciona sin Redis. Cualquiera de las dos réplicas puede crear la sesión de pago o recibir la notificación (paso 6 desde `backend-2` omitido por claridad).

- **Puertos del equipo:** 3000 (API por Nginx), 5173 (interfaz de desarrollo, Vite), 8080 (interfaz de producción por Nginx, `WEB_PUERTO`; 009, fase 4), 3100 (pasarela simulada), 5433 (PostgreSQL) y 6380 (Redis). Las réplicas no publican puertos.
- **Red fija** `172.28.0.0/24`: nginx `.10`, backend-1 `.11`, backend-2 `.12`, redis `.13`, pasarela-simulada `.14`; `backend-3` `.18` (`IP_BACKEND_3`), solo durante la medición de PR03.
- **Memoria:** db 512 MB, backend-1 y backend-2 384 MB cada una, redis 64 MB, pasarela-simulada 64 MB, nginx 32 MB, frontend 512 MB; `preparar-backend` (1 GB) corre una vez: instala, compila y migra, antes de que arranquen las réplicas. `preparar-frontend` (1 GB, perfil `produccion`) corre una vez cuando se pide y `backend-3` (384 MB, perfil `escalado`) solo durante PR03.
- **Interfaz de producción (009, fase 4):** `docker compose --profile produccion run --rm preparar-frontend` ejecuta `npm ci && npm run build` (con `tsc --noEmit`) y copia el resultado al volumen `frontend-dist`. El **mismo Nginx** lo monta en solo lectura y lo sirve en su puerto 8080, publicado como `${WEB_PUERTO:-8080}` (`nginx/templates/web.conf.template`), con las cabeceras de la [§4.1](#41-aplicación-web-archivos-estáticos); `/api/` va al mismo `upstream api` que el puerto 80, con las mismas cabeceras de IP, tiempos, límites del cuerpo y `@sin_servicio`. El 8080 se publica siempre: responde 404 hasta el primer build, y si otro programa ocupa el puerto, Nginx no arranca (se cambia con `WEB_PUERTO`). Vite (5173) sigue igual para desarrollo.
- **Instancias extra (009, fase 4):** `default.conf.template` incluye `/etc/nginx/upstream-extra/*.conf` dentro de `upstream api`. La carpeta `nginx/upstream-extra/` está vacía (solo `.gitkeep`; los `.conf` están en `.gitignore`), y Nginx acepta el comodín sin coincidencias (la prueba `balanceador` sigue en verde). `carga/escalado/agregar-instancia.(sh|ps1)` arranca `backend-3` (perfil `escalado`), espera su `/salud/listo`, escribe `backend-3.conf` y recarga Nginx (`nginx -s reload`, sin cortar el tráfico); al terminar lo borra, recarga y la detiene.
- **Salud pasiva de Nginx:** `max_fails=3 fail_timeout=10s`, conexión de 1 s; reintenta en la otra réplica solo GET y HEAD.

Evidencia: `docker-compose.yml`, `nginx/templates/default.conf.template`, `nginx/templates/web.conf.template`, `frontend/vite.config.ts` (proxy `/api` → `nginx:80`), `backend/simulador-pagos/servidor.ts`; pruebas `backend/test/integration/escalado/balanceador.spec.ts`, `web-estaticos.spec.ts`, `salud-listo.spec.ts` y `redis-caido.spec.ts`.

| Local                     | Nube (equivalente)                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------- |
| Nginx                     | Application Load Balancer, con comprobación activa de salud sobre `/api/v1/salud/listo` |
| `backend-1` y `backend-2` | Tareas o instancias del mismo contenedor                                                |
| Redis                     | ElastiCache for Redis (sin persistencia)                                                |
| `preparar-backend`        | Tarea de migración previa al despliegue                                                 |
| `PROXIES_CONFIABLES`      | Subred del balanceador                                                                  |

- **Lo que demuestra** (registro en el [quickstart de 006](../../specs/006-escalado-cache-balanceo/quickstart.md) §6): la caída de una réplica con tráfico sin errores, el 503 `SERVICIO_NO_DISPONIBLE` sin réplicas, la caída y la lentitud de Redis sin errores (PR05), 200 reservas simultáneas por Nginx con una sola cita (PR16) y el p95 de horarios libres de 273–288 ms con dos réplicas y caché (PR01).
- **Lo que no es:** alta disponibilidad (FR-028). Nginx, PostgreSQL y Redis son únicos, y Nginx local es además un punto único de falla. La comprobación de salud de Nginx es **pasiva** (la activa es de Nginx Plus); el ALB la haría activa.
- **IP fijas:** Nginx resuelve el upstream una sola vez al iniciar, y las réplicas llegan a Redis por IP porque, con Redis detenido, resolver su nombre tardaba 3–4 s en cada reconexión.
- **Límites durante las pruebas de carga con k6** (fase 2 de 009, ADR-034): `carga/medir.sh` y `carga/medir.ps1` recrean `backend-1` y `backend-2` (`--no-deps`) con `PUBLICO_LIMITE_POR_MINUTO=100000` (variable del shell que Compose interpola; otro valor con `LIMITE_MEDICION`) **solo durante la medición**, y siempre los recrean con el valor normal al terminar (`trap` en bash, `finally` en PowerShell), también si algo falla. El valor usado queda en el `entorno.json` de cada medición. En la medición del 2026-12-07 el límite volvió a 120 en las dos réplicas. Ese límite solo cubre la vía pública (`/publico/*`): el **límite general de 300 solicitudes por minuto y por IP** (`backend/src/host/app.module.ts`) no cambia y rige, por ejemplo, `POST /citas`; con k6 como único origen, la medición de `reserva` (20 por segundo) recibió 4 448 respuestas 429 de 5 948 ([04-pruebas](../05-gestion/04-pruebas.md) §2.9).

### 2.2 Pasarela simulada y tareas programadas (funcionalidad 003)

La funcionalidad 003 suma al entorno local el servicio **`pasarela-simulada`** (172.28.0.14, puerto 3100 del
equipo, 64 MB), que hace de proveedor de pagos: crea sesiones de pago, muestra la página con "Aprobar" y
"Rechazar", y notifica el resultado firmado a `http://nginx/api/v1/pagos/notificaciones`, por el mismo
balanceador que el resto (cualquier réplica la procesa: la idempotencia está en la base). Sus modos de
falla (lento, caído, colgado, notificación duplicada, firma inválida, aprobación tardía…) se cambian con
`npm run simulador:modo`. El backend le habla solo a través del adaptador del puerto `PaymentGateway`
(ADR-022); pasar al ambiente de pruebas o a producción del proveedor es cambiar `PAGOS_PROVEEDOR` y sus
credenciales.

Las tareas programadas (vencimiento de suscripciones, conciliación de pagos y expiración de transferencias
sin comprobante) corren en **las dos réplicas**; un candado de PostgreSQL (`pg_try_advisory_lock`) por tarea
hace que solo una procese cada ciclo y la otra registre `processed = 0` en `scheduled_job_run` (ADR-024).
El intervalo es `TAREAS_INTERVALO_MS` (5 minutos por defecto).

| Local                                               | Nube (equivalente)                                                                                                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pasarela-simulada`                                 | Ambiente de pruebas (sandbox) y luego producción del proveedor real, por HTTPS; las notificaciones entran por el ALB (AWS WAF opcional)                                |
| Comprobantes en PostgreSQL (`payment_receipt_file`) | **Amazon S3** privado y cifrado, detrás del mismo puerto `AlmacenComprobantes`; el backend sigue transmitiendo el archivo y nunca entrega una URL sin sesión (ADR-023) |
| Tareas en las réplicas con candado de PostgreSQL    | **Amazon EventBridge Scheduler** que dispara la tarea (o la misma solución con candado, que no depende de cuántas réplicas haya) (ADR-024)                             |
| `PLATAFORMA_LLAVE_TOTP`, `PAGOS_*` en `.env`        | AWS Secrets Manager                                                                                                                                                    |

### 2.3 Publicación de demostración en una EC2 (funcionalidad 009, fase 7; ADR-037)

**Es una demo, no el despliegue objetivo de la sección 1 ni producción.** Corre en **una sola EC2** siempre encendida,
sin balanceador externo, sin respaldos de la base de datos y sin alta disponibilidad (FR-039, reescrito el 2026-12-10).

**Diagrama de despliegue de la demo publicada (estado real al 2026-12-11).** Es un diagrama de despliegue, no un
contenedor más del C4: el [nivel 2](../04-modelo-c4/Nivel2-DiagramadeContenedores.md) sigue mostrando solo la
arquitectura lógica.

```mermaid
flowchart TB
    VIS["Visitante<br/>(navegador)"]
    CF["Cloudflare<br/>SOLO DNS: registros A de la raíz y www<br/>sin proxy ni CDN (FR-041: CDN no cumplida)"]
    GH["GitHub Actions<br/>CI: prueba y construye el artefacto frontend-dist<br/>NO despliega ni guarda credenciales"]
    TG["Telegram<br/>(aviso opcional del CD, T145d)"]

    subgraph EC2["AWS · una sola EC2 (us-east-2), siempre encendida, sin respaldos ni alta disponibilidad"]
        CADDY["Caddy (instalado en la EC2)<br/>HTTPS de Let's Encrypt, www → raíz<br/>:80 y :443"]
        ACT["Actualizador (systemd, cada 5 min)<br/>actualizar.mjs → desplegar.sh<br/>publicaciones.jsonl"]
        subgraph DC["Docker Compose (proyecto plataforma-barberias)"]
            NGX["Nginx · 127.0.0.1:8080<br/>interfaz compilada, IP real (set_real_ip_from)<br/>balanceo entre réplicas"]
            B1["backend-1"]
            B2["backend-2"]
            PG[("PostgreSQL 16<br/>RLS forzado")]
            RD[("Redis 7.4<br/>caché, sin persistencia")]
            SIM["Mailpit, pasarela y WhatsApp simulados<br/>(solo 127.0.0.1)"]
        end
    end

    VIS -- "resuelve el nombre" --> CF
    VIS -- "HTTPS" --> CADDY
    CADDY -- "HTTP a 127.0.0.1:8080" --> NGX
    NGX --> B1
    NGX --> B2
    B1 --> PG
    B2 --> PG
    B1 -.-> RD
    B2 -.-> RD
    B1 --> SIM
    B2 --> SIM
    ACT -- "consulta la última corrida verde<br/>(token de solo lectura)" --> GH
    ACT -- "docker compose up -d<br/>y comprueba version.json" --> DC
    ACT -. "aviso del resultado" .-> TG
```

_Figura 3. Despliegue real de la demo en la EC2. La línea discontinua hacia Redis indica que el backend funciona sin
él. El correo real sale por SMTP (Gmail), con la entrega **sin validar**._

Esquema en texto equivalente:

```text
Visitante ──HTTPS──▶ Caddy (EC2, Let's Encrypt; www → raíz) ──▶ 127.0.0.1:8080 ──▶ Nginx (Docker)
   ▲                                                                            ├─▶ backend-1 ┐
   │ DNS: Cloudflare, registros A de la raíz y www, SOLO DNS (sin proxy ni CDN) └─▶ backend-2 ┴▶ PostgreSQL, Redis
   │
GitHub Actions (CI: prueba y construye; NO despliega) ◀──consulta (token de solo lectura)── actualizador (EC2, cada 5 min)
                                                                                              └─▶ desplegar.sh
```

- **Archivos** ([`despliegue-aws/`](../../tecnologia/plataforma-barberias/despliegue-aws/)): `Caddyfile`; el override
  `docker-compose.aws.yml` (Nginx, Mailpit, los simuladores y Vite solo en `127.0.0.1`; la base y Redis sin puertos;
  el dominio en `CORS_ORIGIN`, `FRONTEND_BASE_URL`, `URL_PUBLICA` y `PAGOS_URL_RETORNO`; correo por Gmail);
  `nginx/web.ec2.conf.template` (IP real y Host reservados); `desplegar.sh`; `reiniciar-publicacion.sh`;
  `docker-compose.semilla-mailpit.yml`; `actualizador/` (script, unidad y temporizador de systemd) y los ejemplos
  `aws.env.example`, `actualizador/actualizador.env.example` y `cuentas-publicadas.example.json` (solo nombres).
- **IP real del visitante:** Caddy agrega `X-Forwarded-For` y llega a Nginx por la puerta del puente de Docker
  (`172.28.0.1`). Nginx confía en esa cabecera solo desde esa dirección (`set_real_ip_from`, `real_ip_recursive on`) y
  se la pasa al backend, que solo confía en Nginx. Antes de la fase 7, todos los visitantes llegaban con `172.28.0.1`
  y compartían los límites por IP ([04-pruebas §5.6](../05-gestion/04-pruebas.md)); la prueba `nginx-publicacion.spec.ts`
  lo confirma y comprueba la corrección.
- **CD por extracción (vía a, principio XII):** la CI solo prueba y guarda el artefacto `frontend-dist` de `main`. En
  la EC2, un temporizador de systemd lanza `actualizar.mjs` cada 5 minutos: busca la última corrida verde de `push` en
  `main` con ese artefacto, trae su SHA a `~/barberias-fuente`, ejecuta `desplegar.sh` (guardianes, `rsync` a `~/app`,
  compilación de la interfaz, `version.json`, `up -d` y salud) y comprueba que `/version.json` muestre el SHA. Cada
  publicación queda en `~/barberias-actualizador/publicaciones.jsonl` con los segundos desde el fin de la CI (SC-010).
  Un fallo se registra y ese SHA no se reintenta. El flujo `despliegue-aws.yml` con runner self-hosted no se usa
  (violaría el principio XII).
- **Aviso por Telegram (T145d, opcional):**
  - **Cuándo y qué:** tras cada resultado que se registra (publicado, fallido, `error-api` o
    `error-autenticacion`), `actualizar.mjs` envía un mensaje corto. Lleva el resultado, el SHA corto, el n.º de
    corrida, los segundos desde el fin de la CI y, si falló, la etapa y el motivo.
  - **Variables:** `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`, en el archivo del actualizador de la EC2. Si falta una,
    no se envía nada.
  - **Si el envío falla** (sin red o token malo): solo se anota en el registro del servicio (journald), y no cambian
    el resultado, `publicaciones.jsonl` ni el código de salida.
  - **Seguridad:** el mensaje no lleva tokens, rutas ni contenido del `.env`
    ([seguridad §4.6](seguridad-y-privacidad.md#46-demo-publicada-en-la-ec2-009-fase-7-adr-037)).
  - **Limitación:** si la API de GitHub falla varias veces seguidas, llega un aviso por cada intento, cada 5 minutos.
    Los errores de autenticación ya se limitan a 3 antes de la espera de 1 hora.
- **Secretos:** en la EC2 y fuera del repositorio: el `.env` del servidor (SMTP), y en `~/barberias-secretos/` (700)
  el archivo del token de GitHub (600, separado del `.env`) y `cuentas-publicadas.json`. Fuera de `~/app` porque
  `desplegar.sh` sincroniza esa carpeta con `rsync --delete`. La CI no tiene ningún secreto de despliegue.
- **Cuentas de la demo:** `--modo publicacion` de la semilla genera contraseñas al azar que no se publican;
  `reiniciar-publicacion.sh --confirmar-borrado-de-la-demo` borra la base de la demo y vuelve a sembrar (solo el
  responsable). Durante la semilla, el correo va a Mailpit para no enviar correos reales a `@ejemplo.test`.
- **Riesgos aceptados (ADR-037):** sin respaldos; cada publicación aplica migraciones al arrancar el backend, sin
  vuelta atrás automática, y deja la demo unos segundos sin servicio; secretos SMTP y token en la EC2; límites de
  emisión de Let's Encrypt; memoria de la EC2 al compilar la interfaz; costo mensual; datos fuera del país.
- **Verificado en local (T148, 2026-12-11):** proyecto aislado con el override de la EC2 y un Caddy con
  `tls internal` ([evidencia](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-0949-verificacion-local-caddy/verificacion-ip-real.md)).
  **En la EC2 (2026-12-11, commit `fa14d88`):** HTTPS de Let's Encrypt y `version.json` con el SHA; 9 de 10
  comprobaciones cumplen, la CDN no
  ([evidencia](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md)). La IP real
  de cada visitante en Nginx y `PUBLICO_LIMITE_POR_MINUTO=120` en los dos backends: comprobación manual del
  2026-12-11, sin archivo de evidencia. El actualizador funciona
  ([corridas 133 a 135](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-cd/resumen.md)):
  - su primer despliegue automático (corrida 133) falló con `rsync` código 23 (ver el hallazgo siguiente);
  - con la corrección, la corrida 135 (`ea7d7b0`) se publicó sola en 291 s;
  - **SC-010: el tiempo cumple** (267 s y 291 s, por debajo de 15 min).

  Limitaciones en
  [009 §3](../../specs/009-evidencia-calidad/contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11).
- **Hallazgo del primer despliegue real (2026-12-11, T145c):**
  - **Causa:**
    - `preparar-backend` monta `./backend` en `/app` y ejecuta `npm run build` como root, así que en cada despliegue
      deja `~/app/tecnologia/plataforma-barberias/backend/dist` con dueño root;
    - esa carpeta no está en el origen (`.gitignore`), y `rsync --delete`, que corre como `ubuntu`, intenta borrarla;
    - sin permiso, `rsync` termina con código 23, `desplegar.sh` se detiene (`set -e`) y el actualizador registra
      `fallido` en la etapa `desplegar`.
  - **Corrección:** `desplegar.sh` excluye `/backend/dist` del `rsync`, igual que `node_modules`, así que rsync no la
    borra ni la toca; `preparar-backend` la recompila igual en cada despliegue.
  - **Verificación:**
    - se reprodujo el código 23 en un contenedor Linux con la carpeta de dueño root y se comprobó el 0 con la
      exclusión;
    - `despliegue-aws/test/configuracion.test.mjs` falla si la exclusión desaparece.
  - **Resultado en la EC2** (registro `publicaciones.jsonl`, 2026-12-11; el SHA fallido no se reintenta):

    | Corrida | Commit | Resultado | Tiempo desde el fin de la CI |
    | ------- | ------ | --------- | ---------------------------- |
    | 133 | `fa14d88` | **fallido** (`rsync` 23) | — |
    | 134 | `67a2a8d` | publicado, pero solo porque el responsable había devuelto `backend/dist` a su usuario a mano | 267 s |
    | 135 | `ea7d7b0` (con la corrección `e8276b7`) | publicado **sin intervención manual**; `version.json` sirve `ea7d7b0` | 291 s |

    **Corregido y verificado.** SC-010 pide menos de 15 min (900 s) y las dos mediciones cumplen. No se observó en la
    EC2 que una corrida roja no publique; eso lo cubren las pruebas del actualizador.
  - **Lección:** ninguna carpeta de `~/app` que escriba un contenedor como root puede quedar al alcance del
    `--delete`.
- **Diferencias con la sección 1:** sin ALB (Nginx dentro de la EC2 hace el reparto entre dos réplicas, ADR-030), sin
  CDN (FR-041: CDN **no cumplida**), sin RDS ni ElastiCache, sin servidores separados y sin respaldos.
- **Limitaciones conocidas de los servicios externos en la EC2:**
  - pagos y WhatsApp **simulados** (`pasarela-simulada` y `whatsapp-simulado`, solo en `127.0.0.1`);
  - el asistente de IA usa el **proveedor simulado**, no un proveedor real: `IA_PROVEEDOR=falso` en producción
    (comprobación manual del 2026-12-11, sin archivo de evidencia); con `NODE_ENV=production`, el backend no arranca
    con OpenRouter (ADR-027);
  - el correo sale por SMTP (Gmail), pero su entrega real **no está validada** (R25 en
    [riesgos](../05-gestion/05-riesgos.md)).

#### 2.3.1 Subdominio por barbería (009, fase 8, US8): preparado, NO publicado

**Hoy `https://ayacuchobarber.shop` usa un solo dominio (más `www`) con el HTTPS automático de Caddy, sin comodín.
Ningún `<slug>.ayacuchobarber.shop` funciona en internet.**

- **Preparado en el repositorio y probado en local:**
  - `nginx/web.ec2.conf.template` tiene un `server` con la expresión del slug (la del `CHECK` de `tenant.slug`, con
    la etiqueta limitada a 63 caracteres y el dominio escapado en `DOMINIO_PUBLICO_REGEX`). `GET /` responde 302
    relativo a `/b/<slug>`; el resto es una copia del server de la raíz (interfaz y `/api/`), que una prueba vigila.
  - La lista de reservados (`www`, `api`, `app`, `admin`, `plataforma`, `panel`, `mail`, `correo`, `estado`, `cdn`,
    `static`, `assets`, `demo`) redirige a la raíz y nunca a `/b/`.
  - El host **solo** elige la página pública: el backend no lo lee (`test/architecture/sin-host.spec.ts`) y la
    barbería de toda operación autenticada sale del token (FR-045). La prueba de sesión cruzada
    (`nginx-publicacion.spec.ts`) lo demuestra con dos barberías.
  - Recorrido de Playwright (`e2e/subdominio/`, proyecto aparte) contra el Nginx local con el override de la EC2.
    [Evidencia local](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1126-subdominio-local/resumen.md).
  - `despliegue-aws/Caddyfile.comodin.example`: el `Caddyfile` que haría falta, **inactivo** (ningún script lo usa).
- **Inerte en la EC2:** el server del subdominio se despliega con el override, pero Caddy no acepta esos nombres, así
  que ninguna solicitud llega a él.
- **Lo que falta, todo del responsable y externo al repositorio:**
  1. registro DNS comodín `*` en Cloudflare, solo DNS, hacia la EC2 (T154);
  2. Caddy compilado con el plugin de Cloudflare (`dns.providers.cloudflare`) y un token de API limitado a editar la
     zona, guardado solo en la EC2, para obtener el certificado comodín por el reto DNS-01 (Let's Encrypt no emite
     comodines por HTTP-01);
  3. cambiar el `Caddyfile` por el del ejemplo y comprobar con `curl -sI` contra el dominio real (T161).
  Sin eso, US8 queda recortada en producción según FR-047, y SC-011 sin medir.

## 3. Balanceo de carga

| Aspecto                      | Diseño                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tipo                         | Application Load Balancer (capa 7, HTTP/HTTPS), con nodos en dos zonas de disponibilidad                                                                                              |
| Reparto                      | Grupo de destino con algoritmo de reparto del ALB; sin afinidad de sesión (no hace falta: el backend no guarda estado)                                                                |
| Verificación de salud        | El ALB consulta `GET /api/v1/salud/listo` en cada instancia (responde 200 solo si PostgreSQL responde y las migraciones están al día); propuesta: cada 10 s y 3 fallos para retirarla |
| Tiempo límite                | Tiempo de inactividad del ALB y del backend definidos para no acumular solicitudes colgadas                                                                                           |
| Despliegue sin corte         | Registrar la instancia nueva, esperar a que esté sana y drenar la anterior (vaciado de conexiones)                                                                                    |
| Notificaciones del proveedor | Entran por el mismo ALB y se procesan por cualquier instancia (idempotencia en base de datos)                                                                                         |

Varias instancias del mismo monolito **siguen siendo una arquitectura monolítica**; el balanceador pertenece al despliegue y no es una capa.

## 4. Sesiones sin estado, conexiones y configuración

- **Sin estado:** autenticación con token firmado; nada de sesión en memoria del proceso. Los trabajos en segundo plano se ejecutan con un mecanismo que evita duplicados entre instancias: desde la 003, el vencimiento, la conciliación y la expiración de transferencias usan `pg_try_advisory_lock` por tarea y transiciones condicionales (ADR-024, sección 2.2); los recordatorios y envíos de 004 usarán el mismo mecanismo.
- **Conexiones a PostgreSQL:** pool por instancia; límite total controlado. Si crecen las instancias, usar un agrupador de conexiones.
- **Redis:** cliente con tiempos límite cortos y circuit breaker.
- **Configuración y secretos:** variables de entorno o AWS Secrets Manager; nunca en el repositorio (EQ-11).
- **Migraciones de base de datos:** en producción se ejecutan como un **paso separado del despliegue, antes** de registrar las instancias nuevas, con el rol `barberias_owner` y una sola vez por versión; **no** al arrancar cada réplica. Con varias instancias, migrar al arrancar haría que todas intentaran aplicar las mismas migraciones a la vez, mezclaría los permisos de dueño con los de la aplicación (que se conecta como `barberias_app`, sin privilegios de esquema) y haría que un fallo de migración tumbara instancias en serie. Las migraciones deben ser compatibles con la versión anterior en ejecución (agregar columnas antes de usarlas, borrar después) para que el despliegue sin corte siga funcionando. En el entorno de desarrollo se sigue el mismo principio: el servicio `preparar-backend` de Docker Compose aplica las migraciones **una sola vez**, antes de que arranquen las dos réplicas, y estas no migran (006, R03). Cada réplica responde `GET /salud/listo` 200 solo si la base está al día con las migraciones de su versión.
- **Monitoreo y registro:** logs estructurados con identificador de correlación enviados a Amazon CloudWatch; métricas de latencia, errores, circuit breakers y conexiones (incluidas las del ALB); alertas (EQ-21).

### 4.1 Aplicación web (archivos estáticos)

La interfaz se publica como archivos estáticos (`npm run build` en `frontend/` genera `dist/`) en un servidor de estáticos o CDN, por ejemplo Amazon S3 con CloudFront (**por validar**), separado de las instancias del backend.

**Implementado en local (009, fase 4):** Nginx sirve el build en el 8080 con las filas de esta tabla, salvo la conservación de la versión anterior (sin despliegues sucesivos en local) y Brotli (solo gzip, que trae la imagen oficial de Nginx). Lo comprueban la prueba `backend/test/integration/escalado/web-estaticos.spec.ts` y las cabeceras tomadas con `curl -sI` en la copia de verificación ([`evidencia/despliegue/2026-12-07-1905-cabeceras-local/`](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-07-1905-cabeceras-local/cabeceras.txt)): `assets/*` con `public, max-age=31536000, immutable` y gzip; `/`, `/index.html` y `/app/agenda` con `no-cache` y el mismo `index.html`; `favicon.svg` y `robots.txt` con `public, max-age=3600`; un archivo de `assets/` que no existe da 404, sin caché.

| Tema                            | Diseño                                                                                                                                                                                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mismo sitio que la API          | Servir la interfaz y `/api/*` bajo el mismo dominio (la CDN reenvía `/api/*` al ALB). La cookie de renovación `rt` es `SameSite=Strict` con `Path=/api/v1/auth` y el indicador `hay_sesion` (ADR-017) se lee desde la interfaz: ambos necesitan el mismo sitio |
| Caché de archivos con hash      | `assets/*` llevan un hash en el nombre: `Cache-Control: public, max-age=31536000, immutable`                                                                                                                                                                   |
| `index.html`                    | Sin caché (`no-cache`): cada visita descubre los archivos de la versión vigente                                                                                                                                                                                |
| Rutas de la aplicación          | Cualquier ruta que no sea un archivo (`/app/usuarios`, `/registro`) responde con `index.html`                                                                                                                                                                  |
| Versión anterior (ADR-018, R19) | Conservar los `assets/*` de la versión anterior al menos un día, para que una pestaña abierta antes del despliegue pueda seguir navegando                                                                                                                      |
| `robots.txt` y `favicon.svg`    | Se publican en la raíz; `robots.txt` excluye `/app` y `/activar`                                                                                                                                                                                               |
| Compresión                      | Brotli o gzip para JS, CSS y SVG (las fuentes `woff2` ya vienen comprimidas)                                                                                                                                                                                   |

## 5. CORS y HTTPS

| Tema                         | Diseño                                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HTTPS                        | Terminación TLS en el ALB con certificado de AWS Certificate Manager; redirección de HTTP a HTTPS; cabecera HSTS                                                                                                                                             |
| CORS                         | El backend acepta únicamente los orígenes de la interfaz web (lista explícita); métodos y cabeceras limitados; no se usa `*` con credenciales                                                                                                                |
| Cookies/Tokens               | Token de acceso en cabecera `Authorization` (solo en memoria del navegador); renovación con cookie `rt` `Secure`, `HttpOnly`, `SameSite=Strict`; indicador no secreto `hay_sesion` (ADR-017). Detalle en [seguridad y privacidad](seguridad-y-privacidad.md) |
| Notificaciones del proveedor | Ruta pública `POST /api/v1/pagos/notificaciones` con verificación de firma y límite de tasa (AWS WAF opcional frente al ALB)                                                                                                                                 |

**En la demo publicada (§2.3):** el HTTPS lo termina Caddy en la EC2 con un certificado de Let's Encrypt (renovación
automática) y redirige HTTP a HTTPS y `www` a la raíz. Caddy no agrega HSTS por defecto y el `Caddyfile` no lo
configura: queda pendiente (sin ALB ni Certificate Manager). CORS acepta solo `https://ayacuchobarber.shop`.

## 6. Alta disponibilidad: lo que NO se afirma

**Incluir un balanceador no significa alta disponibilidad.** Para afirmarla serían necesarias, además:

| Condición                                                          | Estado                                                                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Balanceador redundante (no ser punto único de falla)               | El ALB reparte entre nodos de varias zonas; se debe **configurar y probar** con dos zonas                       |
| PostgreSQL con Multi-AZ o réplica y conmutación automática probada | Futuro                                                                                                          |
| Redis tolerante a fallos o degradación probada                     | Degradación probada en local (PR05, 006): sin errores con Redis caído o lento; Redis sigue siendo un nodo único |
| Respaldos restaurados con éxito (simulacro)                        | **Simulacro en local, cumple** (PR22, EQ-22; 009, fase 6, 2026-12-10): 51 tablas sin diferencias, RLS conservada, restauración en 77,4 s ([acta](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2235-simulacro-pr22/acta.md)). Sin respaldos programados ni simulacro en la nube |
| Pruebas de falla de instancia y de base de datos                   | Falla de una réplica probada en local (PR04, EQ-04, 006); falla de base de datos: planificado                   |
| Monitoreo con alertas                                              | Planificado (EQ-21)                                                                                             |

Hasta cumplirlas, se habla de **tolerancia a la falla de una instancia del backend**, no de alta disponibilidad.

## 7. Consideraciones de la nube (por validar)

| Tema              | Nota                                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Región            | Elegir una región cercana a Perú (por ejemplo, São Paulo) según latencia y costo. **Por validar**                                                   |
| Datos personales  | Los datos se alojarían fuera del país: revisar lo que exige la Ley N.° 29733 sobre flujo transfronterizo. **Por validar; no es asesoría legal**     |
| Costos            | El ALB, RDS y ElastiCache tienen costo mensual aun con poco tráfico: estimar con la calculadora de precios de AWS antes de decidir. **Por validar** |
| Alcance del curso | La documentación describe el despliegue; no se exige desplegarlo en AWS para este entregable                                                        |

## 8. Escalado

| Cuándo                                                               | Acción                                                               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Latencia p95 supera la meta de EQ-01/EQ-02 con CPU de instancia alta | Agregar instancias al grupo de destino del ALB (escalado automático) |
| Lecturas pesadas (reportes)                                          | Réplica de lectura (no construida; condición en [multi-tenancy §9.5](multi-tenancy-y-datos.md#95-lo-no-construido-fr-028)) |
| Más de 4 instancias del backend                                      | Subir `max_connections` o agregar un agrupador de conexiones (PgBouncer, no construido) |
| Un tenant domina la carga                                            | Evaluar esquema o base dedicada (ADR-003)                            |
| Un módulo (p. ej. IA) tiene carga muy distinta                       | Evaluar su extracción (opción futura condicionada)                   |

**Agregar una instancia, medido en local (PR03, EQ-03; 009, fase 4, 2026-12-07).** Con tráfico constante de k6 sobre
los horarios libres, se agregó `backend-3` sin cambios de código ni corte: arranque, `/salud/listo`, archivo en
`nginx/upstream-extra/` y `nginx -s reload`. Recibió su parte del tráfico enseguida (reparto parejo entre las 3) y no se
perdió **ninguna** solicitud durante el alta (0 errores de red y 0 respuestas 5xx en las dos corridas). El throughput
**no** llegó a 1,6 veces: 1,09× a 40 llegadas por segundo (con 3 réplicas el sistema atendió todo lo enviado, así que esa
cifra la limita la tasa de k6) y **1,35×** a 80 por segundo (47,12 → 63,51 respuestas por segundo). En un solo equipo
las tres réplicas, PostgreSQL y k6 comparten la misma CPU: una réplica más no agrega CPU, y el resultado no representa
instancias en máquinas separadas. Resúmenes: [40/s](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1906-escalado-pr03/resumen.md)
y [80/s](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1912-escalado-pr03/resumen.md).

**Pool de conexiones y volumen, medidos en local (009, fase 6, 2026-12-10).** Cada instancia abre hasta 24 conexiones
(10 de la aplicación, 10 de lecturas públicas y 4 de la plataforma): con 3 instancias son 76 de `max_connections=100`
y caben **hasta 4**; una quinta exige subir `max_connections` o un agrupador de conexiones (no construido). Con
260 000 citas, los horarios libres (p95 714,4 ms) y los reportes (p95 883,6 ms) cumplen sus metas; la extrapolación
a 1 000 000 (estimación, no medición) no las cumpliría. Detalle, corridas que no cumplieron y condiciones para la
réplica de lectura y el particionado en [multi-tenancy y datos §9](multi-tenancy-y-datos.md#9-evidencia-de-la-base-de-datos-009-fase-6-us5).
