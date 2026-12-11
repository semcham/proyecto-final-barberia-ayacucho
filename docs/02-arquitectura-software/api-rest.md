# Diseño de la API REST

Contrato entre la aplicación web y el backend (cuarto punto del enfoque SDD). Esta página resume **todas las rutas implementadas**: 103 operaciones (método y ruta), verificadas una por una contra los controladores del backend (`backend/src/modules/*/*/presentation/*.controller.ts` y `backend/src/host/salud.controller.ts`) y contra los contratos `specs/<funcionalidad>/contracts/openapi.yaml` de 001 a 011. Las 103 rutas de los controladores y las 103 de los contratos coinciden una a una; ninguna ruta de esta página está planificada. M05 (notificaciones) no expone rutas propias (ver §2.7). Lo que la especificación de 007 deja como no construido (las solicitudes del propietario sobre su propia cuenta, la oposición, los avisos y la vista de la auditoría) no tiene ruta. Complemento de la documentación núcleo; para empezar a usar la API, ver la [guía de la API](guia-de-la-api.md).

## 1. Convenciones

| Tema                                   | Convención                                                                                                                                                                                                                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transporte                             | HTTPS obligatorio fuera del equipo local; cuerpos en JSON (UTF-8), hasta 16 KB. Las subidas de archivos van en `multipart/form-data`                                                                                                                                               |
| Versión                                | Prefijo `/api/v1` (en local, `http://localhost:3000/api/v1`, a través de Nginx)                                                                                                                                                                                                    |
| Autenticación                          | `Authorization: Bearer <token firmado>` (JWT ES256, 15 min); el token lleva `sub`, `tid`, `rol` y `sid`. La renovación usa la cookie `rt` (HttpOnly; Secure; SameSite=Strict; `Path=/api/v1/auth`; 7 días)                                                                         |
| Tenant                                 | **Siempre** se toma del token; nunca de un parámetro del cliente (un `tenantId` o `barberiaId` en el cuerpo responde `400`, igual que el encabezado `X-Tenant-Id`). La ruta pública del catálogo usa el identificador público de la barbería (`slug`) y se resuelve en el servidor |
| Autorización                           | Se valida el rol por endpoint (RBAC, decorador `@Operacion`) y la pertenencia al tenant (RLS en la base de datos)                                                                                                                                                                  |
| Errores                                | Formato único: `{ "codigo": "HORARIO_NO_DISPONIBLE", "mensaje": "…", "detalles": [] }` con códigos HTTP 400, 401, 403, 404, 409, 410, 413, 422, 429, 500 y 503. Catálogo completo en §5                                                                                            |
| Paginación                             | `?pagina=1&tamano=20`; respuesta con `total`                                                                                                                                                                                                                                       |
| Fechas                                 | ISO 8601 con el desplazamiento de la barbería (por ejemplo `2026-12-01T09:00:00-05:00`); almacenamiento en UTC, presentación en America/Lima. Las fechas de consulta (`fecha`, `desde`, `hasta`) son fechas locales `YYYY-MM-DD`                                                   |
| Importes                               | Precios del catálogo en soles como texto decimal (`"25.00"`); suscripciones y adelantos en céntimos enteros (`montoCentimos`)                                                                                                                                                      |
| Idempotencia                           | `Idempotency-Key` (UUID) obligatoria en `POST /citas`, `POST /servicios/lote` y `POST /barberos/lote`; la notificación del proveedor usa `evento_id` único (`provider_event`); un pago abierto se reutiliza en vez de duplicarse                                                   |
| Límites                                | 300 solicitudes por minuto por IP (HTTP 429), compartido entre réplicas; más estricto en el inicio de sesión, el registro, la activación, la vía pública, los enlaces y las notificaciones del proveedor                                                                           |
| CORS                                   | Solo el origen de la aplicación web (`CORS_ORIGIN`)                                                                                                                                                                                                                                |
| Notificación del proveedor             | Sin token de usuario; se valida la **firma** HMAC del proveedor y se rechaza lo no firmado (`POST /pagos/notificaciones`)                                                                                                                                                          |
| Enlaces de recordatorio (004, ADR-032) | Sin sesión: el **token firmado de un solo uso** viaja en el encabezado `X-Enlace-Accion` (nunca en la URL ni en el registro); vence a la hora de inicio de la cita; inválido, vencido o usado → `410` `ENLACE_NO_VALIDO`; con demasiados rechazos por IP → `429`                   |
| Enlaces de la cuenta (010, ADR-036)    | Sin sesión: el token del correo de verificación o de recuperación viaja **solo en el cuerpo** (`token`); la interfaz lo lee del fragmento (`/verificar#…`, `/restablecer#…`)                                                                                                       |

**Subdominio por barbería (009, fase 8, US8): sin rutas nuevas.** `<slug>.ayacuchobarber.shop` no agrega ninguna
ruta a la API ni cambia ninguna: Nginx solo redirige `GET /` de ese nombre a la ruta pública `/b/<slug>` de la
interfaz, y en ese subdominio `/api/v1/*` responde exactamente igual que en la raíz. La API **no lee** el `Host` ni
`X-Forwarded-Host`: el tenant sigue saliendo del token (fila "Tenant" de §1). **Estado:** preparado y probado en
local, **no publicado** en `ayacuchobarber.shop` (falta el DNS comodín y el certificado DNS-01); en producción,
`/b/slug` sigue siendo la única dirección de una barbería. Ver
[despliegue §2.3.1](despliegue-y-escalabilidad.md) y [seguridad §4.7](seguridad-y-privacidad.md).

## 2. Endpoints por módulo

Roles: **ADM** administrador de la plataforma · **PRO** propietario · **BAR** barbero · **CLI** cliente · **PUB** sin sesión. "(la suya)" o "(las suyas)" indica que el caso de uso limita el alcance a sus propios recursos; un recurso ajeno responde `404` (o `403` en la disponibilidad y los bloqueos de otro barbero).

**Errores comunes a todas las rutas** (no se repiten en la columna _Errores_): toda ruta con sesión responde `401 NO_AUTENTICADO` sin token, con un token vencido o de una sesión cerrada, y `403 ACCESO_DENEGADO` (auditado) si el rol no tiene la operación; las rutas de barbería responden `401` al token de la plataforma y las de `/plataforma/*` al token de barbería. Cualquier ruta puede responder `400 VALIDACION` (cuerpo mal formado, campo no declarado o identificador de barbería en el cuerpo), `413` con `VALIDACION` si el cuerpo pasa de 16 KB, `429 DEMASIADOS_INTENTOS` por el límite general y `500 ERROR_INTERNO`. Las escrituras bloqueadas por el estado de la suscripción responden `403 SUSCRIPCION_NO_PERMITE` (marcado _SNP_ en la tabla; reglas en `specs/003-suscripciones-pagos/contracts/restricciones-estado.md`).

### 2.1 M01 Acceso y barberías (30 rutas)

