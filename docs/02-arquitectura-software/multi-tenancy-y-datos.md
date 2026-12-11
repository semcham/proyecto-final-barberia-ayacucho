# Multi-tenancy y modelo de datos en PostgreSQL

Decisiones: [ADR-003](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-003-estrategia-multi-tenant), [ADR-004](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-004-postgresql-como-base-principal), [ADR-009](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-009-prevención-de-reservas-duplicadas) y [ADR-010](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-010-autenticación-autorización-y-aislamiento-de-datos). Drivers: DA01, DA02, DA09, DA11.

> Los fragmentos SQL **resumen** las migraciones reales de `backend/migrations/` (funcionalidades 001, 002 y 003, migraciones 0001 a 0020, 008, migraciones 0028 a 0030, en §3.3, y 005, migración 0031, en §3.4); el texto exacto está en esos archivos. Las tablas de 004 (migraciones 0021 a 0027) están en el [modelo de datos de 004](../../specs/004-notificaciones-reprogramacion/data-model.md), todavía no resumidas aquí. Todo lo de este documento está implementado y probado en local, salvo lo marcado _(planificado)_.

## 1. Comparación de estrategias

| Criterio                           | Base por tenant              | Esquema por tenant                   | **Base compartida con `tenant_id`**           |
| ---------------------------------- | ---------------------------- | ------------------------------------ | --------------------------------------------- |
| Costo                              | Alto (muchas bases)          | Medio                                | **Bajo**                                      |
| Complejidad operativa              | Alta (migraciones por base)  | Media-alta (migraciones por esquema) | **Baja** (una migración)                      |
| Aislamiento natural                | Muy alto                     | Alto                                 | Medio: **requiere controles complementarios** |
| Mantenimiento                      | Costoso con muchas barberías | Costoso                              | **Simple**                                    |
| Escalabilidad en número de tenants | Baja                         | Media                                | **Alta**                                      |
| Respaldo/restauración por tenant   | Fácil                        | Media                                | Difícil (exige exportación filtrada)          |
| Alta de un tenant                  | Lenta                        | Media                                | **Inmediata**                                 |
| Facilidad para un equipo pequeño   | Baja                         | Media                                | **Alta**                                      |

**Decisión.** Base compartida con `tenant_id` como punto de partida, por costo, simplicidad y número esperado de tenants pequeños, **con aislamiento reforzado**.

### 1.1 Cómo se aíslan las barberías (vista general)

Todas las barberías comparten **una sola base**. Cada fila lleva su `tenant_id` y PostgreSQL filtra con RLS. El backend toma la barbería **solo del token firmado**, nunca de lo que envía el cliente.

![Aislamiento entre barberías](../../img/aislamiento-barberias.png)

_Figura 1. Aislamiento entre barberías en una base compartida._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart LR
    subgraph USU["Usuarios"]
        A["Barbería A<br/>token con tid = A"]
        B["Barbería B<br/>token con tid = B"]
        C["Barbería C<br/>token con tid = C"]
    end
    subgraph APP["Backend"]
        TA["Transacción de A<br/>app.tenant_id = A"]
        TB["Transacción de B<br/>app.tenant_id = B"]
        TC["Transacción de C<br/>app.tenant_id = C"]
    end
    subgraph BD["PostgreSQL con RLS FORCE"]
        FA[("Filas con<br/>tenant_id = A")]
        FB[("Filas con<br/>tenant_id = B")]
        FC[("Filas con<br/>tenant_id = C")]
    end
    A --> TA --> FA
    B --> TB --> FB
    C --> TC --> FC

    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef planificado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    classDef rechazo fill:#ffebee,stroke:#c62828,color:#b71c1c
    class A,B,C,TA,TB,TC implementado
    class FA,FB,FC datos
```

</details>

Leyenda: azul grisáceo = sistema propio; azul = datos; rojo = solicitud rechazada.

Evidencia: `backend/src/host/auth.guard.ts` y `host/tenant-header.interceptor.ts` (tenant del token; campos de tenant rechazados), `backend/src/shared/persistence/kysely-unit-of-work.ts` (`set_config('app.tenant_id', …, true)`), `backend/migrations/sql-comun.ts` (`TENANT_ACTUAL`) y las políticas de cada migración, `db/init/01-roles.sql` (`barberias_app NOBYPASSRLS`); pruebas `backend/test/integration/aislamiento/rls.spec.ts`, `aislamiento-tenant.spec.ts` y `token-tenant.spec.ts`.

### 1.2 Qué pasa si la barbería A intenta leer datos de B

![Intento de leer datos de otra barbería](../../img/aislamiento-intento-ajeno.png)

_Figura 2. El propietario de A pide datos de B por dos caminos; ninguno funciona._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
sequenceDiagram
    autonumber
    actor PA as Propietario de A
    participant API as Backend
    participant BD as PostgreSQL con RLS
    PA->>API: GET /usuarios/{id de B} (token tid = A)
    API->>BD: transacción con app.tenant_id = A
    BD-->>API: 0 filas (RLS oculta B)
    API-->>PA: 404 NO_ENCONTRADO
    PA->>API: GET /usuarios?tenant_id=B
    API-->>PA: 400 VALIDACION
    Note over API: audita ACCESO_TENANT_AJENO en A
```

</details>

Todo lo de esta secuencia está implementado. Con un token de A cuyo `tid` se cambió a B sin volver a firmarlo, la respuesta es 401.

Evidencia: prueba `backend/test/integration/aislamiento/aislamiento-tenant.spec.ts` (casos "→ 404, sin cambios en B" y "→ 400, auditado en A, sin cambios en B"), `token-tenant.spec.ts` (`tid` cambiado → 401) y `rls.spec.ts` (consultas sin filtro bloqueadas por RLS).

### 1.3 Las cinco excepciones acotadas (constitución 1.8.0, principio III)

Fuera de la regla general, hay cinco caminos documentados. La cuarta, las acciones por enlace de la cita (ADR-032, Aceptado el 2026-11-04), está **implementada** desde la funcionalidad 004. La quinta, las operaciones de la cuenta por enlace del correo (verificar el correo y recuperar la contraseña, ADR-036 y enmienda 1.8.0), está **implementada** desde la funcionalidad 010 con las funciones de `barberias_auth` descritas debajo de la figura; la figura todavía muestra solo las cuatro primeras. Ninguna de las cinco crea un rol nuevo que omita RLS.

**Conteos de uso de la plataforma (enmienda 1.7.0 de la constitución y revisión de ADR-031, aprobadas el 2026-11-16; construidas en la fase 2c de 007, migración `0034_vistas_de_conteo`).** Dentro de la tercera excepción, el rol de lectura de la plataforma lee dos **vistas de solo conteo**, `platform_appointment_counts` (citas por mes de Lima y estado, últimos 12 meses) y `platform_membership_counts` (membresías activas por tipo), ya agregadas y sin ninguna columna de barbería ni de persona. Su dueño es el rol `barberias_conteos` (`NOLOGIN NOBYPASSRLS NOINHERIT`), concedido a `barberias_owner` con `WITH INHERIT FALSE, SET TRUE`, y `barberias_plataforma` no tiene ningún permiso sobre las tablas de citas, clientes ni usuarios. Evidencia: PR09 `aislamiento/lectura-plataforma.spec.ts` (permisos exactos, sección 5e).

![Excepciones acotadas al tenant del token](../../img/aislamiento-excepciones.png)

_Figura 3. Excepciones acotadas: lectura pública, selección de membresía, plataforma y acciones por enlace. La imagen se regenera desde el código Mermaid: la versión actual de `img/` todavía no muestra la cuarta excepción (pendiente, T141 de 004)._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart LR
    V["Visitante sin sesión"]
    CL["Cliente antes<br/>de su sesión"]
    AD["Administrador<br/>con segundo factor<br/>token sin tid"]
    E1["ADR-021 · lectura pública<br/>por el enlace (slug)<br/>rol barberias_publico<br/>columnas públicas, READ ONLY"]
    E2["ADR-020 · elegir o crear<br/>su membresía por el enlace<br/>registro, ingreso, unión"]
    E3["ADR-031 · plataforma<br/>lee entre barberías: barberias_plataforma<br/>escribe en 1 barbería de la ruta, con RLS"]
    CE["Cliente con el enlace<br/>del recordatorio<br/>sin sesión"]
    E4["ADR-032 · acciones por enlace<br/>tenant y cita del enlace firmado<br/>barberias_app con RLS, 1 cita, 1 uso"]
    BD[("PostgreSQL<br/>con RLS")]
    V --> E1
    CL --> E2
    AD --> E3
    CE --> E4
    E1 --> BD
    E2 --> BD
    E3 --> BD
    E4 --> BD

    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    class V,CL,AD,E1,E2,E3,CE,E4 implementado
    class BD datos