| Método y ruta                                       | Propósito                                                                                                                                                          | RF         | Roles         | Errores                                                                                                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`                                  | Iniciar sesión; con `barberia` (enlace) el cliente entra a esa barbería o se une con su aceptación. Devuelve el token y fija la cookie `rt`                        | RF04, RF05 | PUB           | 400 VALIDACION · 401 CREDENCIALES_INVALIDAS · 403 ACCESO_SUSPENDIDO · 404 BARBERIA_NO_DISPONIBLE · 409 INGRESA_DESDE_TU_BARBERIA, UNIRSE_REQUIERE_CONSENTIMIENTO, CUENTA_DE_PERSONAL · 429 DEMASIADOS_INTENTOS |
| `POST /auth/barberia`                               | Cambiar la sesión del cliente a otra barbería (ADR-020)                                                                                                            | RF05       | CLI           | 404 BARBERIA_NO_DISPONIBLE · 409 UNIRSE_REQUIERE_CONSENTIMIENTO                                                                                                                                                |
| `POST /auth/refresh`                                | Renovar el token de acceso con la cookie `rt` (y rotarla)                                                                                                          | RF04       | PUB (cookie)  | 401 NO_AUTENTICADO (y borra la cookie)                                                                                                                                                                         |
| `POST /auth/logout`                                 | Cerrar sesión: invalida el token de acceso y el de renovación; `204`                                                                                               | RF04       | PRO, BAR, CLI | —                                                                                                                                                                                                              |
| `GET /auth/yo`                                      | Usuario autenticado y su barbería; desde 010, con `correoVerificado` (también en todas las respuestas de sesión)                                                   | RF04, RF36 | PRO, BAR, CLI | —                                                                                                                                                                                                              |
| `POST /auth/activar`                                | Fijar la contraseña con el enlace de activación de un solo uso; `204`                                                                                              | RF06       | PUB (enlace)  | 400 VALIDACION, ENLACE_INVALIDO · 429 DEMASIADOS_INTENTOS                                                                                                                                                      |
| `POST /barberias`                                   | Registrar barbería y crear tenant (inicia la prueba gratuita); el propietario queda con sesión                                                                     | RF01, RF18 | PUB           | 400 VALIDACION (incluida una versión de los textos legales que no es la vigente) · 409 CORREO_NO_DISPONIBLE · 429 DEMASIADOS_INTENTOS                                                                          |
| `POST /clientes/registro`                           | Registrar cliente con consentimiento desde el enlace de la barbería; desde 010 la cuenta nace sin verificar y recibe el correo con el enlace                       | RF05, RF36 | PUB           | 400 VALIDACION · 404 BARBERIA_NO_DISPONIBLE · 409 CORREO_NO_DISPONIBLE · 429 DEMASIADOS_INTENTOS                                                                                                               |
| `GET /clientes?buscar=`                             | Buscar clientes de la barbería por nombre o teléfono                                                                                                               | RF05       | PRO           | —                                                                                                                                                                                                              |
| `POST /clientes`                                    | Registrar el cliente presencial (consentimiento verbal anotado)                                                                                                    | RF05       | PRO           | 400 VALIDACION                                                                                                                                                                                                 |
| `POST /cuenta/verificacion`                         | Verificar el correo con el token del enlace (010). `200 { barberia }` con el `slug` de origen                                                                      | RF36       | PUB (enlace)  | 400 VALIDACION (token fuera de 20 a 128 caracteres) · 410 ENLACE_NO_VALIDO · 429 DEMASIADOS_INTENTOS                                                                                                           |
| `POST /cuenta/verificacion/reenvio`                 | Reenviar el correo de verificación (010). Siempre `202` con el mismo cuerpo; solo envía al cliente sin verificar (sin operación de la matriz)                      | RF36       | PRO, BAR, CLI | 429 DEMASIADOS_INTENTOS (3 por hora por cuenta, 20 por origen)                                                                                                                                                 |
| `POST /cuenta/recuperacion`                         | Pedir el enlace de recuperación de la contraseña (010). Siempre `202` con el mismo cuerpo; `barberia` opcional (el `slug` del ingreso) elige la barbería del aviso | RF37       | PUB           | 400 VALIDACION · 429 DEMASIADOS_INTENTOS (3 por hora por cuenta, 10 por origen)                                                                                                                                |
| `POST /cuenta/recuperacion/contrasena`              | Elegir la contraseña nueva con el token (010). `204` y todas las sesiones cerradas                                                                                 | RF37       | PUB (enlace)  | 400 VALIDACION · 410 ENLACE_NO_VALIDO · 422 VALIDACION (la contraseña no cumple las reglas) · 429 DEMASIADOS_INTENTOS                                                                                          |
| `GET /usuarios?pagina=&tamano=&rol=&estado=`        | Listar usuarios de la barbería                                                                                                                                     | RF06       | PRO           | —                                                                                                                                                                                                              |
| `POST /usuarios`                                    | Crear un usuario BARBERO en estado PENDIENTE con su enlace de activación                                                                                           | RF06       | PRO           | 400 VALIDACION · 403 SNP (`LIMITE_USUARIOS` o estado) · 409 CORREO_NO_DISPONIBLE                                                                                                                               |
| `GET /usuarios/{id}`                                | Ver un usuario de la barbería                                                                                                                                      | RF06       | PRO           | 404 NO_ENCONTRADO                                                                                                                                                                                              |
| `PATCH /usuarios/{id}`                              | Desactivar o reactivar un usuario (al desactivarlo, sus sesiones se revocan)                                                                                       | RF06       | PRO           | 400 VALIDACION · 403 SNP · 404 NO_ENCONTRADO · 422 OPERACION_NO_PERMITIDA (desactivarse a sí mismo)                                                                                                            |
| `POST /usuarios/{id}/activacion`                    | Generar de nuevo el enlace de activación (invalida el anterior)                                                                                                    | RF06       | PRO           | 403 SNP · 404 NO_ENCONTRADO · 422 OPERACION_NO_PERMITIDA (ya activo)                                                                                                                                           |
| `GET /barberia`                                     | Ver datos comerciales, enlace y antelación de cancelación                                                                                                          | RF03       | PRO, BAR      | —                                                                                                                                                                                                              |
| `PATCH /barberia`                                   | Editar datos comerciales, enlace (`slug`) y antelación de cancelación                                                                                              | RF03       | PRO           | 400 VALIDACION · 409 ENLACE_NO_DISPONIBLE                                                                                                                                                                      |
| `GET /clientes/yo/aviso`                            | Ver el canal de aviso (correo o WhatsApp) y el texto de consentimiento vigente, en la barbería del token (004)                                                     | RF33       | CLI           | —                                                                                                                                                                                                              |
| `PUT /clientes/yo/aviso`                            | Elegir el canal de aviso; WhatsApp exige número y aceptar el texto vigente (004)                                                                                   | RF33       | CLI           | 400 VALIDACION (campo de barbería) · 422 VALIDACION (número inválido), CONSENTIMIENTO_REQUERIDO                                                                                                                |
| `DELETE /clientes/yo/aviso/consentimiento-whatsapp` | Retirar el consentimiento de WhatsApp; el canal vuelve a correo; `204` (004)                                                                                       | RF33       | CLI           | —                                                                                                                                                                                                              |
| `POST /datos-personales/solicitudes`                | Pedir acceso, rectificación (con el detalle) o eliminación de los propios datos en la barbería del token (007). Una abierta por tipo                               | RF32       | CLI, BAR      | 400 VALIDACION · 409 SOLICITUD_ABIERTA (con el id de la existente) · 422 VALIDACION                                                                                                                            |
| `GET /datos-personales/solicitudes/mias`            | Las solicitudes propias, con estado, plazo (10 días hábiles) y respuesta (007)                                                                                     | RF32       | CLI, BAR      | —                                                                                                                                                                                                              |
| `GET /datos-personales/solicitudes?estado=`         | Bandeja de la barbería con el titular, el plazo y si está vencida; por defecto, las abiertas (007)                                                                 | RF32       | PRO           | —                                                                                                                                                                                                              |
| `POST /datos-personales/solicitudes/en-nombre`      | Registrar una solicitud por un cliente de la barbería que la pidió por otro medio (007)                                                                            | RF32       | PRO           | 400 VALIDACION · 404 CLIENTE_NO_ENCONTRADO · 409 SOLICITUD_ABIERTA · 422 VALIDACION                                                                                                                            |
| `POST /datos-personales/solicitudes/{id}/atencion`  | Pasarla a "en atención" (007)                                                                                                                                      | RF32       | PRO           | 404 SOLICITUD_NO_ENCONTRADA · 409 SOLICITUD_YA_EN_ATENCION, SOLICITUD_CERRADA                                                                                                                                  |
| `POST /datos-personales/solicitudes/{id}/cierre`    | Atenderla con la respuesta (qué se hizo a mano) o rechazarla con el motivo; el sistema no borra ni exporta nada (007)                                              | RF32       | PRO           | 400 VALIDACION · 404 SOLICITUD_NO_ENCONTRADA · 409 SOLICITUD_CERRADA · 422 VALIDACION                                                                                                                          |

### 2.2 M02 Catálogo y citas (30 rutas)

| Método y ruta                                            | Propósito                                                                                                                                                                                                                                                   | RF         | Roles                                            | Errores                                                                                                                                                                                                                                                             |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /publico/{slug}`                                    | Catálogo público: barbería, horario, servicios y barberos activos (ADR-021)                                                                                                                                                                                 | RF10       | PUB                                              | 404 BARBERIA_NO_DISPONIBLE · 429 DEMASIADOS_INTENTOS (120 por minuto por IP)                                                                                                                                                                                        |
| `GET /publico/{slug}/horarios?servicio=&fecha=&barbero=` | Horarios libres por el enlace, sin sesión (ADR-021). La interfaz la usa en la reserva guiada (con sesión de cliente) y en la reprogramación desde el enlace del recordatorio (`/e`, sin sesión); la página de la barbería sin sesión ya no muestra horarios | RF11       | PUB                                              | 400 VALIDACION · 404 BARBERIA_NO_DISPONIBLE · 429 DEMASIADOS_INTENTOS                                                                                                                                                                                               |
| `GET /barberia/horario`                                  | Horario de atención semanal (M02)                                                                                                                                                                                                                           | RF03       | PRO, BAR                                         | —                                                                                                                                                                                                                                                                   |
| `PUT /barberia/horario`                                  | Reemplazar el horario de atención; con citas en conflicto exige `confirmarConflictos: true`                                                                                                                                                                 | RF03       | PRO                                              | 400 VALIDACION · 403 SNP · 409 CONFLICTO_CON_CITAS                                                                                                                                                                                                                  |
| `GET /servicios`                                         | Servicios de la barbería, activos e inactivos                                                                                                                                                                                                               | RF07       | PRO, BAR                                         | —                                                                                                                                                                                                                                                                   |
| `POST /servicios`                                        | Crear un servicio                                                                                                                                                                                                                                           | RF07       | PRO                                              | 400 VALIDACION · 403 SNP · 409 NOMBRE_DUPLICADO                                                                                                                                                                                                                     |
| `PATCH /servicios/{id}`                                  | Editar, activar o desactivar un servicio (se desactivan, no se eliminan)                                                                                                                                                                                    | RF07       | PRO                                              | 400 VALIDACION · 403 SNP · 404 NO_ENCONTRADO · 409 CONFLICTO_CON_CITAS                                                                                                                                                                                              |
| `POST /servicios/lote/revision`                          | 011: revisar sin guardar una carga de hasta 50 servicios; devuelve los errores por fila                                                                                                                                                                     | RF07       | PRO                                              | 400 VALIDACION (0 o más de 50 filas) · 403 SNP                                                                                                                                                                                                                      |
| `POST /servicios/lote`                                   | 011: crear todos los servicios de la carga o ninguno (`Idempotency-Key` obligatoria). `201`; `200` en un reintento con la misma clave                                                                                                                       | RF07       | PRO                                              | 400 CARGA_INVALIDA (errores por fila), VALIDACION (sin `Idempotency-Key` o forma inválida) · 403 SNP · 409 NOMBRE_DUPLICADO · 422 IDEMPOTENCIA_CONFLICTO                                                                                                            |
| `GET /barberos`                                          | Barberos de la barbería con sus servicios                                                                                                                                                                                                                   | RF08       | PRO, BAR                                         | —                                                                                                                                                                                                                                                                   |
| `POST /barberos`                                         | Crear un barbero con servicios y vínculo opcional a un usuario                                                                                                                                                                                              | RF08       | PRO                                              | 400 VALIDACION · 403 SNP (`LIMITE_BARBEROS` o estado) · 409 USUARIO_YA_VINCULADO                                                                                                                                                                                    |
| `PATCH /barberos/{id}`                                   | Editar nombre, servicios, vínculo o estado                                                                                                                                                                                                                  | RF08       | PRO                                              | 400 VALIDACION · 403 SNP · 404 NO_ENCONTRADO · 409 CONFLICTO_CON_CITAS                                                                                                                                                                                              |
| `POST /barberos/lote/revision`                           | 011: revisar sin guardar una carga de hasta 50 barberos, con el cupo del plan y avisos de nombre repetido                                                                                                                                                   | RF08       | PRO                                              | 400 VALIDACION · 403 SNP                                                                                                                                                                                                                                            |
| `POST /barberos/lote`                                    | 011: crear todos los barberos (activos, sin usuario) o ninguno (`Idempotency-Key` obligatoria). `201`; `200` en un reintento                                                                                                                                | RF08       | PRO                                              | 400 CARGA_INVALIDA, VALIDACION · 403 SNP (con `LIMITE_BARBEROS`, `maximo`, `activos` y `solicitados` si el lote no cabe) · 422 IDEMPOTENCIA_CONFLICTO                                                                                                               |
| `GET /barberos/{id}/disponibilidad`                      | Disponibilidad semanal del barbero                                                                                                                                                                                                                          | RF09       | PRO, BAR (la suya)                               | 404 NO_ENCONTRADO                                                                                                                                                                                                                                                   |
| `PUT /barberos/{id}/disponibilidad`                      | Reemplazar la disponibilidad semanal                                                                                                                                                                                                                        | RF09       | PRO, BAR (la suya)                               | 400 VALIDACION · 403 SNP · 404 NO_ENCONTRADO · 409 CONFLICTO_CON_CITAS · 422 FUERA_DEL_HORARIO_DE_ATENCION                                                                                                                                                          |
| `GET /barberos/{id}/bloqueos`                            | Bloqueos futuros del barbero                                                                                                                                                                                                                                | RF09       | PRO, BAR (los suyos)                             | 404 NO_ENCONTRADO                                                                                                                                                                                                                                                   |
| `POST /barberos/{id}/bloqueos`                           | Crear un bloqueo; si choca con citas activas exige `confirmarConflictos: true`                                                                                                                                                                              | RF09       | PRO, BAR (los suyos)                             | 400 VALIDACION · 403 SNP · 404 NO_ENCONTRADO · 409 CONFLICTO_CON_CITAS                                                                                                                                                                                              |
| `DELETE /barberos/{id}/bloqueos/{bloqueoId}`             | Eliminar un bloqueo; `204`                                                                                                                                                                                                                                  | RF09       | PRO, BAR (los suyos)                             | 403 SNP · 404 NO_ENCONTRADO                                                                                                                                                                                                                                         |
| `GET /horarios?servicio=&fecha=&barbero=`                | Horarios libres con sesión (mismo cálculo que la vía pública)                                                                                                                                                                                               | RF11       | CLI, PRO                                         | 400 VALIDACION                                                                                                                                                                                                                                                      |
| `POST /citas`                                            | Reservar sin duplicados (`Idempotency-Key` obligatoria). `201`; `200` en un reintento con la misma clave y el mismo contenido. Con el adelanto activo (008), la cita del cliente nace `PENDIENTE` con su adelanto                                           | RF12, RF35 | CLI (para sí), PRO (presencial, con `clienteId`) | 400 VALIDACION (también sin `Idempotency-Key`) · 403 SNP ("no acepta reservas"), CORREO_NO_VERIFICADO (cliente) · 404 NO_ENCONTRADO · 409 HORARIO_NO_DISPONIBLE, CITA_SOLAPADA_DEL_CLIENTE · 422 RESERVA_INVALIDA, IDEMPOTENCIA_CONFLICTO, SIN_TIEMPO_PARA_ADELANTO |
| `POST /citas/{id}/cancelar`                              | Cancelar liberando el horario; tardía según la antelación                                                                                                                                                                                                   | RF14       | CLI (las suyas), PRO                             | 404 NO_ENCONTRADO · 422 TRANSICION_INVALIDA                                                                                                                                                                                                                         |
| `POST /citas/{id}/estado`                                | Transición válida: aprobar (`CONFIRMADA`), `COMPLETADA` o `NO_ASISTIO`                                                                                                                                                                                      | RF15       | BAR (las suyas), PRO                             | 400 VALIDACION · 404 NO_ENCONTRADO · 409 ADELANTO_PENDIENTE (008) · 422 TRANSICION_INVALIDA                                                                                                                                                                         |
| `POST /citas/{id}/reprogramar`                           | Reprogramar con las reglas de una reserva nueva; el cliente, con la antelación mínima (004)                                                                                                                                                                 | RF13       | CLI (las suyas), PRO                             | 403 SNP · 404 NO_ENCONTRADO · 409 HORARIO_NO_DISPONIBLE, CITA_SOLAPADA_DEL_CLIENTE, CITA_CAMBIO, ADELANTO_PENDIENTE (cliente, 008) · 422 RESERVA_INVALIDA, SIN_ANTELACION_PARA_REPROGRAMAR                                                                          |
| `GET /agenda?fecha=&barbero=`                            | Agenda del día con marcas de conflicto y cancelación tardía                                                                                                                                                                                                 | RF16       | BAR (la suya), PRO                               | 400 VALIDACION                                                                                                                                                                                                                                                      |
| `GET /clientes/yo/citas?pagina=&tamano=`                 | Historial del cliente en la barbería de su sesión                                                                                                                                                                                                           | RF17       | CLI                                              | —                                                                                                                                                                                                                                                                   |
| `GET /enlaces/accion`                                    | Datos mínimos de la cita del enlace, sin consumirlo (004, ADR-032)                                                                                                                                                                                          | RF34       | PUB (enlace)                                     | 410 ENLACE_NO_VALIDO · 429 DEMASIADOS_INTENTOS                                                                                                                                                                                                                      |
| `POST /enlaces/accion/confirmar`                         | Confirmar asistencia con el enlace del recordatorio (004)                                                                                                                                                                                                   | RF34       | PUB (enlace)                                     | 410 ENLACE_NO_VALIDO · 429 DEMASIADOS_INTENTOS                                                                                                                                                                                                                      |
| `POST /enlaces/accion/cancelar`                          | Cancelar con el enlace del recordatorio (004)                                                                                                                                                                                                               | RF34, RF14 | PUB (enlace)                                     | 410 ENLACE_NO_VALIDO · 429 DEMASIADOS_INTENTOS                                                                                                                                                                                                                      |
| `POST /enlaces/accion/reprogramar`                       | Reprogramar con el enlace del recordatorio (004); un intento fallido no consume el enlace                                                                                                                                                                   | RF34, RF13 | PUB (enlace)                                     | 403 SNP · 409 HORARIO_NO_DISPONIBLE, CITA_SOLAPADA_DEL_CLIENTE, CITA_CAMBIO · 410 ENLACE_NO_VALIDO · 422 RESERVA_INVALIDA, SIN_ANTELACION_PARA_REPROGRAMAR · 429 DEMASIADOS_INTENTOS                                                                                |

### 2.3 M03 Suscripciones y pagos (9 rutas de barbería)

Implementadas en la funcionalidad 003 ([contrato](../../specs/003-suscripciones-pagos/contracts/openapi.yaml),
[matriz de permisos](../../specs/003-suscripciones-pagos/contracts/rbac.md)). El cambio de plan se hace pagando
el período siguiente con otro plan: no hay una ruta aparte. Las rutas del administrador están en §2.6.

| Método y ruta                                  | Propósito                                                                                                                                       | RF         | Roles             | Errores                                                                                                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /planes`                                  | Planes contratables con su precio y los medios disponibles                                                                                      | RF19, RF20 | PRO               | —                                                                                                                                                          |
| `GET /suscripcion`                             | Estado, plan, fechas, días restantes, límites, avisos, motivo de suspensión y pago abierto                                                      | RF19       | PRO               | —                                                                                                                                                          |
| `GET /suscripcion/estado-operativo`            | Si la barbería acepta reservas (al barbero y al cliente, sin el estado)                                                                         | RF21       | PRO, BAR, CLI     | —                                                                                                                                                          |
| `POST /suscripcion/pagos`                      | Iniciar el pago de un período con Yape (URL del proveedor) o por transferencia (cuenta y referencia). `201`; `200` si reutiliza el pago abierto | RF20, RF23 | PRO               | 409 PAGO_ADELANTADO_NO_PERMITIDO, COMPROBANTE_YA_EN_REVISION · 422 MEDIO_NO_DISPONIBLE_PARA_EL_PLAN, PLAN_NO_CONTRATABLE · 503 PAGO_EN_LINEA_NO_DISPONIBLE |
| `GET /suscripcion/pagos?pagina=`               | Historial de pagos de la barbería, de a 20                                                                                                      | RF25       | PRO               | —                                                                                                                                                          |
| `GET /suscripcion/pagos/{pagoId}`              | Estado de un pago (al volver del proveedor)                                                                                                     | RF23       | PRO               | 404 NO_ENCONTRADO                                                                                                                                          |
| `POST /suscripcion/pagos/{pagoId}/comprobante` | Subir el comprobante de la transferencia (multipart, hasta 5 MB, JPG, PNG o PDF verificado por bytes)                                           | RF23       | PRO               | 400 VALIDACION · 409 COMPROBANTE_YA_EN_REVISION, PAGO_NO_ESPERA_COMPROBANTE · 429 DEMASIADOS_INTENTOS (límite diario de la barbería)                       |
| `GET /suscripcion/pagos/{pagoId}/comprobante`  | Ver el comprobante como adjunto (`no-store`, `nosniff`)                                                                                         | RF23       | PRO               | 404 NO_ENCONTRADO                                                                                                                                          |
| `POST /pagos/notificaciones`                   | Notificación del proveedor: firma HMAC con marca de tiempo e idempotencia por `evento_id`; `200 { recibido }`                                   | RF24       | Proveedor (firma) | 401 NO_AUTENTICADO (sin firma, firma inválida o fuera de tiempo) · 429 DEMASIADOS_INTENTOS (600 por minuto por IP)                                         |

### 2.4 Adelanto de reserva (008, M03 submódulo `adelantos` y M02) (12 rutas)

Implementadas en la funcionalidad 008 ([contrato](../../specs/008-adelanto-reserva-qr/contracts/openapi.yaml),
[matriz de permisos](../../specs/008-adelanto-reserva-qr/contracts/rbac.md)). Ninguna ruta mueve dinero: el
cliente paga con el QR de Yape o Plin de la barbería y el propietario verifica el pago en su aplicación (ADR-033).
La reserva con adelanto usa `POST /citas` (§2.2).

| Método y ruta                                  | Propósito                                                                                                  | RF   | Roles              | Errores                                                                                                                                                                    |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /barberia/adelanto`                       | Ver la configuración del adelanto                                                                          | RF35 | PRO                | —                                                                                                                                                                          |
| `PUT /barberia/adelanto`                       | Activar, cambiar o desactivar el adelanto (monto fijo o porcentaje y plazo); vale para las reservas nuevas | RF35 | PRO                | 400 VALIDACION · 403 SNP · 422 VALIDACION (rangos), QR_REQUERIDO                                                                                                           |
| `PUT /barberia/adelanto/qr`                    | Subir el QR de Yape o Plin (multipart, campo `archivo`, hasta 5 MB, JPEG o PNG por bytes), privado         | RF35 | PRO                | 403 SNP · 413 (más de 5 MB) · 422 VALIDACION                                                                                                                               |
| `GET /barberia/adelanto/qr`                    | Ver el QR vigente (`no-store`)                                                                             | RF35 | PRO                | 404 NO_ENCONTRADO                                                                                                                                                          |
| `GET /citas/{id}/adelanto`                     | El adelanto de la cita: estado, monto, saldo, código, plazos y el último registro de pago                  | RF35 | CLI (la suya), PRO | 404 NO_ENCONTRADO                                                                                                                                                          |
| `GET /citas/{id}/adelanto/qr`                  | El QR con el que se reservó la cita, mientras esté por pagar o por revisar                                 | RF35 | CLI (la suya), PRO | 404 NO_ENCONTRADO                                                                                                                                                          |
| `POST /citas/{id}/adelanto/pago`               | Registrar el número de operación y, si quiere, la captura (multipart, hasta 5 MB), antes de la hora límite | RF35 | CLI (la suya)      | 403 CORREO_NO_VERIFICADO · 404 NO_ENCONTRADO · 409 NUMERO_OPERACION_REPETIDO, PAGO_YA_REGISTRADO, ADELANTO_RESUELTO · 413 (más de 5 MB) · 422 VALIDACION, ADELANTO_VENCIDO |
| `GET /citas/{id}/adelanto/captura`             | La captura del registro vigente, como adjunto privado                                                      | RF35 | CLI (la suya), PRO | 404 NO_ENCONTRADO                                                                                                                                                          |
| `POST /citas/{id}/adelanto/confirmacion` (M02) | Confirmar el pago: la cita pasa a confirmada; repetir no tiene efecto                                      | RF35 | PRO                | 403 SNP · 404 NO_ENCONTRADO · 409 SIN_PAGO_REGISTRADO, ADELANTO_RESUELTO                                                                                                   |
| `POST /citas/{id}/adelanto/rechazo`            | Rechazar el pago con un motivo (5 a 300 caracteres); el adelanto vuelve a por pagar                        | RF35 | PRO                | 403 SNP · 404 NO_ENCONTRADO · 409 SIN_PAGO_REGISTRADO, ADELANTO_RESUELTO · 422 VALIDACION (motivo)                                                                         |
| `POST /citas/{id}/adelanto/devolucion`         | Marcar que la barbería devolvió el adelanto, solo desde por devolver                                       | RF35 | PRO                | 403 SNP · 404 NO_ENCONTRADO · 409 ADELANTO_NO_POR_DEVOLVER                                                                                                                 |
| `GET /adelantos/por-revisar?estado=` (M02)     | Bandeja del propietario: pagos por revisar (por defecto) o adelantos por devolver (`estado=POR_DEVOLVER`)  | RF35 | PRO                | —                                                                                                                                                                          |