```

</details>

Leyenda: azul grisáceo = sistema propio; azul = datos. Además existe la única omisión de RLS del sistema: las funciones `SECURITY DEFINER` del rol `barberias_auth` (ADR-015), que buscan por una clave exacta y no reciben `tenant_id`. Hasta 008 eran tres (inicio de sesión, renovación y activación); **010 agrega cuatro**, aprobadas con la enmienda 1.8.0 del principio III y la revisión de ADR-015 (ADR-036):

- `auth_verificar_correo(hash)` y `auth_restablecer_contrasena(hash, hash_argon2)`: validan y consumen el enlace en una sola sentencia y aplican su efecto **solo sobre las filas de esa cuenta**: la fecha de verificación, o la contraseña, la anulación de sus otros enlaces de recuperación y el cierre de **todas** sus sesiones, en todas sus barberías. Devuelven `APLICADO` o `RECHAZADO` con la barbería y la cuenta, o nada si ningún hash coincide;
- `auth_barberia_para_enlace(cuenta, preferida)`: elige la barbería del aviso (la preferida si la cuenta es de ella; si no, la del personal; si no, la membresía de cliente más reciente), solo entre membresías `ACTIVA`;
- `auth_marcar_verificada_por_activacion(cuenta)`: solo si la cuenta tiene una activación ya usada.

Las cuatro son de `barberias_auth` (el único rol con `BYPASSRLS`; **no se creó ninguno nuevo**), solo `barberias_app` las ejecuta, y las políticas RLS existentes no cambiaron. Con la barbería que devuelven, el resto del trabajo (auditoría, evento del aviso) ocurre en una transacción con esa barbería y RLS (ver "Casos especiales").

Evidencia: ADR-021 → `backend/src/shared/persistence/lectura-publica.ts`, `migrations/0012_lectura_publica.ts`, prueba `aislamiento/lectura-publica.spec.ts`; ADR-020 → `backend/src/modules/acceso-barberias/clientes/`, prueba `aislamiento/cliente-dos-barberias.spec.ts`; ADR-031 → `shared/persistence/lectura-plataforma.ts`, `migrations/0016_plataforma.ts`, pruebas `aislamiento/lectura-plataforma.spec.ts`, `aislamiento-pagos.spec.ts` y `host/token-plataforma.spec.ts`; ADR-015 → `migrations/0003_autenticacion_sin_tenant.ts` y, desde 010, `0036_acceso_verificado.ts`; pruebas `aislamiento/funciones-definer.spec.ts` (con el bloque de las cuatro de 010) y `aislamiento/permisos-010.spec.ts` (permisos exactos y `pg_policies` idénticas antes y después de la 0036); ADR-032 → `backend/src/shared/enlaces/enlaces-firmados.ts`, `modules/catalogo-citas/citas/` (acciones por enlace), `migrations/0023_citas_reprogramacion.ts` y `0025_intentos_enlaces.ts`, pruebas `aislamiento/aislamiento-avisos.spec.ts` (PR09) y `enlaces/*.spec.ts` (PR28); contrato en `specs/004-notificaciones-reprogramacion/contracts/enlaces-de-accion.md`.

## 2. Controles complementarios (el aislamiento no descansa solo en `tenant_id`)

| #   | Control                                  | Descripción                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `tenant_id` del **token firmado**        | Nunca se acepta de la URL, del cuerpo ni de cabeceras del cliente. Cuatro excepciones acotadas (constitución 1.4.1, principio III): (1) lecturas públicas sin sesión del catálogo y los horarios libres por el enlace (`slug`) de la barbería, de solo lectura y solo con columnas públicas (ADR-021, Aceptado: rol `barberias_publico` sin `BYPASSRLS`, con `SELECT` por columna, transacción `READ ONLY` y la misma RLS); (2) selección de membresía por enlace: el registro, el ingreso con enlace, la unión y el cambio de barbería del cliente usan el `slug` solo para elegir en qué barbería crear o abrir su propia membresía, antes de tener la sesión (ADR-020, Aceptado); (3) operaciones de la plataforma: el administrador, con cuenta, sesión y segundo factor propios y un token sin tenant que no sirve en rutas de barbería, lee metadatos de pago entre barberías con el rol `barberias_plataforma` (sin `BYPASSRLS`, solo lectura por columna) y escribe sobre **una** barbería elegida en la ruta, con su tenant fijado, RLS y auditoría en esa barbería; las notificaciones del proveedor y las tareas programadas localizan el tenant con esa misma lectura por clave exacta (ADR-031, Aceptado); (4) acciones por enlace de la cita: el cliente confirma, reprograma o cancela **una** cita desde el recordatorio sin sesión; la barbería y la cita salen solo del enlace firmado, verificado antes de leer nada, con `barberias_app` y RLS; una cita, una acción y un uso (ADR-032, Aceptado el 2026-11-04; implementado en 004) |
| 2   | Contexto de tenant por solicitud         | Middleware construye `TenantContext`; los casos de uso lo reciben                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 3   | Filtro en repositorios                   | Toda consulta lleva `tenant_id`; no hay repositorio sin contexto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 4   | **Row-Level Security** en PostgreSQL     | La base rechaza filas de otro tenant aunque el código falle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 5   | Rol de base sin privilegio de omitir RLS | La aplicación no usa superusuario ni propietario de tablas; `FORCE ROW LEVEL SECURITY`. Única omisión de RLS: las 3 funciones de autenticación de ADR-015. Los roles `barberias_publico` (ADR-021) y `barberias_plataforma` (ADR-031) no omiten RLS: tienen políticas propias de solo lectura. Roles: ver §2.1                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 6   | Claves de caché con tenant               | `bp:v1:t:{tenantId}:…` (ADR-029)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 7   | Pruebas automáticas de fuga              | PR09 recorre los endpoints protegidos con datos de otra barbería                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 8   | Auditoría                                | Registro de acciones sensibles por tenant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**El host no es el tenant (009, fase 8, US8; FR-045).** El nombre del host de la solicitud nunca elige la barbería
en el backend. El subdominio por barbería (`<slug>.ayacuchobarber.shop`) lo resuelve solo Nginx, con una redirección
de `GET /` a la ruta pública `/b/<slug>` que ya existía; las operaciones autenticadas siguen tomando el tenant del
token (control 1) y RLS (control 4). Dos pruebas lo sostienen: `backend/test/architecture/sin-host.spec.ts` (T155,
en `test:arch`) falla si `backend/src` lee el host de la solicitud, y la prueba de sesión cruzada de
`nginx-publicacion.spec.ts` (T156) demuestra que el token de la barbería A usado desde el subdominio de B devuelve
solo datos de A. **Estado:** preparado y probado en local, **no publicado** en `ayacuchobarber.shop` (falta el DNS
comodín y el certificado DNS-01); en producción, `/b/slug` sigue siendo la única dirección de una barbería.

```sql
-- Resumen. Dentro de cada transacción el backend fija el tenant (kysely-unit-of-work.ts):
--   SELECT set_config('app.tenant_id', '<uuid-del-token>', true);   -- true = solo esta transacción
ALTER TABLE appointment ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON appointment
  USING      (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
-- Es la función rlsPorTenant() de backend/migrations/sql-comun.ts, aplicada a cada tabla con tenant_id.
```

**Casos especiales.**

- _Administrador de la plataforma ([ADR-031](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-031-operaciones-del-administrador-de-la-plataforma-fuera-de-las-barberías), funcionalidad 003):_
  - **Identidad y token propios:** tiene cuenta y sesión de la plataforma (`platform_admin`, `platform_session`), con segundo factor TOTP obligatorio. Su token tiene `aud: "plataforma"` y no lleva `tid`, así que solo sirve en rutas `/plataforma/*`.
  - **Lecturas entre barberías:** las colas de comprobantes y pagos por revisar y la lista de barberías las lee con el rol `barberias_plataforma`, que ve solo metadatos de pago y estado.
  - **Escrituras:** aprobar o rechazar un comprobante, suspender o activar a mano corren con el tenant de **la** barbería elegida en la ruta y RLS, y se auditan en esa barbería.
  - **Fuera de su alcance:** **no** ve citas, clientes, catálogo, usuarios ni el contenido de los comprobantes por la vía de la plataforma. La suspensión de la barbería se hace sobre `tenant`.
  - **Conteos de uso (enmienda 1.7.0; construidos en la fase 2c de 007):** solo números agregados de citas por mes y de usuarios por tipo, desde las dos vistas de solo conteo descritas en §1.3; nunca una fila ni un identificador de una cita, un cliente o un usuario.
- _Notificación del proveedor de pagos (`POST /api/v1/pagos/notificaciones`):_ llega sin token de usuario. Se verifica la firma, y el pago se busca por su referencia del proveedor (clave exacta) con la lectura de `barberias_plataforma`. Con el tenant obtenido, el evento, el pago, el período y la suscripción se actualizan en una transacción con RLS.
- _Tareas programadas ([ADR-024](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-024-tareas-programadas-sin-duplicados-entre-instancias)):_ cada réplica intenta la tarea con un candado de PostgreSQL. Busca los elementos pendientes con la lectura de `barberias_plataforma` y procesa **cada barbería en su propia transacción**, con su tenant y una transición condicional, para que ningún efecto se repita.
- _Acciones por enlace de la cita ([ADR-032](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-032-acciones-sobre-una-cita-por-enlace-firmado-sin-sesión), funcionalidad 004, implementado):_ llegan sin token. Se verifica la firma HMAC del enlace **antes de leer nada**; con el tenant y la cita del dato firmado, la acción corre con `barberias_app`, el tenant fijado y RLS, usando los mismos casos de uso que la vía con sesión. El uso se registra por el SHA-256 del enlace con `UNIQUE` en la misma transacción. No se usan `barberias_auth` ni `barberias_plataforma`.
- _Tablas técnicas de intentos (constitución 1.4.1):_ `login_attempt` (001) y `action_link_attempt` (004) no tienen `tenant_id` ni RLS, ni correos en claro ni datos de negocio. `login_attempt` guarda el SHA-256 del correo, el origen **solo como hash con sal** (`ip_hash` = SHA-256(`INTENTOS_SAL_IP` ‖ IP), distinta de la sal de los enlaces; implementado en 007, migración `0035_intentos_con_hash`, que borró las filas con la IP en claro) y la fecha; sus filas de más de 24 h se borran de forma oportunista al registrar un fallo nuevo, y un ingreso correcto borra los fallos de ese par cuenta y origen. El origen lo deriva el adaptador (`identidad/infrastructure/kysely-intentos-repository.ts`): la sal no está en la base, así que lo guardado no permite recuperar la IP. `action_link_attempt` guarda el origen solo como hash con sal (`ENLACES_SAL_IP`), y la tarea `purgar-intentos-enlaces` borra cada hora las filas de más de 24 h.
- _Listado de pendientes por los trabajos en segundo plano (constitución 1.4.1):_ las tareas pueden listar los pendientes de sus tablas con `barberias_plataforma`, leyendo solo columnas técnicas (identificador, `tenant_id`, estado y fechas), y procesar cada uno con su tenant y RLS. Lo hacen `vencer-suscripciones` y `conciliar-pagos` (003), desde 004 `despachar-eventos`, `enviar-avisos` y `avisar-fin-de-prueba`, y desde 008 `vencer-adelantos` (§3.3).
- _Conexiones agrupadas (pool):_ usar `set_config(..., true)` dentro de la transacción para que el contexto no se filtre entre solicitudes.
- _Inicio de sesión, renovación y activación de cuenta ([ADR-015](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-015-autenticación-antes-de-conocer-el-tenant-y-rls-en-user_account)):_ ocurren sin token, cuando el sistema todavía no conoce la barbería del usuario, y las tablas que consultan (`user_account`, `membership`, `auth_session`, `account_activation`) están bajo RLS. Para esos tres casos hay tres funciones `SECURITY DEFINER` (`auth_resolver_cuenta`, `auth_buscar_sesion`, `auth_buscar_activacion`) cuyo dueño es el rol `barberias_auth` (`NOLOGIN BYPASSRLS`, sin propiedad de tablas), con `search_path` fijo y `EXECUTE` solo para el rol de la aplicación. Cada una busca por una clave exacta, devuelve como máximo una fila y **no recibe `tenant_id`**. Con el `tenant_id` obtenido, el resto del flujo corre en una transacción con RLS normal. Con `FORCE ROW LEVEL SECURITY` ni el dueño de las tablas omite RLS; por eso el dueño de las funciones debe ser un rol con `BYPASSRLS`. La prueba de aislamiento PR09 (unciones-definer.spec.ts) lo cubre. **Por validar:** que Amazon RDS for PostgreSQL permita crear ese rol.

```sql
-- Resumen. RLS en user_account: solo se ven cuentas con membresía en el tenant actual
ALTER TABLE user_account ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_account FORCE ROW LEVEL SECURITY;
CREATE POLICY cuentas_del_tenant ON user_account FOR SELECT
  USING (EXISTS (SELECT 1 FROM membership m WHERE m.user_id = user_account.id)); -- membership ya filtra por RLS
CREATE POLICY cuentas_del_tenant_upd ON user_account FOR UPDATE
  USING (EXISTS (SELECT 1 FROM membership m WHERE m.user_id = user_account.id));
CREATE POLICY alta_de_cuenta ON user_account FOR INSERT WITH CHECK (true); -- la cuenta nace antes que su membresía
```

### 2.1 Roles de base de datos

| Rol                    | Atributos                       | Uso                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `barberias_owner`      | dueño de las tablas             | Solo las migraciones                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `barberias_app`        | `LOGIN NOBYPASSRLS`             | La aplicación con sesión: privilegios mínimos por tabla y columna (sin borrar citas, historial, auditoría ni consentimientos)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `barberias_auth`       | `NOLOGIN BYPASSRLS`             | Dueño de las 3 funciones de ADR-015; sin propiedad de tablas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `barberias_publico`    | `LOGIN NOBYPASSRLS`             | Vía pública por enlace (ADR-021, funcionalidad 002): `SELECT` solo sobre una lista cerrada de columnas públicas de `business_hours`, `service`, `barber`, `barber_service`, `working_hours`, `time_off` (sin motivo) y `appointment` (sin cliente), con pool propio (`DATABASE_URL_PUBLICO`) y transacción `READ ONLY` con el tenant del enlace; sin acceso a `tenant` (el enlace lo resuelve M01)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `barberias_plataforma` | `LOGIN NOBYPASSRLS NOINHERIT`   | Operaciones de la plataforma (ADR-031, funcionalidad 003). `SELECT` por columna sobre `tenant(id, name, slug, status)`, `plan`, `subscription`, `subscription_period`, `payment` (del número de operación, solo sus últimos 4 caracteres y su hash), `provider_event` y las tablas de la plataforma, con políticas `FOR SELECT ... USING (true)` y transacciones `READ ONLY`. **No escribe en ninguna tabla.** Las tablas de la plataforma (`provider_event`, `scheduled_job_run`, `platform_session`, `platform_challenge`, `platform_admin`, `platform_audit_log`) no tienen `tenant_id` ni datos de negocio (constitución 1.3.1). El rol de la aplicación escribe las sesiones y desafíos del administrador, `platform_audit_log` y `scheduled_job_run`, solo inserta en `provider_event` (sin leerlo) y no tiene permiso sobre `platform_admin`. **Ningún** permiso sobre el contenido de los comprobantes, citas, clientes, catálogo, usuarios ni sesiones de barbería. Pool propio, confinado por PR14 (`lectura-plataforma-confinada`). **Implementado (004, ADR-025; migraciones 0021 y 0024):** `SELECT` de cinco columnas técnicas de `outbox_event` (`id`, `tenant_id`, `status`, `available_at`, `next_attempt_at`) y de `notification` (`id`, `tenant_id`, `status`, `next_attempt_at`, `claimed_until`), para que el despacho y el envío encuentren los pendientes; sin el contenido de los eventos ni de los avisos. **Implementado (007, fase 2c; enmienda 1.7.0; migración 0034):** `SELECT` sobre las dos vistas de solo conteo, y nada más de citas ni de membresías |
| `barberias_conteos`    | `NOLOGIN NOBYPASSRLS NOINHERIT` | **Implementado (007, fase 2c; enmienda 1.7.0, revisión de ADR-031; lo crea `db/init/01-roles.sql`, con paso manual para un volumen anterior en el README):** dueño de las vistas `platform_appointment_counts` y `platform_membership_counts`, con `SELECT (created_at, status)` sobre `appointment`, `SELECT (role_code, status)` sobre `membership` y una política `FOR SELECT` propia. Nadie se conecta con él; se concede a `barberias_owner` con `WITH INHERIT FALSE, SET TRUE`, así que ningún rol con inicio de sesión hereda sus políticas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

**RLS de `tenant` (funcionalidad 002):** `tenant` sigue siendo global, pero desde que la aplicación edita
datos comerciales tiene RLS con `FORCE` y tres políticas: lectura libre (la usan la autenticación y la vía
pública vía M01), alta libre (registro de 001) y `UPDATE` solo sobre el tenant de la transacción
(`tenant_edicion`). `barberias_app` solo puede actualizar las columnas editables (nombre, enlace,
dirección, teléfono, descripción y antelación de cancelación).

## 3. Modelo de datos (actual: 001 a 011)

Hoy la base tiene **49 tablas y 2 vistas** (migraciones `0001` a `0038`; la `0038` solo sube el tope del QR del adelanto a 5 MB; la lista completa, con todas sus columnas, está en `Database` de `backend/src/shared/persistence/db-types.ts`). Por funcionalidad: 32 tablas de 001, 002 y 003 (migraciones `0001` a `0020`), 7 de 004 (§3.8), 4 de 008 (§3.3), 2 de 005 (§3.4), 1 de 007 (§3.5) y sus 2 vistas de solo conteo, 2 de 010 (§3.6) y 1 de 011 (§3.7).

Las 32 tablas de `0001` a `0020` están divididas en cuatro diagramas para que se lean de un vistazo. Cada diagrama muestra solo las columnas clave; la lista completa está en `backend/src/shared/persistence/db-types.ts`. `tenant` aparece en varios diagramas porque casi todo cuelga de él. Todas las tablas están implementadas. Las **siete tablas de 004** (migraciones `0021` a `0027`: `outbox_event`, `customer_notification_preference`, `whatsapp_consent`, `appointment_reschedule`, `appointment_link_use`, `notification` y `action_link_attempt`) también están implementadas, pero todavía no tienen diagrama: sus columnas principales están en §3.8 y el detalle en `specs/004-notificaciones-reprogramacion/data-model.md`. Las tablas de 008, del asistente de IA (005) y de las solicitudes sobre datos personales (007) también están implementadas y no tienen diagrama: están en las tablas de §3.3, §3.4 y §3.5. `account_link` (010, migración `0036`) y `catalog_batch` (011, migración `0037`) sí están en los diagramas: la primera en la figura 4 y la segunda en la figura 5. Las dos vistas de solo conteo de 007 (migración `0034`) están en §1.3 y §2.1.

### 3.0.1 Identidad y acceso (funcionalidad 001)

![Modelo de datos: identidad y acceso](../../img/modelo-datos-identidad.png)

_Figura 4. Identidad y acceso._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
erDiagram
    TENANT ||--o{ MEMBERSHIP : "tiene"
    USER_ACCOUNT ||--o{ MEMBERSHIP : "pertenece"
    ROLE ||--o{ MEMBERSHIP : "asigna"
    MEMBERSHIP ||--o{ AUTH_SESSION : "abre"
    MEMBERSHIP ||--o{ ACCOUNT_ACTIVATION : "activa"
    MEMBERSHIP ||--o{ TERMS_ACCEPTANCE : "acepta"
    MEMBERSHIP ||--o{ ACCOUNT_LINK : "pide"
    TENANT ||--o{ AUDIT_LOG : "registra"

    TENANT {
        uuid id PK
        text name
        text slug UK
        text status "ACTIVA o SUSPENDIDA"
        text timezone
    }
    USER_ACCOUNT {
        uuid id PK
        text email UK
        text password_hash "no la lee barberias_app"
    }
    ROLE {
        text code PK
    }
    MEMBERSHIP {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK
        text role_code FK
        text status
    }
    AUTH_SESSION {
        uuid id PK
        uuid tenant_id FK
        text refresh_token_hash
        text status
        timestamptz absolute_expires_at
    }
    ACCOUNT_ACTIVATION {
        uuid id PK
        uuid tenant_id FK
        text token_hash
        timestamptz expires_at
    }
    TERMS_ACCEPTANCE {
        uuid id PK
        uuid tenant_id FK
        text document
        text text_version
    }
    ACCOUNT_LINK {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK
        text purpose
        char token_hash
    }
    AUDIT_LOG {
        uuid id PK
        uuid tenant_id FK
        text action
        text result
        text reason "0020"
    }
    LOGIN_ATTEMPT {
        uuid id PK
        text email_hash
        timestamptz attempted_at
        char ip_hash "0035"
    }
```

</details>

`account_link` se añadió a la figura con 010; su detalle está en §3.6. `login_attempt` no tiene relaciones: cuenta intentos por correo y por origen, los dos solo en hash (desde 007, el origen es SHA-256 de `INTENTOS_SAL_IP` y la IP, migración 0035; ninguna IP legible). `auth_session`, `account_activation`, `terms_acceptance` y `account_link` (010, migración 0036: enlaces de un solo uso para verificar el correo o recuperar la contraseña; `purpose` es `VERIFICAR_CORREO` o `RECUPERAR_CONTRASENA` y solo se guarda el hash del token) apuntan a la membresía con la clave compuesta `(tenant_id, user_id)`.

Evidencia: `backend/migrations/0001_nucleo_identidad.ts`, `0002_sesiones_y_activacion.ts`, `0003_autenticacion_sin_tenant.ts`, `0005_aceptacion_terminos.ts`, `0006_intentos_login.ts`, `0020_motivo_en_auditoria.ts`; pruebas `backend/test/integration/aislamiento/rls.spec.ts` y `identidad/limite-intentos.spec.ts`.

### 3.0.2 Clientes, catálogo y citas (funcionalidad 002)

![Modelo de datos: clientes, catálogo y citas](../../img/modelo-datos-catalogo-citas.png)

_Figura 5. Clientes, catálogo y citas._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
erDiagram
    TENANT ||--o{ CUSTOMER_PROFILE : "registra"
    CUSTOMER_PROFILE ||--o{ CONSENT_RECORD : "otorga"
    TENANT ||--o{ BUSINESS_HOURS : "abre"
    TENANT ||--o{ SERVICE : "ofrece"
    TENANT ||--o{ BARBER : "emplea"
    BARBER ||--o{ BARBER_SERVICE : "realiza"
    SERVICE ||--o{ BARBER_SERVICE : "es realizado"
    BARBER ||--o{ WORKING_HOURS : "atiende"
    BARBER ||--o{ TIME_OFF : "bloquea"
    BARBER ||--o{ APPOINTMENT : "atiende"
    SERVICE ||--o{ APPOINTMENT : "incluye"
    CUSTOMER_PROFILE ||--o{ APPOINTMENT : "reserva"
    APPOINTMENT ||--o{ APPOINTMENT_STATUS_HISTORY : "deja historial"
    TENANT ||--o{ CATALOG_BATCH : "carga en lote"

    CUSTOMER_PROFILE {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK "nulo si es presencial"
        text full_name
        text phone
        text origin "EN_LINEA o PRESENCIAL"
    }
    CONSENT_RECORD {
        uuid id PK
        uuid tenant_id FK
        text text_version
        text method
        timestamptz accepted_at
    }
    BUSINESS_HOURS {
        uuid id PK
        uuid tenant_id FK
        int weekday
        time start_time
        time end_time
    }
    SERVICE {
        uuid id PK
        uuid tenant_id FK
        text name
        numeric price
        int duration_min
        boolean active
    }
    BARBER {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK "opcional"
        text display_name
        boolean active
    }
    BARBER_SERVICE {
        uuid tenant_id FK
        uuid barber_id FK
        uuid service_id FK
    }
    WORKING_HOURS {
        uuid id PK
        uuid tenant_id FK
        int weekday
        time start_time
        time end_time
    }
    TIME_OFF {
        uuid id PK
        uuid tenant_id FK
        timestamptz starts_at
        timestamptz ends_at
        text reason "nunca público"
    }
    APPOINTMENT {
        uuid id PK
        uuid tenant_id FK
        tstzrange period "sin solapes: EXCLUDE"
        text status
        boolean late_cancellation
        text idempotency_key
    }
    APPOINTMENT_STATUS_HISTORY {
        uuid id PK
        uuid tenant_id FK
        text from_status
        text to_status
        timestamptz changed_at
    }
    CATALOG_BATCH {
        uuid id PK
        uuid tenant_id FK
        uuid author_user_id FK
        uuid idempotency_key
        text kind
        int created_count
    }
```

</details>

`catalog_batch` (011, migración 0037) guarda una fila por carga masiva guardada de servicios o barberos (`kind` es `SERVICIOS` o `BARBEROS`), solo para que un reintento con la misma `idempotency_key` devuelva el mismo resumen; `author_user_id` apunta a la membresía con `(tenant_id, author_user_id)`. Detalle en §3.7.

Evidencia: `backend/migrations/0009_cuenta_cliente.ts`, `0010_catalogo.ts`, `0011_citas.ts` (`appointment_no_overlap_barber` y `appointment_no_overlap_customer`); pruebas `backend/test/integration/citas/concurrencia-reservas.spec.ts` (PR16) y `clientes/cuenta-cliente.spec.ts`.

### 3.0.3 Suscripciones y pagos (funcionalidades 001 y 003)

![Modelo de datos: suscripciones y pagos](../../img/modelo-datos-suscripciones-pagos.png)

_Figura 6. Suscripciones y pagos._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
erDiagram
    PLAN ||--o{ SUBSCRIPTION : "define"
    TENANT ||--|| SUBSCRIPTION : "contrata"
    SUBSCRIPTION ||--o{ PAYMENT : "genera"
    SUBSCRIPTION ||--o{ SUBSCRIPTION_PERIOD : "cubre"
    PAYMENT ||--o| SUBSCRIPTION_PERIOD : "paga"
    PAYMENT ||--o{ PAYMENT_RECEIPT : "comprobante"
    PAYMENT_RECEIPT ||--|| PAYMENT_RECEIPT_FILE : "contenido"
    TENANT ||--o{ RECEIPT_UPLOAD_COUNTER : "cuenta"
    PAYMENT ||--o{ PROVIDER_EVENT : "notificado por"

    PLAN {
        uuid id PK
        text code UK "BASICO, PRO…"
        int price_cents
        int max_barbers
        int max_users
    }
    SUBSCRIPTION {
        uuid id PK
        uuid tenant_id FK "UNIQUE"
        text status "TRIAL, ACTIVE, PAST_DUE…"
        timestamptz trial_ends_at
        timestamptz grace_ends_at
        timestamptz current_period_end "derivada"
    }
    SUBSCRIPTION_PERIOD {
        uuid id PK
        uuid tenant_id FK
        uuid payment_id FK "UNIQUE"
        timestamptz starts_at "sin solapes: EXCLUDE"
        timestamptz ends_at
    }
    PAYMENT {
        uuid id PK
        uuid tenant_id FK
        int amount_cents
        text method "YAPE, TRANSFERENCIA, MANUAL"
        text status
        text review "marca de revisión"
        text provider_reference UK
    }
    PAYMENT_RECEIPT {
        uuid id PK
        uuid tenant_id FK
        text content_type
        text sha256
        text review_result
    }
    PAYMENT_RECEIPT_FILE {
        uuid tenant_id PK
        uuid receipt_id PK
        bytea content
    }
    RECEIPT_UPLOAD_COUNTER {
        uuid tenant_id PK
        date day PK
        int count
    }
    PROVIDER_EVENT {
        text event_id PK "idempotencia"
        text provider_reference
        uuid payment_id "puede ser nulo"
        text effect
    }
```

</details>

`provider_event` es una tabla de la plataforma (sin RLS por barbería). Apunta al pago con la clave compuesta `(tenant_id, payment_id)`, que puede quedar vacía si la notificación no corresponde a ningún pago (`effect = SIN_PAGO`).

Evidencia: `backend/migrations/0004_suscripciones.ts`, `0007_bloqueo_suscripcion.ts`, `0014_planes_y_suscripcion.ts`, `0015_pagos.ts`, `0018_url_de_pago.ts`, `0019_marca_fecha_anterior.ts`; pruebas `backend/test/integration/suscripciones/garantias-pagos.spec.ts`, `pagos/notificaciones.spec.ts` y `aislamiento/aislamiento-pagos.spec.ts`.

### 3.0.4 Tablas de la plataforma (funcionalidad 003)

![Modelo de datos: plataforma](../../img/modelo-datos-plataforma.png)

_Figura 7. Tablas de la plataforma (sin barbería)._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
erDiagram
    PLATFORM_ADMIN ||--o{ PLATFORM_CHALLENGE : "segundo factor"
    PLATFORM_ADMIN ||--o{ PLATFORM_SESSION : "abre"
    PLATFORM_ADMIN ||--o{ PLATFORM_AUDIT_LOG : "deja rastro"

    PLATFORM_ADMIN {
        uuid id PK
        text email UK
        bytea totp_secret_enc "AES-256-GCM"
        text_array recovery_codes_hash "Argon2id"
    }
    PLATFORM_CHALLENGE {
        uuid id PK
        uuid admin_id FK
        timestamptz expires_at "5 min"
        int used_recovery_index
    }
    PLATFORM_SESSION {
        uuid id PK
        uuid admin_id FK
        bigint totp_step "UNIQUE con admin_id"
        timestamptz expires_at "8 h como máximo"
    }
    PLATFORM_AUDIT_LOG {
        uuid id PK
        uuid admin_id FK
        text action
        text result
    }
    SCHEDULED_JOB_RUN {
        uuid id PK
        text job
        text replica
        int processed
        int failed
    }
```

</details>

Estas tablas no tienen `tenant_id` ni datos de negocio (constitución 1.3.1). `scheduled_job_run` registra cada corrida de las tareas programadas (ADR-024).

Evidencia: `backend/migrations/0016_plataforma.ts`, `0017_tareas.ts`; pruebas `backend/test/integration/identidad/segundo-factor.spec.ts`, `tareas/vencimiento-dos-replicas.spec.ts` y `aislamiento/lectura-plataforma.spec.ts`.

_Notas._ `tenant`, `plan` y `role` son tablas globales. `tenant` tiene RLS con `FORCE` para las escrituras (ver §2.1). `user_account` no lleva `tenant_id` (una cuenta, un correo), pero tiene RLS: el rol de la aplicación solo ve las cuentas con membresía en el tenant actual y no puede leer `password_hash` (ADR-015). Las demás tablas de barbería llevan `tenant_id` con RLS. Un mismo cliente puede estar en varias barberías: tiene un `customer_profile` en cada una. La columna `user_account.is_platform_admin` (migración 0001) sigue en la base, pero **no se usa**: el administrador de la plataforma vive en `platform_admin` desde la 003.

### 3.1 Correspondencia con las entidades del enunciado

| Entidad del enunciado      | Tabla o elemento del modelo           | Observación                                                                                                                                                                                                           |
| -------------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant / Barbería          | `tenant`                              | Tabla global; estado del tenant                                                                                                                                                                                       |
| Usuario                    | `user_account` + `membership`         | La cuenta es global; la pertenencia a una barbería lleva el rol                                                                                                                                                       |
| Rol                        | `role`                                | Catálogo global con ADMIN_PLATAFORMA, PROPIETARIO, BARBERO y CLIENTE. Una membresía puede ser PROPIETARIO, BARBERO o CLIENTE (`CHECK`, migración 0009); el administrador no tiene membresía: vive en `platform_admin` |
| Cliente                    | `customer_profile` + `consent_record` | Perfil por barbería (con cuenta o presencial); cada perfil tiene su consentimiento (en línea con IP, o presencial anotado por el propietario)                                                                         |
| Horario de atención        | `business_hours` (M02)                | Tramos semanales de la barbería; vive en M02 para detectar citas en conflicto al reducirlo                                                                                                                            |
| Barbero                    | `barber` + `barber_service`           | Asignación de servicios por barbero                                                                                                                                                                                   |
| Servicio                   | `service`                             | Precio y duración                                                                                                                                                                                                     |
| Horario / Disponibilidad   | `working_hours` + `time_off`          | La disponibilidad se **calcula** a partir de horarios, bloqueos y citas activas; no se guarda                                                                                                                         |
| Cita                       | `appointment`                         | `period tstzrange [)` generado y dos restricciones de exclusión: barbero y cliente                                                                                                                                    |
| EstadoCita                 | `appointment.status`                  | Lista controlada: PENDIENTE, CONFIRMADA, COMPLETADA, NO_ASISTIO, CANCELADA (restricción `CHECK`)                                                                                                                      |
| HistorialCita              | `appointment_status_history`          | Una fila por cambio de estado (incluida la creación), con quién y cuándo; inmutable                                                                                                                                   |
| Suscripción                | `plan` + `subscription`               | Estados TRIAL, ACTIVE, PAST_DUE, EXPIRED, CANCELLED, SUSPENDED; planes TRIAL (14 días, 0004), BASICO (S/ 49) y PRO (S/ 89) (0014)                                                                                     |
| ConversaciónIA / MensajeIA | `assistant_question` (005)            | **No se guarda la conversación** (la interfaz la tiene solo en memoria): cada pregunta deja una fila de metadatos sin el texto; las cuotas van en `assistant_quota` (§3.4)                                            |
| Auditoría                  | `audit_log`                           | Acciones sensibles                                                                                                                                                                                                    |
| Pago de la suscripción     | `payment` + `subscription_period`     | Cada intento de pago y cada período pagado (003); el comprobante en `payment_receipt` y `payment_receipt_file`                                                                                                        |

### 3.2 Tablas de la funcionalidad 003 (M03 y la plataforma)

Detalle completo en el [modelo de datos de 003](../../specs/003-suscripciones-pagos/data-model.md)
(migraciones `0014` a `0020`). Lo esencial para el aislamiento y la integridad:

| Tabla                                     | Tenant y RLS                                      | Restricciones clave                                                                                                                                                                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `subscription` (cambios)                  | Sí                                                | `grace_ends_at` obligatoria en `PAST_DUE`; `SUSPENDED` ⇔ `suspended_at` y `suspension_reason` (5–300). `current_period_end` es una **copia derivada** de los períodos, actualizada en la misma transacción                                                                               |
| `subscription_period`                     | Sí; FK compuestas `(tenant_id, …)`                | **`EXCLUDE USING gist`**: los períodos de una suscripción no se solapan; `UNIQUE (payment_id)`: un pago paga a lo sumo un período                                                                                                                                                        |
| `payment`                                 | Sí; FK compuestas                                 | Importe en céntimos enteros (`> 0`); cada medio solo con sus datos y sus estados posibles (`CHECK`); **un pago abierto por suscripción** (índice único parcial); `provider_reference` y `transfer_reference` únicos; **número de operación aprobado una sola vez** en toda la plataforma |
| `payment_receipt`                         | Sí                                                | Tipo `image/jpeg`, `image/png` o `application/pdf` (verificado por bytes); hasta 5 MB; uno en revisión por pago; revisión única; sin el nombre original del archivo                                                                                                                      |
| `payment_receipt_file`                    | Sí                                                | El contenido (`bytea`). El rol de solo lectura de la plataforma **no** tiene ningún permiso sobre esta tabla                                                                                                                                                                             |
| `receipt_upload_counter`                  | Sí                                                | Límite diario de comprobantes por barbería                                                                                                                                                                                                                                               |
| `audit_log` (cambio)                      | Sí                                                | `reason` (0020): el motivo del administrador, **solo** en `BARBERIA_SUSPENDIDA`, `SUSCRIPCION_SUSPENDIDA` y `ACTIVACION_MANUAL` (`CHECK`)                                                                                                                                                |
| `provider_event`                          | No (de la plataforma; `tenant_id` puede ser nulo) | `event_id` clave primaria (idempotencia). La aplicación solo inserta (`ON CONFLICT DO NOTHING`); sin datos del pagador                                                                                                                                                                   |
| `platform_admin`                          | No (sin barbería)                                 | Correo único; secreto TOTP cifrado con AES-256-GCM; 10 hashes Argon2id de recuperación. La aplicación **no** tiene ningún permiso: solo la lee `barberias_plataforma`                                                                                                                    |
| `platform_session`, `platform_challenge`  | No                                                | Vida máxima de 8 h y de 5 min; `UNIQUE (admin_id, totp_step)` (un código TOTP abre una sola sesión) y `UNIQUE (admin_id, used_recovery_index)` (cada código de recuperación, una vez)                                                                                                    |
| `platform_audit_log`, `scheduled_job_run` | No                                                | Auditoría del acceso del administrador y corridas de las tareas programadas (solo conteos)                                                                                                                                                                                               |

El rol `barberias_plataforma` lee entre barberías solo por políticas `FOR SELECT … USING (true)` propias,
por columna y sobre una lista cerrada (nunca el número de operación completo ni el contenido de los
comprobantes); una prueba compara sus permisos con esa lista exacta (PR09). Las escrituras del
administrador sobre una barbería corren con el rol de la aplicación y el tenant de la ruta.

### 3.3 Tablas de la funcionalidad 008 (M03, submódulo `adelantos`)

Detalle completo en el [modelo de datos de 008](../../specs/008-adelanto-reserva-qr/data-model.md) (migraciones
`0028` a `0030`). Las cuatro son de barbería, con `rlsPorTenant()` y claves foráneas compuestas con `tenant_id`.
**Ninguna guarda datos de tarjeta, cuentas bancarias ni movimientos de dinero**: el adelanto lo recibe la barbería
por su QR, y la plataforma solo registra el comprobante y el estado.

| Tabla                      | Tenant y RLS                     | Restricciones clave                                                                                                                                                                                                                                                |
| -------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `booking_deposit_settings` | Sí (una fila por barbería)       | Monto fijo o porcentaje, con su valor; plazo para pagar; con el adelanto activo, el QR es obligatorio (`CHECK`)                                                                                                                                                    |
| `booking_deposit_file`     | Sí                               | QR y capturas (≤ 5 MB cada uno; el QR, desde la migración 0038, antes ≤ 1 MB) privados, con tipo verificado por bytes y SHA-256; sin URL pública ni nombre original, como `payment_receipt_file` (ADR-023). La plataforma no tiene ningún permiso sobre esta tabla |
| `booking_deposit`          | Sí; FK compuesta a `appointment` | Uno por cita (`UNIQUE (tenant_id, appointment_id)`); código de reserva único en la barbería; adelanto ≤ precio; `review_limit_at >= due_at`; resuelto ⇔ fecha de resolución; devuelto ⇔ fecha y quién (`CHECK`)                                                    |
| `booking_deposit_payment`  | Sí; FK compuesta al adelanto     | Número de operación **único en la barbería**, también si se rechazó; un solo registro vigente por adelanto (índice único parcial); motivo obligatorio si y solo si se rechazó                                                                                      |
| `notification` (cambio)    | Sí                               | Migración 0030: el `CHECK` de `kind` suma los cinco tipos de aviso del adelanto                                                                                                                                                                                    |

**Columnas de la plataforma.** El rol `barberias_plataforma` lee de `booking_deposit` **solo cinco columnas
técnicas** (`id`, `tenant_id`, `status`, `due_at`, `review_limit_at`), para que la tarea `vencer-adelantos`
encuentre los candidatos de todas las barberías; nada de las otras tres tablas ni el número de operación. Cada
candidato se procesa después con su tenant y RLS (`lectura-plataforma` compara los permisos con esa lista exacta).

### 3.4 Tablas de la funcionalidad 005 (M04, asistente)

Detalle completo en el [modelo de datos de 005](../../specs/005-asistente-ia-reportes/data-model.md) (migración
`0031`). Las dos son de barbería, con `rlsPorTenant()`. Los reportes no tienen tablas: se calculan sobre
`appointment` por `CatalogoCitasApi` de M02.

| Tabla                | Tenant y RLS | Restricciones clave                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assistant_quota`    | Sí           | Clave `(tenant_id, scope, subject_id, day)`, con `scope` USUARIO o BARBERIA y `day` en la fecha local de la barbería; la de la barbería tiene como sujeto a la propia barbería (`CHECK`); `used >= 0`. La suma es atómica (`INSERT … ON CONFLICT DO UPDATE … WHERE used < límite`), compartida entre réplicas; los límites no se guardan, salen de la configuración. La aplicación puede `SELECT`, `INSERT` y `UPDATE (used, updated_at)`, sin `DELETE` |
| `assistant_question` | Sí           | Quién, el rol (CLIENTE o PROPIETARIO), cuándo, la intención y el resultado (listas cerradas con `CHECK`), la duración y los tokens. **No tiene columnas para el texto** de la pregunta, de la respuesta ni para los argumentos. La aplicación solo `SELECT` e `INSERT`                                                                                                                                                                                  |

Ningún otro rol de base (`barberias_auth`, `barberias_publico`, `barberias_plataforma`) tiene permisos sobre ellas.
PR09: `aislamiento-005` y `rls` (en verde).

### 3.5 Tablas de la funcionalidad 007 (M01, submódulo `solicitudes-datos`)

Detalle completo en el [modelo de datos de 007](../../specs/007-indicadores-datos-personales/data-model.md) (migración
`0032`). Es un dato de la barbería, con `rlsPorTenant()`.

| Tabla                  | Tenant y RLS | Restricciones clave                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data_subject_request` | Sí           | Solicitud de acceso, rectificación o eliminación de un titular (cliente o barbero) sobre sus datos en **una** barbería. El titular va con claves foráneas compuestas `(tenant_id, customer_id)` o `(tenant_id, staff_membership_id)`, uno y solo uno (`CHECK`). Estados `RECIBIDA`, `EN_ATENCION`, `ATENDIDA` y `RECHAZADA`; la rectificación exige detalle, `ATENDIDA` exige respuesta y `RECHAZADA`, motivo de 5 a 300 (`CHECK`). **Una abierta por titular y tipo** (índice único parcial). Plazo interno `due_on` de 10 días hábiles. El texto (detalle, respuesta, motivo) solo vive aquí: la auditoría no lo copia. La aplicación puede `SELECT`, `INSERT` y `UPDATE` solo de las columnas de la transición, **sin `DELETE`** |

Ningún otro rol de base (`barberias_auth`, `barberias_publico`, `barberias_plataforma`) tiene permisos sobre ella: el
administrador de la plataforma nunca llega a las solicitudes (FR-006 de 007, regla de PR14
`solicitudes-datos-sin-plataforma`). PR09: `aislamiento-007`, `rls` y `lectura-plataforma` (en verde).

### 3.6 Tablas de la funcionalidad 010 (M01, enlaces de la cuenta por correo)

Detalle completo en el [modelo de datos de 010](../../specs/010-acceso-verificado/data-model.md) (migración `0036`).

| Tabla o columna                                         | Tenant y RLS                                 | Restricciones clave                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user_account.email_verified_at` y `email_verified_via` | Global (`user_account`, ADR-015)             | La fecha y la vía (`ENLACE`, `ACTIVACION` o `MIGRACION`) van juntas (`CHECK`). Las cuentas anteriores quedaron con `MIGRACION`. La aplicación solo las lee: el `INSERT` de la aplicación en `user_account` pasó a ser **por columna** (las 6 de antes), así que no puede crear una cuenta ya verificada, y solo las funciones de sistema las escriben                                                                                                                                                            |
| `account_link`                                          | Sí, `rlsPorTenant()`                         | Un enlace de verificación (24 h) o de recuperación (1 h) de una cuenta con membresía en la barbería (clave foránea a `membership (tenant_id, user_id)`). Guarda solo el **SHA-256** del token, que se emite al enviar el correo. **Uno vigente** por barbería, cuenta y propósito (índice único parcial); al usar uno, la función anula los demás del mismo propósito en todas las barberías. La aplicación: `SELECT`, `DELETE` (retención de 30 días), `INSERT` por columna y `UPDATE (token_hash, revoked_at)` |
| `account_link_attempt`                                  | **No** (tabla técnica, como `login_attempt`) | Intentos de reenvío, de recuperación y usos fallidos para los límites (R08): el SHA-256 del correo o de la cuenta (nulo en un uso fallido) y el origen solo como HMAC con `INTENTOS_SAL_IP`; nunca la IP ni el correo en claro. Purga de lo que tenga más de 24 h                                                                                                                                                                                                                                                |

PR09: `rls` (`account_link` sin filas de otra barbería), `permisos-010`, `funciones-definer` y `recuperacion-limites` (un enlace emitido en A no toca datos de B), en verde.

### 3.7 Tabla de la funcionalidad 011 (M02, carga en lote del catálogo)

Detalle en el [modelo de datos de 011](../../specs/011-carga-masiva-catalogo/data-model.md) (migración `0037`).

| Tabla           | Tenant y RLS         | Restricciones clave                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog_batch` | Sí, `rlsPorTenant()` | Una fila por carga **guardada** de servicios o barberos, solo para que un reintento con la misma `Idempotency-Key` devuelva el mismo resumen. Índice único `(tenant_id, author_user_id, idempotency_key)`; clave foránea a `membership (tenant_id, user_id)`. Guarda la huella SHA-256 de las filas y los ids creados, **nunca los nombres**. La aplicación solo `SELECT` e `INSERT`; ningún otro rol tiene permisos |

El cupo de barberos de una carga usa el mismo bloqueo de la fila de la suscripción que la creación individual (R13 de 002). PR09: `rls`, `carga-lote-tabla` (permisos exactos) y `aislamiento-011`; concurrencia: `carga-lote-concurrencia` (en verde).

### 3.8 Tablas de la funcionalidad 004 (M01, M02, M05 y M06: avisos y reprogramación)

Detalle completo, con tipos y permisos, en el [modelo de datos de 004](../../specs/004-notificaciones-reprogramacion/data-model.md) (migraciones `0021` a `0027`). Las seis primeras son de barbería, con `rlsPorTenant()` y claves foráneas compuestas con `tenant_id`.

| Tabla                              | Módulo | Columnas principales                                                                                                                                                                                                | Restricciones clave                                                                                                                                                                            |
| ---------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `outbox_event`                     | M06    | `type`, `payload` (jsonb, sin correo, teléfono ni número de WhatsApp), `replace_key`, `available_at`, `status`, `attempts`, `next_attempt_at`, `processed_at`                                                       | `status` en `PENDIENTE`, `PROCESADO`, `ANULADO` o `SIN_MANEJADOR`; un solo pendiente por `replace_key` (índice único parcial). Purga a los 30 días. La plataforma lee solo 5 columnas técnicas |
| `customer_notification_preference` | M01    | `customer_id` (clave junto con `tenant_id`), `channel`, `whatsapp_number`, `updated_at`                                                                                                                             | `channel` es `CORREO` o `WHATSAPP`; con WhatsApp, el número es obligatorio (`CHECK`). Sin fila, el canal es correo                                                                             |
| `whatsapp_consent`                 | M01    | `customer_id`, `number`, `text_version`, `accepted_at`, `withdrawn_at`                                                                                                                                              | Un consentimiento vigente por cliente y barbería (índice único parcial); sin `DELETE`: la evidencia se conserva                                                                                |
| `appointment_reschedule`           | M02    | `appointment_id`, `from_barber_id`, `from_starts_at`, `to_barber_id`, `to_starts_at`, `changed_by` (nulo = por enlace), `via` (`SESION` o `ENLACE`)                                                                 | Algo cambia de verdad (`CHECK`); historial inmutable para la aplicación                                                                                                                        |
| `appointment_link_use`             | M02    | `appointment_id`, `link_hash` (SHA-256 del token), `action` (`CONFIRMAR`, `REPROGRAMAR` o `CANCELAR`), `used_at`                                                                                                    | `UNIQUE (link_hash)` **global**: un enlace se usa una sola vez, en una sola barbería                                                                                                           |
| `notification`                     | M05    | `event_id`, `kind`, `recipient_kind`, `recipient_ref` (sin datos de contacto), `appointment_id`, `channel_planned`, `channel_used`, `status`, `attempts`, `discard_after`, `sent_at`, `last_error` (solo un código) | `UNIQUE (tenant_id, event_id, recipient_kind, recipient_ref)`: un aviso por destinatario y evento; no guarda el texto del mensaje. Purga a los 90 días                                         |
| `action_link_attempt`              | M02    | `ip_hash` (SHA-256 de la IP con `ENLACES_SAL_IP`), `attempted_at`                                                                                                                                                   | Tabla técnica, sin barbería ni datos personales; nunca la IP en claro. Purga a las 24 h                                                                                                        |

`appointment` sumó en `0023` las columnas `version` (sube con cada cambio y la firman los enlaces) y `client_confirmed_at` (asistencia confirmada por enlace), y `appointment_status_history.changed_by` admite nulo desde `0027` (cambio hecho por un enlace).

## 4. Claves, restricciones e índices

| Tabla                        | Clave primaria            | Claves foráneas                                                      | Restricciones                                                                                                                                                                                                                                                                 | Índices (propuestos)                                                  |
| ---------------------------- | ------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `membership`                 | `id`                      | `tenant_id`, `user_id`                                               | `UNIQUE (tenant_id, user_id)`; `role_code` en lista permitida (`PROPIETARIO`, `BARBERO`, `CLIENTE`); un propietario por barbería                                                                                                                                              | `(user_id)`                                                           |
| `service`                    | `id`                      | `tenant_id`                                                          | `price` de 0 a menos de 100 000; `duration_min` de 5 a 480 y múltiplo de 5                                                                                                                                                                                                    | `(tenant_id, active)`                                                 |
| `barber_service`             | `(barber_id, service_id)` | `tenant_id`, `barber_id`, `service_id`                               | FK compuestas que garantizan el mismo tenant                                                                                                                                                                                                                                  | `(tenant_id, service_id)`                                             |
| `working_hours`              | `id`                      | `tenant_id`, `barber_id`                                             | `start_time < end_time`; `weekday` entre 0 y 6                                                                                                                                                                                                                                | `(tenant_id, barber_id, weekday)`                                     |
| `business_hours`             | `id`                      | `tenant_id`                                                          | `start_time < end_time`; `weekday` entre 0 y 6                                                                                                                                                                                                                                | `(tenant_id, weekday)`                                                |
| `time_off`                   | `id`                      | `tenant_id`, `barber_id`                                             | `starts_at < ends_at`; motivo opcional (nunca público)                                                                                                                                                                                                                        | GiST `(tenant_id, barber_id, tstzrange(starts_at, ends_at))`          |
| `appointment`                | `id`                      | `tenant_id`, `barber_id`, `service_id`, `customer_id`                | `period tstzrange(starts_at, ends_at, '[)')` generado; **`appointment_no_overlap_barber`** y **`appointment_no_overlap_customer`** (`EXCLUDE USING gist`, solo `PENDIENTE` y `CONFIRMADA`); idempotencia `UNIQUE (tenant_id, created_by, idempotency_key)`; `status` en lista | `(tenant_id, starts_at)`, `(tenant_id, customer_id, starts_at DESC)`  |
| `customer_profile`           | `id`                      | `tenant_id`, `user_id` (opcional)                                    | Un perfil por cuenta y barbería (`UNIQUE` parcial); con cuenta, correo obligatorio                                                                                                                                                                                            | `(tenant_id, lower(full_name))`, `(tenant_id, phone)`                 |
| `consent_record`             | `id`                      | `tenant_id`, `customer_id`                                           | Inmutable; `PRESENCIAL` exige `recorded_by`                                                                                                                                                                                                                                   | `(tenant_id, customer_id)`                                            |
| `subscription`               | `id`                      | `tenant_id`, `plan_id`                                               | `UNIQUE (tenant_id)`; `status` en lista                                                                                                                                                                                                                                       | `(status, current_period_end)`                                        |
| `subscription_period`        | `id`                      | `(tenant_id, subscription_id)`, `(tenant_id, payment_id)`, `plan_id` | `EXCLUDE USING gist` sin solapes; `UNIQUE (payment_id)`                                                                                                                                                                                                                       | GiST de la exclusión                                                  |
| `payment`                    | `id`                      | `(tenant_id, subscription_id)`, `plan_id`                            | `UNIQUE (provider_reference)`, `UNIQUE (transfer_reference)`; un pago abierto por suscripción; número de operación aprobado una vez; datos y estados por medio (`CHECK`)                                                                                                      | `(tenant_id, created_at DESC)`; parciales de pendientes y por revisar |
| `provider_event`             | `event_id`                | —                                                                    | Clave primaria **(idempotencia)**; solo `INSERT … ON CONFLICT DO NOTHING`                                                                                                                                                                                                     | —                                                                     |
| `appointment_status_history` | `id`                      | `tenant_id`, `appointment_id`                                        | Solo inserciones (sin actualizar ni borrar)                                                                                                                                                                                                                                   | `(tenant_id, appointment_id, changed_at)`                             |
| `role`                       | `code`                    | —                                                                    | Catálogo global de solo lectura                                                                                                                                                                                                                                               | —                                                                     |
| `data_subject_request` (007) | `id`                      | `(tenant_id, customer_id)`, `(tenant_id, staff_membership_id)`       | Un titular y solo uno; detalle, respuesta y motivo según el tipo y el estado (`CHECK`); **una abierta por titular y tipo** (`UNIQUE` parcial sobre los estados abiertos)                                                                                                      | `(tenant_id, status, due_on)` (bandeja)                               |

**Integridad entre tenants.** Para que una cita no mezcle entidades de tenants distintos, las claves foráneas incluyen `tenant_id` (por ejemplo, `FOREIGN KEY (tenant_id, barber_id) REFERENCES barber (tenant_id, id)`), lo que requiere `UNIQUE (tenant_id, id)` en las tablas referenciadas.

## 5. Transacciones y concurrencia

- Toda operación que cambia estado (reservar, cancelar, confirmar pago) se ejecuta en **una transacción** dentro de un caso de uso.
- Nivel de aislamiento por defecto (`READ COMMITTED`) más restricciones de exclusión: la garantía la da la restricción, no el orden de ejecución.
- Operaciones sobre la suscripción tras un pago: actualización condicionada por estado, la exclusión de períodos y `UNIQUE (payment_id)` en `subscription_period`, más la clave primaria `event_id` de `provider_event` (una notificación repetida no tiene efecto).
- Pool de conexiones dimensionado para `instancias × tamaño del pool` menor que el máximo de conexiones de PostgreSQL. Cálculo y medición en la [§9.1](#91-pool-de-conexiones-fr-025): 24 conexiones por instancia, caben hasta 4 instancias con `max_connections=100`.

## 6. Prevención de reservas duplicadas

Se evita en la **base de datos**, no en la pantalla ni en Redis:

```sql
-- Resumen de backend/migrations/0011_citas.ts (requiere btree_gist)
period tstzrange GENERATED ALWAYS AS (tstzrange(starts_at, ends_at, '[)')) STORED,
CONSTRAINT appointment_no_overlap_barber
  EXCLUDE USING gist (tenant_id WITH =, barber_id WITH =, period WITH &&)
  WHERE (status IN ('PENDIENTE', 'CONFIRMADA')),
CONSTRAINT appointment_no_overlap_customer
  EXCLUDE USING gist (tenant_id WITH =, customer_id WITH =, period WITH &&)
  WHERE (status IN ('PENDIENTE', 'CONFIRMADA'))
```

Flujo del caso de uso `ReservarCita`:

1. Validar permisos, estado de la suscripción y datos de entrada.
2. Comprobar que el rango cabe en la disponibilidad configurada (horario del barbero, sin bloqueos).
3. Iniciar transacción, fijar el tenant, insertar la cita.
4. Si PostgreSQL reporta violación de la restricción de exclusión, el repositorio lo traduce a un error de dominio "horario no disponible" (nunca un error 500).
5. Confirmar la transacción. Desde 004, `CitaCreada` (y el `RecordatorioDeCita`, si faltan 2 h o más) se publica en `outbox_event` en esta misma transacción, para avisar al cliente.

Con 200 solicitudes simultáneas por el mismo horario, **exactamente una** inserción tiene éxito (EQ-16, PR16). Esto se cumple aunque haya varias instancias y aunque Redis esté caído, porque la disponibilidad mostrada en pantalla es solo informativa.

## 7. Migraciones, respaldo, recuperación y datos personales

| Tema                         | Decisión                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migraciones                  | Versionadas en `backend/migrations/` (0001 a 0035; la última es `0035_intentos_con_hash`, de 007); se aplican una sola vez antes de arrancar las réplicas (`preparar-backend` en local; tarea previa en la nube), con el rol `barberias_owner`                                                                                                                                                                                                          |
| Respaldo                     | Completo diario (propuesta); la normativa menciona respaldos al menos semanales según fuente secundaria (L-02). **No hay respaldos programados** (ni en local ni en la EC2 de producción); el procedimiento probado es `pg_dump -Fc` con el superusuario dentro del contenedor `db` (excepción acotada, [§9.4](#94-simulacro-de-respaldo-y-restauración-pr22-fr-027))                                                                                     |
| Recuperación                 | RPO ≤ 24 h, RTO ≤ 4 h (propuesta por validar, EQ-22); simulacro mensual. **Simulacro hecho en local (009, fase 6, 2026-12-10): cumple**, respaldo en 10,5 s y restauración en 77,4 s con 261 797 citas ([§9.4](#94-simulacro-de-respaldo-y-restauración-pr22-fr-027))                                                                                                                                                                                     |
| Respaldos y datos personales | Cifrados y con acceso restringido; retención definida                                                                                                                                                                                                                                                                                                                                                                                                   |
| Datos mínimos                | Solo nombre, correo, número de WhatsApp (si el cliente lo da y acepta) y datos de la cita                                                                                                                                                                                                                                                                                                                                                               |
| Eliminación                  | **A mano** (007, US1): el cliente o el barbero registra una solicitud de eliminación (`data_subject_request`) y el propietario la atiende con las pantallas que ya existen; el sistema solo registra su respuesta (qué se borró y qué se conserva por obligación, como el consentimiento o la auditoría) y **no borra ni anonimiza nada por su cuenta** (FR-008 de 007). La **anonimización del perfil** queda como evolución futura, **no construida** |
| Crecimiento                  | Índices por `(tenant_id, ...)`; particionar `appointment` por fecha cuando supere un volumen a definir con pruebas. Medido hasta 260 000 citas y extrapolado a 1 000 000 en la [§9.2](#92-volumen-y-planes-de-ejecución-fr-024-y-fr-026); la condición para particionar, en la [§9.5](#95-lo-no-construido-fr-028)                                                                                                                                       |

## 8. Ruta de evolución para tenants grandes

1. Optimizar índices y consultas.
2. Particionar tablas grandes (`appointment`, `audit_log`) por tiempo.
3. Mover un tenant grande a un **esquema** o a una **base dedicada** (hoy fuera del alcance); los repositorios ya filtran por tenant, por lo que los casos de uso no cambian.
4. Réplica de lectura para los reportes de M04 (los reportes están implementados en 005; la réplica, planificada).

Los pasos 2 y 4 y el agrupador de conexiones **no están construidos**; su motivo y la condición medida para
construirlos están en la [§9.5](#95-lo-no-construido-fr-028).

## 9. Evidencia de la base de datos (009, fase 6, US5)

Medido el 2026-12-10 en la copia aislada `barberias-verificacion` (Docker local, un solo equipo de 8 GB con 8 CPU
para Docker, proveedor de IA falso, sin ninguna suite en marcha). Las cifras son **de un equipo local**, no de la
nube. Carpetas en `tecnologia/plataforma-barberias/evidencia/` (base `../../tecnologia/plataforma-barberias/evidencia/`).

### 9.1 Pool de conexiones (FR-025)

| Pool por instancia                         | Rol                    | Tamaño | Origen                                 |
| ------------------------------------------ | ---------------------- | ------ | -------------------------------------- |
| Aplicación                                 | `barberias_app`        | 10     | `DB_POOL_APP_MAX`                      |
| Lecturas públicas                          | `barberias_publico`    | 10     | `DB_POOL_PUBLICO_MAX`                  |
| Plataforma (solo lectura)                  | `barberias_plataforma` | 4      | valor por defecto de `configuracion.ts` |
| Migraciones (una vez, `preparar-backend`)  | `barberias_owner`      | 1      | `migrate.ts`                           |

Fórmula: N × 24 + 1 (migraciones) + 3 (`superuser_reserved_connections`) ≤ `max_connections` (100). Con 2 instancias,
52; con 3, 76 (holgura 24); **caben hasta 4**. Durante una medición de k6 sobre la base de 260 000 citas,
`pg_stat_activity` mostró como mucho **11 conexiones** de 100 (41 muestras, una cada 2,7 s)
([resumen](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2226-pool/resumen.md)). El rol de la
aplicación no ve el estado de las conexiones de otros roles; se anota así en el resumen.

### 9.2 Volumen y planes de ejecución (FR-024 y FR-026)

`semilla/volumen.mjs` crea 50 barberías `volumen-*` por la API y llena `appointment` con `semilla/volumen.sql` (rol
`barberias_app`, con el tenant de cada barbería, nunca el superusuario). k6 (`carga/escenarios/volumen.js`, 4 llegadas
por segundo durante 2 min) consulta una de esas barberías. Los planes salen de `auto_explain` con
`docker-compose.medicion.yml`, sin valores de parámetros.

| Citas   | Horarios libres p95 (meta < 800 ms) | Reportes de 30 días p95 (meta < 2 000 ms) | Agenda p95 (sin meta) | Evidencia                                                                                                                                                                                                 |
| ------- | ----------------------------------- | ----------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 52 000  | 408,5 ms, cumple                    | 456,9 ms, cumple                          | 608,7 ms              | [k6](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-10-2136-volumen-52k/resumen.md), [planes](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2141-planes-52k/resumen.md)   |
| 130 000 | 431,7 ms, cumple                    | 467,9 ms, cumple                          | 573,5 ms              | [k6](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-10-2155-volumen-130k/resumen.md), [planes](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2159-planes-130k/resumen.md) |
| 260 000 | 714,4 ms, cumple                    | 883,6 ms, cumple                          | 1 015 ms              | [k6](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-10-2216-volumen-260k/resumen.md), [planes](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2220-planes-260k/resumen.md) |

**Corridas que no cumplieron (registradas tal como salieron).** La tabla usa la **segunda** corrida de cada volumen,
todas con el servidor de Vite de la copia detenido. Las primeras, también guardadas, dieron horarios p95 1 027,7 ms
(52 000, con Vite encendido, ≈60 % de CPU, y 1,7 GB libres en el equipo), **1 347,8 ms** (130 000) y **841,7 ms**
(260 000): **no cumplen**. La causa en las dos últimas es la caché fría tras reiniciar la base o tras la carga masiva
(las estadísticas ya estaban al día: `autoanalyze` corrió antes); la segunda corrida, con los mismos datos, cumple. En
un equipo compartido la variación entre corridas es del mismo orden que el efecto del volumen.

**Planes.** Agenda, horarios y reportes usan índice en los tres volúmenes (`appointment_agenda` y
`appointment_no_overlap_barber`); la reserva es un `INSERT` (las restricciones de exclusión se comprueban fuera del
plan). Ninguna recorre `appointment` entero, **salvo los indicadores de la plataforma**: la vista
`platform_appointment_counts` hace un `Seq Scan` de `appointment` (costo estimado 13 801,8 y mediana de 808,7 ms con
`log_analyze` a 260 000 citas). Es la única consulta crítica cuyo costo crece con el volumen **total** y no con el de
una barbería. Su plan se capturó con un administrador de la plataforma creado para la corrida
(`plataforma:crear-admin`; sus credenciales no se guardan).

**Extrapolación a 1 000 000 (estimación, no medición)**
([resumen](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2223-volumen-extrapolacion/resumen.md)):
la recta por mínimos cuadrados de los tres puntos da horarios p95 ≈ 1 833 ms (R² 0,91) y reportes p95 ≈ 2 452 ms
(R² 0,88): **con esta recta no se cumplirían las metas**. La recta de horarios cruza 800 ms cerca de 330 000 citas y la
de reportes cruza 2 000 ms cerca de 790 000. El costo del plan crece casi en línea recta (R² 0,99 a 1). Dos
advertencias: con tres puntos y la variación de arriba la recta es poco firme, y un cambio de plan del optimizador
la invalidaría. Además, el volumen se reparte entre 50 barberías: a 1 000 000 cada una tendría 20 000 citas, más de
lo que una barbería de cinco barberos acumula en varios años.

### 9.3 Superusuario solo donde se permite (FR-027)

`evidencia/scripts/revisar-superusuario.mjs` (en la CI) busca `-U postgres`, `--username`, `postgres://postgres:` y
`PGUSER=` en los archivos versionados. Solo se permiten en `simulacro-respaldo.(sh|ps1)`, `docker-compose.yml` y
`db/init/`. Hay **cinco archivos anteriores a 009** que ya lo usaban, en una lista cerrada con su motivo: `README.md`
(instrucciones manuales para crear roles en un volumen existente) y cuatro scripts de demostración y medición contra
la base de desarrollo, en `backend/scripts/` (`demo-avisos.ts`, `demo-caida.ts`, `demo-vencimiento.ts` y
`medir-horarios.ts`); ninguno es de la aplicación. Cualquier uso nuevo fuera de esas listas hace fallar la CI.

### 9.4 Simulacro de respaldo y restauración (PR22, FR-027)

`evidencia/scripts/simulacro-respaldo.(sh|ps1)`: detiene las dos réplicas, hace `pg_dump -Fc` de `barberias` y
cuenta sus tablas, las vuelve a iniciar, restaura en `barberias_restaurada` (mismo servidor), cuenta y comprueba RLS
y una consulta como `barberias_app` sin tenant, y **siempre** borra `barberias_restaurada` y el archivo del respaldo.

| Comprobación                                                  | Resultado                                                 | Meta                            |
| ------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------- |
| Conteos por tabla                                             | 51 tablas, 0 diferencias (261 797 citas)                  | 0 diferencias                   |
| RLS activa y forzada                                          | 36 de 36 tablas con `tenant_id`, más `provider_event` sin RLS por diseño | todas, salvo la lista cerrada |
| Filas visibles para `barberias_app` sin tenant                | 0                                                         | 0                               |
| Respaldo (`pg_dump`)                                          | 10,5 s, 26,6 MB                                           | cabe en el RPO ≤ 24 h           |
| Restauración (`createdb` + `pg_restore`)                      | 77,4 s                                                    | RTO ≤ 4 h                       |

**Cumple** ([acta](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2235-simulacro-pr22/acta.md)).
Un primer simulacro, también guardado
([acta](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2228-simulacro-pr22/acta.md)), dijo
"no cumple" por un error de la comprobación: contaba `provider_event` como tabla de negocio, aunque es de la
plataforma y no lleva RLS por diseño (migración `0015_pagos`, [§3.2](#32-tablas-de-la-funcionalidad-003-m03-y-la-plataforma)).
Se corrigió con una lista cerrada de una tabla y su motivo, y se repitió el simulacro completo. La variante de bash
también cumple (restauración en 78,7 s;
[acta](../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2254-simulacro-pr22/acta.md)).

**Excepción acotada (aprobada por el responsable el 2026-11-19, FR-027).** El respaldo y la restauración usan el
superusuario `postgres`, **solo dentro del contenedor `db` y solo en este simulacro**: con FORCE ROW LEVEL SECURITY,
un rol sin `BYPASSRLS` (incluido `barberias_owner`) solo ve las filas del tenant de su sesión, y su `pg_dump` saldría
vacío o parcial. No se crean roles ni se da `BYPASSRLS` a nadie.

**Lo que no mide:** el RTO es el de restaurar esta base en el mismo servidor; no incluye crear el servidor, la red ni
los roles (en un servidor nuevo, `db/init/01-roles.sql` va antes del `pg_restore`). Tampoco hay respaldos
programados: el RPO de 24 h supone un respaldo diario que hoy nadie ejecuta.

### 9.5 Lo no construido (FR-028)

| Qué                                        | Por qué no se construyó                                                                                                                               | Condición para construirlo                                                                                                                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Réplica de lectura (reportes de M04)       | A 260 000 citas, reportes p95 = 883,6 ms (meta 2 000 ms) y su plan usa `appointment_agenda`. Una réplica es otro servidor que hoy no tenemos           | Reportes p95 > 2 000 ms medido con datos reales, o CPU de la base sostenida por lecturas de reportes. Por la recta (estimación), no antes de ≈ 790 000 citas                                                          |
| Particionado de `appointment` por fecha    | Todas las consultas de una barbería usan índice hasta 260 000 citas; particionar cambia claves y restricciones de exclusión (deben incluir la fecha)   | Horarios p95 > 800 ms medido con datos reales, o un plan de horarios, agenda o reportes que deje el índice por un `Seq Scan`. Por la recta (estimación), cerca de 330 000 citas; se vuelve a medir antes de decidir |
| Agrupador de conexiones externo (PgBouncer) | Con 24 conexiones por instancia caben 4 instancias en `max_connections=100`; se vieron como mucho 11 conexiones                                      | Una quinta instancia (5 × 24 + 4 = 124 > 100), o subir los pools; antes, se puede subir `max_connections`                                                                                                         |
| Índice o vista materializada para indicadores | Es una página del administrador de la plataforma, con poco uso; no tiene meta propia                                                                | Que la página de indicadores supere 2 s en producción; el `Seq Scan` de `platform_appointment_counts` crece con el volumen total                                                                                     |