### 2.5 M04 Asistente IA y reportes (2 rutas)

Implementadas en la funcionalidad 005
([contrato](../../specs/005-asistente-ia-reportes/contracts/openapi.yaml),
[matriz de permisos](../../specs/005-asistente-ia-reportes/contracts/rbac.md),
[contrato del asistente](../../specs/005-asistente-ia-reportes/contracts/asistente.md)).

| Método y ruta                 | Propósito                                                                                                                                                                                                                                                                                            | RF         | Roles    | Errores                                                                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /asistente/mensajes`    | Una pregunta al asistente (hasta 500 caracteres y 6 intervenciones de contexto). El cliente consulta servicios, barberos y horarios libres; el propietario, el resumen de citas y los servicios más pedidos de un período. Solo lee: la respuesta sale de plantillas con los datos de la herramienta | RF27, RF28 | CLI, PRO | 400 VALIDACION (campo de barbería o de tenant) · 403 CORREO_NO_VERIFICADO (cliente) · 422 VALIDACION · 429 CUOTA_ASISTENTE_AGOTADA · 503 ASISTENTE_NO_DISPONIBLE |
| `GET /reportes?desde=&hasta=` | Tres tablas del período (fechas locales de la barbería, ambas incluidas, hasta 366 días): citas por estado (con las cancelaciones tardías), los 10 servicios más solicitados y la actividad (por barbero, por día de la semana, cancelaciones tardías y no asistencias). Solo conteos, sin IA        | RF29       | PRO      | 422 VALIDACION (período mal formado, invertido o de más de 366 días)                                                                                             |

### 2.6 Plataforma: administrador (18 rutas)

Rutas `@Plataforma()` de M01 (ingreso, barberías e indicadores) y de M03 (suscripciones, comprobantes y pagos), de las funcionalidades 003 y 007. Exigen el token del administrador (audiencia `plataforma`, sin tenant); un token de barbería responde `401`.

| Método y ruta                                                        | Propósito                                                                                                                                                                                                                                               | RF         | Roles                      | Errores                                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `POST /plataforma/auth/ingresar`                                     | Primer paso del ingreso: contraseña → desafío de segundo factor                                                                                                                                                                                         | RF02, RF22 | PUB                        | 401 NO_AUTENTICADO (mismo mensaje para cualquier dato incorrecto) · 429 DEMASIADOS_INTENTOS                |
| `POST /plataforma/auth/segundo-factor`                               | Segundo paso: código TOTP o de recuperación → sesión de plataforma                                                                                                                                                                                      | RF02, RF22 | PUB                        | 401 NO_AUTENTICADO · 429 DEMASIADOS_INTENTOS                                                               |
| `POST /plataforma/auth/renovar`                                      | Renovar con la cookie de plataforma (vida máxima 8 h)                                                                                                                                                                                                   | —          | PUB (cookie de plataforma) | 401 NO_AUTENTICADO                                                                                         |
| `POST /plataforma/auth/salir`                                        | Cerrar la sesión de plataforma; `204`                                                                                                                                                                                                                   | —          | ADM                        | —                                                                                                          |
| `GET /plataforma/barberias?buscar=&pagina=`                          | Barberías con estado, plan y cobertura, sin datos de negocio                                                                                                                                                                                            | RF02, RF22 | ADM                        | —                                                                                                          |
| `PUT /plataforma/barberias/{id}/suspension`                          | Suspender la barbería con motivo; `204`                                                                                                                                                                                                                 | RF02       | ADM                        | 404 NO_ENCONTRADO · 409 BARBERIA_YA_EN_ESE_ESTADO                                                          |
| `DELETE /plataforma/barberias/{id}/suspension`                       | Reactivar la barbería; `204`                                                                                                                                                                                                                            | RF02       | ADM                        | 404 NO_ENCONTRADO · 409 BARBERIA_YA_EN_ESE_ESTADO                                                          |
| `GET /plataforma/planes`                                             | Planes que se pueden activar a mano                                                                                                                                                                                                                     | RF22       | ADM                        | —                                                                                                          |
| `PUT /plataforma/barberias/{id}/suscripcion/suspension`              | Suspender la suscripción con motivo; `204`                                                                                                                                                                                                              | RF22       | ADM                        | 404 NO_ENCONTRADO · 409 TRANSICION_DE_SUSCRIPCION_INVALIDA                                                 |
| `DELETE /plataforma/barberias/{id}/suscripcion/suspension`           | Reactivar la suscripción (estado recalculado por fechas); `204`                                                                                                                                                                                         | RF22       | ADM                        | 404 NO_ENCONTRADO · 409 TRANSICION_DE_SUSCRIPCION_INVALIDA                                                 |
| `POST /plataforma/barberias/{id}/activacion-manual`                  | Activar un período a mano (pago `MANUAL` con el precio del plan, motivo y referencia externa)                                                                                                                                                           | RF22, RF23 | ADM                        | 404 NO_ENCONTRADO · 409 PAGO_ADELANTADO_NO_PERMITIDO, COMPROBANTE_YA_EN_REVISION · 422 PLAN_NO_CONTRATABLE |
| `GET /plataforma/comprobantes`                                       | Cola de comprobantes en revisión de todas las barberías                                                                                                                                                                                                 | RF23       | ADM                        | —                                                                                                          |
| `GET /plataforma/barberias/{id}/pagos/{pagoId}`                      | Detalle del pago (número de operación completo), leído con el tenant de la barbería                                                                                                                                                                     | RF23       | ADM                        | 404 NO_ENCONTRADO                                                                                          |
| `GET /plataforma/barberias/{id}/pagos/{pagoId}/comprobante`          | El archivo del comprobante (`no-store`, `nosniff`)                                                                                                                                                                                                      | RF23       | ADM                        | 404 NO_ENCONTRADO                                                                                          |
| `POST /plataforma/barberias/{id}/pagos/{pagoId}/revision`            | Aprobar con el importe transferido o rechazar con motivo, una sola vez                                                                                                                                                                                  | RF23       | ADM                        | 409 PAGO_YA_REVISADO, NUMERO_OPERACION_YA_APROBADO · 422 IMPORTE_DISTINTO                                  |
| `GET /plataforma/pagos/por-revisar`                                  | Duplicados, importes distintos, aprobados tras rechazo, devoluciones y notificaciones sin pago                                                                                                                                                          | RF25, RF26 | ADM                        | —                                                                                                          |
| `POST /plataforma/barberias/{id}/pagos/{pagoId}/revision/resolucion` | Marcar resuelto un caso con una nota (no mueve dinero); `204`                                                                                                                                                                                           | RF25       | ADM                        | —                                                                                                          |
| `GET /plataforma/indicadores`                                        | Indicadores agregados (007): barberías activas, suspendidas y por estado de la suscripción, citas registradas por mes de los últimos 12 meses (hora de Lima, por estado) y usuarios por tipo. Solo números; cada consulta queda en `platform_audit_log` | RF31       | ADM                        | —                                                                                                          |

### 2.7 Salud y notificaciones (2 rutas)

| Método y ruta      | Propósito                                                                     | RF  | Roles | Errores                                           |
| ------------------ | ----------------------------------------------------------------------------- | --- | ----- | ------------------------------------------------- |
| `GET /salud`       | Vida: la instancia responde y PostgreSQL acepta consultas (`{"estado":"ok"}`) | RC  | PUB   | 503 (base no disponible)                          |
| `GET /salud/listo` | Listo para recibir tráfico: base accesible y al día con las migraciones (006) | RC  | PUB   | 503 (base no disponible o migraciones pendientes) |

Las notificaciones (M05, implementadas en 004) no exponen endpoints propios: se disparan por eventos (ADR-025) y por el recordatorio programado 2 h antes de la cita, y las envía la tarea `enviar-avisos`.

**Total:** 30 (M01) + 30 (M02) + 9 (M03) + 12 (adelanto) + 2 (M04) + 18 (plataforma) + 2 (salud) = **103 rutas**.

## 3. Reglas de contrato

- Una operación rechazada por plan o estado de suscripción responde `403` con código `SUSCRIPCION_NO_PERMITE` y `detalles: [{ estado, accion }]` (o el motivo del límite: `LIMITE_USUARIOS`, `LIMITE_BARBEROS`).
- Una reserva en conflicto responde `409` con código `HORARIO_NO_DISPONIBLE` (lo garantiza la restricción de exclusión en PostgreSQL); si el cliente ya tiene otra cita activa que se solapa, `409` `CITA_SOLAPADA_DEL_CLIENTE`.
- **`Idempotency-Key` en `POST /citas` (R09 de 002):** obligatoria, en formato UUID. La interfaz la genera al abrir la confirmación y la reutiliza en cada reintento. Un reintento con la misma clave y el mismo contenido devuelve `200` con la cita ya creada; la misma clave con otro contenido responde `422` `IDEMPOTENCIA_CONFLICTO`. La clave es por autor. Sin la clave, `400 VALIDACION`.
- **Carga en lote (011):** `POST /servicios/lote/revision` y `POST /barberos/lote/revision` no guardan nada y responden `200` aunque haya errores (vienen en `errores`, por fila). `POST /servicios/lote` y `POST /barberos/lote` crean todo o nada: con errores, `400 CARGA_INVALIDA` y `detalles` con los problemas por fila (`fila`, `campo`, `problema`); un nombre creado por otra persona entre la revisión y el guardado sale como `ya_existe` en su fila, y el `409 NOMBRE_DUPLICADO` queda para la carrera real entre dos cargas simultáneas. La `Idempotency-Key` funciona como en `POST /citas` (`201` y `200` en el reintento; `422 IDEMPOTENCIA_CONFLICTO` con otra carga). Los barberos de una carga nacen activos y sin usuario; si no caben en el cupo del plan, `403 SUSCRIPCION_NO_PERMITE` con `LIMITE_BARBEROS`.
- Los cambios del catálogo que chocan con citas activas (bloqueo, horario o disponibilidad reducidos, servicio o barbero desactivado) responden `409` `CONFLICTO_CON_CITAS` con la lista de citas afectadas, sin datos del cliente, y no guardan nada; se repiten con `confirmarConflictos: true` (R11 de 002).
- La vía pública (`/publico/*`) solo admite `GET`, no lee el token y responde `404` `BARBERIA_NO_DISPONIBLE` igual para un enlace inexistente, cambiado o suspendido (ADR-021).
- **Salud (006, R02):** `GET /salud/listo` responde `200 {"estado":"listo"}` si la base responde y tiene aplicadas las migraciones de la versión de la réplica, y `503` si no. No consulta Redis: una réplica sin Redis sigue lista y trabaja sin caché. Ninguna de las dos rutas de salud cuenta para el límite de solicitudes.
- **Sin réplicas disponibles (006, ADR-030):** el balanceador responde `503` con `Retry-After: 5` y el formato de error de la API: `{"codigo":"SERVICIO_NO_DISPONIBLE","mensaje":"El servicio no está disponible en este momento. Intenta de nuevo en unos segundos.","detalles":[]}`. La interfaz lo muestra como un aviso de reintento.
- **`X-Instancia` (006, R14):** cada respuesta de una réplica lleva el nombre lógico que la atendió (`backend-1` o `backend-2`), para demostrar el reparto sin leer registros. No es parte del contrato funcional: sin `INSTANCIA_ID` no se envía.
- **Límite de solicitudes por IP compartido (006, ADR-029):** con varias réplicas el límite general se cuenta en Redis, así es el mismo con una o dos réplicas; si Redis no responde, cada réplica lo aplica por su cuenta con los mismos valores. La IP sale de `X-Forwarded-For` solo cuando la conexión llega desde el balanceador.
- **Administrador de la plataforma (003, ADR-031):** su token tiene la audiencia `plataforma` y no lleva tenant. Responde `401` en cualquier ruta de barbería, y un token de barbería responde `401` en `/plataforma/*`. Las escrituras sobre una barbería corren con el tenant de la **ruta** y RLS: un pago de otra barbería responde `404`. Cada acción queda en el `audit_log` de la barbería con el administrador como actor y, cuando la lleva, el motivo.
- **Pagos (003):** el importe se guarda en céntimos enteros. Un pago abierto se reutiliza si es el mismo intento (`200`) y se anula si no (`201` con el nuevo); con un comprobante en revisión, `409` `COMPROBANTE_YA_EN_REVISION`; con un período ya pagado por adelantado, `409` `PAGO_ADELANTADO_NO_PERMITIDO`. Con la pasarela caída o lenta, `503` `PAGO_EN_LINEA_NO_DISPONIBLE` en 3 s o menos, con la transferencia como alternativa.
- **Notificaciones del proveedor (003, PR17):** sin firma, con firma inválida o fuera de la ventana de tiempo, `401` sin efecto y una línea `PAGO_NOTIFICACION_RECHAZADA` en el registro, sin el cuerpo. Una notificación repetida (mismo `evento_id`) responde `200` sin volver a aplicarse.
- **Comprobantes (003, ADR-023):** solo se sirven con una sesión con permiso, como adjunto con `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. El tipo se verifica por los bytes, no por el nombre. Nginx admite 6 MB solo en las tres rutas de subida de archivos: el comprobante (003), el QR del adelanto y el registro del pago del adelanto con su captura (008); 16 KB en el resto.
- **Reprogramar y enlaces (004):** la reprogramación usa la misma restricción de exclusión que la reserva (`409` `HORARIO_NO_DISPONIBLE`); el cliente con menos antelación que la mínima de cancelación recibe `422` `SIN_ANTELACION_PARA_REPROGRAMAR` con `detalles: [{ "puedeCancelar": true }]` (el propietario sí puede). Si la cita cambió mientras tanto, `409` `CITA_CAMBIO`. Reprogramar a la misma hora y barbero responde `200` con `cambio: false` y no envía avisos. Una acción por enlace se aplica una sola vez, aunque llegue a las dos réplicas a la vez; un intento fallido de reprogramar no consume el enlace.
- **Adelanto de reserva (008, ADR-033):** con el adelanto activo, `POST /citas` del cliente crea la cita `PENDIENTE` con su adelanto (`422` `SIN_TIEMPO_PARA_ADELANTO` si el plazo no cabe antes del inicio menos 30 min). Un número de operación ya registrado en la barbería responde `409` `NUMERO_OPERACION_REPETIDO`; un segundo registro sin revisar, `409` `PAGO_YA_REGISTRADO`; pasada la hora límite, `422` `ADELANTO_VENCIDO`. Confirmar sin pago, `409` `SIN_PAGO_REGISTRADO`; un adelanto ya resuelto, `409` `ADELANTO_RESUELTO`; marcar devuelto fuera de "por devolver", `409` `ADELANTO_NO_POR_DEVOLVER`. En una cita con adelanto, aprobarla por `POST /citas/{id}/estado` y que el cliente la reprograme mientras está pendiente responden `409` `ADELANTO_PENDIENTE`. El QR y la captura se sirven como los comprobantes de 003 (sin URL pública, `no-store`), y nunca aparecen el número de operación ni los archivos en la auditoría, los registros ni los eventos.
- **Asistente (005, ADR-027 y ADR-028):** la ruta exige la operación `USAR_ASISTENTE` (el barbero recibe `403` en el guardia) y el caso de uso exige la del rol (`USAR_ASISTENTE_CLIENTE` o `USAR_ASISTENTE_PROPIETARIO`). Una pregunta vacía, de más de 500 caracteres o con más de 6 intervenciones de contexto responde `422` `VALIDACION` sin consumir cuota; un campo de barbería o de tenant en el cuerpo, `400` `VALIDACION`. Con la cuota del usuario o de la barbería agotada, `429` `CUOTA_ASISTENTE_AGOTADA` con `Retry-After` y, en `detalles[0]`, `alcance`, `reiniciaEn` y `reintentarEnSegundos`. Con el proveedor de IA caído, lento, con error o con el circuito abierto, `503` `ASISTENTE_NO_DISPONIBLE` en 3 s o menos, con la alternativa manual en `detalles[0].alternativa` (`RESERVAR` para el cliente, `REPORTES` para el propietario). Una pregunta que la herramienta del rol no cubre responde `200` con el resultado `FUERA_DE_ALCANCE`, `ACCION_NO_PERMITIDA` o `SIN_DATOS`.
- **Reportes (005):** un período mal formado, con `desde` posterior a `hasta` o de más de 366 días responde `422` `VALIDACION` con el campo en `detalles[0]`. Un período sin citas responde `200` con las tablas en cero.
- **Canal de aviso (004):** elegir WhatsApp sin aceptar el texto vigente responde `422` `CONSENTIMIENTO_REQUERIDO`; un número inválido, `422` `VALIDACION`. Cualquier campo de barbería en el cuerpo responde `400`.
- **Enlaces de la cuenta (010, ADR-036):** las cuatro rutas `/cuenta/*` responden de forma **neutra**: el mismo estado y el mismo cuerpo exista o no la cuenta, y las de verificación, reenvío y recuperación nunca antes de `CUENTA_RESPUESTA_MINIMA_MS` (400 ms por defecto). Cualquier enlace que no sirve (usado, vencido, anulado, desconocido o con caracteres que no son de un token) responde el mismo `410` `ENLACE_NO_VALIDO`. Un token fuera de 20 a 128 caracteres, una contraseña de menos de 10 o un campo no declarado son `400` `VALIDACION`; la contraseña que no cumple las reglas (común o con el propio correo) es `422` `VALIDACION` y solo se informa con un enlace vigente, que sigue sirviendo. Por encima de los límites (R08), `429` `DEMASIADOS_INTENTOS` con `Retry-After`. El token va solo en el cuerpo; la interfaz lo lee del fragmento (`/verificar#…`, `/restablecer#…`).
- **Correo verificado (010, R05):** `POST /citas`, `POST /asistente/mensajes` y `POST /citas/{id}/adelanto/pago` responden `403` `CORREO_NO_VERIFICADO` a un **cliente** sin el correo verificado. El propietario (cita presencial y asistente) no se ve afectado.
- El contrato completo de cada funcionalidad está en `specs/<funcionalidad>/contracts/openapi.yaml` (§6); esta página es el resumen.

Evidencia: controladores en `backend/src/modules/*/*/presentation/*.controller.ts` y `backend/src/host/salud.controller.ts`; mapa de códigos a estados HTTP en `backend/src/host/error.filter.ts` (`ESTADO_POR_CODIGO`); pruebas de contrato en `backend/test/contract/` (`auth`, `usuarios`, `registro-barberia`, `clientes`, `catalogo`, `citas`, `agenda`, `publico`, `suscripcion`, `enlaces`, `canal-correo`, `canal-whatsapp`, `adelanto`, `asistente`, `reportes`, `solicitudes-datos`, `indicadores`, `cuenta` y `carga-lote`) y matrices `rbac.spec.ts`, `rbac-002.spec.ts`, `rbac-003.spec.ts`, `rbac-004.spec.ts`, `rbac-005.spec.ts`, `rbac-007.spec.ts`, `rbac-008.spec.ts` y `rbac-011.spec.ts`.

- **Nota de M04 (005):** el asistente no llama a las rutas de arriba. Sus herramientas son **lecturas** dentro del backend, con la barbería y el rol del token: las del cliente leen el catálogo y los horarios libres por `CatalogoCitasApi` de M02 (y si la barbería acepta reservas, por `SuscripcionesApi` de M03); las del propietario leen las cifras de los reportes de M04 con el mismo cálculo que `GET /reportes` (`CifrasDelPeriodo`). Nunca devuelve datos de otra barbería ni nombres, teléfonos o correos de clientes (PR09 y PR19).

## 4. Ejemplos de petición y respuesta

Ejemplos armados con los esquemas de los contratos y los mensajes del código. Los identificadores, los tokens y las fechas son de muestra (los tokens van recortados con `…`); los correos usan el dominio reservado `ejemplo.test` y ninguna persona es real. Todas las rutas van con el prefijo `/api/v1`.

### 4.1 Iniciar sesión (`POST /auth/login`)

Un cliente que entra desde la página de su barbería envía el `slug` en `barberia`; el personal no lo necesita.

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "correo": "cliente.centro.1@ejemplo.test",
  "contrasena": "<contraseña>",
  "barberia": "barberia-demo-centro"
}
```

```http
HTTP/1.1 200 OK
Set-Cookie: rt=…; Max-Age=604800; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict

{
  "tokenAcceso": "eyJhbGciOiJFUzI1NiIsImtpZCI6ImRldi0xIn0.…",
  "tipo": "Bearer",
  "expiraEn": 900,
  "usuario": {
    "id": "5b3f0c7e-2a4d-4e8b-9c1a-0f6d2e8a7b31",
    "nombre": "Ana Ejemplo",
    "correo": "cliente.centro.1@ejemplo.test",
    "rol": "CLIENTE",
    "barberia": {
      "id": "0c9a6f2e-7d41-4b5c-8e3a-2f1b9d6c4a10",
      "nombre": "Barbería Demo Centro",
      "slug": "barberia-demo-centro"
    },
    "correoVerificado": true
  }
}
```

Con datos incorrectos (el mismo cuerpo para correo inexistente, contraseña incorrecta o cuenta pendiente):

```json
{
  "codigo": "CREDENCIALES_INVALIDAS",
  "mensaje": "Correo o contraseña incorrectos.",
  "detalles": []
}
```

### 4.2 Registrar una barbería (`POST /barberias`)

Las versiones de `aceptaciones` deben ser las vigentes (`TERMS_VERSION` y `PRIVACY_POLICY_VERSION`; en `.env.example`, `2026-11`).

```http
POST /api/v1/barberias
Content-Type: application/json

{
  "nombreBarberia": "Barbería Demo Norte",
  "propietario": {
    "nombre": "Rosa Ejemplo Norte",
    "correo": "propietario.norte@ejemplo.test",
    "contrasena": "<contraseña de 10 o más caracteres>"
  },
  "aceptaciones": { "terminosVersion": "2026-11", "politicaDatosVersion": "2026-11" }
}
```

```http
HTTP/1.1 201 Created
Set-Cookie: rt=…; Max-Age=604800; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Strict

{
  "barberia": { "id": "8e2d4b6a-1c3f-4a5e-9b7d-6f0a2c4e8b19", "nombre": "Barbería Demo Norte", "slug": "barberia-demo-norte" },
  "suscripcion": {
    "estado": "TRIAL",
    "plan": "TRIAL",
    "iniciaEn": "2026-11-29T15:00:00.000Z",
    "venceEn": "2026-12-13T15:00:00.000Z"
  },
  "sesion": {
    "tokenAcceso": "eyJhbGciOiJFUzI1NiIs…",
    "tipo": "Bearer",
    "expiraEn": 900,
    "usuario": {
      "id": "c4a1e9b2-6d3f-4e8a-b5c7-1f2e3d4c5b6a",
      "nombre": "Rosa Ejemplo Norte",
      "correo": "propietario.norte@ejemplo.test",
      "rol": "PROPIETARIO",
      "barberia": { "id": "8e2d4b6a-1c3f-4a5e-9b7d-6f0a2c4e8b19", "nombre": "Barbería Demo Norte", "slug": "barberia-demo-norte" },
      "correoVerificado": false
    }
  }
}
```

### 4.3 Listar horarios libres (`GET /horarios`)

Con sesión de cliente o de propietario; `fecha` es la fecha local de la barbería y `barbero` es opcional.

```http
GET /api/v1/horarios?servicio=2f7c1a9e-4b6d-4e2a-8c3f-5a1b7d9e0c42&fecha=2026-12-01
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
```

```json
{
  "fecha": "2026-12-01",
  "zonaHoraria": "America/Lima",
  "calculadoEn": "2026-11-29T10:15:03-05:00",
  "servicioId": "2f7c1a9e-4b6d-4e2a-8c3f-5a1b7d9e0c42",
  "horas": [
    {
      "inicio": "2026-12-01T09:00:00-05:00",
      "barberoIds": [
        "6a2e8c4f-1b3d-4f5a-9e7c-0d2b4a6c8e13",
        "9d1f3b5e-7a2c-4e6b-8f0d-3c5a7e9b1d24"
      ]
    },
    {
      "inicio": "2026-12-01T09:15:00-05:00",
      "barberoIds": ["9d1f3b5e-7a2c-4e6b-8f0d-3c5a7e9b1d24"]
    }
  ]
}
```

La vía pública `GET /publico/{slug}/horarios?servicio=&fecha=` devuelve el mismo cuerpo sin sesión.

### 4.4 Reservar una cita (`POST /citas` con `Idempotency-Key`)

```http
POST /api/v1/citas
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
Idempotency-Key: 7c9e6679-7425-40de-944b-e07fc1f90ae7
Content-Type: application/json

{
  "servicioId": "2f7c1a9e-4b6d-4e2a-8c3f-5a1b7d9e0c42",
  "barberoId": "6a2e8c4f-1b3d-4f5a-9e7c-0d2b4a6c8e13",
  "inicio": "2026-12-01T09:00:00-05:00"
}
```

```http
HTTP/1.1 201 Created

{
  "id": "e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
  "barberia": "Barbería Demo Centro",
  "servicio": "Corte clásico",
  "barbero": "Carlos Demo",
  "inicio": "2026-12-01T09:00:00-05:00",
  "fin": "2026-12-01T09:30:00-05:00",
  "precio": "25.00",
  "estado": "CONFIRMADA",
  "cancelacionTardia": false,
  "cancelacionTardiaDesde": "2026-12-01T07:00:00-05:00",
  "origen": "EN_LINEA",
  "confirmadaPorClienteEn": null
}
```

- Repetir la misma petición con la **misma** clave y el mismo cuerpo responde `200` con la misma cita (no crea otra).
- La misma clave con otro cuerpo: `422 { "codigo": "IDEMPOTENCIA_CONFLICTO", "mensaje": "Esa clave de idempotencia ya se usó con otra reserva.", "detalles": [] }`.
- La hora ya tomada: `409 { "codigo": "HORARIO_NO_DISPONIBLE", "mensaje": "Ese horario ya no está disponible. Elige otra hora.", "detalles": [] }`.
- Un cliente sin el correo verificado: `403 CORREO_NO_VERIFICADO` ("Verifica tu correo para continuar. Te enviamos un enlace al correo de tu cuenta.").

### 4.5 Reprogramar (`POST /citas/{id}/reprogramar`)

`barberoId` es opcional (otro barbero que ofrezca el servicio); si falta, se mantiene el de la cita.

```http
POST /api/v1/citas/e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e/reprogramar
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
Content-Type: application/json

{ "inicio": "2026-12-02T11:00:00-05:00" }
```

```json
{
  "cita": {
    "id": "e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
    "barberia": "Barbería Demo Centro",
    "servicio": "Corte clásico",
    "barbero": "Carlos Demo",
    "inicio": "2026-12-02T11:00:00-05:00",
    "fin": "2026-12-02T11:30:00-05:00",
    "estado": "CONFIRMADA",
    "confirmadaPorClienteEn": null
  },
  "cambio": true,
  "inicioAnterior": "2026-12-01T09:00:00-05:00"
}
```

(`cita` es el esquema `CitaConConfirmacion` del contrato de 004; se muestran sus campos obligatorios y algunos opcionales.) Sin la antelación mínima (solo el cliente):

```json
{
  "codigo": "SIN_ANTELACION_PARA_REPROGRAMAR",
  "mensaje": "Ya no se puede reprogramar esta cita: falta menos que la antelación mínima de la barbería. Puedes cancelarla.",
  "detalles": [{ "puedeCancelar": true }]
}
```

### 4.6 Adelanto de reserva (008)

Con el adelanto activo en la barbería (por ejemplo, monto fijo de S/ 10 y plazo de 60 minutos), la misma reserva de §4.4 nace `PENDIENTE` con su adelanto:

```json
{
  "id": "e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
  "servicio": "Corte clásico",
  "inicio": "2026-12-01T09:00:00-05:00",
  "estado": "PENDIENTE",
  "adelanto": {
    "citaId": "e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
    "estado": "POR_PAGAR",
    "montoCentimos": 1000,
    "precioCentimos": 2500,
    "saldoCentimos": 1500,
    "codigo": "K7Q2MX",
    "horaLimite": "2026-11-29T11:15:00-05:00",
    "limiteRevision": "2026-11-30T11:15:00-05:00",
    "pago": null,
    "devueltoEn": null
  }
}
```

(Se omiten los demás campos de la cita, iguales a §4.4.) El cliente paga con el QR (`GET /citas/{id}/adelanto/qr`) y registra el número de operación, con la captura opcional:

```http
POST /api/v1/citas/e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e/adelanto/pago
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
Content-Type: multipart/form-data; boundary=…

numeroOperacion=00123456
archivo=<captura.png>
```

```http
HTTP/1.1 201 Created

{
  "citaId": "e1b2c3d4-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
  "estado": "POR_REVISAR",
  "montoCentimos": 1000,
  "precioCentimos": 2500,
  "saldoCentimos": 1500,
  "codigo": "K7Q2MX",
  "horaLimite": "2026-11-29T11:15:00-05:00",
  "limiteRevision": "2026-11-30T11:15:00-05:00",
  "pago": {
    "numeroOperacion": "00123456",
    "tieneCaptura": true,
    "registradoEn": "2026-11-29T10:40:12-05:00",
    "resultado": null,
    "motivoRechazo": null
  },
  "devueltoEn": null
}
```

El propietario lo confirma con `POST /citas/{id}/adelanto/confirmacion` (`200` con la cita `CONFIRMADA`) o lo rechaza con `POST /citas/{id}/adelanto/rechazo` y `{ "motivo": "No encuentro el pago en Yape." }`.

### 4.7 Asistente (`POST /asistente/mensajes`)

```http
POST /api/v1/asistente/mensajes
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
Content-Type: application/json

{ "mensaje": "¿Qué servicios tienen?", "contexto": [] }
```

```json
{
  "texto": "Estos son los servicios de Barbería Demo Centro: Corte clásico — S/ 25.00 (30 min); Arreglo de barba — S/ 15.00 (20 min).",
  "resultado": "RESPONDIDA",
  "datos": {
    "tipo": "SERVICIOS",
    "servicios": [
      {
        "servicioId": "2f7c1a9e-4b6d-4e2a-8c3f-5a1b7d9e0c42",
        "nombre": "Corte clásico",
        "precio": "25.00",
        "duracionMinutos": 30,
        "descripcion": null
      },
      {
        "servicioId": "4a8e2c6f-0b1d-4e3a-9c5f-7b9d1e3a5c68",
        "nombre": "Arreglo de barba",
        "precio": "15.00",
        "duracionMinutos": 20,
        "descripcion": null
      }
    ]
  },
  "cuota": {
    "restantesUsuario": 19,
    "restantesBarberia": 199,
    "reiniciaEn": "2026-11-30T00:00:00-05:00"
  }
}
```

El texto lo arma el backend con plantillas (`asistente/domain/plantillas.ts`); el modelo de IA solo clasifica la pregunta. Con la cuota agotada:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 49500

{
  "codigo": "CUOTA_ASISTENTE_AGOTADA",
  "mensaje": "Llegaste al límite de preguntas al asistente de hoy. Mientras tanto, puedes reservar directamente.",
  "detalles": [{ "alcance": "USUARIO", "reiniciaEn": "2026-11-30T00:00:00-05:00", "reintentarEnSegundos": 49500 }]
}
```

### 4.8 Carga masiva (011)

Revisar sin guardar:

```http
POST /api/v1/servicios/lote/revision
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
Content-Type: application/json

{
  "filas": [
    { "nombre": "Corte clásico", "duracionMinutos": 30, "precio": "25.00" },
    { "nombre": "Arreglo de barba", "duracionMinutos": 20, "precio": "" }
  ]
}
```

```json
{
  "filas": 2,
  "errores": [{ "fila": 2, "campo": "precio", "problema": "falta" }],
  "advertencias": []
}
```

Guardar (todo o nada), con la fila corregida:

```http
POST /api/v1/servicios/lote
Authorization: Bearer eyJhbGciOiJFUzI1NiIs…
Idempotency-Key: 3b241101-e2bb-4255-8caf-4136c566a962
Content-Type: application/json

{
  "filas": [
    { "nombre": "Corte clásico", "duracionMinutos": 30, "precio": "25.00" },
    { "nombre": "Arreglo de barba", "duracionMinutos": 20, "precio": "15" }
  ]
}
```

```http
HTTP/1.1 201 Created

{ "tipo": "SERVICIOS", "creados": 2, "ids": ["2f7c1a9e-4b6d-4e2a-8c3f-5a1b7d9e0c42", "4a8e2c6f-0b1d-4e3a-9c5f-7b9d1e3a5c68"] }
```

Si el guardado encuentra errores, no crea nada: `400 { "codigo": "CARGA_INVALIDA", "mensaje": "Hay filas con errores. Corrígelas y vuelve a intentar.", "detalles": [{ "fila": 2, "campo": "precio", "problema": "falta" }] }`. La revisión de barberos (`POST /barberos/lote/revision`, filas `{ "nombre", "servicioIds" }`) agrega el cupo del plan: `"cupo": { "maximo": 5, "activos": 3, "disponibles": 2 }`.

### 4.9 Verificar el correo (`POST /cuenta/verificacion`)

El token llega en el correo de verificación, en el enlace `…/verificar#<token>`; se envía en el cuerpo, sin sesión.

```http
POST /api/v1/cuenta/verificacion
Content-Type: application/json

{ "token": "q3J8v…" }
```

```json
{ "barberia": "barberia-demo-centro" }
```

Con un enlace usado, vencido, anulado o desconocido (siempre el mismo cuerpo):

```http
HTTP/1.1 410 Gone

{ "codigo": "ENLACE_NO_VALIDO", "mensaje": "Este enlace ya no es válido. Pide uno nuevo.", "detalles": [] }
```

Reenviar el correo (`POST /cuenta/verificacion/reenvio`, con sesión) responde siempre `202 { "mensaje": "Si tu correo aún no está verificado, te enviamos un enlace nuevo." }`.

## 5. Catálogo de códigos de error

Tomado de `backend/src/host/error.filter.ts` (`ESTADO_POR_CODIGO`) y de las clases de error de cada módulo (`*/domain/errores.ts`). Un error con `estadoHttp` propio fija su estado (columna _HTTP_ con dos valores).

| Código                               | HTTP     | Significado                                                                                                                                                                                                |
| ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VALIDACION`                         | 400, 422 | Datos inválidos o campos no permitidos (400); regla del dominio que no se cumple, como una contraseña débil con un enlace vigente o un rango (422). También `413` cuando el cuerpo es demasiado grande     |
| `ENLACE_INVALIDO`                    | 400      | Enlace de activación inexistente, vencido, usado o revocado (mismo mensaje para todos)                                                                                                                     |
| `CARGA_INVALIDA`                     | 400      | La carga en lote tiene errores por fila; no se creó nada (011)                                                                                                                                             |
| `NO_AUTENTICADO`                     | 401      | Sin token, vencido, alterado o de una sesión cerrada; también la firma inválida del proveedor y los datos de ingreso incorrectos del administrador                                                         |
| `CREDENCIALES_INVALIDAS`             | 401      | Correo o contraseña incorrectos (mismo cuerpo para una cuenta inexistente o pendiente)                                                                                                                     |
| `ACCESO_SUSPENDIDO`                  | 403      | Credenciales correctas, pero el usuario está desactivado o la barbería suspendida                                                                                                                          |
| `ACCESO_DENEGADO`                    | 403      | El rol no permite la operación, o el recurso es de otro barbero; se audita                                                                                                                                 |
| `SUSCRIPCION_NO_PERMITE`             | 403      | El estado o el plan de la suscripción no permite la operación (`detalles`: `estado` y `accion`, o `LIMITE_USUARIOS` / `LIMITE_BARBEROS`)                                                                   |
| `CORREO_NO_VERIFICADO`               | 403      | Un cliente sin el correo verificado intenta reservar, preguntar al asistente o pagar el adelanto (010)                                                                                                     |
| `NO_ENCONTRADO`                      | 404      | No existe en la barbería del token (también si es de otra barbería o de otro cliente)                                                                                                                      |
| `BARBERIA_NO_DISPONIBLE`             | 404      | El enlace (`slug`) no existe, cambió o la barbería está suspendida                                                                                                                                         |
| `SOLICITUD_NO_ENCONTRADA`            | 404      | La solicitud de datos personales no existe en la barbería (007)                                                                                                                                            |
| `CLIENTE_NO_ENCONTRADO`              | 404      | El cliente de una solicitud en nombre de otro no existe en la barbería (007)                                                                                                                               |
| `CORREO_NO_DISPONIBLE`               | 409      | El correo ya pertenece a otra cuenta; no revela la barbería                                                                                                                                                |
| `INGRESA_DESDE_TU_BARBERIA`          | 409      | El cliente debe ingresar desde el enlace de su barbería                                                                                                                                                    |
| `UNIRSE_REQUIERE_CONSENTIMIENTO`     | 409      | Para unirse a otra barbería, el cliente debe aceptar su política de datos                                                                                                                                  |
| `CUENTA_DE_PERSONAL`                 | 409      | La cuenta es del personal de una barbería y no puede usarse como cliente                                                                                                                                   |
| `ENLACE_NO_DISPONIBLE`               | 409      | El `slug` elegido para la barbería ya está en uso                                                                                                                                                          |
| `NOMBRE_DUPLICADO`                   | 409      | Ya existe un servicio con ese nombre en la barbería                                                                                                                                                        |
| `USUARIO_YA_VINCULADO`               | 409      | El usuario ya está vinculado a otro barbero                                                                                                                                                                |
| `CONFLICTO_CON_CITAS`                | 409      | El cambio del catálogo deja citas activas en conflicto; repetir con `confirmarConflictos: true`                                                                                                            |
| `HORARIO_NO_DISPONIBLE`              | 409      | La hora ya no está libre (restricción de exclusión del barbero)                                                                                                                                            |
| `CITA_SOLAPADA_DEL_CLIENTE`          | 409      | El cliente ya tiene otra cita activa que se solapa                                                                                                                                                         |
| `CITA_CAMBIO`                        | 409      | La cita cambió mientras se reprogramaba; no se modificó nada (004)                                                                                                                                         |
| `PAGO_ADELANTADO_NO_PERMITIDO`       | 409      | Ya hay un período pagado por adelantado (003)                                                                                                                                                              |
| `COMPROBANTE_YA_EN_REVISION`         | 409      | El pago ya tiene un comprobante en revisión (003)                                                                                                                                                          |
| `PAGO_YA_REVISADO`                   | 409      | El comprobante ya se aprobó o rechazó (003)                                                                                                                                                                |
| `PAGO_NO_ESPERA_COMPROBANTE`         | 409      | El pago no admite comprobante (no es una transferencia abierta) (003)                                                                                                                                      |
| `NUMERO_OPERACION_YA_APROBADO`       | 409      | Ese número de operación bancaria ya se aprobó en la plataforma (003)                                                                                                                                       |
| `TRANSICION_DE_SUSCRIPCION_INVALIDA` | 409      | Suspender una suscripción ya suspendida o cancelada, o reactivar una que no lo está (003)                                                                                                                  |
| `BARBERIA_YA_EN_ESE_ESTADO`          | 409      | Suspender una barbería suspendida o reactivar una activa (003)                                                                                                                                             |
| `NUMERO_OPERACION_REPETIDO`          | 409      | El número de operación del adelanto ya se usó en la barbería (008)                                                                                                                                         |
| `PAGO_YA_REGISTRADO`                 | 409      | El adelanto ya tiene un registro de pago vigente (008)                                                                                                                                                     |
| `ADELANTO_RESUELTO`                  | 409      | El adelanto ya está confirmado, vencido o anulado (008)                                                                                                                                                    |
| `SIN_PAGO_REGISTRADO`                | 409      | Se intenta confirmar o rechazar un adelanto sin pago registrado (008)                                                                                                                                      |
| `ADELANTO_NO_POR_DEVOLVER`           | 409      | Marcar devuelto un adelanto que no está por devolver (008)                                                                                                                                                 |
| `ADELANTO_PENDIENTE`                 | 409      | La cita espera la revisión de su adelanto: no se aprueba por la ruta de estado ni la reprograma el cliente (008)                                                                                           |
| `SOLICITUD_ABIERTA`                  | 409      | Ya hay una solicitud abierta del mismo tipo para el titular (007)                                                                                                                                          |
| `SOLICITUD_CERRADA`                  | 409      | La solicitud ya está atendida o rechazada (007)                                                                                                                                                            |
| `SOLICITUD_YA_EN_ATENCION`           | 409      | La solicitud ya estaba en atención (007)                                                                                                                                                                   |
| `ENLACE_NO_VALIDO`                   | 410      | Enlace del recordatorio (004) o de la cuenta (010) usado, vencido, anulado, desconocido o mal formado; no revela el motivo                                                                                 |
| `OPERACION_NO_PERMITIDA`             | 422      | Operación no permitida sobre el usuario (desactivarse a sí mismo, regenerar la activación de uno activo)                                                                                                   |
| `RESERVA_INVALIDA`                   | 422      | No se puede reservar esa hora; `detalles[0].motivo`: `HORA_PASADA`, `FUERA_DEL_HORIZONTE`, `FUERA_DE_DISPONIBILIDAD`, `EN_BLOQUEO`, `SERVICIO_INACTIVO`, `BARBERO_INACTIVO` o `BARBERO_NO_OFRECE_SERVICIO` |
| `IDEMPOTENCIA_CONFLICTO`             | 422      | La `Idempotency-Key` ya se usó con otra reserva u otra carga                                                                                                                                               |
| `TRANSICION_INVALIDA`                | 422      | El cambio de estado no es válido para la cita (`detalles`: `desde`, `hacia`)                                                                                                                               |
| `FUERA_DEL_HORARIO_DE_ATENCION`      | 422      | La disponibilidad del barbero sale del horario de atención                                                                                                                                                 |
| `SIN_ANTELACION_PARA_REPROGRAMAR`    | 422      | Al cliente le falta la antelación mínima para reprogramar; `detalles[0].puedeCancelar` (004)                                                                                                               |
| `CONSENTIMIENTO_REQUERIDO`           | 422      | WhatsApp elegido sin aceptar el texto de consentimiento vigente (004)                                                                                                                                      |
| `MEDIO_NO_DISPONIBLE_PARA_EL_PLAN`   | 422      | El medio de pago elegido no está disponible para el plan (003)                                                                                                                                             |
| `PLAN_NO_CONTRATABLE`                | 422      | El plan no se puede contratar o activar (003)                                                                                                                                                              |
| `IMPORTE_DISTINTO`                   | 422      | El importe transferido no coincide con el del pago (003)                                                                                                                                                   |
| `SIN_TIEMPO_PARA_ADELANTO`           | 422      | El plazo para pagar el adelanto no cabe antes del inicio menos 30 minutos (008)                                                                                                                            |
| `ADELANTO_VENCIDO`                   | 422      | Pasó la hora límite para registrar el pago del adelanto (008)                                                                                                                                              |
| `QR_REQUERIDO`                       | 422      | Activar el adelanto sin un QR subido (008)                                                                                                                                                                 |
| `DEMASIADOS_INTENTOS`                | 429      | Límite superado; `Retry-After` y `detalles[0].reintentarEnSegundos` cuando aplica                                                                                                                          |
| `CUOTA_ASISTENTE_AGOTADA`            | 429      | Cuota diaria del asistente agotada (`alcance` USUARIO o BARBERIA, `reiniciaEn`, `reintentarEnSegundos`) (005)                                                                                              |
| `ERROR_INTERNO`                      | 500      | Error no previsto; nunca expone trazas ni detalles                                                                                                                                                         |
| `ASISTENTE_NO_DISPONIBLE`            | 503      | Proveedor de IA caído, lento o con el circuito abierto; `detalles[0].alternativa` (005)                                                                                                                    |
| `PAGO_EN_LINEA_NO_DISPONIBLE`        | 503      | La pasarela de pagos no responde a tiempo; queda la transferencia (003)                                                                                                                                    |
| `SERVICIO_NO_DISPONIBLE`             | 503      | Lo responde Nginx cuando no hay réplicas disponibles, con `Retry-After: 5` (006); no lo emite el backend                                                                                                   |

**Códigos internos que no llegan a la API:** `CANAL_NO_DISPONIBLE` y `DESTINATARIO_INVALIDO` (envío de avisos de M05: el aviso se reintenta o sale por correo), `PROVEEDOR_NO_DISPONIBLE`, `FIRMA_INVALIDA` y `PAGO_DESCONOCIDO` (puerto `PaymentGateway`: se traducen a `PAGO_EN_LINEA_NO_DISPONIBLE` o `NO_AUTENTICADO`), `PERIODO_YA_CUBIERTO` y `TRANSICION_DE_PAGO_INVALIDA` (aplicación de notificaciones y tareas). No están en `ESTADO_POR_CODIGO`: si alguno escapara, respondería `500`.

## 6. Dónde está el contrato

La fuente de verdad de cada ruta es el contrato OpenAPI 3.1 de su funcionalidad; las matrices de permisos por ruta están en los `rbac.md`. Esta página y la matriz de [seguridad-y-privacidad.md](seguridad-y-privacidad.md) §2 son resúmenes.

| Funcionalidad                       | Contrato OpenAPI                                                                       | Permisos por ruta                                                          | Otros contratos                                                                                                                                                                                                                                                                                                                                                                                           | En `gen:api` |
| ----------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 001 Registro y acceso               | [openapi.yaml](../../specs/001-registro-acceso-barberia/contracts/openapi.yaml)        | [rbac.md](../../specs/001-registro-acceso-barberia/contracts/rbac.md)      | —                                                                                                                                                                                                                                                                                                                                                                                                         | Sí           |
| 002 Catálogo, citas y cliente       | [openapi.yaml](../../specs/002-catalogo-citas-cliente/contracts/openapi.yaml)          | [rbac.md](../../specs/002-catalogo-citas-cliente/contracts/rbac.md)        | —                                                                                                                                                                                                                                                                                                                                                                                                         | Sí           |
| 003 Suscripciones y pagos           | [openapi.yaml](../../specs/003-suscripciones-pagos/contracts/openapi.yaml)             | [rbac.md](../../specs/003-suscripciones-pagos/contracts/rbac.md)           | [pasarela simulada](../../specs/003-suscripciones-pagos/contracts/pasarela-simulada.md), [restricciones por estado](../../specs/003-suscripciones-pagos/contracts/restricciones-estado.md)                                                                                                                                                                                                                | Sí           |
| 004 Notificaciones y reprogramación | [openapi.yaml](../../specs/004-notificaciones-reprogramacion/contracts/openapi.yaml)   | [rbac.md](../../specs/004-notificaciones-reprogramacion/contracts/rbac.md) | [enlaces de acción](../../specs/004-notificaciones-reprogramacion/contracts/enlaces-de-accion.md), [eventos](../../specs/004-notificaciones-reprogramacion/contracts/eventos.md), [puerto de envío](../../specs/004-notificaciones-reprogramacion/contracts/notification-channel.md), [texto de consentimiento](../../specs/004-notificaciones-reprogramacion/contracts/texto-consentimiento-whatsapp.md) | Sí           |
| 005 Asistente de IA y reportes      | [openapi.yaml](../../specs/005-asistente-ia-reportes/contracts/openapi.yaml)           | [rbac.md](../../specs/005-asistente-ia-reportes/contracts/rbac.md)         | [contrato del asistente](../../specs/005-asistente-ia-reportes/contracts/asistente.md)                                                                                                                                                                                                                                                                                                                    | Sí           |
| 006 Escalado, caché y balanceo      | [openapi.yaml](../../specs/006-escalado-cache-balanceo/contracts/openapi.yaml) (salud) | —                                                                          | [claves de caché](../../specs/006-escalado-cache-balanceo/contracts/cache-claves.md), [entorno de Compose](../../specs/006-escalado-cache-balanceo/contracts/entorno-compose.md)                                                                                                                                                                                                                          | No           |
| 007 Indicadores y datos personales  | [openapi.yaml](../../specs/007-indicadores-datos-personales/contracts/openapi.yaml)    | [rbac.md](../../specs/007-indicadores-datos-personales/contracts/rbac.md)  | [enmienda y ADR](../../specs/007-indicadores-datos-personales/contracts/enmienda-y-adr.md)                                                                                                                                                                                                                                                                                                                | Sí           |
| 008 Adelanto de reserva con QR      | [openapi.yaml](../../specs/008-adelanto-reserva-qr/contracts/openapi.yaml)             | [rbac.md](../../specs/008-adelanto-reserva-qr/contracts/rbac.md)           | [eventos](../../specs/008-adelanto-reserva-qr/contracts/eventos.md)                                                                                                                                                                                                                                                                                                                                       | Sí           |
| 010 Acceso verificado               | [openapi.yaml](../../specs/010-acceso-verificado/contracts/openapi.yaml)               | — (roles en el propio contrato y en la matriz de seguridad)                | [eventos y avisos](../../specs/010-acceso-verificado/contracts/eventos-y-avisos.md), [pantallas](../../specs/010-acceso-verificado/contracts/pantallas.md)                                                                                                                                                                                                                                                | Sí           |
| 011 Carga masiva del catálogo       | [openapi.yaml](../../specs/011-carga-masiva-catalogo/contracts/openapi.yaml)           | — (solo PROPIETARIO, en la descripción del contrato)                       | [pantallas](../../specs/011-carga-masiva-catalogo/contracts/pantallas.md)                                                                                                                                                                                                                                                                                                                                 | No           |

009 (evidencia de calidad) no agrega rutas: sus contratos ([comandos](../../specs/009-evidencia-calidad/contracts/comandos.md), [Nginx y publicación](../../specs/009-evidencia-calidad/contracts/nginx-y-publicacion.md) y [evidencia](../../specs/009-evidencia-calidad/contracts/evidencia.md)) son de herramientas y despliegue.

**Tipos del frontend (`npm run gen:api`).** En `tecnologia/plataforma-barberias/frontend/`, `npm run gen:api` ejecuta `openapi-typescript` sobre los contratos marcados "Sí" y escribe `src/api/schema.d.ts` (001) y `src/api/schema-0NN.d.ts` (002, 003, 004, 005, 007, 008 y 010). Se vuelve a ejecutar cada vez que cambia uno de esos contratos. Los contratos de 006 y 011 no están en el script: las rutas de salud no las usa la interfaz, y los tipos de la carga masiva están escritos a mano en `frontend/src/api/carga-lote.ts`.

**Cómo se comprueba que el código cumple el contrato:** las pruebas de `backend/test/contract/` validan las respuestas contra los esquemas de los `openapi.yaml` (con `ajv`, en `backend/test/helpers/contrato.ts`), y las `rbac-*.spec.ts` recorren cada celda de las matrices `rbac.md`. `rbac-011.spec.ts` fija en la propia prueba los roles de la carga en lote, porque 011 no tiene `rbac.md`.
