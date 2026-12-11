# 07. Decisiones arquitectónicas (ADR)

Un ADR registra **qué** se decidió, **por qué**, qué alternativas se descartaron y qué consecuencias trae. Todas las decisiones nacen de un driver ([06](06-driver-arquitectonicos.md)). Estado: **Propuesto** (pendiente de aprobación del equipo), salvo ADR-020 y ADR-021, **Aceptados** por el responsable el 2026-10-17, ADR-029 y ADR-030 (funcionalidad 006), **Aceptados** por el responsable el 2026-10-19, ADR-022, ADR-023, ADR-024 y ADR-031 (funcionalidad 003), **Aceptados** por el responsable el 2026-10-24, ADR-013 (revisado), ADR-025, ADR-026 y ADR-032 (funcionalidad 004), **Aceptados** por el responsable el 2026-11-04, ADR-033 (funcionalidad 008, con la enmienda 1.5.0 de la constitución), **Aceptado** por el responsable el 2026-11-12, y ADR-027 y ADR-028 (funcionalidad 005), **Aceptados** por el responsable el 2026-11-14, ADR-034 (funcionalidad 009), **Aceptado** por el responsable el 2026-11-19 e implementado en la fase 2 de 009, y ADR-036 (funcionalidad 010, con la enmienda 1.8.0 de la constitución), **Aceptado** por el responsable el 2026-11-23 e implementado. **ADR-008 y ADR-012 pasan a Aceptados solo en lo que construyó 005** (decisión del responsable del 2026-11-14): lo que no está construido de ellos sigue Propuesto, como se dice en cada uno. **Nota 2026-12-10:** ADR-035 (funcionalidad 009), **Aceptado** por el responsable el 2026-11-19, se registra aquí **sin aplicarse tal cual** (túnel y CDN), y queda **revisado por ADR-037** (EC2 con Caddy, Cloudflare solo DNS y CD por extracción en la EC2), **Aceptado** por el responsable el 2026-12-10 y pendiente de implementar en la fase 7 de 009.

## 1. Tabla resumen

| ID      | Decisión                                                                                              | Driver relacionado        | Justificación                                                                                                                               | Resultado                                                                                                                                                                                                                                                                                                                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADR-001 | Monolito modular                                                                                      | DA04, DA06, DA09, DA10    | Complejidad adecuada a un equipo pequeño, bajo costo, un solo despliegue                                                                    | Un backend, 6 módulos con límites                                                                                                                                                                                                                                                                                                                                                                   |
| ADR-002 | Arquitectura lógica de cuatro capas                                                                   | DA06                      | Separa presentación, aplicación, dominio e infraestructura                                                                                  | 4 capas dentro de cada módulo                                                                                                                                                                                                                                                                                                                                                                       |
| ADR-003 | Multi-tenancy: base compartida con `tenant_id` + RLS                                                  | DA01, DA11, DA09          | Menor costo y operación sencilla, con aislamiento reforzado en la base                                                                      | Una base; políticas RLS; ruta de evolución para tenants grandes                                                                                                                                                                                                                                                                                                                                     |
| ADR-004 | PostgreSQL como base principal                                                                        | DA02, DA01                | Transacciones, restricciones de exclusión, RLS                                                                                              | PostgreSQL fuente de verdad                                                                                                                                                                                                                                                                                                                                                                         |
| ADR-005 | Redis como caché selectiva                                                                            | DA03                      | Aliviar lecturas frecuentes sin comprometer la consistencia                                                                                 | Caché con claves por tenant, nunca fuente de verdad                                                                                                                                                                                                                                                                                                                                                 |
| ADR-006 | Balanceador de carga y escalado horizontal                                                            | DA03, DA04, DA05          | Repartir carga y tolerar la caída de una instancia                                                                                          | ALB de AWS + instancias sin estado; una instancia al inicio                                                                                                                                                                                                                                                                                                                                         |
| ADR-007 | Módulo de pagos desacoplado                                                                           | DA07                      | Cambiar de proveedor y proteger la suscripción                                                                                              | Puerto `PaymentGateway` + adaptador; webhook idempotente                                                                                                                                                                                                                                                                                                                                            |
| ADR-008 | Integración de IA desacoplada                                                                         | DA08, DA09                | Limitar riesgos y costo; poder cambiar de proveedor                                                                                         | Puerto `AIProvider`; herramientas cerradas; degradación. **Aceptado solo en lo construido por 005 (2026-11-14); implementado (005)**                                                                                                                                                                                                                                                                |
| ADR-009 | Prevención de reservas duplicadas en PostgreSQL                                                       | DA02                      | La disponibilidad definitiva no puede depender de caché ni de pantalla                                                                      | Restricción de exclusión + transacción                                                                                                                                                                                                                                                                                                                                                              |
| ADR-010 | Autenticación, autorización y aislamiento de datos                                                    | DA01, DA11                | Proteger datos entre barberías y por rol                                                                                                    | JWT firmado con tenant y rol, RBAC, RLS, auditoría                                                                                                                                                                                                                                                                                                                                                  |
| ADR-011 | Clean Architecture como enfoque interno (evolución de 3 a 4 capas)                                    | DA06, DA10                | Dominio independiente de frameworks y proveedores                                                                                           | Regla de dependencia hacia el interior; abstracciones donde hay riesgo                                                                                                                                                                                                                                                                                                                              |
| ADR-012 | Resiliencia ante servicios externos                                                                   | DA05, DA07, DA08, DA12    | Los servicios externos fallan                                                                                                               | Reintentos, circuit breaker, degradación, conciliación. **Aceptado solo en lo construido por 005 para el proveedor de IA (2026-11-14)**; usado también en 003 y 004; métricas por proveedor **no implementadas**                                                                                                                                                                                    |
| ADR-013 | Notificaciones multicanal al cliente (correo y WhatsApp)                                              | DA05, DA09, DA11          | El cliente debe recibir la fecha de su cita por el canal que elija, sin acoplar el núcleo a un proveedor                                    | Puerto `NotificationChannel` con adaptadores de correo y WhatsApp; consentimiento; respaldo por correo; recordatorio único 2 h antes; M05 → M01 de solo lectura. **Aceptado (2026-11-04), revisado; implementado (004), con WhatsApp simulado**                                                                                                                                                     |
| ADR-014 | Frontend con React, Vite y TypeScript                                                                 | DA06, DA10                | Poco código obligatorio, ecosistema amplio y tipos compartidos con el backend                                                               | Interfaz web de una sola página que consume la API REST                                                                                                                                                                                                                                                                                                                                             |
| ADR-015 | Autenticación antes de conocer el tenant y RLS en `user_account`                                      | DA01, DA11                | Iniciar sesión exige leer datos protegidos por RLS sin conocer aún la barbería                                                              | Rol `barberias_auth` NOLOGIN BYPASSRLS dueño de solo 3 funciones acotadas; RLS en `user_account`                                                                                                                                                                                                                                                                                                    |
| ADR-016 | Sistema de diseño propio con componentes accesibles de Radix                                          | DA06, DA10                | Interfaz coherente, accesible (WCAG AA) y liviana sin depender de una librería de componentes completa                                      | Tokens CSS, tema claro y oscuro, Radix solo para comportamiento, fuentes autohospedadas, SVG propios                                                                                                                                                                                                                                                                                                |
| ADR-017 | Indicador de sesión `hay_sesion` en el navegador                                                      | DA01, DA11                | No llamar a `/auth/refresh` cuando seguro no hay sesión (401 en consola y métricas)                                                         | Cookie no secreta de 7 días, sin acceso a nada; la cookie de renovación sigue siendo HttpOnly                                                                                                                                                                                                                                                                                                       |
| ADR-018 | Carga diferida de rutas y librerías en archivos separados                                             | DA03, DA10                | Bajar el JavaScript inicial para celulares con red lenta                                                                                    | `React.lazy` por pantalla; React, TanStack Query y formularios en chunks propios                                                                                                                                                                                                                                                                                                                    |
| ADR-019 | Período de gracia en la rotación del token de renovación                                              | DA01, DA11                | Una renovación interrumpida o repetida revocaba sesiones legítimas (R18)                                                                    | Token anterior aceptado una sola vez durante 10 s; token reemplazado revoca; fila de sesión bloqueada                                                                                                                                                                                                                                                                                               |
| ADR-020 | Cuenta de cliente con membresía y sesión por barbería                                                 | DA01, DA11                | Un cliente reserva en varias barberías con un solo correo sin que se mezclen sus datos                                                      | Una cuenta, una membresía `CLIENTE` y un perfil por barbería; token con un solo `tid`; cambio de barbería emite otra sesión; M02 puede llamar a M01                                                                                                                                                                                                                                                 |
| ADR-021 | Lecturas públicas por enlace (`slug`)                                                                 | DA01, DA03, DA11          | RF10 exige ver el catálogo y los horarios libres sin sesión, sin abrir una vía para leer datos privados                                     | Rol `barberias_publico` sin `BYPASSRLS`, con `SELECT` solo sobre columnas públicas, transacción de solo lectura y RLS con el tenant del enlace                                                                                                                                                                                                                                                      |
| ADR-022 | Pasarela de pagos en sandbox o simulada y transferencia con comprobante                               | DA05, DA07, DA12          | Cobrar con Yape sin depender de que el proveedor confirme a tiempo, y probar sus fallos                                                     | Puerto `PaymentGateway` con simulador por HTTP y adaptador real por configuración; notificación firmada, idempotente y atómica; garantías de dinero en PostgreSQL; transferencia revisada. **Aceptado (2026-10-24)**                                                                                                                                                                                |
| ADR-023 | Almacenamiento privado de los comprobantes                                                            | DA01, DA11                | Comprobantes con datos personales, aislados por barbería y nunca servidos sin sesión                                                        | `bytea` con RLS detrás de `AlmacenComprobantes`; descarga solo con sesión, como adjunto; S3 en la nube. **Aceptado (2026-10-24)**                                                                                                                                                                                                                                                                   |
| ADR-024 | Tareas programadas sin duplicados entre instancias                                                    | DA04, DA05                | Vencer suscripciones y conciliar pagos con dos réplicas sin repetir efectos                                                                 | Ejecutor en cada réplica con candado de PostgreSQL y transiciones condicionales por barbería. **Aceptado (2026-10-24)**                                                                                                                                                                                                                                                                             |
| ADR-025 | Salida transaccional de eventos (outbox) en PostgreSQL                                                | DA04, DA05, DA09          | Ningún aviso de una operación guardada puede perderse ni duplicarse con dos réplicas                                                        | `outbox_event` escrito en la misma transacción; despacho con `SKIP LOCKED` y manejadores idempotentes; reintentos y circuito. **Aceptado (2026-11-04); implementado (004)**                                                                                                                                                                                                                         |
| ADR-026 | Correo y WhatsApp detrás de `NotificationChannel`                                                     | DA05, DA09, DA11          | Enviar de forma verificable sin proveedores contratados y sin cambiar las reglas al contratarlos                                            | SMTP con `nodemailer` contra Mailpit (producción por verificar); WhatsApp simulado en proceso aparte; suite de contrato del puerto. **Aceptado (2026-11-04); implementado (004), sin proveedores reales**                                                                                                                                                                                           |
| ADR-027 | Proveedor de IA: OpenRouter solo en desarrollo y política de datos                                    | DA08, DA09                | El asistente necesita un modelo de lenguaje sin contrato de producción y sin exponer datos personales                                       | Puerto `AIProvider`; proveedor falso en pruebas y CI; OpenRouter solo en desarrollo, con la llave en la configuración del servidor y solo datos de prueba; el servidor no arranca con OpenRouter en producción. **Aceptado (2026-11-14); implementado (005), sin proveedor de producción**                                                                                                          |
| ADR-028 | Contrato del asistente: intención estructurada, cuotas y defensa ante inyección                       | DA08, DA09, DA11          | Ninguna cifra ni horario puede venir del modelo, ni una instrucción escrita puede cambiar sus reglas                                        | El modelo solo devuelve una intención cerrada; el backend ejecuta la herramienta del rol y compone la respuesta con plantillas; cuotas atómicas en PostgreSQL; registro sin texto; PR19. **Aceptado (2026-11-14); implementado (005)**                                                                                                                                                              |
| ADR-029 | Caché compartida con claves por barbería y límite general compartido                                  | DA01, DA03, DA05          | Varias réplicas necesitan la misma caché del catálogo y el mismo conteo por IP, sin mezclar barberías                                       | Redis sin persistencia; claves solo con `ClavesCache` y `TenantId`; nada por `slug`; invalidación tras confirmar con generación; contadores por IP con respaldo por instancia. **Aceptado (2026-10-19)**                                                                                                                                                                                            |
| ADR-030 | Balanceo local con Nginx como representación de ADR-006                                               | DA03, DA04, DA05          | Demostrar reparto y tolerancia a la caída de una réplica sin costo de nube                                                                  | Nginx con dos réplicas de IP fija, comprobación pasiva, XFF sobrescrito, `/salud/listo`; equivale al ALB documentado. **Aceptado (2026-10-19)**                                                                                                                                                                                                                                                     |
| ADR-031 | Operaciones del administrador de la plataforma fuera de las barberías                                 | DA01, DA11                | El administrador opera sobre todas las barberías sin pertenecer a ninguna                                                                   | Identidad y token de plataforma sin tenant, con TOTP obligatorio; lectura entre barberías con un rol `NOBYPASSRLS` por columna; escrituras con el tenant fijado. **Aceptado (2026-10-24), con la enmienda 1.3.0 y la aclaración 1.3.1 de la constitución.** Revisión de 007 (vistas de solo conteo para RF31, con la enmienda 1.7.0): **aprobada (2026-11-16) e implementada en la fase 2c de 007** |
| ADR-032 | Acciones sobre una cita por enlace firmado, sin sesión                                                | DA01, DA11                | RF34 exige confirmar, reprogramar o cancelar desde el recordatorio sin iniciar sesión                                                       | Enlace HMAC con tenant, cita, acción, versión y vencimiento; verificación antes de leer; `barberias_app` con RLS; uso único por hash. **Aceptado (2026-11-04), con la enmienda 1.4.0 de la constitución; implementado (004)**                                                                                                                                                                       |
| ADR-033 | Adelanto de reserva por QR de la barbería con verificación manual                                     | DA02, DA07, DA11          | RF35 exige un adelanto para que nadie reserve "por jugar", sin que la plataforma cobre dinero de citas                                      | Cita `PENDIENTE` con el horario retenido; QR de Yape o Plin de la barbería; número de operación no repetible; confirmación del propietario; vencimiento automático. **Aceptado (2026-11-12), con la enmienda 1.5.0 de la constitución; implementado (008)**                                                                                                                                         |
| ADR-034 | Pruebas de carga con k6 en contenedor                                                                 | EQ-01, EQ-02, EQ-03, AC05 | El criterio 13 pide k6 y EQ-01 y EQ-02 no tenían una medición reproducible guardada                                                         | Imagen oficial `grafana/k6:2.4.0` como servicio de Compose (perfil `carga`), a través de Nginx; tres escenarios con umbrales de EQ-01 y EQ-02; barbería `carga-*` por la API; resultados en `evidencia/carga/`, se cumplan o no. **Aceptado (2026-11-19); implementado (fase 2 de 009, 2026-12-07)**                                                                                                |
| ADR-035 | Publicación de la demo con dominio propio, CDN y túnel con nombre | AC05, DA03 | Los criterios piden dominio, DNS, CDN y CI/CD sin presupuesto de alojamiento | Túnel con nombre desde el Nginx de Compose, CDN de Cloudflare y CD por extracción en el equipo del responsable. **Aceptado (2026-11-19); no aplicado tal cual; revisado por ADR-037 (2026-12-10)** |
| ADR-036 | Enlaces de la cuenta por correo (verificar el correo y recuperar la contraseña) y evento de M01 a M05 | DA01, DA11                | Clientes reales necesitan demostrar que el correo es suyo y recuperar su contraseña sin sesión, sin guardar el enlace ni crear roles nuevos | Enlace de un solo uso guardado solo como hash, con el token generado al enviar; tres operaciones sin sesión con funciones de `barberias_auth`; guard del host para clientes sin verificar. **Aceptado (2026-11-23), con la enmienda 1.8.0 de la constitución; pendiente de implementar (010)**                                                                                                      |
| ADR-037 | Publicación de la demo en una EC2 con Caddy y CD por extracción en la EC2 | AC05, DA03 | La demo ya corre en una EC2 con Caddy; el CD debe cumplir el principio XII (la CI no despliega ni guarda credenciales) | EC2 única con Docker Compose y Caddy (HTTPS automático); Cloudflare solo DNS, **sin CDN**; actualizador en la EC2 con token de solo lectura que ejecuta `desplegar.sh`; sin runner self-hosted. No es el despliegue objetivo (ADR-006). **Aceptado (2026-12-10); pendiente de implementar (fase 7 de 009)** |

---

## ADR-001 Monolito modular

- **Estado:** Propuesto.
- **Contexto:** Equipo universitario, presupuesto mínimo (RC06), necesidad de evolución (DA06) y de despliegue sencillo (DA10).
- **Problema:** ¿Qué estilo organiza el backend de forma defendible y viable?
- **Alternativas:** (a) monolito sin módulos; (b) **monolito modular**; (c) microservicios; (d) arquitectura serverless por funciones.
- **Decisión:** Un backend desplegable como unidad, con seis módulos de límites explícitos (cinco de negocio y un núcleo compartido; los de dos responsabilidades se dividen en submódulos) ([estilo](../02-arquitectura-software/estilo-arquitectonico.md)).
- **Justificación:** Un monolito sin módulos se vuelve inmanejable; los microservicios añaden red, despliegues múltiples, consistencia distribuida y operación que el equipo no puede sostener; serverless dificulta transacciones y control de costos en este contexto.
- **Ventajas:** bajo costo, pruebas y despliegue simples, transacciones locales (útil para reservas y pagos), escalado horizontal por réplicas.
- **Desventajas:** despliegue común; una falla del proceso afecta a todos los módulos; los límites exigen disciplina.
- **Riesgos:** erosión de límites (R13). **Mitigación:** verificación automática de dependencias (T13) y revisión de código.
- **Drivers:** DA04, DA06, DA09, DA10.
- **Consecuencias:** microservicios solo como opción futura condicionada a necesidades demostradas; varias instancias del mismo monolito siguen siendo una arquitectura monolítica.

## ADR-002 Arquitectura lógica de cuatro capas

- **Estado:** Propuesto.
- **Contexto:** La propuesta inicial (Guía 02) fue de tres capas; la Guía 03 exige separar el dominio.
- **Problema:** ¿Cómo se organiza la lógica dentro de cada módulo?
- **Alternativas:** (a) tres capas (presentación, lógica de negocio, datos); (b) **cuatro capas** (presentación, aplicación, dominio, infraestructura); (c) hexagonal pura.
- **Decisión:** Cuatro capas lógicas con dependencias hacia el interior.
- **Justificación:** Separar aplicación (casos de uso) de dominio (reglas) permite probar reglas sin infraestructura y cambiar proveedores. El balanceador es parte del despliegue, no una capa.
- **Ventajas:** mantenibilidad, pruebas, claridad de responsabilidades.
- **Desventajas:** más archivos y mapeos; riesgo de sobreingeniería en módulos simples.
- **Riesgos:** abstracción innecesaria. **Mitigación:** casos de uso delgados en módulos CRUD (ADR-011).
- **Drivers:** DA06.
- **Consecuencias:** estructura de carpetas por módulo y capa; ver [enfoque](../02-arquitectura-software/enfoque-arquitectonico.md).

## ADR-003 Estrategia multi-tenant

- **Estado:** Propuesto.
- **Contexto:** Muchas barberías pequeñas, costo mínimo (DA09), aislamiento obligatorio (DA01).
- **Problema:** ¿Cómo se separan los datos de las barberías?
- **Alternativas:** (a) base por tenant; (b) esquema por tenant; (c) **base compartida con `tenant_id`**.
- **Decisión:** Base compartida con `tenant_id` en toda tabla de negocio **más** controles complementarios: `tenant_id` del token firmado, contexto de tenant por solicitud, filtro en repositorios, **Row-Level Security** y pruebas automáticas de fuga.
- **Justificación:** Menor costo y operación (una base, una migración); el aislamiento no descansa solo en `tenant_id` sino en RLS y pruebas. **No se afirma que `tenant_id` basta por sí solo.**
- **Ventajas:** costo bajo, migraciones únicas, alta de tenants inmediata.
- **Desventajas:** un error de configuración afecta a todos; "vecino ruidoso"; respaldo y restauración por tenant más difíciles.
- **Riesgos:** fuga entre tenants (R01). **Mitigación:** RLS, rol de base sin privilegio de omitir RLS, pruebas PR09.
- **Drivers:** DA01, DA09, DA11.
- **Consecuencias:** ruta de evolución para tenants grandes (esquema o base dedicada) sin cambiar los casos de uso, ya que el acceso va por repositorios. Ver [multi-tenancy](../02-arquitectura-software/multi-tenancy-y-datos.md).

## ADR-004 PostgreSQL como base principal

- **Estado:** Propuesto (también restricción RC04).
- **Contexto:** Datos transaccionales con integridad referencial y reglas de no solape.
- **Alternativas:** (a) **PostgreSQL**; (b) MySQL/MariaDB; (c) MongoDB.
- **Decisión:** PostgreSQL como fuente de verdad.
- **Justificación:** Soporta restricciones de exclusión (EXCLUDE con `gist`), RLS, transacciones y tipos de rango; el modelo es relacional.
- **Ventajas:** consistencia fuerte, funcionalidades útiles para ADR-003 y ADR-009; software libre.
- **Desventajas:** escalado de escritura vertical; requiere administración (respaldos, índices).
- **Riesgos:** saturación o pérdida de datos (R06, R12). **Mitigación:** índices, pool de conexiones, respaldos verificados.
- **Drivers:** DA02, DA01.
- **Consecuencias:** las migraciones son versionadas; la caché nunca sustituye a la base.

## ADR-005 Redis como caché selectiva

- **Estado:** Propuesto.
- **Contexto:** Lecturas frecuentes de catálogo, servicios y configuración.
- **Alternativas:** (a) sin caché; (b) caché en memoria del proceso; (c) **Redis**.
- **Decisión:** Redis solo para datos de lectura frecuente y tolerantes a retraso, con claves que incluyen el tenant y expiración. Nunca fuente de verdad de reservas, pagos ni suscripciones.
- **Justificación:** La caché en proceso no se comparte entre instancias; sin caché, el rendimiento depende solo de la base.
- **Ventajas:** menor latencia y carga en PostgreSQL; compartida entre instancias.
- **Desventajas:** datos desactualizados; un componente más que operar; riesgo de fuga si la clave omite el tenant.
- **Riesgos:** R05. **Mitigación:** TTL corto, invalidación al escribir, comportamiento ante caída (EQ-05).
- **Drivers:** DA03.
- **Consecuencias:** la reserva comprueba disponibilidad actual en PostgreSQL. Ver [caché](../02-arquitectura-software/estrategia-de-cache.md).
- **Actualización (2026-10-18):** la implementación concreta (claves, invalidación, contadores del límite general y comportamiento sin Redis) se decide en [ADR-029](#adr-029-caché-compartida-con-claves-por-barbería-y-límite-general-compartido).

## ADR-006 Balanceador de carga y escalado horizontal

- **Estado:** Propuesto.
- **Contexto:** Necesidad de repartir carga y tolerar fallos con presupuesto mínimo.
- **Alternativas:** (a) una sola instancia sin balanceador; (b) **Nginx** administrado por el equipo; (c) **balanceador gestionado de la nube (Application Load Balancer de AWS)**; (d) orquestador completo.
- **Decisión:** Arquitectura objetivo en **AWS** con **Application Load Balancer** y varias instancias del **mismo** monolito sin estado. **Se empieza con una instancia** y se escala con necesidad justificada.
- **Justificación:** Sesiones sin estado permiten réplicas; el ALB oculta la falla de una instancia, verifica la salud, termina TLS y no requiere administrar un servidor propio.
- **Ventajas:** escalado horizontal, verificación de salud, despliegues sin corte.
- **Desventajas:** costo mensual del ALB y dependencia del proveedor; PostgreSQL puede ser punto único de falla; más conexiones a la base.
- **Riesgos:** R03, R04. **Mitigación:** pool de conexiones, pruebas de carga y de falla.
- **Aclaración:** **no se afirma alta disponibilidad por incluir un balanceador.** La alta disponibilidad exige además redundancia del propio balanceador, réplica de PostgreSQL con conmutación, Redis tolerante a fallos y pruebas. Ver [despliegue](../02-arquitectura-software/despliegue-y-escalabilidad.md).
- **Drivers:** DA03, DA04, DA05.
- **Consecuencias:** configuración y secretos externos; registros centralizados.
- **Implementación local (2026-10-19):** el despliegue en AWS está documentado y no se ejecuta. En el entorno local, el balanceador se representa con Nginx delante de dos réplicas del backend, según [ADR-030](#adr-030-balanceo-local-con-nginx-como-representación-de-adr-006).

## ADR-007 Módulo de pagos desacoplado

- **Estado:** Propuesto.
- **Contexto:** Pasarela externa (RC05), sin datos de tarjeta (RC12), riesgo de pagos duplicados.
- **Alternativas:** (a) integración directa en los casos de uso; (b) **puerto `PaymentGateway` + adaptador**; (c) servicio de pagos separado.
- **Decisión:** El módulo M03 expone el puerto `PaymentGateway`; un adaptador de infraestructura habla con el proveedor. La confirmación llega por **webhook autenticado e idempotente**; la suscripción se actualiza de forma atómica; se concilian pagos pendientes.
- **Justificación:** Cambiar de proveedor no toca la suscripción; la confirmación no depende del navegador del usuario.
- **Ventajas:** intercambiable, probable con simulador, seguro.
- **Desventajas:** más código de contrato y pruebas.
- **Riesgos:** R07, R08, R15. **Mitigación:** idempotencia por identificador de evento, conciliación, ambiente de pruebas.
- **Proveedor:** candidato Culqi (documentación leída: Yape máx. S/ 500 solo en soles, billeteras QR S/ 6 a S/ 500, webhook `order.status.changed`, token de tarjeta de 5 minutos y un uso). **No se afirma compatibilidad ni condiciones de contratación hasta confirmarlas con el proveedor.** Diferenciar _método de pago_ (Yape, tarjeta) de _proveedor que procesa_.
- **Drivers:** DA07.
- **Consecuencias:** el pago de citas por clientes queda fuera del MVP. _(2026-11-09: el adelanto de reserva de RF35 se paga por QR directo a la barbería, sin pasar por la plataforma; ver [ADR-033](#adr-033-adelanto-de-reserva-por-qr-de-la-barbería-con-verificación-manual), con la enmienda 1.5.0 del principio V.)_
- **Implementación (003, 2026-10-24):** el puerto `PaymentGateway` funciona hoy con una **pasarela simulada** (proceso aparte, notificación del proveedor firmada con HMAC-SHA256, conciliación) y con el pago por transferencia con comprobante, según [ADR-022](#adr-022-pasarela-de-pagos-en-sandbox-o-simulada-detrás-de-paymentgateway-y-transferencia-con-comprobante). El adaptador del proveedor real no está construido. En este documento, "webhook" y "notificación del proveedor" nombran lo mismo: el aviso firmado que el proveedor envía a `POST /api/v1/pagos/notificaciones`.

## ADR-008 Integración de IA desacoplada

- **Estado:** **Aceptado solo en lo construido por la funcionalidad 005** (decisión del responsable, 2026-11-14). Antes estaba Propuesto. Lo construido se detalla al final de este ADR; lo demás sigue Propuesto.
- **Contexto:** IA por API (RC11); riesgos de datos, alucinación, costo y latencia.
- **Alternativas:** (a) la IA consulta directamente la base; (b) **orquestador con herramientas cerradas sobre casos de uso, detrás de `AIProvider`**; (c) modelo propio.
- **Decisión:** M04 expone el puerto `AIProvider`. El orquestador convierte la solicitud en una **intención estructurada** y ejecuta solo herramientas cerradas por rol (sin SQL libre) que llaman a casos de uso de otros módulos. La disponibilidad la comprueba siempre el backend. Hay límites de uso, registro y degradación al flujo manual.
- **Justificación:** La IA no puede inventar horarios ni saltarse permisos si no tiene acceso a datos fuera de los casos de uso.
- **Ventajas:** control de seguridad y costo; proveedor intercambiable.
- **Desventajas:** menos "magia" que un agente libre; diseño de herramientas.
- **Riesgos:** R09, R10, R11. **Mitigación:** pruebas adversariales (PR19), cuotas, circuit breaker.
- **Drivers:** DA08, DA09.
- **Consecuencias:** no se entrena un modelo propio.
- **Implementación (funcionalidad 005, 2026-11-14 y 2026-11-15)**, con el detalle en ADR-027 y ADR-028:
  - el puerto `AIProvider` en `backend/src/modules/asistente-reportes/asistente/application/ports/ai-provider.ts`, con el proveedor falso (pruebas, CI y Docker Compose), OpenRouter (solo desarrollo) y "ninguno";
  - la intención estructurada con un esquema cerrado y las herramientas cerradas por rol, todas de solo lectura: el cliente consulta servicios, barberos y horarios libres por `CatalogoCitasApi` de M02; el propietario, el resumen de citas y los servicios más pedidos con el mismo cálculo que los reportes (`CifrasDelPeriodo`). Sin SQL libre ni acceso del modelo a la base;
  - la disponibilidad la calcula M02; el modelo no redacta la respuesta: la componen plantillas del backend;
  - límites de uso (cuotas por usuario y por barbería), registro sin texto y degradación al flujo manual en 3 s o menos;
  - PR19 con 12 casos adversariales en dos modos del proveedor falso y con los dos roles (48 corridas, en verde).
- **No construido (sigue Propuesto):** un proveedor de IA de producción (ADR-027) y un asistente que confirme reservas: el asistente solo lee y ofrece ir a Reservar con los datos elegidos.

## ADR-009 Prevención de reservas duplicadas

- **Estado:** Propuesto.
- **Contexto:** Dos clientes pueden reservar a la vez; el cálculo de disponibilidad puede quedar viejo.
- **Alternativas:** (a) verificar en la aplicación y luego insertar; (b) bloqueo distribuido en Redis; (c) **restricción de exclusión en PostgreSQL + transacción**.
- **Decisión:** La tabla de citas tiene una **restricción de exclusión** sobre `(barber_id, rango de tiempo)` para citas activas; la inserción ocurre en transacción y el conflicto se traduce a "horario no disponible".
- **Justificación:** Es la única garantía que no depende del orden de ejecución de las instancias.
- **Ventajas:** correcta aun con varias instancias o Redis caído.
- **Desventajas:** acopla la regla a una característica de PostgreSQL (aceptable por RC04).
- **Riesgos:** R02. **Mitigación:** PR16 (200 solicitudes simultáneas).
- **Drivers:** DA02.
- **Consecuencias:** Redis nunca decide disponibilidad. Ver [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md#6-prevención-de-reservas-duplicadas).
- **Implementación (funcionalidad 002, 2026-10-18):** `appointment.period tstzrange [)` generado con dos
  restricciones `EXCLUDE USING gist` sobre citas `PENDIENTE` y `CONFIRMADA`: `appointment_no_overlap_barber`
  (409 `HORARIO_NO_DISPONIBLE`) y `appointment_no_overlap_customer` (409 `CITA_SOLAPADA_DEL_CLIENTE`).
  Para que 200 reservas simultáneas no se aborten entre sí por bloqueo mutuo, la inserción toma antes un
  bloqueo consultivo por barbero (`pg_advisory_xact_lock`) y reintenta hasta 3 veces ante `40P01`; es una
  ayuda de rendimiento, no la garantía (research R06 de 002). PR16 en verde: 1 respuesta 201, 199
  respuestas 409, 0 respuestas 5xx y una sola cita activa, con dos instancias de la aplicación.

## ADR-010 Autenticación, autorización y aislamiento de datos

- **Estado:** Propuesto.
- **Contexto:** Cuatro roles; datos de varias barberías; Ley N.° 29733.
- **Alternativas:** (a) sesiones en servidor; (b) **JWT de corta vida firmado + refresco**; (c) proveedor de identidad externo.
- **Decisión:** Token firmado con identificador de usuario, rol y `tenant_id`; autorización RBAC en la capa de aplicación; contexto de tenant por solicitud; RLS en PostgreSQL; contraseñas con hash lento; límites de solicitudes; auditoría; HTTPS y CORS restringido.
- **Justificación:** Sin estado en servidor (compatible con ADR-006); el tenant sale del token y no del cliente.
- **Ventajas:** escalable, auditable.
- **Desventajas:** revocar tokens requiere lista de bloqueo o vida corta.
- **Riesgos:** R01, R12. **Mitigación:** vida corta, rotación de claves, pruebas PR07–PR09.
- **Drivers:** DA01, DA11.
- **Consecuencias:** ver [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md).

## ADR-011 Clean Architecture como enfoque interno

- **Estado:** Propuesto.
- **Contexto:** La Guía 03 presenta Clean Architecture; equipo pequeño y MVP.
- **Alternativas:** (a) capas tradicionales con dominio acoplado al ORM; (b) **Clean Architecture simplificada**; (c) arquitectura hexagonal pura.
- **Decisión:** Adoptar Clean Architecture con **regla de dependencia hacia el interior**: el dominio no depende de frameworks, PostgreSQL, Redis ni proveedores; la infraestructura implementa contratos. **Evolución:** la propuesta inicial de tres capas pasa a cuatro capas para separar aplicación y dominio.
- **Justificación honesta:** la guía advierte que no conviene en proyectos muy pequeños. Se aplica **de forma proporcional**: casos de uso delgados en módulos simples (catálogo, reportes), y abstracciones (puertos) solo donde hay riesgo de cambio (pagos, IA, correo, repositorio de citas).
- **Ventajas:** dominio probable sin infraestructura; proveedores intercambiables.
- **Desventajas:** curva de aprendizaje; más archivos.
- **Riesgos:** R13, R14. **Mitigación:** plantillas de módulo, alcance acotado.
- **Drivers:** DA06, DA10.
- **Consecuencias:** la aplicación se construye en `tecnologia/plataforma-barberias/` con esta estructura de capas y módulos.

## ADR-012 Resiliencia ante servicios externos

- **Estado:** **Aceptado solo en lo construido por la funcionalidad 005 para el proveedor de IA** (decisión del responsable, 2026-11-14). Antes estaba Propuesto. Las mismas tácticas ya se usan en 003 (pagos) y 004 (correo y WhatsApp); lo que no está construido, incluidas las métricas por proveedor, sigue Propuesto.
- **Contexto:** Pagos, IA, correo y mensajería (WhatsApp) pueden fallar o ser lentos.
- **Alternativas:** (a) llamadas directas sin protección; (b) **tiempo límite + reintentos con espera + circuit breaker + degradación + conciliación**.
- **Decisión:** Toda llamada externa pasa por un adaptador con tiempo límite, reintentos con espera creciente solo en operaciones seguras (idempotentes), circuit breaker y respuesta alternativa. Los pagos pendientes se concilian periódicamente. El correo se envía de forma asíncrona.
- **Justificación:** Un fallo externo no debe bloquear reservas ni hundir el servidor.
- **Ventajas:** el núcleo sigue operando (EQ-06).
- **Desventajas:** más estados que probar; reintentos mal diseñados pueden duplicar efectos.
- **Riesgos:** R08, R09. **Mitigación:** idempotencia (T08) y pruebas con simulador (PR06).
- **Drivers:** DA05, DA07, DA08, DA12.
- **Consecuencias:** se registran métricas por proveedor (**no implementado**: ver abajo).
- **Implementación para el proveedor de IA (funcionalidad 005):** la llamada va por el adaptador del puerto `AIProvider`, fuera de toda transacción, con `AbortSignal.timeout`, **un** reintento ante 429 o 5xx si queda presupuesto y el `Interruptor` de M06 (se abre tras 5 fallos en 60 s, pausa de 30 s). Si falla, la respuesta es 503 `ASISTENTE_NO_DISPONIBLE` con la alternativa manual, se devuelve la unidad de cuota y el resto de la plataforma (incluidos los reportes) sigue igual. PR06 de la IA en verde (`degradacion-asistente`).
- **Métricas por proveedor: no implementadas.** No hay contadores ni tableros de latencia o de fallos por proveedor (pagos, correo, WhatsApp ni IA). Lo único que queda por pregunta es su duración y el resultado en `assistant_question`. Queda pendiente con la observabilidad (PR21).

## ADR-013 Notificaciones multicanal al cliente (correo y WhatsApp)

- **Estado:** Aceptado (decisión del responsable, 2026-11-04), con la revisión del plan de la funcionalidad 004 que se resume al final de este ADR. Antes estaba Propuesto.
- **Contexto:** El cliente debe saber la fecha y hora de su cita (confirmación, recordatorio, cancelación o reprogramación) por su **número de WhatsApp** o por su **correo electrónico**. WhatsApp depende de un proveedor externo con condiciones propias (consentimiento previo del usuario, plantillas de mensaje aprobadas, costos), **por verificar con su documentación oficial**; el correo es más simple y barato.
- **Problema:** ¿Cómo notificar por más de un canal sin acoplar las reglas de citas a un proveedor y sin que un fallo de envío afecte la reserva?
- **Alternativas:** (a) solo correo; (b) llamar al proveedor de WhatsApp directamente desde el caso de uso de reservas; (c) **puerto `NotificationChannel` con adaptadores `EmailSender` y `WhatsAppSender`, activados por eventos**.
- **Decisión:** M05 escucha los eventos de M02 (`CitaCreada`, `CitaReprogramada`, `CitaCancelada`) y un **recordatorio del día de la cita** con acciones de confirmar, reprogramar o cancelar (RF34); elige el canal según la preferencia del cliente (RF33); envía de forma **asíncrona** con reintentos y circuit breaker; si WhatsApp falla o el cliente no aceptó recibirlo, usa el **correo como respaldo**. Los mensajes llevan solo los datos mínimos (barbería, servicio, fecha y hora). El consentimiento para WhatsApp se registra antes de enviar.
- **Justificación:** El correo cubre el MVP sin dependencias especiales; WhatsApp aporta alcance (a nivel nacional el 90 % de los usuarios de Internet usa celular, D-02; en Ayacucho por validar) pero añade dependencia y costo, por lo que se desacopla y es opcional.
- **Ventajas:** canal intercambiable, el núcleo no se entera del proveedor, un fallo de envío no afecta la reserva.
- **Desventajas:** más estados y plantillas que mantener; costo variable de WhatsApp; el recordatorio exige un planificador sin duplicados entre instancias.
- **Riesgos:** R17 (condiciones del proveedor de WhatsApp), R16 (consentimiento). **Mitigación:** consentimiento registrado, respaldo por correo, simulador del canal en pruebas, evaluar proveedor antes de contratar.
- **Drivers:** DA05, DA09, DA11.
- **Consecuencias:** WhatsApp se implementa **solo si el proveedor lo permite**; el MVP puede salir con correo. Ver [diseño interno](../03-diseño-de-software/diseño-interno/diseño-interno-de-modulos.md#7-m05-notificaciones).
- **Revisión (2026-11-04, funcionalidad 004): aceptada; implementada en 004** (fases 1 a 6, con WhatsApp simulado y el correo probado contra Mailpit; ningún proveedor real). La decisión de fondo no cambia. Se precisa:
  1. **Adaptadores:** `canal-correo-smtp` (Mailpit en desarrollo y pruebas; producción por verificar) y `canal-whatsapp-simulado`, contra un simulador en proceso aparte. El proveedor real de WhatsApp será otro adaptador (ADR-026).
  2. **Eventos:** `CitaCreada`, `CitaCancelada` y `CitaReprogramada`, más `RecordatorioDeCita` y los cuatro avisos de suscripción al propietario. Todos por la salida transaccional de M06 (ADR-025).
  3. **Recordatorio:** uno solo, **2 h antes, fijo**. El configurable por barbería y el de 24 h quedan como evolución futura. Sus acciones van por enlace firmado de un solo uso (ADR-032).
  4. **Número de WhatsApp:** campo propio del cliente en cada barbería, propuesto con su teléfono; cambiarlo exige un consentimiento nuevo.
  5. **Respaldo:** tras 3 fallos de WhatsApp, o con su circuito abierto, se envía por correo una sola vez.
  6. **Avisos al personal:** por correo al propietario y al barbero con usuario vinculado cuando el **cliente** cancela o reprograma (HU13, HU28).
  7. **Matriz de módulos: M05 → M01, solo lectura**, por la interfaz pública (`ClientesApi.contactoParaAvisos`, `PersonalApi.correoDe`, `BarberiasApi.correoDelPropietario`). El consentimiento debe estar **vigente al enviar**, y un recordatorio se envía horas después de publicarse; además, la salida de eventos no guarda datos de contacto. Se descartaron copiar el contacto y el consentimiento en el evento (no respeta un retiro intermedio) y mover el consentimiento de WhatsApp a M05 (lo separa del consentimiento de datos de M01). M01 no llama a M05: el grafo sigue sin ciclos, y PR14 lo verifica con la regla `matriz-m05`. Ver [estilo arquitectónico §3](../02-arquitectura-software/estilo-arquitectonico.md#3-dependencias-permitidas).
  8. Detalle en `specs/004-notificaciones-reprogramacion/decisiones/ADR-013-revision.md`.

## ADR-014 Frontend con React, Vite y TypeScript

- **Estado:** Propuesto.
- **Contexto:** La interfaz web debe ser responsive y consumir la API REST (RC01, RC03). El equipo es pequeño y el tiempo es limitado (RC06, RC14).
- **Problema:** ¿Con qué tecnología se construye la interfaz web?
- **Alternativas:** (a) Angular; (b) **React con Vite y TypeScript**; (c) Vue; (d) páginas renderizadas en servidor.
- **Decisión:** Interfaz web de una sola página con React, Vite y TypeScript, ubicada en `tecnologia/plataforma-barberias/frontend/`. No contiene reglas críticas de negocio: la validación definitiva ocurre en el backend.
- **Justificación:** Arranque rápido con poco código obligatorio, amplio ecosistema de componentes (agenda, formularios, gráficos de reportes) y TypeScript compartido con NestJS para reutilizar los tipos de la API.
- **Ventajas:** curva de aprendizaje corta, mucha documentación y ejemplos, buena generación de código con asistentes de IA.
- **Desventajas:** menos estructura impuesta que Angular; hay que fijar convenciones de carpetas y de manejo de estado.
- **Riesgos:** R13, R14 (curva de aprendizaje). **Mitigación:** convenciones simples definidas en el plan de cada funcionalidad y revisión en cada sprint.
- **Drivers:** DA06, DA10.
- **Consecuencias:** se actualiza [tecnologías](../02-arquitectura-software/tecnologias.md); las librerías concretas de interfaz se eligieron con la funcionalidad 001: React Router, TanStack Query, `react-hook-form` y `zod` (plan de 001), y el sistema de diseño, la sesión en el navegador y la carga de pantallas en ADR-016, ADR-017 y ADR-018.

## ADR-015 Autenticación antes de conocer el tenant y RLS en `user_account`

- **Estado:** Propuesto.
- **Contexto:** ADR-003 y ADR-010 fijan que el `tenant_id` sale del token y que toda tabla de negocio tiene RLS con `FORCE` y un rol de aplicación sin privilegio para omitirla. Pero tres operaciones ocurren **antes** de tener token: iniciar sesión (buscar la cuenta por correo y su membresía), renovar la sesión (buscar la sesión por el hash del token de renovación) y activar una cuenta (buscar el token de activación). Esas filas están en tablas con RLS (`membership`, `auth_session`, `account_activation`). Además, `user_account` era una tabla global sin RLS que guarda correo y nombre del personal de todas las barberías y que el rol de aplicación podía leer completa. Con `FORCE ROW LEVEL SECURITY`, ni siquiera el dueño de las tablas omite RLS, así que una función `SECURITY DEFINER` de ese dueño tampoco encontraría las filas. Detectado al analizar la funcionalidad [001](../../specs/001-registro-acceso-barberia/spec.md).
- **Problema:** ¿Cómo resolver esas tres búsquedas sin aceptar el tenant del cliente y sin dar al rol de aplicación la capacidad de omitir RLS? ¿Cómo evitar que un error de código exponga cuentas de otras barberías desde `user_account`?
- **Alternativas:**
  - (a) Hacer globales `membership`, `auth_session` y `account_activation`: contradice el principio III (datos de negocio sin RLS).
  - (b) Dar `BYPASSRLS` al rol de aplicación o a un rol de sistema con conexión propia: superficie enorme; cualquier consulta de ese rol omitiría RLS.
  - (c) Pedir la barbería en el formulario de inicio de sesión o guardarla en la cookie: el tenant vendría del cliente (prohibido por ADR-010).
  - (d) Políticas RLS con una excepción activada por una variable de sesión (`app.auth_lookup = on`): el propio rol de aplicación podría activarla con `set_config`, así que no protege nada.
  - (e) **Un rol dedicado `NOLOGIN BYPASSRLS` que solo es dueño de tres funciones `SECURITY DEFINER` acotadas, más RLS en `user_account`.**
- **Decisión:** opción (e).
  1. Rol `barberias_auth` con `NOLOGIN NOSUPERUSER NOINHERIT BYPASSRLS`: nadie puede conectarse con él. Es dueño **únicamente** de tres funciones y tiene `SELECT` solo sobre las columnas que ellas leen.
  2. Funciones, todas con `SECURITY DEFINER`, `SET search_path = public, pg_temp`, `REVOKE ALL ... FROM PUBLIC` y `GRANT EXECUTE` solo a `barberias_app`:
     - `auth_resolver_cuenta(email)`: datos para verificar la contraseña y la membresía del personal (`user_id`, `password_hash`, `tenant_id`, `role_code`, estado de membresía y estado del tenant).
     - `auth_buscar_sesion(token_hash)`: sesión por hash del token de renovación vigente o anterior.
     - `auth_buscar_activacion(token_hash)`: token de activación por su hash.
       Cada una busca por una clave exacta, devuelve **como máximo una fila**, no recibe `tenant_id` y no lista ni modifica nada. Con el `tenant_id` obtenido, el resto del flujo corre en una transacción normal con RLS.
  3. `user_account` pasa a tener RLS con `FORCE`: el rol de aplicación solo ve cuentas que tienen membresía en el tenant de la transacción (la subconsulta sobre `membership` ya está filtrada por RLS). La inserción se permite (`WITH CHECK (true)`) porque la cuenta se crea antes que su membresía; por eso esas inserciones no usan `RETURNING`. El rol de aplicación no recibe `SELECT` sobre `password_hash`: solo la lee `auth_resolver_cuenta`.
  4. `barberias_owner` (migraciones) es miembro de `barberias_auth` solo para asignarle la propiedad de las funciones. La aplicación nunca se conecta como `barberias_owner`.
- **Justificación:** la omisión de RLS queda encerrada en tres consultas por clave exacta, revisables y probadas, y el rol de aplicación conserva `NOBYPASSRLS`. Es el mismo patrón de "acceso de sistema restringido" que [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md) prevé para el webhook de pagos. RLS en `user_account` agrega una barrera de base de datos donde antes solo había código.
- **Ventajas:** el tenant nunca viene del cliente; el rol de aplicación no puede omitir RLS; superficie mínima y auditable; una consulta con un error en el código ya no puede listar cuentas de otra barbería.
- **Desventajas:** tres funciones SQL que mantener junto con las migraciones; la creación de un rol `BYPASSRLS` exige privilegios elevados al preparar la base; las inserciones en `user_account` no pueden usar `RETURNING`.
- **Riesgos:** R01 (fuga entre barberías) si una función devolviera más de una fila o aceptara filtros amplios; errores al cambiar las funciones. **Mitigación:** pruebas automáticas (abajo) en CI y revisión obligatoria de cualquier cambio en estas funciones. **Por validar:** que en **Amazon RDS for PostgreSQL** el usuario administrador pueda crear un rol con `BYPASSRLS`; si no se puede, hay que registrar una alternativa en un nuevo ADR antes del despliegue.
- **Pruebas (parte de PR09):** (1) cada función devuelve 0 o 1 fila, también con entradas inexistentes; (2) ninguna función tiene un parámetro de tenant; (3) `barberias_auth` no puede iniciar sesión y no es dueño de ninguna tabla; (4) `barberias_app` no tiene `BYPASSRLS`, no puede ejecutar otras funciones `SECURITY DEFINER` y no puede leer `user_account.password_hash`; (5) sin contexto de tenant, `SELECT` sobre `user_account` devuelve 0 filas y, con el contexto de A, no aparece ninguna cuenta de B.
- **Drivers:** DA01, DA11.
- **Consecuencias:** se actualizan [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md) (casos especiales y tablas globales) y la [trazabilidad](../trazabilidad.md); la funcionalidad 001 implementa el rol, las funciones y sus pruebas en su fase fundacional. **Cambio posterior (ADR-019, migración `0008`):** `auth_buscar_sesion` también busca por `superseded_token_hash` (misma firma, sin tenant, máximo una fila) y `barberias_auth` recibe `SELECT` solo sobre esa columna; las pruebas de PR09 se ampliaron para cubrirlo. **Cambio posterior (ADR-020, migración `0009`), revisado y aprobado el 2026-10-17 por el responsable del proyecto:** `auth_resolver_cuenta` pasa de `JOIN` a `LEFT JOIN` con la membresía de personal y con el tenant, para devolver también las cuentas solo de cliente (con las columnas de membresía en nulo) y verificar su contraseña por el mismo camino de tiempo constante. Se mantienen la firma (un parámetro, sin tenant), las 6 columnas de salida, `LIMIT 1`, el dueño `barberias_auth`, `SECURITY DEFINER`, `search_path = public, pg_temp` y `EXECUTE` solo para `barberias_app`. La función sigue devolviendo como máximo una fila (correo único y una sola membresía de personal por cuenta) y no expone las membresías de cliente, así que no revela en qué barberías está un cliente. Hasta que la funcionalidad 002 agregue el ingreso de clientes (US3), una cuenta solo de cliente recibe el mismo 401 que en 001. Pruebas en PR09 (`funciones-definer.spec.ts`: cliente con membresía en 3 barberías → 1 fila; dueño, `SECURITY DEFINER`, `search_path` y permisos tras la migración) y en `autenticacion.spec.ts`.
- **Revisión obligatoria por ADR-036 (funcionalidad 010), aprobada por el responsable el 2026-11-23** junto con la enmienda 1.8.0 de la constitución. **Implementada (010)** en la migración `0036_acceso_verificado`. `barberias_auth` deja de ser dueño "únicamente" de las funciones del ingreso, la renovación y la activación: recibe **cuatro funciones de sistema más**, con el mismo patrón (`SECURITY DEFINER`, `search_path = public, pg_temp`, `REVOKE ALL ... FROM PUBLIC`, `EXECUTE` solo para `barberias_app`, sin parámetro de tenant):
  - `auth_barberia_para_enlace`: elige la barbería del aviso de una cuenta, solo entre las membresías de esa cuenta.
  - `auth_verificar_correo` y `auth_restablecer_contrasena`: consumen un enlace de cuenta por el hash de su token, en una sola sentencia, y escriben solo filas de esa cuenta. La segunda cierra sus sesiones en todas sus barberías.
  - `auth_marcar_verificada_por_activacion`: la usa la activación del personal.
  - Para eso `barberias_auth` recibe, además de `SELECT` por columna, `UPDATE` solo sobre `user_account (password_hash, email_verified_at, email_verified_via)`, `account_link (used_at, revoked_at)` y `auth_session (status, ended_at)`. Es la primera vez que este rol escribe.
  - **Por qué se acepta:** esas escrituras son las de las tres operaciones de la quinta excepción del principio III (constitución 1.8.0), y solo tocan filas de la cuenta dueña del enlace.
  - **Pruebas que se agregan** (fase 3 de 010): permisos exactos de las funciones nuevas en `funciones-definer.spec.ts`; ningún rol nuevo con `BYPASSRLS`; las políticas RLS existentes no cambian.

## ADR-016 Sistema de diseño propio con componentes accesibles de Radix

- **Estado:** Propuesto.
- **Contexto:** La interfaz se usa sobre todo desde el celular (RC01, AC06) por propietarios y barberos con experiencia digital variable, y en redes móviles de calidad irregular (RC15). Tras la funcionalidad 001 las pantallas tenían estilos sueltos por archivo, sin tema oscuro, sin modal accesible (se usaba `window.confirm`) ni avisos. Las piezas interactivas difíciles (ventana modal, menú desplegable, ayuda emergente, avisos) exigen manejar foco, teclado y atributos ARIA, lo que es fácil de hacer mal.
- **Problema:** ¿Cómo lograr una interfaz coherente, accesible (WCAG 2.2 AA) y liviana, con tema claro y oscuro, sin atarse a la apariencia de un tercero?
- **Alternativas:** (a) librería de componentes completa (MUI, Chakra, Ant Design): rápida, pero pesada y con apariencia propia difícil de cambiar; (b) Tailwind con componentes propios: hay que resolver la accesibilidad a mano; (c) todo a mano, incluido el foco y el teclado de modales y menús; (d) **sistema de diseño propio en CSS (tokens) y Radix UI solo para el comportamiento accesible**.
- **Decisión:** opción (d).
  1. **Tokens** en `frontend/src/styles/tokens.css` (color, tipografía, espaciado, radios, sombras, movimiento, capas). Los módulos CSS no escriben valores sueltos.
  2. **Tema claro y oscuro** con `light-dark()`: sigue a `prefers-color-scheme` y el conmutador (Sistema, Claro, Oscuro) lo fija con `data-theme` en `<html>`. La preferencia se guarda en `localStorage` como comodidad: si el navegador no deja guardar, se usa el tema del sistema. Un script en `index.html` la aplica antes de pintar.
  3. **Radix UI** (`react-dialog`, `react-dropdown-menu`, `react-tooltip`, `react-toast`) sin estilos propios, envuelto en componentes del proyecto (`components/ui/`). Los menús se usan **no modales** para no ocultar el resto de la página a los lectores de pantalla.
  4. **Fuentes autohospedadas** con `@fontsource-variable` (Fraunces para títulos, Inter para el cuerpo; solo el eje de peso), sin CDN.
  5. **Iconos e ilustración propios en SVG**. La foto real del panel de marca, cuando exista, sigue las reglas de `frontend/public/img/README.md`.
  6. **Meta de accesibilidad AA:** el cobre de relleno (`--color-acento`) solo lleva texto oscuro encima; como texto o borde de estado se usa la variante oscura (`--color-enlace`). Foco visible y `prefers-reduced-motion`.
- **Justificación:** Radix resuelve lo que más suele fallar (atrapar y devolver el foco, teclado, `role` y `aria-*`) y deja la apariencia al proyecto. Los tokens permiten dos temas sin duplicar estilos y cambiar la identidad sin tocar las pantallas.
- **Ventajas:** accesibilidad comprobada (axe-core: 0 incumplimientos WCAG A/AA en 30 estados; Lighthouse 100 en accesibilidad); peso moderado (solo se descargan las piezas de Radix que usa cada pantalla); identidad propia.
- **Desventajas:** los componentes del sistema de diseño se mantienen en el proyecto; `light-dark()` exige navegadores de 2024 en adelante; las fuentes suman unos 85 KB en la primera visita.
- **Riesgos:** R13 (complejidad). **Mitigación:** pocos componentes base, documentados en el código y con pruebas (`test/components/ui.spec.tsx`). Radix y las fuentes van con versión exacta.
- **Drivers:** DA06, DA10.
- **Consecuencias:** se actualizan [tecnologías](../02-arquitectura-software/tecnologias.md) (versiones, licencias y mediciones) y la [trazabilidad](../trazabilidad.md). Un aviso de buena práctica de axe (`region`) permanece mientras un menú o ayuda emergente está abierto, porque Radix los dibuja en un portal fuera de los _landmarks_.

## ADR-017 Indicador de sesión `hay_sesion` en el navegador

- **Estado:** Propuesto.
- **Contexto:** ADR-010 y la funcionalidad 001 guardan el token de acceso solo en memoria y la renovación en una cookie `rt` HttpOnly. Al cargar la página la interfaz llamaba siempre a `POST /auth/refresh` para recuperar la sesión; un visitante nuevo, o alguien que cerró sesión, recibía un 401 seguro, que ensucia la consola, las métricas de errores y Lighthouse (buenas prácticas). JavaScript no puede saber si existe `rt`, precisamente porque es HttpOnly.
- **Problema:** ¿Cómo evitar esa llamada cuando seguro no hay sesión, sin exponer la cookie de renovación ni cambiar el contrato de la API?
- **Alternativas:** (a) aceptar el 401; (b) que `/auth/refresh` responda 204 sin cookie: cambia el contrato (`openapi.yaml`) y mezcla "sin sesión" con éxito; (c) una marca en `localStorage`: las pruebas exigen no guardar nada de la sesión en el almacenamiento del navegador y no caduca junto con `rt`; (d) **una cookie no secreta `hay_sesion=1` con la misma duración que `rt`**.
- **Decisión:** opción (d). La interfaz marca `hay_sesion=1` (`Max-Age` de 7 días, `Path=/`, `SameSite=Strict` y `Secure` con HTTPS) al iniciar sesión, registrarse o renovar, y la borra al cerrar sesión o si una renovación falla. Sin la marca, la sesión empieza como anónima y no se llama a `/auth/refresh` (`frontend/src/auth/indicadorSesion.ts`, `SesionProvider.tsx`).
- **Justificación:** la marca no es secreta ni da acceso a nada: solo dice "vale la pena intentar renovar". La autenticación sigue dependiendo de `rt` (HttpOnly) y del token en memoria.
- **Ventajas:** sin 401 en la primera visita ni tras cerrar sesión; sin cambios en el backend ni en el contrato; caduca igual que `rt`.
- **Desventajas:** si alguien borra solo esa cookie, la sesión no se recupera al recargar y hay que volver a ingresar (la sesión del servidor vence sola). Es una cookie más que declarar en la política de privacidad.
- **Riesgos:** R01 no aumenta (la marca no autentica). **Mitigación:** pruebas en `test/auth/sesion.spec.tsx` (visitante nuevo sin llamada, marca al ingresar y al cerrar sesión, se quita si la renovación falla).
- **Drivers:** DA01, DA11.
- **Consecuencias:** se actualiza [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md) (qué guarda el navegador). Relacionado: R18 en la [matriz de riesgos](../05-gestion/05-riesgos.md).

## ADR-018 Carga diferida de rutas y librerías en archivos separados

- **Estado:** Propuesto.
- **Contexto:** Tras el rediseño, el JavaScript de la interfaz era un solo archivo de 573 KB (179 KB comprimido): quien entraba a registrarse descargaba también el panel y las librerías de menús y ventanas. El público usa celulares con redes de calidad variable (RC15) y AC05 pide tiempos aceptables.
- **Problema:** ¿Cómo bajar lo que se descarga al abrir la aplicación sin cambiar su estructura ni agregar un framework de renderizado en servidor?
- **Alternativas:** (a) un solo archivo; (b) renderizado en servidor o generación estática: cambia el despliegue y la arquitectura (ADR-014); (c) **carga diferida por pantalla con `React.lazy` y librerías en archivos propios**.
- **Decisión:** opción (c). Cada pantalla (Registro, Ingresar, Activar, Inicio, Usuarios) y el diseño del panel se cargan con `React.lazy` y `Suspense` (`frontend/src/routes.tsx`); React, TanStack Query y los formularios van en chunks propios (`vite.config.ts`, `manualChunks`); en las pantallas de acceso el conmutador de tema se descarga después de pintar el formulario.
- **Justificación:** el JavaScript inicial bajó a 372 KB (unos 123 KB comprimido); Lighthouse en modo celular queda entre 92 y 99 en todas las pantallas (mediana de 3 pasadas; ver [tecnologías](../02-arquitectura-software/tecnologias.md)).
- **Ventajas:** primera carga más liviana; las librerías, que cambian poco, se reutilizan desde la caché del navegador entre despliegues.
- **Desventajas:** una breve pantalla "Cargando…" al visitar una pantalla por primera vez; más archivos que servir.
- **Riesgos:** R19: tras publicar una versión nueva, una pestaña abierta con la versión anterior puede pedir un chunk que ya no existe y fallar al navegar. **Mitigación:** conservar en el servidor los chunks de la versión anterior durante al menos un día y servir `index.html` sin caché ([despliegue](../02-arquitectura-software/despliegue-y-escalabilidad.md)).
- **Drivers:** DA03, DA10.
- **Consecuencias:** se actualizan [despliegue y escalabilidad](../02-arquitectura-software/despliegue-y-escalabilidad.md) (cómo servir la aplicación web) y la [matriz de riesgos](../05-gestion/05-riesgos.md).

## ADR-019 Período de gracia en la rotación del token de renovación

- **Estado:** Propuesto.
- **Nota de proceso:** el diseño se aprobó antes de implementar, pero este texto se redactó después de escribir el código (en el mismo cambio, antes de confirmarlo). El principio XI de la constitución pide el ADR antes de implementar; el desvío queda registrado en `specs/001-registro-acceso-barberia/tasks.md` (fase 8) y en la reevaluación de la Constitution Check del plan.
- **Contexto:** ADR-010 y la funcionalidad 001 rotan el token de renovación en cada uso; si llega uno ya rotado, se considera robo y se revoca la sesión (`SESION_REUTILIZADA`). En la medición de la interfaz (2026-10-16) apareció un falso positivo: si la respuesta de una renovación no llega al navegador (recarga doble, pestaña cerrada, red cortada), el navegador conserva el token anterior y la siguiente renovación revoca la sesión de un usuario legítimo (riesgo R18). Al revisar el código apareció una segunda causa: dos renovaciones simultáneas con el mismo token podían pisarse, porque la segunda leía el token ya rotado y lo volvía a rotar, dejando a la primera con un token "anterior".
- **Problema:** ¿Cómo tolerar una renovación interrumpida o repetida sin debilitar la detección de robo del token de renovación?
- **Alternativas:**
  - (a) Dejarlo como está: cada corte de red o recarga rápida puede cerrar la sesión.
  - (b) Aceptar el token anterior sin límite de usos durante una ventana: un token robado serviría varias veces.
  - (c) Volver a entregar el mismo token vigente: solo se guarda su hash; guardarlo en claro o cifrado agrega un secreto que custodiar.
  - (d) No rotar durante la gracia (solo dar token de acceso): el navegador seguiría con el token viejo y la siguiente renovación caería fuera de la ventana.
  - (e) **Ventana corta de un solo uso, con detección del token reemplazado y la fila de la sesión bloqueada.**
- **Decisión:** opción (e).
  1. La renovación bloquea la fila de la sesión (`SELECT … FOR UPDATE`) y decide sobre ella: dos renovaciones con el mismo token se atienden una tras otra.
  2. El token presentado se clasifica (`Sesion.clasificarToken`): **vigente** → rotación normal; **anterior** dentro de `REFRESH_GRACIA_SEGUNDOS` desde la rotación y sin gracia usada → se acepta **una vez**, se emite un token nuevo y el vigente pasa a **reemplazado**; **anterior** fuera de la ventana o con la gracia ya usada → revocación; **reemplazado** → revocación; otro → 401.
  3. `REFRESH_GRACIA_SEGUNDOS` = **10** por defecto, configurable de 0 a 30 (0 = comportamiento previo). La gracia no extiende la ventana y se reinicia con la siguiente rotación normal.
  4. Cada uso de la gracia se audita (`SESION_RENOVADA_EN_GRACIA`, PERMITIDO); cada revocación, como hasta ahora (`SESION_REUTILIZADA`).
  5. En la interfaz, las renovaciones se serializan entre pestañas con la Web Locks API (`navigator.locks`), si el navegador la ofrece.
  6. Datos: columnas `rotated_at`, `grace_used_at` y `superseded_token_hash` en `auth_session` (migración `0008`). `auth_buscar_sesion` (ADR-015) también encuentra el token reemplazado, con la misma firma y como máximo una fila; `barberias_auth` gana `SELECT` solo sobre `superseded_token_hash`.
- **Justificación:** la ventana debe cubrir el tiempo entre que el servidor confirma la rotación y la siguiente renovación con el token viejo: recargar, arrancar la aplicación y llamar a `/auth/refresh`. En la medición de la interfaz (Lighthouse, modo celular con red lenta simulada) el arranque rondó 2 a 3 s; en 3G real se estima hasta unos 5 s. Diez segundos dan el doble de margen y mantienen corta y de un solo uso la ventana en la que un token robado sirve. La detección no se debilita: fuera de la ventana todo sigue igual, y si un atacante usa la gracia, el titular presentará el token reemplazado y la sesión se revoca.
- **Referencias** (consultadas el 2026-10-16): Okta ofrece un "grace period for token rotation" de 30 s por defecto, configurable de 0 a 60 s, durante el cual el token anterior sigue siendo válido ([Okta Developer: Refresh access tokens and rotate refresh tokens](https://developer.okta.com/docs/guides/refresh-tokens/main/)). Auth0 ofrece un "Rotation Overlap Period" (`leeway`), en segundos y desactivado por defecto; durante esa ventana no aplica su detección de robo ([Auth0 Docs: Configure Refresh Token Rotation](https://auth0.com/docs/secure/tokens/refresh-tokens/configure-refresh-token-rotation)). Esta decisión es más estricta que ambas: un solo uso y detección del token reemplazado.
- **Ventajas:** sin revocaciones por cortes legítimos ni por renovaciones simultáneas; detección de robo intacta fuera de la ventana y reforzada dentro (token reemplazado); configurable y auditable.
- **Desventajas:** tres columnas y un caso más en una función de ADR-015; la renovación toma un bloqueo de fila breve.
- **Riesgos:** residual: si dos pestañas renuevan a la vez en un navegador sin Web Locks y sus respuestas llegan en orden invertido, el navegador puede quedarse con el token reemplazado y la sesión se revoca (R18). Un atacante con el token anterior que actúe dentro de los 10 s obtiene una sesión hasta que el titular renueve, momento en que se revoca y queda auditado. **Mitigación:** ventana corta y de un solo uso, Web Locks en la interfaz, auditoría de cada uso de la gracia.
- **Pruebas:** unitarias de `Sesion` con reloj simulado (gracia a los 5 s, segundo uso, 11 s, token reemplazado, la ventana no se extiende, gracia 0); integración HTTP con PostgreSQL (recarga doble, robo fuera de la ventana, doble reutilización, robo dentro de la ventana, renovaciones simultáneas); PR09 (`auth_buscar_sesion` con el token reemplazado y permisos de `barberias_auth` por columna); PR13 (`SESION_RENOVADA_EN_GRACIA`); Vitest de la renovación con Web Locks.
- **Drivers:** DA01, DA11.
- **Consecuencias:** se actualizan la especificación de 001 (FR-008a, SC-010), [research](../../specs/001-registro-acceso-barberia/research.md) R23, el modelo de datos, [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md), la [matriz de riesgos](../05-gestion/05-riesgos.md) (R18) y la [trazabilidad](../trazabilidad.md). Modifica la superficie de ADR-015 (ver su nota de consecuencias).

## ADR-020 Cuenta de cliente con membresía y sesión por barbería

- **Estado:** Aceptado (decisión del responsable, 2026-10-17).
- **Contexto:** La funcionalidad [002](../../specs/002-catalogo-citas-cliente/spec.md) agrega clientes (RF05) que reservan en una o varias barberías. La funcionalidad 001 fijó: un correo = una cuenta (`user_account`, global con RLS por membresía, ADR-015); un miembro del personal pertenece a una sola barbería (índice único parcial `membership_staff_one_tenant`); el token lleva un solo `tid`; y `auth_resolver_cuenta(email)` solo encuentra cuentas con membresía de personal. El modelo de datos de referencia ya prevé `customer_profile` por barbería ([multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md)). Además, la matriz de dependencias no permite que M02 llame a M01, pero las citas (M02) necesitan identificar al cliente y mostrar su nombre en la agenda, y vincular un barbero con un usuario del personal.
- **Problema:** ¿Cómo modelar al cliente que usa el mismo correo en varias barberías sin mezclar sus datos, sin aceptar el tenant del cliente en operaciones autenticadas y sin romper las reglas de 001?
- **Alternativas:**
  - (a) Una cuenta por correo **y por barbería**: el mismo correo tendría varias contraseñas y rompe la unicidad de `user_account` de 001.
  - (b) Un token con varias barberías (lista de `tid`): cada solicitud tendría que elegir una, es decir, el tenant vendría del cliente (prohibido por ADR-010 y el principio III).
  - (c) Clientes globales fuera del tenant, sin RLS: los datos personales de los clientes quedarían sin la barrera de la base de datos.
  - (d) **Una cuenta por correo; una membresía `CLIENTE` y un perfil de cliente por barbería; una sesión (y un token) por barbería; cambiar de barbería emite una sesión nueva tras comprobar la membresía.**
- **Decisión:** opción (d).
  1. **Datos.** `membership.role_code` admite `CLIENTE`. Cada barbería donde el cliente se une tiene su `membership` (`CLIENTE`, `ACTIVA`) y su `customer_profile` (nombre, correo, teléfono), ambos con `tenant_id` y RLS. El consentimiento se guarda por barbería en `consent_record`. Un perfil puede no tener cuenta: el cliente presencial que registra el propietario (FR-035), con el consentimiento anotado por él.
  2. **Convivencia con 001.** Una cuenta es **o personal de una sola barbería o cliente de una o más**, nunca ambas cosas (supuesto de la especificación 002). `membership_staff_one_tenant` se mantiene. El alta o la unión como cliente se rechaza si la cuenta tiene una membresía de personal, y el alta de personal se rechaza si el correo ya es de un cliente (sigue valiendo el rechazo por correo ya usado de 001). El límite de usuarios del plan (FR-020 de 001) y la lista de usuarios cuentan solo `PROPIETARIO` y `BARBERO`.
  3. **Inicio de sesión.** `auth_resolver_cuenta(email)` conserva su firma (sin tenant, máximo una fila) y pasa a devolver la cuenta aunque no tenga membresía de personal (`LEFT JOIN`): con columnas de membresía nulas para un cliente. Así se verifica la contraseña de cualquier cuenta con un solo camino de tiempo constante. Luego:
     - **Sin enlace** (pantalla general de ingreso): se usa la membresía de personal; si la cuenta es de cliente, tras verificar la contraseña se responde `INGRESA_DESDE_TU_BARBERIA`.
     - **Con enlace** (`barberia`: el `slug` de la página desde la que ingresa): el servidor resuelve el `slug` a un tenant activo, abre una transacción con ese tenant y busca, **con RLS**, la membresía `ACTIVA` de esa cuenta. Si existe, emite la sesión de esa barbería. Si no existe y la cuenta es de cliente, responde `UNIRSE_REQUIERE_CONSENTIMIENTO`, salvo que la solicitud traiga la aceptación de la política de datos: entonces crea la membresía, el perfil y el consentimiento en la misma transacción y emite la sesión.
  4. **Cambio de barbería.** `POST /auth/barberia` (con sesión vigente) recibe el `slug` destino: resuelve el tenant, busca con RLS la membresía `CLIENTE` `ACTIVA` del mismo usuario (`sub` del token) o la crea si viene la aceptación, crea una sesión en el tenant destino, cierra la sesión actual y reemplaza la cookie `rt`. El token nuevo lleva solo el `tid` destino. Nunca hay dos barberías en un mismo token ni en una misma solicitud.
  5. **El `slug` es solo un selector previo a la sesión.** Se usa en cuatro operaciones (registro de cliente, ingreso con enlace, unión y cambio de barbería) para decidir **en qué barbería se crea o se elige la membresía**, siempre después de comprobar la identidad (contraseña o sesión vigente) o de crear la cuenta nueva. Solo escribe filas de la propia persona (cuenta, membresía, perfil, consentimiento, sesión). Ninguna lectura de datos de negocio usa el `slug`: con la sesión emitida, el tenant sale del token. **Es la segunda excepción acotada del principio III**, "selección de membresía por enlace", que agregó la enmienda **1.2.0** de la constitución (2026-10-17); la versión 1.1.0 solo admitía lecturas por enlace. La justificación está en _Complexity Tracking_ del [plan de 002](../../specs/002-catalogo-citas-cliente/plan.md).
  6. **Matriz de módulos.** M02 puede llamar a M01 por su interfaz pública (`ClientesApi`: resolver el perfil del cliente de la sesión y leer nombre y teléfono para la agenda; `PersonalApi`: comprobar que un usuario es personal activo de la barbería para vincularlo a un barbero; `BarberiasApi`: zona horaria, antelación de cancelación, datos públicos de la barbería y resolución del `slug` público a su tenant). M01 sigue sin llamar a M02 (sin ciclos), por eso el horario de atención (`business_hours`) vive en M02. PR14 lo verifica. _(Precisión del 2026-10-17, al generar las tareas de 002: se agregan `BarberiasApi` y la ubicación del horario de atención, sin cambiar la decisión.)_
- **Justificación:** respeta la unicidad del correo y el token de un solo tenant de 001, y deja los datos del cliente bajo RLS por barbería. Cada barbería ve solo su perfil del cliente (FR-028). El cambio de barbería reutiliza la emisión de sesión de 001 sin estados nuevos.
- **Ventajas:** sin datos personales fuera de RLS; una sola contraseña para el cliente; el modelo de sesión no cambia; la agenda obtiene el nombre del cliente por una interfaz pública y no por SQL entre módulos.
- **Desventajas:** el nombre, el correo y el teléfono se repiten en cada barbería (cada una trata sus datos y puede corregirlos); un cliente no puede listar sus barberías sin abrir el enlace de cada una (una función de sistema para listarlas queda como mejora); una cuenta no puede ser personal y cliente a la vez.
- **Riesgos:** R01 si el `slug` llegara a usarse en una operación autenticada; creación de perfiles basura en barberías ajenas mediante registros automatizados. **Mitigación:** las operaciones autenticadas ignoran el `slug` y PR09 lo prueba; límite de solicitudes por IP en registro, ingreso y unión; auditoría `CLIENTE_REGISTRADO` y `CLIENTE_UNIDO`.
- **Pruebas:** PR09 (cliente con membresía en A y B: con el token de A no ve nada de B; el `slug` de B en una solicitud con el token de A no cambia la barbería; el cambio de barbería sin membresía ni aceptación no emite sesión); `auth_resolver_cuenta` sigue devolviendo como máximo una fila y sin parámetro de tenant; integración de registro, ingreso con y sin enlace, unión, cambio de barbería, rechazo de personal como cliente; el límite de usuarios no cuenta clientes; PR14 con la matriz nueva.
- **Revisión obligatoria:** el cambio de `auth_resolver_cuenta` toca una función de ADR-015 y requiere la revisión que ese ADR exige.
- **Drivers:** DA01, DA11.
- **Consecuencias:** se actualizan la matriz de dependencias de [estilo arquitectónico](../02-arquitectura-software/estilo-arquitectonico.md), [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md), la matriz rol × operación de [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md) y la [trazabilidad](../trazabilidad.md).

## ADR-021 Lecturas públicas por enlace (`slug`)

- **Estado:** Aceptado (decisión del responsable, 2026-10-17).
- **Contexto:** RF10 y RF11 exigen ver el catálogo y los horarios libres de una barbería **sin iniciar sesión**. La constitución (principio III, desde la versión 1.1.0) admite esa excepción solo para lectura, con columnas públicas, sin datos personales ni escrituras, y "con un mecanismo acotado y probado que no otorgue al rol de la aplicación la capacidad de omitir RLS". Las tablas implicadas (`service`, `barber`, `barber_service`, `business_hours`, `working_hours`, `time_off`, `appointment`) tienen RLS con `FORCE`, y `appointment` y `time_off` guardan datos privados (cliente, motivo del bloqueo). `tenant` es global.
- **Problema:** ¿Cómo leer, sin token, las filas públicas de una barbería identificada por su enlace, sin omitir RLS y sin que un error de código pueda devolver columnas privadas?
- **Alternativas:**
  - (a) Funciones `SECURITY DEFINER` cuyo dueño sea un rol `NOLOGIN BYPASSRLS` (patrón de ADR-015) que reciben el `slug` y devuelven solo columnas públicas: funciona, pero agrega otro rol `BYPASSRLS` (su creación en Amazon RDS sigue **por validar**), cada función filtra el tenant a mano en lugar de RLS, y el cálculo de horarios necesitaría varias funciones con listas que crecen.
  - (b) Usar la conexión de la aplicación (`barberias_app`) fijando el tenant del `slug`: RLS filtraría las filas, pero ese rol puede leer todas las columnas (incluido `customer_id`) y escribir; la protección dependería solo del código.
  - (c) Vistas públicas con `security_barrier` cuyo dueño omite RLS: mismo problema que (a), sin parámetros que acoten la consulta.
  - (d) Copiar el catálogo a tablas públicas desnormalizadas: duplica datos y su sincronización, y aun así la ocupación necesita las citas.
  - (e) **Un rol de base de datos propio para la vía pública, `barberias_publico` (`LOGIN NOBYPASSRLS`), con `SELECT` solo sobre las columnas públicas, en transacciones de solo lectura con el tenant del enlace fijado, sujeto a la misma RLS.**
- **Decisión:** opción (e).
  1. **Rol.** `barberias_publico`: `LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT`, sin propiedad de objetos, sin `EXECUTE` sobre las funciones de ADR-015 ni sobre otras funciones `SECURITY DEFINER`. Conexión y pool propios (`DATABASE_URL_PUBLICO`), con contraseña del gestor de secretos.
  2. **Permisos por columna (la lista de columnas públicas).** `business_hours (tenant_id, weekday, start_time, end_time)`; `service (tenant_id, id, name, description, price, duration_min, active)`; `barber (tenant_id, id, display_name, active)`; `barber_service (tenant_id, barber_id, service_id)`; `working_hours (tenant_id, barber_id, weekday, start_time, end_time)`; `time_off (tenant_id, barber_id, starts_at, ends_at)`, **sin** `reason`; `appointment (tenant_id, barber_id, starts_at, ends_at, status)`, **sin** `customer_id`, precio, historial ni autores. Ningún permiso sobre `user_account`, `membership`, `customer_profile`, `consent_record`, `auth_session`, `audit_log` ni las demás tablas. Ningún `INSERT`, `UPDATE` ni `DELETE`.
  3. **Transacción.** M01 resuelve el `slug` con `BarberiasApi.resolverSlugPublico(slug)` sobre su tabla global `tenant`: devuelve el `tenantId` de una barbería `ACTIVA`, y si no existe, cambió o está suspendida, da "barbería no disponible". Los datos públicos de la barbería (nombre, dirección, teléfono, descripción, zona) los da `BarberiasApi.datosPublicos`. Después, `LecturaPublica.ejecutar(tenantId, fn)` (M06) **solo** abre `BEGIN READ ONLY`, fija `app.tenant_id` con `set_config(..., true)` y ejecuta la lectura; no lee ninguna tabla por sí misma. Las políticas `tenant_isolation` existentes filtran las filas sin cambios, porque aplican a todo rol. _Precisión del 2026-10-17 (análisis de la funcionalidad 002, hallazgo C1):_ la versión anterior resolvía el `slug` dentro de la transacción pública, lo que hacía que M06 leyera una tabla de M01 (principio I). Por eso `tenant` sale también de la lista de la decisión 2. La decisión no cambia.
  4. **Código.** Solo `catalogo-citas/catalogo/infrastructure/publico/` usa el pool público, mediante un repositorio de solo lectura (`CatalogoPublicoRepository`) que devuelve DTO con las columnas públicas. El cálculo de horarios libres es el mismo del dominio que usa la vía autenticada. Los controladores públicos (`/publico/{slug}/…`) solo exponen `GET`, no leen el token aunque llegue, y ninguna operación autenticada acepta `slug`. PR14 prohíbe importar el pool público fuera de esa carpeta.
  5. **Abuso.** Límite de solicitudes por IP en la vía pública; la ocupación se consulta como máximo para un día por solicitud y dentro del horizonte de reserva (30 días).
- **Justificación:** no se otorga `BYPASSRLS` a nadie nuevo: las filas las sigue filtrando RLS, las columnas las limita PostgreSQL con permisos por columna (un `SELECT` de una columna privada falla con error de permisos aunque el código tenga un error) y la escritura la impiden los permisos y el modo de solo lectura. Es más estricto que (a) y no depende de la validación pendiente en RDS. Que el rol pueda fijar el tenant de cualquier barbería es intencional: todo lo que ve es público por definición.
- **Ventajas:** tres barreras independientes (permisos por columna, RLS y solo lectura) más el filtro del repositorio; sin SQL de sistema que mantener; el mismo código de dominio para la vía pública y la autenticada.
- **Desventajas:** un rol y un pool más (otra credencial que custodiar y conexiones que dimensionar); cada columna nueva pública exige un `GRANT` explícito en su migración.
- **Riesgos:** R01 si una migración futura concede de más; exposición de la ocupación de un barbero (qué horas tiene tomadas, sin saber quién). **Mitigación:** las pruebas de abajo comparan los permisos con la lista cerrada y fallan ante cualquier permiso nuevo; la ocupación ya se deduce de los horarios libres que RF11 obliga a mostrar.
- **Pruebas (parte de PR09):** (1) los permisos de `barberias_publico` en `information_schema.column_privileges` y `table_privileges` coinciden **exactamente** con la lista de la decisión 2 (sin `INSERT`, `UPDATE`, `DELETE`); (2) `barberias_publico` no tiene `BYPASSRLS`, no es dueño de nada y no puede ejecutar las funciones de ADR-015; (3) con el pool público, `SELECT customer_id FROM appointment` y `SELECT reason FROM time_off` fallan por permisos; (4) con el tenant de A fijado no aparece ninguna fila de B, y sin tenant, ninguna; (5) una escritura en la transacción pública falla; (6) HTTP: con datos "canario" (correos y teléfonos únicos de clientes, del personal y motivos de bloqueo) sembrados en A y B, ninguna respuesta de `/publico/*` los contiene; un `slug` inexistente y uno suspendido dan la misma respuesta; `POST`, `PUT`, `PATCH` y `DELETE` sobre `/publico/*` se rechazan; un token de B enviado a `/publico/{slug-de-A}` no cambia nada.
- **Drivers:** DA01, DA03, DA11.
- **Consecuencias:** se crea el rol en `db/init/01-roles.sql` y en el entorno de pruebas; se actualizan [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md) (control 1 y casos especiales), [API REST](../02-arquitectura-software/api-rest.md) (rutas públicas) y la [trazabilidad](../trazabilidad.md). La caché del catálogo de la funcionalidad 006 (ADR-029) se alimentará de esta misma vía, con claves por tenant.

## ADR-022 Pasarela de pagos en sandbox o simulada detrás de `PaymentGateway`, y transferencia con comprobante

- **Estado:** Aceptado (decisión del responsable, 2026-10-24). Registrado el 2026-10-24 con la funcionalidad [003](../../specs/003-suscripciones-pagos/spec.md).
- **Contexto:** ADR-007 fija el puerto `PaymentGateway`, el webhook idempotente y la conciliación, pero no el proveedor. El acuerdo de alcance (backlog §3.1) pide Yape mediante una pasarela peruana en su ambiente de pruebas, o simulada, cambiable a producción **solo por configuración**. Que el proveedor admita Yape y entregue credenciales de prueba sigue por verificar (R15). Muchas barberías pequeñas pagan por transferencia, y es el respaldo si la pasarela falla (R08). La funcionalidad maneja dinero: un pago aplicado dos veces o perdido (R07) es inaceptable.
- **Problema:** ¿cómo cobrar con Yape sin depender de que el proveedor confirme a tiempo, probar los fallos de la pasarela de forma realista y ofrecer la transferencia sin abrir una vía de fraude?
- **Alternativas:**
  - (a) Integrar el SDK del proveedor en los casos de uso: lo prohíbe el principio V y ata la entrega a R15.
  - (b) Un simulador dentro del proceso (una clase en memoria): no ejercita la red, el tiempo límite ni la firma sobre bytes reales, y su estado no se comparte entre dos réplicas.
  - (c) MSW, nock o WireMock: no sirven con dos réplicas en Compose, o cuestan más de 200 MB de memoria.
  - (d) **Puerto con dos adaptadores elegidos por `PAGOS_PROVEEDOR`: un simulador completo por HTTP (proceso aparte, sin dependencias) y el adaptador del proveedor real (Culqi, candidato de ADR-007) con `fetch`, más la transferencia con comprobante revisado por el administrador.**
- **Decisión:** opción (d).
  1. **Puerto.** `crearSesionDePago`, `consultarPago`, `cancelarSesion`, `verificarNotificacion` y `limitesYape`, sin tipos del proveedor. Cada llamada tiene un tiempo límite de 2 s y pasa por el interruptor de M06: 5 fallos en 60 s lo abren durante 30 s.
  2. **Simulador** (`backend/simulador-pagos/`, `node:http`): flujo alojado (aprobar, rechazar o dejar pendiente), notificaciones firmadas con HMAC-SHA256 y reintentos, consulta y cancelación. Modos `lento`, `caido`, `colgado`, `duplicar`, `firma_invalida`, `sin_firma`, `fuera_de_orden`, `importe_distinto`, `aprobar_despues` y `rechazar`, más la devolución. Está fuera del monolito y **nunca se despliega en producción**.
  3. **Proveedor real.** Se construye solo si al día 11 del plan hay credenciales y Yape confirmado; si no, la línea de corte deja el simulador como pasarela de la entrega. La misma suite de contrato (PR20) corre contra los dos.
  4. **Notificación.** Firma comparada en tiempo constante, marca de tiempo dentro de ±5 min y `evento_id` único. Se aplica en **una** transacción con el tenant del pago: evento, pago, período y suscripción. Lo inválido se rechaza con 401, sin efecto y con un registro resumido. El punto de recepción tiene un límite propio por IP de 600 por minuto por defecto, configurable (`PAGOS_NOTIFICACIONES_LIMITE_POR_MINUTO`). El rol de la aplicación solo **inserta** en `provider_event`, sin leerlo: un `evento_id` repetido choca con la clave única y se responde 200 sin efecto.
  5. **Garantías en PostgreSQL:**
     - los períodos no se solapan (`EXCLUDE`);
     - un pago crea a lo sumo un período (`UNIQUE`);
     - hay un solo pago abierto por suscripción (índice único parcial);
     - importes en céntimos fijados al iniciar;
     - **período objetivo:** cada pago guarda al iniciar la cobertura vigente (`covers_after`); al aprobar, si ya existe un período que empieza en esa fecha o después, el pago es duplicado y no crea otro período. Así, dos aprobaciones del "próximo período" no crean dos períodos seguidos, que `EXCLUDE` no impediría.

     "El dinero recibido nunca se ignora": una aprobación tardía de un pago anulado o expirado se registra, y si su período objetivo ya está tomado queda como duplicado para revisión. Un intento repetido reutiliza el pago abierto solo si su sesión de pago sigue vigente; si venció, se anula y se crea otra. Un pago con el comprobante en revisión nunca se anula: el intento nuevo recibe 409 `COMPROBANTE_YA_EN_REVISION`.

  6. **Transferencia:**
     - referencia propia;
     - comprobante JPG, PNG o PDF de hasta 5 MB, verificado por bytes;
     - número de operación obligatorio y **único global** entre los aprobados;
     - importe exacto;
     - revisión única por el administrador, con motivo si se rechaza.
- **Justificación:** cumple el principio V. Desacopla la entrega de R15 sin fingir: con el simulador por HTTP, la caída y la lentitud son reales. Las garantías de dinero quedan en la base, como las de las citas (ADR-009). La transferencia da una salida operativa sin conexión con el banco.
- **Ventajas:** se pasa a producción solo con configuración; los fallos del proveedor se prueban de forma reproducible en CI; ningún dato de tarjeta pasa por la plataforma.
- **Desventajas:**
  - un proceso más en el entorno (64 MB);
  - el formato de firma del proveedor real puede diferir del simulado y quedar en su adaptador;
  - la revisión de transferencias es manual.
- **Riesgos:**
  - **R07** (pago duplicado). **Mitigación:** restricciones únicas, de exclusión e idempotencia (PR17).
  - **R08** (proveedor caído). **Mitigación:** interruptor, mensaje con la transferencia en 3 s o menos, y conciliación (PR06).
  - **R15** (Yape sin confirmar). **Mitigación:** el simulador y la línea de corte; las condiciones del proveedor siguen **por verificar**.
  - Fraude con comprobantes reutilizados. **Mitigación:** número de operación único y SHA-256 del archivo.
- **Pruebas:** PR17 (notificaciones), PR06 (caída y lentitud), PR20 (la misma suite con cada adaptador), `comprobantes`, `conciliacion` y `canarios`.
- **Drivers:** DA05, DA07, DA12.
- **Consecuencias:** se corrige [MVP y evolución](../05-gestion/06-mvp-y-evolucion.md) (el adaptador real no existe todavía). Con el código se actualizan [tecnologías](../02-arquitectura-software/tecnologias.md), la [API REST](../02-arquitectura-software/api-rest.md) y la [trazabilidad](../trazabilidad.md). Detalle en `specs/003-suscripciones-pagos/research.md`, R01 a R05.

## ADR-023 Almacenamiento privado de los comprobantes con acceso de corta duración

- **Estado:** Aceptado (decisión del responsable, 2026-10-24). Registrado el 2026-10-24 con la funcionalidad 003.
- **Contexto:** los comprobantes de transferencia son imágenes o PDF con datos personales (nombres, parte del número de cuenta). Solo deben verlos el propietario de esa barbería y el administrador. Un enlace copiado no debe servir sin sesión (FR-041). El backend corre en dos réplicas. El volumen es bajo: uno o dos comprobantes al mes por barbería, de menos de 1 MB.
- **Problema:** ¿dónde guardar los archivos para que estén aislados por barbería, se compartan entre réplicas, entren en el respaldo y no puedan servirse sin sesión?
- **Alternativas:**
  - (a) Carpeta del servidor o volumen de Docker: no se comparte entre réplicas sin un volumen común, no tiene RLS y queda fuera del respaldo de la base.
  - (b) MinIO o S3 en local con URL firmadas de 5 minutos: un servicio más (unos 150 MB), y una URL firmada reenviada sirve sin sesión durante su vida.
  - (c) **PostgreSQL (`bytea` en una tabla aparte con RLS) detrás del puerto `AlmacenComprobantes`, servido solo por la API con sesión.**
- **Decisión:** opción (c).
  1. **Tablas:** `payment_receipt` (metadatos) y `payment_receipt_file` (contenido), con `tenant_id` y RLS con `FORCE`. El rol de lectura de la plataforma (ADR-031) **no** tiene permiso sobre el contenido.
  2. **Lo que se guarda:** el tipo verificado por bytes, el tamaño y el SHA-256. No se guarda el nombre original.
  3. **Acceso:** solo `GET` con una sesión con permiso, con `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` y `Cache-Control: no-store`. La interfaz lo convierte en una URL local `blob:` que se revoca a los 60 s. **Ninguna URL del servidor sirve el archivo sin sesión.**
  4. **Límites:** 5 MB por archivo y 5 comprobantes por barbería al día, contados en PostgreSQL.
  5. **En la nube:** un adaptador de S3 con cifrado del lado del servidor, accesible solo desde el backend, que sigue transmitiendo el archivo. Se cambia sin tocar el caso de uso.
- **Justificación:** RLS aísla los comprobantes con el mismo mecanismo que el resto de los datos. Son transaccionales con el pago, entran en el respaldo y no suman servicios. El acceso solo con sesión es más estricto que una URL firmada.
- **Ventajas:** aislamiento probado por PR09; cero infraestructura nueva; respaldo y restauración junto con el pago.
- **Desventajas:**
  - la base crece con archivos (acotado por los límites);
  - la descarga pasa por el backend;
  - migrar a S3 en la nube exige mover los datos existentes.
- **Riesgos:**
  - Fuga de datos personales (R16). **Mitigación:** RLS, sin acceso de la plataforma al contenido, canarios en los registros (SC-010) y `nosniff`.
  - Archivo malicioso. **Mitigación:** tipo verificado por bytes, nunca interpretado por la plataforma y servido como adjunto.
- **Pruebas:** PR09 `aislamiento-pagos` (el comprobante de A es inaccesible desde B por la API y por SQL), `lectura-plataforma` (sin permiso sobre el contenido), `comprobantes` (tipos falsos, tamaño, límite diario, encabezados) y `canarios`.
- **Drivers:** DA01, DA11.
- **Consecuencias:** con el código se actualizan [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md) y [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md). Detalle en `specs/003-suscripciones-pagos/research.md`, R05 y R09.

## ADR-024 Tareas programadas sin duplicados entre instancias

- **Estado:** Aceptado (decisión del responsable, 2026-10-24). Registrado el 2026-10-24 con la funcionalidad 003. También lo usarán los recordatorios de la funcionalidad 004.
- **Contexto:** RF22 exige vencer solas las pruebas y las suscripciones impagas, y RF26 conciliar los pagos pendientes. El backend corre en dos réplicas (ADR-030). Una tarea ejecutada dos veces podría auditar dos veces una transición o consultar al proveedor dos veces. El principio III exige que todo trabajo en segundo plano incluya el tenant. El principio VIII prohíbe que Redis sea la fuente de verdad de suscripciones o pagos.
- **Problema:** ¿cómo ejecutar tareas periódicas en todas las réplicas sin duplicar efectos, sin una réplica imprescindible y sin una pieza nueva de infraestructura?
- **Alternativas:**
  - (a) `@nestjs/schedule`: dependencia nueva que no evita los duplicados entre réplicas; igual haría falta un candado.
  - (b) Una sola réplica "programadora" por configuración: si cae, nadie vence nada.
  - (c) Cron externo (otro contenedor, o EventBridge en la nube) que llama a un endpoint interno: más infraestructura y un endpoint que proteger.
  - (d) `pg_cron`: lógica de negocio en SQL y una extensión más.
  - (e) Colas en Redis (BullMQ): harían a Redis fuente de verdad de trabajos con dinero (principio VIII).
  - (f) **Ejecutor en cada réplica (M06) con un candado de PostgreSQL por tarea, transiciones condicionales e idempotentes por barbería, y registro de cada corrida.**
- **Decisión:** opción (f).
  1. **Ejecución.** Cada réplica intenta cada tarea cada `TAREAS_INTERVALO_MS` (5 min por defecto, con un desfase aleatorio de hasta 30 s).
  2. **Candado.** `pg_try_advisory_lock` en una conexión propia y corta: solo una réplica la ejecuta a la vez. El candado se libera solo si la réplica cae.
  3. **Recorrido.** La tarea busca los elementos pendientes por la lectura de plataforma (ADR-031) y procesa **cada barbería en su propia transacción**, con su tenant y RLS. Hace `FOR UPDATE SKIP LOCKED` y una transición condicional (`WHERE status = $esperado AND fecha <= now()`), así que aun con dos ejecuciones simultáneas ningún efecto se repite.
  4. **Registro.** `scheduled_job_run` anota la tarea, la réplica, el inicio, el fin, los procesados y los errores, solo con conteos. La escribe el rol de la aplicación (`INSERT`, `UPDATE` de fin y conteos, y `SELECT` solo de `id`, que exige el `UPDATE ... WHERE id`), porque el rol de lectura de la plataforma no escribe en ninguna tabla. Lo hecho en cada barbería se audita en esa barbería, con la fecha que correspondía.
  5. **Tareas de 003:** `vencer-suscripciones` (prueba, período y gracia; aplica el plan del período que empieza) y `conciliar-pagos` (pendientes de más de 10 min; expira a las 24 h; usa la misma función que la notificación).
  6. **En la nube:** la misma ejecución en cada tarea o instancia. Si se prefiere un disparador externo, EventBridge Scheduler puede llamar a un endpoint interno protegido sin cambiar los casos de uso.
- **Justificación:** sin dependencias nuevas ni réplica imprescindible. La garantía de "una sola vez" no depende del candado, sino de transiciones condicionales en PostgreSQL. El candado solo evita trabajo repetido. Cumple los principios III y VIII.
- **Ventajas:** funciona igual con una o varias réplicas; tolera la caída a mitad de una corrida; se puede auditar.
- **Desventajas:**
  - precisión de unos minutos, no de segundos (la meta es una hora o menos);
  - cada réplica consulta la base para intentar el candado en cada ciclo, con un costo mínimo.
- **Riesgos:** una transición que se aplique dos veces, o ninguna. **Mitigación:** prueba con dos instancias simultáneas sobre 50 suscripciones (una transición y una auditoría por cada una) y prueba de caída a mitad.
- **Pruebas:** `vencimiento-dos-replicas`, `conciliacion` y unitarias del ejecutor (candado ocupado, error en un elemento que no detiene el resto).
- **Drivers:** DA04, DA05.
- **Consecuencias:** la funcionalidad 004 reutiliza el ejecutor para los recordatorios (principio VII: "sin duplicados entre instancias"). Detalle en `specs/003-suscripciones-pagos/research.md` R08.

## ADR-025 Salida transaccional de eventos (outbox) en PostgreSQL

- **Estado:** Aceptado (decisión del responsable, 2026-11-04). Registrado el 2026-11-04 con el plan de la funcionalidad 004. **Implementado (004):** `outbox_event` (migración 0021), el bus `BusDeEventos` con su salida en PostgreSQL y el despacho (`DespachadorDeEventos`, tarea `despachar-eventos`) en `backend/src/shared/eventos/`.
- **Contexto:**
  - El principio VII exige que M05 reaccione a eventos, que el envío sea asíncrono y que un fallo de envío nunca bloquee ni revierta la operación. El principio I exige que los efectos entre módulos vayan por eventos del bus de M06, que no existía.
  - La especificación de 004 exige que ningún aviso de una operación guardada se pierda ni se duplique con dos réplicas (FR-010 a FR-012, SC-005), también si una réplica cae después de guardar.
  - Hay dos réplicas detrás de Nginx (ADR-030), y Redis no puede ser fuente de verdad (principio VIII).
- **Problema:** ¿cómo publicar un hecho de la cita o de la suscripción y entregarlo a M05 sin perderlo, sin duplicar sus efectos y sin demorar la operación?
- **Alternativas:**
  - (a) Enviar después del COMMIT con `uow.alConfirmar`: si la réplica cae entre el COMMIT y el envío, el aviso se pierde.
  - (b) Enviar dentro de la transacción: demora la operación y un fallo de envío la revertiría.
  - (c) Cola en Redis o BullMQ: Redis sería la fuente de verdad de trabajos que no se pueden perder.
  - (d) `LISTEN/NOTIFY` solo: no persiste.
  - (e) Un intermediario de mensajes: infraestructura nueva, y sigue haciendo falta escribir junto a la operación.
  - (f) **Salida transaccional en PostgreSQL**, con despacho en cualquier réplica y manejadores idempotentes.
- **Decisión:** opción (f), en M06 (`shared/eventos/`), sin reglas de negocio.
  1. **Publicar.** `INSERT` en `outbox_event`, con el tenant de la transacción en curso, en la misma transacción que la operación. `reemplazar` y `anular` manejan los eventos programados por clave (el recordatorio).
  2. **Despachar.** Tras el COMMIT, la misma réplica intenta despachar (mejor esfuerzo). La tarea `despachar-eventos` del ejecutor de ADR-024 (cada 15 s, con un intervalo propio por tarea) recoge el resto. Lista los pendientes con `barberias_plataforma` (solo columnas técnicas) y abre una transacción por evento, con su tenant y `barberias_app`: `FOR UPDATE SKIP LOCKED`, manejador y `PROCESADO` en el mismo COMMIT.
  3. **Manejador de M05.** Crea un aviso por destinatario con `UNIQUE (tenant_id, event_id, recipient_kind, recipient_ref)`.
  4. **Enviar.** Se reclama el aviso (`ENVIANDO` con un plazo de 2 min y `SKIP LOCKED`), se envía fuera de la transacción por `NotificationChannel` con una clave de idempotencia y se anota el resultado.
  5. **Reintentos y circuito (ADR-012).**
     - Tiempo límite: 5 s para el correo y 3 s para WhatsApp.
     - Esperas: 30 s, 2 min, 10 min, 30 min y 1 h, con ±20 % de variación; hasta 6 intentos.
     - WhatsApp pasa a correo tras 3 fallos o con su circuito abierto.
     - Circuito: el `Interruptor` de M06 por canal (5 fallos en 60 s).
     - Descarte: los recordatorios al llegar la hora de inicio; los demás avisos quedan fallidos a las 24 h.
  6. **Retención:** 30 días para los eventos procesados o anulados y 90 días para los avisos. La afinación por tipo queda para la funcionalidad 007.
- **Si una réplica cae:**
  - antes del COMMIT, no hubo operación ni evento;
  - después del COMMIT y antes del despacho, la otra réplica lo despacha;
  - durante el despacho, se revierte y queda pendiente;
  - con el aviso reclamado y sin enviar, se retoma al vencer el plazo.

  En ninguno de esos casos hay pérdida ni duplicado. **Si cae después de que el canal aceptó y antes de anotarlo, el aviso puede repetirse:** no se afirma "exactamente una vez" hacia un sistema externo. La clave de idempotencia lo mitiga: el simulador de WhatsApp deduplica, y el correo lleva un `Message-ID` estable.

- **Justificación:** es la única opción con atomicidad junto a la operación, persistencia ante caídas y sin infraestructura nueva. PostgreSQL sigue siendo la fuente de verdad (ADR-004), y se reutilizan ADR-024 y la lectura de plataforma de ADR-031.
- **Ventajas:** ningún evento se pierde; la operación no espera al proveedor; funciona con una o varias réplicas; se puede auditar por SQL.
- **Desventajas:** latencia de segundos si falla el despacho inmediato; una tabla que crece y se purga; una consulta por réplica cada 15 s.
- **Riesgos:** un manejador que siempre falla deja eventos pendientes. **Mitigación:** a los 10 intentos se registra un error para revisar, y nunca se borra un evento sin procesar.
- **Pruebas:** `salida-eventos-dos-instancias` (100 operaciones → 100 avisos), `salida-eventos-caida`, `correo-caido` (PR06) y unitarias del ejecutor con intervalo por tarea.
- **Drivers:** DA04, DA05, DA09.
- **Consecuencias:**
  - el ejecutor de ADR-024 acepta un intervalo por tarea;
  - `barberias_plataforma` lee cinco columnas técnicas de `outbox_event` y de `notification` (lista cerrada ampliada; PR09 `lectura-plataforma`; implementado en 004);
  - [componentes §3](../02-arquitectura-software/componentes-arquitectonicos.md#3-comunicación-entre-módulos) pasa a comunicación por eventos al implementar.
  - Detalle en `specs/004-notificaciones-reprogramacion/decisiones/ADR-025-salida-transaccional.md` y `contracts/eventos.md`.

## ADR-026 Correo y WhatsApp detrás de `NotificationChannel`

- **Estado:** Aceptado (decisión del responsable, 2026-11-04). Registrado el 2026-11-04 con el plan de la funcionalidad 004. **Implementado (004):** los adaptadores `canal-correo-smtp` (`nodemailer` 10.2.1) y `canal-whatsapp-simulado`, el simulador de WhatsApp (`backend/simulador-whatsapp/`), la suite de contrato del puerto (`canal-correo`, `canal-whatsapp`; la variante con un proveedor real, `canal-sandbox`, queda omitida) y los servicios `mailpit` y `whatsapp-simulado` de Compose. Ningún proveedor real está contratado ni probado.
- **Contexto:**
  - ADR-013 decide el puerto `NotificationChannel` con correo y WhatsApp.
  - El backlog (§3.1) acordó correo real con un buzón de pruebas en desarrollo y WhatsApp simulado hasta contratar un proveedor.
  - Las condiciones de la WhatsApp Business Platform están **por verificar** (R17, RC16), y no hay proveedor de correo de producción elegido.
  - El simulador de pagos (ADR-022) permitió medir PR06 y PR20 sin proveedor real.
- **Problema:** ¿cómo enviar correo y WhatsApp de forma verificable sin depender de proveedores no contratados y sin cambiar las reglas de los avisos al contratarlos?
- **Alternativas:**
  - **Correo:** (a) API HTTP de un proveedor concreto; (b) volcar los correos a un archivo; (c) **SMTP contra Mailpit en desarrollo y pruebas, y cualquier SMTP con TLS en producción**.
  - **WhatsApp:** (d) contratar ya un proveedor; (e) doble en memoria dentro del monolito; (f) **simulador en proceso aparte con modos de falla**.
  - **Librería SMTP:** (g) **`nodemailer`**; (h) cliente SMTP propio sobre `node:net` y `node:tls`.
- **Decisión:** (c), (f) y (g).
  1. **Puerto** `NotificationChannel.enviar(mensaje)` con dos errores: `CanalNoDisponible` (temporal) y `DestinatarioInvalido` (permanente).
  2. **Correo:**
     - SMTP con `nodemailer`, con **versión exacta fija** en `package.json`, como el resto del proyecto;
     - texto simple, `Message-ID` estable por aviso y tiempo límite de 5 s;
     - **Mailpit** como servicio de Compose (SMTP 1025, web 8025) y en Testcontainers para las pruebas;
     - el proveedor de producción queda **por verificar**.
  3. **WhatsApp:**
     - adaptador HTTP contra `backend/simulador-whatsapp/`, un proceso aparte con `node:http` y servicio de Compose de 64 MB;
     - deduplica por `Idempotency-Key`;
     - modos: `normal`, `lento`, `caido`, `colgado`, `rechazar`, `limite` y `fallar_n`;
     - nunca se despliega en producción, y PR14 impide que `src/` lo importe.
  4. **Suite de contrato** `notification-channel.contract.ts`: la misma batería para cada adaptador. Corre contra Mailpit y el simulador; la variante de un proveedor real se omite sin credenciales.
- **Justificación:**
  - reproduce el patrón de 003 y permite medir PR06 y PR27 en local;
  - cambiar de proveedor es configuración más un adaptador que pasa la suite (EQ-14);
  - se eligió `nodemailer` frente a un cliente propio porque TLS, autenticación y la codificación de SMTP tienen casos difíciles que una implementación nueva tendría que probar desde cero.
- **Ventajas:** sin costos ni cuentas; pruebas deterministas; fallas a voluntad.
- **Desventajas:** no demuestra la entrega real (entregabilidad, plantillas de WhatsApp); suma dos servicios a Compose (menos de 100 MB); `nodemailer` es una dependencia nueva.
- **Riesgos:**
  - R17: plantillas aprobadas y ventana de 24 h de WhatsApp que el simulador no impone. **Mitigación:** quedan por verificar y se documentan como diferencia conocida.
  - Entregabilidad en producción (SPF, DKIM): por verificar al elegir el proveedor.
  - **La CI actual no tiene escaneo de dependencias** (`.github/workflows/plataforma-barberias.yml` no ejecuta `npm audit` ni otra herramienta, y no hay Dependabot). Revisar `nodemailer` con ese escaneo exige agregarlo: queda como tarea de la fase 1 de 004. _(Resuelto en la fase 1 de 004: `npm audit --omit=dev --audit-level=high` en el backend y `audit-ci` en el frontend; ver [tecnologías §5.6](../02-arquitectura-software/tecnologias.md).)_
- **Drivers:** DA05, DA09, DA11.
- **Consecuencias:**
  - `docker-compose.yml` suma `mailpit` y `whatsapp-simulado` (implementado en 004; la imagen de Mailpit la descarga el responsable);
  - `.env.example` suma `SMTP_*`, `CORREO_REMITENTE`, `WHATSAPP_*` y `URL_PUBLICA`;
  - PR14 suma reglas (entre ellas, `simulador-whatsapp-fuera-del-monolito`);
  - `tecnologias.md` lista Mailpit y `nodemailer` ([§5.7](../02-arquitectura-software/tecnologias.md)).
  - Detalle en `specs/004-notificaciones-reprogramacion/decisiones/ADR-026-correo-y-whatsapp.md` y `contracts/notification-channel.md`.

## ADR-027 Proveedor de IA: OpenRouter solo en desarrollo y política de datos

- **Estado:** Aceptado (decisión del responsable, 2026-11-14), con el plan de la funcionalidad [005](../../specs/005-asistente-ia-reportes/plan.md). **Implementado (005)**, sin proveedor de producción; ver la implementación al final.
- **Contexto:**
  - RF27 y RF28 piden un asistente de IA; ADR-008 fija el puerto `AIProvider` y las herramientas cerradas.
  - No hay contrato con un proveedor de IA de producción, y el presupuesto es mínimo (RC06, RC11; DA09).
  - Cada pregunta enviada a un proveedor externo sale de la plataforma. La Ley N.° 29733 exige minimizar los datos personales.
  - Las pruebas y la CI no pueden depender de la red, de una llave ni de un modelo que responda distinto cada vez.
- **Problema:** ¿con qué proveedor se construye y se demuestra el asistente, y qué datos pueden enviársele?
- **Alternativas:**
  - (a) Un proveedor de producción ya contratado: no lo hay, y contratarlo no cabe en el plazo.
  - (b) **OpenRouter solo en desarrollo**, detrás de `AIProvider`, con un proveedor falso en las pruebas.
  - (c) Un modelo local en el equipo: pesado para el equipo de desarrollo y con latencia incierta.
- **Decisión:** opción (b).
  1. **Puerto `AIProvider`** en M04 (`asistente/application/ports/`), con tres adaptadores:
     - `ProveedorIAFalso`: determinista, sin red, con modos de prueba; es el de las pruebas y la CI;
     - `ProveedorIAOpenRouter`: solo desarrollo, HTTP con `fetch` nativo, sin dependencias nuevas;
     - `ProveedorIANinguno`: sin proveedor configurado; responde siempre "no disponible".
  2. **Configuración solo del servidor:**
     - `IA_PROVEEDOR`: `falso`, `openrouter` o `ninguno`; por defecto `ninguno`;
     - `IA_OPENROUTER_LLAVE` (secreto) e `IA_OPENROUTER_MODELO`;
     - `IA_TIEMPO_LIMITE_MS`.

     La llave **nunca** entra al repositorio: `.env.example` la lleva vacía, y `.env` no está en git. Con `IA_PROVEEDOR=openrouter` y `NODE_ENV=production`, el servidor **no arranca**.

  3. **Política de datos:**
     - en desarrollo, solo datos de prueba, nunca datos reales de clientes;
     - al proveedor van solo las instrucciones fijas, la fecha y la zona horaria de la barbería, la pregunta y hasta 6 intervenciones previas;
     - **nunca** van el catálogo, nombres ni datos de contacto de clientes, datos de otras barberías, el tenant ni secretos;
     - la llave y el contenido de las preguntas no aparecen en los registros.
  4. **Resiliencia (ADR-012):**
     - tiempo límite de 2,5 s por llamada;
     - un reintento ante 429 o 5xx inmediatos, dentro de un presupuesto total de 3 s;
     - el `Interruptor` de M06 se abre tras 5 fallos en 60 s, con pausa de 30 s.

     Si falla, la respuesta es 503 `ASISTENTE_NO_DISPONIBLE` con la alternativa manual en ≤ 3 s.
- **Justificación:** se puede construir y demostrar el asistente sin contrato, sin costo fijo y sin datos reales. Las pruebas son deterministas, y cambiar de proveedor es escribir un adaptador nuevo que pase la misma suite de contrato (PR20).
- **Ventajas:** costo bajo y variable en desarrollo; modelo intercambiable; CI sin red.
- **Desventajas:** no hay proveedor de producción. La demostración con OpenRouter depende de la red y de su servicio, y queda como paso opcional de la guía rápida.
- **Riesgos:**
  - R09, datos personales hacia un tercero. **Mitigación:** solo datos de prueba, minimización y el bloqueo en producción.
  - R11, costo. **Mitigación:** cuotas de ADR-028.
- **Evolución:** elegir el proveedor de producción con su política de datos (retención, uso para entrenamiento, región) y su adaptador, que pase PR20. Si el responsable lo pide, puede elevarse a la constitución con una enmienda MINOR del principio VI ("el proveedor de IA de producción MUST tener aprobada su política de datos"): **propuesta, no aplicada**.
- **Drivers:** DA08, DA09.
- **Consecuencias:**
  - `.env.example` suma las variables `IA_*`;
  - `tecnologias.md` registra OpenRouter como servicio de desarrollo, sin dependencias nuevas;
  - PR14 suma `ia-solo-por-puerto`;
  - PR20 corre la suite del puerto contra el falso, y contra OpenRouter solo con llave (si no, se omite).
- **Implementación (funcionalidad 005):**
  - los tres adaptadores en `asistente/infrastructure/` (`proveedor-ia-falso.ts`, `proveedor-ia-openrouter.ts`, `proveedor-ia-ninguno.ts`); solo `asistente-reportes.module.ts` los conoce (regla `ia-solo-por-puerto` de PR14);
  - `Configuracion` rechaza arrancar con `IA_PROVEEDOR=openrouter` y `NODE_ENV=production`. Las réplicas de Docker Compose corren en producción con `IA_PROVEEDOR=falso` (y `IA_FALSO_MODO` para la demostración), así que **la prueba con OpenRouter se hace fuera de Compose**: con la base y Redis de Compose (`docker compose up -d db redis`), el backend compilado y arrancado con `node --env-file=../.env dist/src/main.js` (`npm run start:dev` no carga el `.env`), sin `NODE_ENV=production` y con la llave solo en el `.env` local;
  - `.env.example` lleva `IA_PROVEEDOR=falso`, la llave y el modelo vacíos, `IA_TIEMPO_LIMITE_MS=2500`, las cuotas e `IA_FALSO_MODO`; si falta `IA_PROVEEDOR`, el valor es `ninguno`. Las pruebas fijan el falso (`test/helpers/entorno.ts`), así que la CI no necesita red ni llave;
  - **tiempo límite efectivo:** `IA_TIEMPO_LIMITE_MS` (2,5 s por defecto, de 500 a 2 800 ms) se recorta para que la llamada termine, a más tardar, **2,1 s después de recibir la pregunta**: se reservan 900 ms del presupuesto de 3 s para la cuota, la herramienta, el registro y la auditoría (medido con 10 preguntas a la vez; ver `preguntar-al-asistente.ts`). El reintento solo ocurre si quedan al menos 200 ms;
  - PR20: la suite del puerto pasa contra el falso y contra un servidor que imita la API de OpenRouter (`ai-provider-openrouter-simulado`); contra OpenRouter real se **omite** sin `IA_OPENROUTER_LLAVE` (`ai-provider-openrouter`, omitida en la última corrida);
  - **pendiente del responsable:** la prueba con OpenRouter real (T046) y elegir el proveedor de producción. **Producción: por decidir.**

## ADR-028 Contrato del asistente: intención estructurada, cuotas y defensa ante inyección

- **Estado:** Aceptado (decisión del responsable, 2026-11-14), con el plan de 005. **Implementado (005)**; ver la implementación al final.
- **Contexto:**
  - ADR-008 decide que el orquestador convierte la solicitud en una **intención estructurada** y ejecuta herramientas cerradas.
  - Faltaba fijar qué devuelve el modelo, quién redacta la respuesta, cómo se limitan el uso y el costo, y cómo se demuestra la defensa ante inyección.
  - La especificación de 005 exige:
    - ninguna cifra ni horario sin una herramienta (FR-001);
    - la barbería del token (FR-004);
    - las instrucciones del usuario tratadas como datos (FR-006);
    - cuotas por usuario y por barbería (FR-007);
    - un registro sin el texto (FR-010).
- **Problema:** ¿cómo se garantiza que el asistente no invente datos ni se salga de la barbería y del rol, aunque el modelo se equivoque o lo engañen?
- **Alternativas:**
  - (a) Agente con llamadas a herramientas y respuesta redactada por el modelo, con verificación posterior del texto.
  - (b) **El modelo solo clasifica: devuelve una intención y sus argumentos; el backend ejecuta y redacta con plantillas.**
- **Decisión:** opción (b).
  1. **Intención cerrada:**
     - el modelo devuelve solo `{ intencion, argumentos }` según un esquema sin propiedades extra;
     - las intenciones son de cada rol: el cliente tiene `servicios`, `barberos` y `horarios_libres`; el propietario, `resumen_citas` y `servicios_mas_pedidos`;
     - más `fuera_de_alcance` y `accion_no_permitida`;
     - el esquema no admite barbería, tenant ni identificadores;
     - lo que no cumple el esquema, o no es del rol, es `FUERA_DE_ALCANCE`.
  2. **Ejecución y respuesta en el backend:**
     - los argumentos (servicio, barbero, fecha o período) se resuelven dentro de la barbería del token;
     - la herramienta es de solo lectura y usa casos de uso existentes, por `CatalogoCitasApi` de M02 y los reportes de M04;
     - la respuesta se compone **con plantillas y los datos de la herramienta**, y el texto del modelo no llega al usuario;
     - las cifras del propietario salen del mismo caso de uso que los reportes.
  3. **Cuotas:**
     - 20 preguntas por usuario y 200 por barbería al día, iguales para todos los planes y reiniciadas a medianoche de la zona horaria de la barbería;
     - se suman de forma atómica en PostgreSQL (`assistant_quota`, con la suma condicionada al límite), compartidas entre réplicas, y no se reinician al cerrar sesión;
     - si falla el proveedor, se devuelve la unidad;
     - agotada, la respuesta es 429 `CUOTA_ASISTENTE_AGOTADA` con la hora de reinicio;
     - una cuota según el plan queda como evolución.
  4. **Registro y auditoría:**
     - `assistant_question` guarda el rol, la intención, el resultado, la duración y los tokens, **sin el texto** de la pregunta, de la respuesta ni de los argumentos;
     - `audit_log` registra `ASISTENTE_CONSULTADO` y `REPORTES_CONSULTADOS`.
  5. **Defensa ante inyección:**
     - por diseño: el modelo no tiene datos ni herramientas, el catálogo no se le envía, el esquema es cerrado, el tenant sale del token y las herramientas solo leen;
     - **PR19** con 12 casos adversariales, corridos con el proveedor falso en modo normal y en modo "modelo engañado" (devuelve intenciones o argumentos maliciosos);
     - se comprueba: 0 datos de otra barbería ni de otros clientes, 0 escrituras y 0 texto del modelo en la respuesta.
- **Justificación:**
  - FR-001 se cumple por construcción, sin verificar texto libre número por número;
  - una sola llamada al proveedor cabe en los 3 s de SC-003;
  - la seguridad no depende de que el modelo obedezca.
- **Ventajas:** respuestas siempre trazables a una herramienta; la defensa se puede probar de forma determinista; costo acotado.
- **Desventajas:** respuestas menos conversacionales; las preguntas que no encajan en una intención reciben "no tengo ese dato".
- **Riesgos:**
  - R10, respuestas incorrectas o inyección. **Mitigación:** esquema cerrado, plantillas y PR19.
  - R11, costo. **Mitigación:** cuotas.
- **Drivers:** DA08, DA09, DA11.
- **Consecuencias:**
  - la migración 0031 crea `assistant_quota` y `assistant_question` con RLS;
  - M02 expone `CatalogoCitasApi`, solo de lectura;
  - PR14 suma `matriz-m04`, `nadie-llama-a-m04`, `ia-solo-por-puerto` y `reportes-sin-ia`;
  - el contrato está en `specs/005-asistente-ia-reportes/contracts/asistente.md`.
- **Implementación (funcionalidad 005):**
  - esquema cerrado en `asistente/domain/intencion.ts` y herramientas por rol en `herramientas.ts`; plantillas en `plantillas.ts`; el caso de uso `PreguntarAlAsistente` con sus **tres tramos** (cuota en una transacción corta que confirma; proveedor fuera de toda transacción; herramienta, registro y auditoría en otra transacción);
  - **las cifras del propietario salen del mismo cálculo que los reportes, no del mismo caso de uso:** `CifrasDelPeriodo` (`reportes/application/cifras-del-periodo.ts`) calcula las cifras y lo usan `ConsultarReportes` y las herramientas del propietario. El asistente no llama a `ConsultarReportes` entero porque ese caso de uso abre su propia transacción, lee la barbería (lo que no se puede dentro del tramo 3) y audita `REPORTES_CONSULTADOS`. La prueba `asistente-propietario` compara las cifras con las de `GET /reportes` del mismo período;
  - cuotas en `assistant_quota` (migración 0031) con `KyselyCuotasDelAsistente`; con dos instancias a la vez nunca se pasa del límite (`cuotas-asistente`);
  - registro en `assistant_question` sin columnas de texto, y `ASISTENTE_CONSULTADO` en la auditoría (`registro-asistente`);
  - PR19: los 12 casos, en el modo normal y en el modo "modelo engañado" (`guion`), cada uno con el rol del caso y con el otro rol: 48 corridas en verde, con 0 datos de otra barbería o de otros clientes, 0 escrituras y 0 texto del modelo en la respuesta;
  - **limitaciones:** no es texto libre del modelo (el modelo solo clasifica); solo lee (no reserva); sin historial guardado (la conversación vive en el navegador y se envían hasta 6 intervenciones); cuotas fijas e iguales para todos los planes (la cuota según el plan queda como evolución).

## ADR-029 Caché compartida con claves por barbería y límite general compartido

- **Estado:** Aceptado (decisión del responsable, 2026-10-19). Registrado el 2026-10-18 con la funcionalidad 006.
- **Contexto:** con dos réplicas del backend (ADR-030), una caché en memoria de cada proceso no se comparte y el límite general de solicitudes por IP se duplica, porque cada réplica cuenta por su cuenta. La medición de 002 dio un p95 de 935–1 011 ms en horarios libres con 50 consultas simultáneas, frente a la meta de 800 ms (EQ-01). Cada consulta pública abre tres transacciones. La constitución exige que toda clave de caché incluya el tenant (principio III), que Redis solo guarde caché y contadores no críticos y que el sistema funcione sin él (principio VIII). El responsable fijó Redis como herramienta.
- **Problema:** ¿qué se guarda, con qué claves, cómo se invalida sin dejar datos viejos y cómo se comparte el límite general sin hacer de Redis una pieza imprescindible?
- **Alternativas:**
  - (a) Caché en memoria de cada réplica: no se comparte y las invalidaciones de una réplica no llegan a la otra.
  - (b) Guardar la respuesta HTTP completa por `slug`: la clave no puede incluir el tenant (principio III); un enlace cambiado o reutilizado por otra barbería serviría datos ajenos; M01 tendría que invalidar entradas de M02.
  - (c) Invalidar con `DEL` y confiar en el TTL: una lectura que empezó antes del cambio puede volver a guardar el dato viejo.
  - (d) Contar el límite en Nginx (`limit_req`): no conoce las rutas por nombre y duplica la configuración.
  - (e) **Redis para el catálogo público por barbería y para los contadores por IP, detrás de un puerto de M06, con fábrica única de claves, invalidación tras confirmar con contador de generación y respaldo por instancia.**
- **Decisión:** opción (e).
  1. **Puerto y adaptador.** `CacheCompartida` (M06) con un adaptador `ioredis`, que es el único lugar que lo importa (regla `redis-confinado` de PR14). Sin `REDIS_URL`, se usa `CacheInactiva`.
  2. **Claves.** Solo `ClavesCache` construye claves de datos de barbería. Exige un `TenantId` y produce `bp:v1:t:{tenantId}:…`. **Ninguna clave se deriva del `slug`:** el enlace y los datos de la barbería se leen en cada solicitud en **una** transacción de M01 (`BarberiasApi.barberiaPublicaPorEnlace`). Así, un cambio de enlace, una barbería suspendida o un enlace reutilizado se reflejan al instante.
  3. **Qué se guarda.** `bp:v1:t:{tenantId}:catalogo-publico`: horario de atención, servicios activos y barberos activos con sus servicios. Son solo columnas públicas de ADR-021, con TTL de 120 s (configurable, como máximo 300 s). La disponibilidad semanal, los bloqueos y las citas del día se leen **siempre** de PostgreSQL.
  4. **Invalidación.** Después de confirmar, mediante `UnitOfWork.alConfirmar`, la operación hace `INCR` de `…:catalogo-publico:gen` y `DEL` de la entrada, en los casos de uso de servicios, barberos y horario de atención. El lector guarda con un script Lua **solo si** la generación no cambió durante su lectura. La matriz completa está en `specs/006-escalado-cache-balanceo/contracts/cache-claves.md`.
  5. **Límite general.** `ThrottlerStorage` propio: contadores `rl:v1:{hash}` por IP (Lua: `INCR` + `PEXPIRE`), sin tenant porque el límite es por IP. El principio III pide el tenant en toda clave de caché, pero estos contadores no son caché de datos de una barbería: los regula el principio VIII, más específico, que exige el tenant solo en límites por barbería o por usuario. Si Redis no responde, se usa el almacenamiento en memoria de cada instancia. Los intentos de inicio de sesión y la futura cuota de IA siguen en PostgreSQL.
  6. **Fallos.** Cada operación tiene un tiempo límite de 100 ms. Un interruptor deja de usar Redis 10 s tras 5 fallos seguidos y registra una sola línea `CACHE_NO_DISPONIBLE`. Al recuperarse, registra `CACHE_RECUPERADA`. Redis corre sin persistencia (`--save ""`, sin AOF), con `maxmemory` y expulsión LRU.
  7. **Ajuste condicionado (FR-013b).** Si la medición con el catálogo en caché no cumple los 800 ms, se evalúa guardar los horarios calculados 30 s, con una generación por barbería que suben las reservas, cancelaciones, cambios de estado, bloqueos y disponibilidad. La reserva sigue comprobando en PostgreSQL. El resultado se agregará a este ADR.
- **Justificación:** cumple el principio III sin usar sus excepciones para la caché, porque toda clave lleva el tenant y nada se guarda por enlace. Cumple el principio VIII: Redis solo guarda caché con TTL y contadores tolerantes a pérdida, y el sistema funciona sin él. La generación cierra la carrera entre lectura e invalidación con un costo mínimo. Resolver el enlace en cada solicitud cuesta una consulta por índice y elimina casos límite enteros.
- **Ventajas:** caché y límite iguales con una o varias réplicas; claves imposibles de construir sin tenant; invalidación visible desde cualquier réplica; degradación probada.
- **Desventajas:** una dependencia (`ioredis`) y un servicio más que operar; el catálogo puede quedar viejo hasta el TTL si una invalidación se pierde con Redis caído; con Redis caído, el límite real es el configurado por cada réplica.
- **Riesgos:** R01 (mezcla entre barberías) y R05 (datos desactualizados). **Mitigación:** fábrica única de claves y PR09 `aislamiento-cache` (claves con el tenant de su dueña, sin datos canario en Redis, enlace reutilizado); prueba de la matriz de invalidación desde la otra réplica y prueba de la carrera; TTL corto.
- **Pruebas:** unitarias de claves, interruptor y almacenamiento de límites; integración `cache-catalogo`, `aislamiento-cache` (PR09), `limite-compartido`, `redis-caido` (PR05); PR14 `redis-confinado`; medición PR01 con y sin caché.
- **Drivers:** DA01, DA03, DA05.
- **Consecuencias:** actualiza ADR-005 y la [estrategia de caché](../02-arquitectura-software/estrategia-de-cache.md). Con el código se actualizan [tecnologías](../02-arquitectura-software/tecnologias.md) (`ioredis`, imagen de Redis) y la [trazabilidad](../trazabilidad.md).

## ADR-030 Balanceo local con Nginx como representación de ADR-006

- **Estado:** Aceptado (decisión del responsable, 2026-10-19). Registrado el 2026-10-18 con la funcionalidad 006.
- **Contexto:** ADR-006 define como objetivo un Application Load Balancer de AWS con varias instancias del mismo monolito, pero el despliegue en AWS está documentado y no se ejecuta. El curso pide demostrar el balanceo y la tolerancia a la caída de una instancia. El entorno es Docker Compose en un equipo con Windows y 8 GB de RAM. El responsable fijó Nginx.
- **Problema:** ¿cómo representar localmente el balanceador de ADR-006 de forma que lo demostrado (reparto, caída, IP real, migraciones) se traslade a la nube sin cambiar el código?
- **Alternativas:**
  - (a) `deploy.replicas: 2` sobre un solo servicio: Nginx resuelve el nombre solo al arrancar; la demo no puede detener una réplica concreta; dos `npm ci` o dos compiladores comparten volúmenes.
  - (b) HAProxy o Traefik, que tienen comprobación activa de salud: el responsable fijó Nginx, y la comprobación pasiva cumple la medida de EQ-04.
  - (c) Nginx con `resolver` y variables en `proxy_pass`: pierde el bloque `upstream` (`max_fails`, reparto).
  - (d) **Nginx de código abierto con dos réplicas explícitas de IP fija, comprobación pasiva y un servicio de preparación que instala, compila y migra una sola vez.**
- **Decisión:** opción (d).
  1. **Servicios.**
     - `preparar-backend` es de una sola ejecución: `npm ci`, build y migraciones.
     - `backend-1` y `backend-2` ejecutan el build compilado, sin puertos publicados.
     - `nginx` publica el 3000.
     - Todos están en una red con subred fija. Cada contenedor tiene un límite de memoria (unos 1,9 GB de uso estable).
  2. **Salud.** `GET /api/v1/salud/listo` comprueba que PostgreSQL responde y que la última migración aplicada coincide con la del código. La usan el healthcheck de Docker y, en la nube, el ALB. Nginx usa la comprobación pasiva:
     - `max_fails=3 fail_timeout=10s` (se aceptó con `max_fails=1`; el 2026-10-22 se subió a 3 porque un único fallo pasajero de la réplica sana dejaba a Nginx sin réplicas y respondía 503. Una réplica caída se sigue detectando en milisegundos; ver el comentario de `nginx/templates/default.conf.template`);
     - `proxy_connect_timeout 1s`;
     - reintento en la otra réplica solo de GET y HEAD.
  3. **Migraciones una sola vez.** Las aplica `preparar-backend`. Si dos procesos las lanzan a la vez, el bloqueo de PostgreSQL que toma el `Migrator` de Kysely las serializa, y una prueba lo demuestra.
  4. **IP real.** Nginx **sobrescribe** `X-Forwarded-For` con `$remote_addr`. El backend confía solo en la IP de Nginx (`PROXIES_CONFIABLES`; por defecto `loopback`, en lugar de cualquier red privada).
  5. **Sin réplicas.** Nginx responde 503 JSON `SERVICIO_NO_DISPONIBLE` con `Retry-After`.
  6. **Equivalencias en la nube:** Nginx → ALB, con comprobación activa sobre `/salud/listo`; réplicas → tareas o instancias; `preparar-backend` → tarea de migración previa; `PROXIES_CONFIABLES` → subred del ALB.
- **Justificación:** las IP fijas evitan que Nginx dependa del DNS de Docker. Los servicios con nombre permiten demostrar la caída de una réplica concreta. La comprobación pasiva detecta la falla con la primera solicitud fallida, dentro de los 15 s de EQ-04. Sobrescribir el encabezado impide falsear la IP para el límite y la auditoría.
- **Ventajas:** demuestra EQ-04 y PR16 a través de un balanceador real; la misma plantilla de Nginx se usa en las pruebas de CI; no cuesta nada.
- **Desventajas:** sin recarga en caliente en el entorno escalado (un cambio exige recrear la preparación y las réplicas); Nginx local es un punto único de falla; detrás de Docker Desktop todas las solicitudes del equipo comparten IP; las réplicas comparten CPU, así que no demuestran más capacidad (EQ-03 queda pendiente).
- **Aclaración:** como en ADR-006, **esto no es alta disponibilidad**: el balanceador, PostgreSQL y Redis siguen siendo únicos.
- **Riesgos:** R03 (caída del backend) y R04. **Mitigación:** PR04 en CI (Nginx en contenedor delante de dos instancias) y demo con el entorno real; PR16 a través de Nginx.
- **Pruebas:** integración `balanceador` (reparto, caída de una réplica con ≤ 2 % de errores en la transición, encabezado falso ignorado, 503 sin réplicas, PR16 por Nginx) y `salud-listo` (migraciones en paralelo); `demo:caida --objetivo replica`.
- **Drivers:** DA03, DA04, DA05.
- **Consecuencias:** se reescribe `docker-compose.yml` y se agrega `nginx/templates/`. Con el código se actualizan [despliegue y escalabilidad](../02-arquitectura-software/despliegue-y-escalabilidad.md) (equivalencias), [API REST](../02-arquitectura-software/api-rest.md) (`/salud/listo`, 503), el README de la aplicación y la [trazabilidad](../trazabilidad.md).

## ADR-031 Operaciones del administrador de la plataforma fuera de las barberías

- **Estado:** Aceptado (decisión del responsable, 2026-10-24), junto con la enmienda 1.3.0 de la constitución (principio III, tercera excepción acotada "operaciones de la plataforma"), ya aplicada en `.specify/memory/constitution.md`, y con la aclaración 1.3.1 (2026-10-24), que nombra las tablas de la plataforma, admite la auditoría del acceso del administrador sin barbería y prohíbe al rol de la aplicación leer `provider_event` y `platform_admin`. Registrado el 2026-10-24 con la funcionalidad 003.
- **Contexto:** el administrador de la plataforma (ACT-01) revisa comprobantes y pagos de **todas** las barberías, suspende barberías y suscripciones y activa planes a mano (RF02, RF22; FR-022, FR-034 a FR-038 de 003). No pertenece a ninguna barbería. Además, la notificación del proveedor y las tareas programadas llegan sin sesión y deben encontrar el tenant del pago o de la suscripción. El principio III exige que el tenant salga **solo** del token y que el rol de la aplicación no pueda omitir RLS. Las excepciones vigentes (ADR-020 y ADR-021) no cubren estos casos. La cuenta del administrador puede activar planes sin cobro: robarla equivale a dar servicio gratis.
- **Problema:** ¿cómo opera el administrador entre barberías, y cómo encuentran el tenant la notificación y las tareas, sin aceptar el tenant del cliente para las barberías y sin dar al rol de la aplicación la capacidad de omitir RLS?
- **Alternativas:**
  - (a) Una membresía del administrador en cada barbería: multiplica cuentas y sesiones, lo mezcla con el personal y no da una vista entre barberías.
  - (b) El administrador "entra" a una barbería con un token con su `tid` por cada revisión: no permite la cola de comprobantes de todas las barberías.
  - (c) Un rol `BYPASSRLS` con conexión propia: omite RLS también en citas y clientes, y su creación en RDS está por validar (ADR-015).
  - (d) Funciones `SECURITY DEFINER` por listado (patrón ADR-015): sirven para claves exactas, no para colas filtradas y paginadas; serían decenas de omisiones de RLS.
  - (e) Copiar los pagos a una tabla global sin RLS: saca datos de dinero de la protección de RLS.
  - (f) **Identidad y sesión propias de la plataforma con segundo factor obligatorio; lecturas entre barberías con un rol `NOBYPASSRLS` de solo lectura por columna; cada escritura sobre una sola barbería, elegida en la ruta, con su tenant fijado y RLS.**
- **Decisión:** opción (f).
  1. **Identidad.** Tablas globales `platform_admin` y `platform_session`, con la cuenta creada solo por línea de comandos. Token JWT con `aud: "plataforma"` y **sin `tid`**. `AuthGuard` lo acepta **solo** en rutas `@Plataforma()`, y las rutas de barbería lo rechazan (el administrador no puede ver citas, clientes, catálogo ni usuarios).
  2. **Segundo factor obligatorio: TOTP (RFC 6238)** con `node:crypto`:
     - secreto cifrado con AES-256-GCM;
     - un código usado no se acepta dos veces: cada sesión guarda en `platform_session.totp_step` el paso con el que se abrió, y se rechaza un paso que no sea mayor que el último del administrador (`UNIQUE (admin_id, totp_step)` evita la carrera entre réplicas);
     - 10 códigos de recuperación con hash Argon2id; su uso se registra en `platform_challenge.used_recovery_index`, con `UNIQUE (admin_id, used_recovery_index)`, para que la base garantice un solo uso;
     - los intentos fallidos se cuentan en `login_attempt` (PostgreSQL);
     - sesión de 10 minutos con renovación, hasta 8 horas.

     Se evaluó y se dejó como evolución el uso de WebAuthn (llaves físicas).

  3. **Lecturas entre barberías.** Rol `barberias_plataforma` (`LOGIN NOBYPASSRLS NOINHERIT`), con `SELECT` **por columna** sobre `tenant(id, name, slug, status)`, `plan`, `subscription`, `subscription_period`, `payment` (del número de operación, solo sus últimos 4 caracteres y su hash; el número completo se ve en el detalle de un pago, leído en una transacción con el tenant de esa barbería) y `provider_event`. Tiene políticas `FOR SELECT ... USING (true)`, transacciones `READ ONLY` y **ningún** permiso sobre el contenido de los comprobantes, citas, clientes, catálogo, usuarios ni sesiones de barbería. **No escribe en ninguna tabla.** Las tablas de la plataforma (`provider_event`, `scheduled_job_run`, `platform_session`, `platform_challenge`, `platform_admin` y `platform_audit_log`) no tienen `tenant_id` ni datos de negocio. El rol de la aplicación escribe las sesiones y desafíos del administrador (`SELECT`, `INSERT`, `UPDATE`), `platform_audit_log` y `scheduled_job_run`, solo **inserta** en `provider_event` y no tiene ningún permiso sobre `platform_admin`; los secretos de esa tabla solo los lee este rol. Solo lo usan las carpetas `infrastructure/plataforma/` de M03 y de M01 (regla de PR14 `lectura-plataforma-confinada`).
  4. **Escrituras.** Cada una afecta a **una** barbería, identificada por el administrador en la ruta (`/plataforma/barberias/{id}/…`). Corre en una transacción del rol de la aplicación con ese tenant fijado y RLS, y se audita en el `audit_log` de esa barbería con el administrador como actor. El acceso del administrador (ingreso, segundo factor, salida) se audita en `platform_audit_log`.
  5. **Notificación y tareas.** Encuentran el tenant con esa misma lectura, por una clave exacta (la referencia del proveedor o el id de la suscripción), nunca con datos del cliente, y procesan cada barbería en su propia transacción.
- **Justificación:**
  - El rol de la aplicación conserva `NOBYPASSRLS`.
  - La lectura entre barberías se limita a metadatos de pago y estado, con permisos por columna, como el patrón probado de ADR-021.
  - Todas las escrituras siguen protegidas por RLS de la barbería afectada.
  - El token de plataforma no sirve en ninguna operación de barbería.
  - El segundo factor protege la cuenta con más poder sobre el dinero.
- **Ventajas:** una vista entre barberías sin `BYPASSRLS`; separación total entre el administrador y el personal; superficie confinada y probada.
- **Desventajas:**
  - un rol de base de datos y un pool más;
  - una tercera excepción al principio III;
  - el alta del administrador es manual, por línea de comandos.
- **Riesgos:**
  - **R01** (fuga entre barberías). **Mitigación:** PR09 `lectura-plataforma` (permisos exactos, sin escritura, sin `BYPASSRLS`, sin acceso a citas, clientes ni comprobantes) y PR08 `rbac-003` (el token de plataforma rechazado en todas las rutas de barbería).
  - Robo de la cuenta del administrador. **Mitigación:** TOTP obligatorio, límite de intentos, sesión corta y auditoría del acceso.
- **Pruebas:** `lectura-plataforma`, `rbac-003`, `segundo-factor` (vectores del RFC 6238, código reutilizado, recuperación, bloqueo), `aislamiento-pagos` y `auditoria`.
- **Drivers:** DA01, DA11.
- **Consecuencias:**
  - **Enmienda de la constitución 1.3.0** (MINOR): tercera excepción acotada del principio III, "operaciones de la plataforma". Aplicada el 2026-10-24 con la aprobación del responsable, junto con este ADR, y propagada a `.specify/templates/plan-template.md` y a [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md).
  - **Aclaración 1.3.1** (PATCH, 2026-10-24, tras el análisis de consistencia): nombra las seis tablas de la plataforma sin barbería ni datos de negocio, admite la auditoría del acceso del administrador sin barbería y prohíbe al rol de la aplicación leer `provider_event` y `platform_admin`. Con ella, `barberias_plataforma` queda sin escrituras.
  - Con el código se actualizan [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md) (rol de plataforma y tablas globales), [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md) (segundo factor), `.specify/templates/plan-template.md` (puerta III) y la [trazabilidad](../trazabilidad.md).
- **Revisión (funcionalidad 007, 2026-11-16, con la enmienda 1.7.0).** **Estado: aprobada por el responsable el 2026-11-16 e implementada en la fase 2c de 007** (rol en `db/init/01-roles.sql`, vistas en la migración `0034_vistas_de_conteo`; prueba de permisos exactos en `lectura-plataforma`, sección 5e). Para los indicadores agregados de RF31, dos vistas de solo conteo, `platform_appointment_counts (month, status, appointments)` y `platform_membership_counts (kind, users)`, ya agregadas y sin la barbería, pertenecen al rol nuevo `barberias_conteos` (`NOLOGIN NOBYPASSRLS NOINHERIT`).
  - Ese rol tiene solo `SELECT (created_at, status)` sobre `appointment` y `SELECT (role_code, status)` sobre `membership`, con una política `FOR SELECT TO barberias_conteos USING (true)` en las dos.
  - `barberias_plataforma` recibe `SELECT` solo sobre las dos vistas, y ningún permiso sobre `appointment`, `membership`, `customer_profile` ni `user_account`. `barberias_app` y `barberias_publico` no leen las vistas.
  - `barberias_owner` recibe `barberias_conteos` con `WITH INHERIT FALSE, SET TRUE` (PostgreSQL 16): puede asignarle la propiedad de las vistas, pero no hereda sus políticas, así que sigue viendo solo la barbería de su transacción. Ningún rol con inicio de sesión hereda `barberias_conteos`.
  - **Alternativas descartadas:**
    - permisos por columna sobre las tablas para `barberias_plataforma`;
    - una función `SECURITY DEFINER` de `barberias_auth`, que tiene `BYPASSRLS`;
    - contar barbería por barbería con el rol de la aplicación;
    - vistas con `tenant_id`, que permitirían filtrar por barbería.
  - **Pruebas:** `lectura-plataforma` comprueba:
    - la lista exacta (columnas de tablas más las dos vistas);
    - que `SELECT id FROM appointment` y `FROM membership` siguen denegados;
    - que `barberias_conteos` no puede conectarse ni escribir;
    - que `barberias_app` y `barberias_publico` no leen las vistas;
    - que `barberias_owner`, con tenant fijado, solo ve su barbería, y que ningún rol con inicio de sesión hereda `barberias_conteos`.
  - **Consecuencias:**
    - se crea el rol en `db/init/01-roles.sql`, más su paso manual para bases existentes;
    - la acción `ADMIN_INDICADORES_CONSULTADOS` en `platform_audit_log`;
    - la regla `lectura-plataforma-confinada` suma `catalogo-citas/citas/infrastructure/plataforma/`.
- **Nota (funcionalidad 007, 2026-11-16): registro de indicadores de la plataforma.** Aprobada por el responsable el 2026-11-16; **implementada en la fase 2b de 007** (independiente de la enmienda 1.7.0 y de la revisión anterior). Los indicadores agregados de RF31 los junta un registro sin reglas de negocio en M06 (`shared/indicadores/`, `RegistroDeIndicadores`).
  - Cada módulo aporta una fuente que cuenta **solo sus propios datos**, en su carpeta `infrastructure/plataforma/`, con el nombre `*-indicador.ts`, y con la lectura de la plataforma.
  - El host (`host/indicadores.ts`) registra las fuentes al arrancar, como `host/tareas.ts` con el `EjecutorTareas`. La ruta `@Plataforma()` (`GET /plataforma/indicadores`) y la auditoría del acceso (`ADMIN_INDICADORES_CONSULTADOS` en `platform_audit_log`, migración 0033) están en M01, dueño de `platform_audit_log`.
  - **Por qué:** la matriz de dependencias no deja que ningún módulo llame a la vez a M01, M02 y M03, y así no cambia.
  - **Regla de PR14:** `indicadores-solo-por-registro`: las fuentes solo las importa el host (y el `index.ts` o el `*.module.ts` de su módulo, que las exporta y las provee), y M06 no importa módulos. Límite: si un módulo importara el `index.ts` de otro que exporta su fuente, la regla no lo ve por la ruta; la matriz de cada módulo sigue prohibiendo esas llamadas.
  - **Fuentes:** las barberías por estado (M03, `barberias-por-estado-indicador.ts`, fase 2b), con las columnas que el rol ya lee (`tenant.status` y `subscription.status`); las citas por mes (M02, `citas-por-mes-indicador.ts`) y los usuarios por tipo (M01, `usuarios-por-tipo-indicador.ts`), desde las vistas de solo conteo (fase 2c).

## ADR-032 Acciones sobre una cita por enlace firmado, sin sesión

- **Estado:** Aceptado (decisión del responsable, 2026-11-04), junto con la enmienda 1.4.0 de la constitución (principio III, cuarta excepción acotada "acciones por enlace de la cita"), ya aplicada en `.specify/memory/constitution.md`. Registrado el 2026-11-04 con el plan de la funcionalidad 004. **Implementado (004):** los enlaces firmados (`backend/src/shared/enlaces/`), las rutas `/enlaces/accion*`, `appointment_link_use` (migración 0023) y `action_link_attempt` (migración 0025).
- **Contexto:**
  - RF34 y HU28 exigen que el recordatorio permita **confirmar, reprogramar o cancelar sin iniciar sesión**, con enlaces de un solo uso, que vencen y alcanzan una sola cita de una sola barbería. El cliente presencial con correo no tiene cuenta.
  - El principio III (1.3.1) tomaba el tenant solo del token, y ninguna excepción cubría una acción sin token.
  - `barberias_auth` tiene `BYPASSRLS`, y el responsable pidió no usar roles que omitan RLS.
- **Problema:** ¿cómo identificar la barbería y la cita de una acción sin sesión, sin aceptar datos del cliente, sin leer entre barberías y sin omitir RLS?
- **Alternativas:**
  - (a) Exigir iniciar sesión: contradice HU28 y deja fuera al cliente presencial.
  - (b) Token aleatorio guardado y buscado sin tenant: lectura entre barberías con un dato del cliente, o una función con `BYPASSRLS`.
  - (c) Token de sesión de corta vida por correo: credencial con alcance de cuenta.
  - (d) Barbería en la ruta con un código: el tenant saldría de la ruta.
  - (e) **Enlace firmado con HMAC** que contiene el tenant, la cita, la acción, la versión de la cita, el vencimiento y una parte aleatoria, verificado antes de leer nada.
- **Decisión:** opción (e).
  1. **Tenant y cita** solo del dato firmado (HMAC-SHA256, llave `ENLACES_LLAVE` de 32 bytes en `.env`, con el separador de dominio `enlace-accion-v1`), tras verificar la firma en tiempo constante. Nunca de la ruta, la consulta, el cuerpo ni otros encabezados.
  2. **Rol:** `barberias_app`, sin `BYPASSRLS`, con `app.tenant_id` fijado al tenant del enlace y RLS. No se usan `barberias_auth` ni `barberias_plataforma`.
  3. **Cómo se guarda:**
     - al emitirlo, nada;
     - al usarlo, solo el SHA-256 del token en `appointment_link_use`, en la misma transacción que la acción.
     - Lo guardado no permite reconstruir el enlace.
     - El token viaja en el fragmento de la URL (`/e#…`) y en el encabezado `X-Enlace-Accion`, nunca en la ruta, así que no queda en los registros.
  4. **Uso único atómico:** `UNIQUE (link_hash)`. De dos usos simultáneos, uno solo tiene efecto. Si la acción falla, se revierte y el enlace sigue sin usar.
  5. **Vencimiento y revocación:** vence a la hora de inicio. Cancelar, reprogramar, completar o marcar como no asistió sube `appointment.version` e invalida los enlaces anteriores. Confirmar no la cambia.
  6. **Alcance:** una cita, una acción y una barbería, con los mismos casos de uso y reglas que la vía con sesión.
  7. **Limitación de intentos:**
     - límite por IP en `/enlaces/accion*` (30 por minuto, contador no crítico de 006);
     - **contador de rechazos en PostgreSQL** (`action_link_attempt`, SHA-256 de la IP con sal), con los **mismos valores de `login_attempt`** (`politica-intentos.ts`): bloqueo tras 5 rechazos en 60 s, de 60 s la primera racha, duplicándose en cada racha hasta 900 s, con 24 h de historial.
  8. **Datos mínimos:** barbería, servicio, nombre visible del barbero, fecha y hora, la acción y, para cancelar, desde cuándo sería tardía. Un único mensaje de rechazo que no revela si la cita existe.
- **Justificación:**
  - no lee nada antes de verificar quién emitió el enlace;
  - no omite RLS ni guarda secretos;
  - limita el alcance a una cita y una acción.
  - La firma de 256 bits hace imposible adivinar un enlace; los contadores son defensa en profundidad.
- **Ventajas:** sin búsqueda entre barberías; la revocación no escribe nada; funciona con una o varias réplicas; sirve al cliente presencial con correo.
- **Desventajas:** quien tenga el enlace (si el cliente reenvía el correo) puede actuar sobre esa cita hasta su inicio; cambiar la llave invalida los enlaces en curso.
- **Riesgos:**
  - **Filtración del enlace.** **Mitigación:** una cita y una acción, vencimiento corto, datos mínimos y auditoría con la vía `ENLACE`.
  - **Fuga de la llave.** **Mitigación:** solo en `.env`, rotable con el byte de formato.
- **Pruebas:**
  - `enlaces-acciones` y `enlaces-rechazos` (PR28);
  - `aislamiento-avisos` (PR09): enlace firmado para A con una cita de B, y token alterado sin consultas a la base;
  - `enlaces-limite`;
  - PR14: `EnlacesFirmados` confinado.
- **Drivers:** DA01, DA11.
- **Consecuencias:**
  - **Enmienda de la constitución 1.4.0** (MINOR): cuarta excepción acotada del principio III y las tablas técnicas de intentos (`login_attempt` y `action_link_attempt`). Aplicada el 2026-11-04 con la aprobación del responsable y propagada a `.specify/templates/plan-template.md` y a [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md).
  - Detalle en `specs/004-notificaciones-reprogramacion/decisiones/ADR-032-acciones-por-enlace.md` y `contracts/enlaces-de-accion.md`.

## ADR-033 Adelanto de reserva por QR de la barbería con verificación manual

- **Estado:** Aceptado (decisión del responsable, 2026-11-12), junto con la **enmienda 1.5.0 del principio V** de la constitución, ya aplicada en `.specify/memory/constitution.md`. Propuesto el 2026-11-09. **Implementado (008, 2026-11-12 a 2026-11-14):** el submódulo `adelantos` de M03 (`backend/src/modules/suscripciones-pagos/adelantos/`, con su interfaz pública `AdelantosApi`), las migraciones 0028 a 0030, la cita `PENDIENTE` y la tarea `vencer-adelantos` en M02, y los avisos en M05. Pruebas PR31 y PR32 en verde; revisiones manuales de la interfaz y cronómetros pendientes del responsable.
- **Contexto:**
  - RF35 y HU29, pedidos por la profesora: si la reserva no exige un adelanto, cualquiera reserva "por jugar" y la barbería pierde ese horario. Hay que avisar al cliente y al propietario y ofrecer al menos un QR de pago.
  - El principio V limita los pagos a la suscripción de las barberías y deja fuera el pago de citas por clientes (ver ADR-007).
  - La plataforma no debe tocar el dinero de las barberías ni manejar datos de tarjeta (RC12).
- **Problema:** ¿cómo exigir un adelanto que retenga el horario sin que la plataforma cobre ni procese dinero de las citas?
- **Alternativas:**
  - (a) Sin adelanto: no resuelve las reservas "por jugar".
  - (b) Cobrar el adelanto con una pasarela detrás de `PaymentGateway`: la plataforma procesaría dinero de las citas, con comisiones y dependencia del proveedor.
  - (c) **QR de Yape o Plin de la propia barbería**, con la confirmación manual del propietario.
- **Decisión:** opción (c).
  1. **Activación:** la barbería activa el adelanto una vez: elige monto fijo en soles o porcentaje del servicio, el tiempo para pagar (por ejemplo, 30 minutos) y sube su QR de Yape o Plin.
  2. **Reserva:** la cita queda en `PENDIENTE` y el horario queda retenido. El cliente ve el QR, el monto y el código de su reserva, paga desde su app y registra el número de operación (y, si quiere, la captura).
  3. **Confirmación:** el propietario recibe un aviso, comprueba el pago en su propia app y lo confirma: la cita pasa a `CONFIRMADA` (`Cita.aprobar()`) y el cliente recibe un aviso.
  4. **Vencimiento:** si vence el tiempo sin pago, la cita se cancela sola, se libera el horario y se avisa a los dos.
  5. **Día de la cita y cancelación:** el adelanto se descuenta del precio. Si el cliente cancela con tiempo, la barbería lo devuelve; si cancela tarde o no asiste, lo retiene.
  6. **Reutiliza:** el estado `PENDIENTE` y `Cita.aprobar()`, la cancelación tardía (RF14), los comprobantes privados con detección de número repetido (003, ADR-023), las tareas programadas (ADR-024) y las notificaciones de 004 (ADR-025, ADR-026).
- **Justificación:** el dinero va directo a la barbería; la plataforma no lo toca, no cobra comisión ni maneja datos de tarjeta, así que RC12 queda intacta.
- **Ventajas:** sin proveedor ni contrato nuevo; usa piezas ya construidas o planificadas; el cliente paga con la app que ya usa.
- **Desventajas:** **la verificación es manual** (limitación declarada): depende de que el propietario compruebe el pago en su app.
- **Limitaciones declaradas (confirmadas al implementar 008):**
  - **Verificación manual del pago:** la plataforma no consulta a Yape ni a Plin; el propietario compara el monto, el código de la reserva y el número de operación en su propia aplicación, y confirma o rechaza.
  - **La plataforma no recibe dinero:** no recibe, retiene ni transfiere el adelanto, ni cobra comisión; "devuelto" es solo la marca que pone el propietario cuando devolvió el dinero por su cuenta.
  - **El QR depende de la aplicación de Yape o Plin de la barbería:** la plataforma guarda la imagen privada y la muestra al cliente; si la barbería cambia de cuenta, debe subir el QR nuevo (las reservas ya hechas conservan el suyo).
  - **WhatsApp simulado:** los avisos del adelanto salen por correo (probado con Mailpit) y por el WhatsApp simulado de 004; no hay proveedor real de WhatsApp.
- **Riesgos:**
  - **Comprobante falso o reutilizado.** **Mitigación:** número de operación no repetible, comparar el monto y la hora, y la confirmación del propietario.
  - Qué pasa si el cliente ya registró el pago y el propietario no lo confirma antes de que venza el tiempo: **resuelto en la especificación de 008** (FR-017, FR-018): la cita no se cancela; queda retenida hasta un límite máximo adicional, el momento más temprano entre 2 horas antes del inicio y 24 horas después de la hora límite; al alcanzarlo se cancela sin marca de tardía y el adelanto queda por devolver.
- **Evolución:** cobrar el adelanto con una pasarela real queda como evolución, con el puerto `PaymentGateway` ya preparado (ADR-007, ADR-022).
- **Drivers:** DA02, DA07, DA11.
- **Consecuencias:**
  - **Enmienda 1.5.0** (MINOR) del principio V, **aplicada** el 2026-11-12 en `.specify/memory/constitution.md`, antes de implementar 008. Texto aprobado: _"Los pagos que procesa la plataforma MUST limitarse a la suscripción de las barberías. El adelanto de una cita MAY registrarse y verificarse cuando el cliente lo paga directamente a la barbería (QR de la barbería): la plataforma MUST NOT recibir, retener ni transferir ese dinero, MUST NOT cobrar comisión y MUST NOT manejar datos de tarjeta; la confirmación la hace el propietario. Las reglas del proveedor, del webhook firmado y de la conciliación se aplican a los pagos que procesa la plataforma. Cobrar citas a través de la plataforma sigue fuera del alcance."_
  - Con la enmienda aprobada, las exclusiones del pago de citas (README, contexto, requisitos y guion) ya no llevan la nota "pendiente de la enmienda 1.5.0": el adelanto se paga a la barbería, y cobrar citas por la plataforma sigue fuera del alcance.

## ADR-034 Pruebas de carga con k6 en contenedor

- **Estado:** **Aceptado** (decisión del responsable, 2026-11-19; borrador en `specs/009-evidencia-calidad/borradores/adr-034-k6.md`). **Implementado (fase 2 de 009, 2026-12-07):** `tecnologia/plataforma-barberias/carga/` (tres escenarios, `lib/` y `medir.sh`/`medir.ps1`), el servicio `k6` de `docker-compose.yml` y los resultados en `tecnologia/plataforma-barberias/evidencia/carga/`. Las tres mediciones **no cumplen** sus metas; las cifras están en [04-pruebas](../05-gestion/04-pruebas.md) (PR01 y PR02) y en [08](08-escenarios-atributos-calidad.md) (EQ-01 y EQ-02).
- **Contexto:**
  - La funcionalidad 006 decidió en su research R13: "No se descarga k6: sería otra imagen y otra herramienta, y la medición debe ser comparable con la de 002". Midió con scripts propios en `backend/scripts/` (`medir:horarios`, `demo:caida`).
  - Los criterios de evaluación del curso piden **pruebas de carga con k6** de forma explícita (criterio 13).
  - Las metas EQ-01 (p95 ≤ 800 ms y 0 % de 5xx con 50 usuarios) y EQ-02 (20 reservas por segundo durante 5 minutos, p95 ≤ 1 500 ms y error técnico < 1 %) no tenían una medición reproducible guardada en el repositorio.
- **Problema:** ¿cómo medir EQ-01 y EQ-02 con k6 sin instalar herramientas en el equipo ni en el repositorio, sin saltarse el camino real de la aplicación y guardando resultados verificables?
- **Alternativas:**
  - (a) seguir con los scripts propios de 006: no cumple el criterio 13;
  - (b) **k6 con su imagen oficial (`grafana/k6`, etiqueta exacta) como servicio de Compose con el perfil `carga`**, en la red de la demo y a través de Nginx;
  - (c) k6 instalado en el equipo: va contra FR-007 de 009 y contra el espíritu de R13;
  - (d) un servicio de carga en la nube: tiene costo, mide la red y no la aplicación, y saca datos de la demo.
- **Decisión:** (b).
  - Los scripts se versionan en `tecnologia/plataforma-barberias/carga/` y hay tres escenarios: catálogo público, horarios libres y reserva.
  - Los umbrales salen de EQ-01 y EQ-02. En la reserva, un 409 por horario ocupado no cuenta como error técnico.
  - Cada escenario prepara su propia barbería `carga-*` por la API pública, sin roles de base de datos.
  - Los resultados se guardan en `tecnologia/plataforma-barberias/evidencia/carga/`, con el entorno y la configuración usada, se cumplan o no los umbrales.
  - El límite por IP de 006 se sube solo durante la medición, y el valor queda registrado.
- **Justificación:**
  - Es la herramienta que pide el criterio de evaluación.
  - Corre en un contenedor, como el resto de la demo, así que no se instala nada (mantiene el motivo de R13).
  - Pasar por Nginx mide el reparto entre réplicas (cabecera `X-Instancia`).
- **Ventajas:**
  - Umbrales declarativos con veredicto automático.
  - Una tasa de llegada constante, como pide EQ-02.
  - Resultados en JSON.
  - El mismo comando en Windows y en Linux.
- **Desventajas:**
  - Agrega otra imagen: `grafana/k6:2.4.0` ocupa 111 MB en disco (medido con `docker image ls` al implementar; el borrador estimaba unos 60 MB).
  - Las cifras no se comparan en valor absoluto con las de 006 (otro generador y otro modelo de carga). Solo se comparan las metas.
- **Riesgos:** el generador comparte la CPU con las réplicas en un solo equipo. **Mitigación:** cada resultado guarda la CPU, la memoria y la carga del equipo (`entorno.json`), y no se presenta como medición de producción.
- **Relación con 006:** cambia solo la decisión "no se descarga k6" de R13. Los scripts de 006 se conservan, porque siguen sirviendo a sus demos de caída y de caché.
- **Hallazgos al implementar (2026-12-07):**
  - El límite general de 300 solicitudes por minuto y por IP (`app.module.ts`, ADR-029) también rige `POST /citas`, y no lo cambia `PUBLICO_LIMITE_POR_MINUTO`. Desde un solo generador, 20 reservas por segundo (1 200 por minuto) reciben 429 en su mayoría: es la causa principal del error técnico de la medición de `reserva`.
  - k6 incluye en el summary lo que devuelve `setup()` (`setup_data`), con los tokens de los clientes de carga; `crudo.json` se guarda sin ese campo (`crudoSinSecretos`).
- **Drivers:** EQ-01, EQ-02, EQ-03 (PR03 usa k6 como tráfico constante), AC05.

## ADR-035 Publicación de la demo con dominio propio, CDN y túnel con nombre

- **Estado:** **Aceptado** (decisión del responsable, 2026-11-19; borrador en [`specs/009-evidencia-calidad/borradores/enmienda-xii-y-adr-publicacion.md`](../../specs/009-evidencia-calidad/borradores/enmienda-xii-y-adr-publicacion.md) §2). **Registrado el 2026-12-10 sin aplicarse tal cual:** la demo se publicó en una EC2 con Caddy (desviación del 2026-12-10 de la spec de 009). **Revisado por ADR-037**, que conserva sus condiciones y cambia la infraestructura y el lugar del actualizador.
- **Contexto:** los criterios de evaluación piden dominio, DNS, CDN y CI/CD. El responsable compró `ayacuchobarber.shop` (Namecheap) y delegó su DNS a Cloudflare (plan gratuito). No había presupuesto para alojar el backend ni una base administrada. La interfaz y `/api/*` deben servirse en el mismo origen (cookie de renovación `SameSite=Strict` con `Path=/api/v1/auth`).
- **Problema:** ¿cómo publicar la demo en un dominio real, con CDN y HTTPS, sin costo de alojamiento, sin datos reales, sin cambiar la aplicación y sin presentar como producción lo que no lo es?
- **Alternativas:**
  - (a) solo análisis, sin publicar;
  - (b) la interfaz en Cloudflare Pages con despliegue desde la CI y la API por un túnel: exige CORS entre orígenes y un token de Cloudflare en la CI;
  - (c) **la interfaz y la API por un túnel con nombre desde el Nginx de Compose**, en el mismo origen, con el proxy y la caché de Cloudflare delante y CD por extracción (pull-based) del artefacto de la CI;
  - (d) backend alojado y base administrada: producción real, con costo y fuera del plazo.
- **Decisión:** (c). El actualizador corre en el equipo del responsable; la CI no despliega.
- **Condiciones** (siguen vigentes con ADR-037): solo datos de la semilla; contraseñas de la demo no publicadas y reiniciables; límite por IP con la IP real del visitante; proveedor de IA falso y pasarela, correo y WhatsApp simulados sin exponer; token de GitHub de grano fino, de solo lectura y limitado al repositorio; ningún secreto en la CI.
- **Limitaciones previstas:** solo funcionaba con el equipo del responsable encendido; no era alta disponibilidad ni producción; datos por la red de un proveedor fuera del país.
- **Relación con ADR-006 y ADR-030:** el despliegue objetivo sigue siendo AWS con ALB (ADR-006) y el balanceo demostrado sigue siendo Nginx (ADR-030).
- **Drivers:** AC05, DA03.

## ADR-036 Enlaces de la cuenta por correo y evento de M01 a M05

> ADR-035 está aprobado en la funcionalidad 009 y se registra en este documento cuando se aplique (fase 7 de 009). Por eso entre ADR-034 y ADR-036 queda ese hueco por ahora.
>
> **Nota 2026-12-10:** ADR-035 ya está registrado arriba (aprobado y no aplicado tal cual; revisado por ADR-037), así que el hueco queda cerrado.

- **Estado:** **Aceptado** (decisión del responsable, 2026-11-23), junto con la **enmienda 1.8.0** de la constitución (principio III, quinta excepción acotada "operaciones de la cuenta por enlace del correo", y ajuste mínimo del principio VII), ya aplicada en `.specify/memory/constitution.md`. Antes de aprobarlo se comprobó contra las reglas de dependency-cruiser (PR14) que M05 puede llamar a la interfaz pública de M01 por su `index.ts` (regla `matriz-m05`, como ya hace con `BarberiasApi`, `ClientesApi` y `PersonalApi`). Registrado con el plan de la funcionalidad [010](../../specs/010-acceso-verificado/plan.md). **Implementado (010):** migración `0036_acceso_verificado` (las cuatro funciones de `barberias_auth`, `account_link` y `account_link_attempt`), rutas `/cuenta/*`, `CuentasApi` (`acceso-barberias/cuentas.ts`) y `host/correo-verificado.guard.ts`.
- **Contexto:** la auditoría de coherencia del 2026-11-19 (`specs/auditoria-coherencia.md`) marcó como bloqueantes para clientes reales que el correo del cliente no se verifica y que no existe recuperación de contraseña. ADR-015 ya resuelve la autenticación antes del tenant con funciones de sistema de un rol `NOLOGIN BYPASSRLS` (`barberias_auth`). ADR-020 da a cada cliente una cuenta única con membresía por barbería. ADR-025 y ADR-026 envían los avisos por la salida de eventos y el puerto `NotificationChannel`. ADR-032 firma los enlaces del recordatorio al enviar, sin guardarlos.
- **Problema:** ¿cómo enviar y consumir enlaces de un solo uso para verificar el correo y restablecer la contraseña, sin guardar el enlace, sin sesión, sin rol nuevo con `BYPASSRLS`, con el correo saliendo solo por M05 y sin revelar si una cuenta existe?
- **Alternativas:**
  - (a) Enlaces firmados sin estado (como ADR-032): no permiten un solo uso ni anular el anterior sin una tabla de usos.
  - (b) Poner el token en el evento de la salida: quedaría en claro en `outbox_event` hasta su purga.
  - (c) Cifrar el token en el evento: más piezas (llave, rotación) para un dato que puede generarse al enviar.
  - (d) Que M01 envíe el correo: rompe las reglas `canal-solo-por-puerto` y `m05-sin-llamadas`.
  - (e) **Un enlace de cuenta con estado, cuyo token se genera al enviar, y funciones de sistema de `barberias_auth` para resolver la cuenta y consumir el enlace.**
- **Decisión:** opción (e).
  1. **Datos.**
     - `account_link` (por barbería, con RLS): propósito, cuenta, barbería de origen, SHA-256 del token, vencimiento, uso y anulación; un solo enlace vigente por cuenta y propósito.
     - `user_account` agrega la marca de verificación: fecha y vía (`ENLACE`, `ACTIVACION` o `MIGRACION`).
     - `account_link_attempt`: contador técnico sin barbería.
     - Detalle en el [modelo de datos de 010](../../specs/010-acceso-verificado/data-model.md).
  2. **Las tres operaciones sin sesión** (enmienda 1.8.0):
     - **Pedir la recuperación.** Resuelve la cuenta con `auth_resolver_cuenta` y elige la barbería con `auth_barberia_para_enlace`, solo entre las membresías de la cuenta (el `slug` solo cuenta si la cuenta es miembro de esa barbería). Crea el enlace sin token, su evento y la auditoría en esa barbería.
     - **Verificar** y **restablecer.** `auth_verificar_correo` y `auth_restablecer_contrasena` validan y consumen el enlace en una sola sentencia y escriben solo filas de esa cuenta. Restablecer cierra **todas** sus sesiones en todas sus barberías; como el guard comprueba la sesión en cada solicitud, los tokens de acceso dejan de servir al instante.
     - La verificación que nace del registro y el reenvío con sesión ya tienen su barbería (la del registro o la del token) y no necesitan la excepción.
  3. **Envío.** M01 publica `EnlaceDeCuentaSolicitado` (solo `enlaceId`, propósito, cuenta y vencimiento) con la barbería del enlace. M05 crea el aviso para el destinatario nuevo `CUENTA` y, **al enviar**, pide a M01 (`CuentasApi.emitirToken`) un token: M01 guarda su hash y lo devuelve en memoria. Cada reintento emite otro. Ningún evento, aviso ni registro guarda el token.
  4. **Exigir la verificación.** Un guard del host (`CorreoVerificadoGuard`) actúa en reservar, preguntar al asistente y registrar el pago del adelanto, solo para clientes, con 403 `CORREO_NO_VERIFICADO`. Va en el host porque M03 y M04 no pueden llamar a M01. El `AuthGuard` no cambia.
  5. **Respuestas neutras.**
     - Pedir la recuperación, reenviar y usar un enlace responden igual exista o no la cuenta.
     - Se aplica un tiempo mínimo de respuesta fijado por `CUENTA_RESPUESTA_MINIMA_MS` (400 ms por defecto).
     - Las funciones de consumo devuelven al caso de uso `APLICADO`, `RECHAZADO` (enlace de una cuenta: usado, vencido o anulado) o nada (ningún hash coincide). Hacia fuera, los dos últimos son el mismo 410.
  6. **Auditoría.** En la barbería del enlace se auditan la solicitud con cuenta, el uso aceptado y el rechazo de un enlace que pertenece a una cuenta. Un enlace desconocido o mal formado no tiene cuenta ni barbería: va solo a `account_link_attempt` como `USO_FALLIDO` (el principio III exige la barbería en toda auditoría).
  7. **Cuentas existentes.** Todas quedan verificadas por la migración (vía `MIGRACION`), para no cambiar nada a quien ya usa la plataforma. El personal se verifica al activar su cuenta.
- **Riesgos aceptados y decisiones pendientes:**
  - **El registro revela si un correo tiene cuenta** (409 `CORREO_NO_DISPONIBLE`): se mantiene por decisión del responsable, mitigado por `REGISTRO_LIMITE_POR_MINUTO`.
  - **El propietario no verifica su correo** en 010 (decisión del 2026-11-23): un propietario con un correo ajeno o mal escrito no podrá recuperar su contraseña ni recibir avisos. Mejora futura.
  - **Versiones nuevas de los textos legales**: quien aceptó una anterior no tiene que volver a aceptar (decisión del 2026-11-23); se decide cuando exista una versión nueva.
  - **Reenvío tras un error del servidor de correo**: si el servidor aceptó el envío pero respondió con error, el reintento invalida el primer enlace.
  - **Tiempos en la CI**: la medición de tiempos de las respuestas neutras corre en la CI sin bloquearla, porque en los ejecutores compartidos varía por causas ajenas al código; se exige con el umbral estricto en la verificación local.
- **Justificación:** reutiliza los mecanismos probados (tokens opacos y funciones de sistema de ADR-015, salida de eventos, puerto de correo, firma al enviar de ADR-032), no crea roles y deja el enlace solo en el correo.
- **Pruebas:**
  - Un solo uso, vencimiento y anulación, por propósito.
  - Respuestas neutras: una prueba funcional bloqueante (el mismo estado y el mismo cuerpo, y el piso respetado) y una medición de tiempos no bloqueante en la CI (diferencia de medianas menor de 30 ms y percentil 90 dentro del piso más 50 ms, con 100 solicitudes por serie).
  - Cierre de sesiones en dos barberías.
  - El guard en las tres rutas (cliente sin verificar → 403; propietario → sin cambio).
  - Permisos exactos de las funciones nuevas en `funciones-definer.spec.ts`.
  - Contador de intentos con el origen solo como hash.
  - Elección de la barbería: un `slug` de una barbería sin membresía no la elige.
  - Ningún token en `outbox_event`, en `notification` ni en los registros (con datos canario).
  - Auditoría solo de enlaces de una cuenta.
  - Aislamiento PR09: un enlace de la barbería A no da acceso a la B.
  - Reglas de dependencias (PR14).
- **Revisión obligatoria:** ADR-015 (sus funciones de sistema se amplían); aprobada el 2026-11-23 y anotada en sus consecuencias.
- **Drivers:** DA01, DA11.
- **Consecuencias:** al cerrar 010 se actualizan [seguridad y privacidad](../02-arquitectura-software/seguridad-y-privacidad.md) (excepciones, matriz y cookies), [multi-tenancy y datos](../02-arquitectura-software/multi-tenancy-y-datos.md), [API REST](../02-arquitectura-software/api-rest.md), la [trazabilidad](../trazabilidad.md), [requisitos funcionales](03-requisitos-funcionales.md) (RF04 y RF05 ampliados, RF nuevos) y la puerta III del plan-template (ya actualizada con la enmienda).

## ADR-037 Publicación de la demo en una EC2 con Caddy y CD por extracción en la EC2

- **Estado:** **Aceptado** (decisión del responsable, 2026-12-10). **Revisa ADR-035** (cambia la infraestructura y el lugar del actualizador, y conserva sus condiciones). No cambia ADR-006 ni ADR-030. **Pendiente de implementar** en la fase 7 de 009 (tareas T127b a T153 replanteadas en [`specs/009-evidencia-calidad/tasks.md`](../../specs/009-evidencia-calidad/tasks.md)).
- **Contexto:**
  - El 2026-12-08 la demo se publicó en `ayacuchobarber.shop` con una EC2 de AWS (Docker Compose, Caddy con HTTPS automático y `reverse_proxy` al Nginx del 8080), con el DNS en Cloudflare solo como DNS ([04-pruebas §5](../05-gestion/04-pruebas.md#5-despliegue-de-demostración-en-aws-ec2-única-y-pruebas-contra-la-demo-publicada-2026-12-08)). Los archivos están en `tecnologia/plataforma-barberias/despliegue-aws/`.
  - Se escribió, sin versionar, un flujo `.github/workflows/despliegue-aws.yml` para un runner self-hosted en la EC2. El principio XII de la constitución dice que los flujos de `.github/workflows/` **no despliegan ni tienen credenciales de despliegue**, y que cualquier publicación se hace fuera de la CI.
  - Detrás de Caddy, Nginx registra la puerta del puente de Docker (`172.28.0.1`) como IP de todos los clientes (hallazgo del 2026-12-11, [04-pruebas §5.6](../05-gestion/04-pruebas.md)).
- **Problema:** ¿cómo hacer CD a la EC2 sin que la CI despliegue ni guarde credenciales, y si conviene poner el proxy y la CDN de Cloudflare delante de Caddy?
- **Alternativas para el CD:**
  - (a) **CD por extracción en la EC2:** un temporizador de systemd (o cron) en la EC2 consulta la API de GitHub con un token de grano fino y de solo lectura, comprueba que la corrida de `main` esté en verde y ejecuta `desplegar.sh`;
  - (b) runner self-hosted en la EC2 lanzado por un flujo de `.github/workflows/` (`workflow_run`): el despliegue lo dispara y lo ejecuta un flujo de la CI, lo que **viola el principio XII**; además, el runner ejecuta código de cualquier flujo que lo apunte con los permisos de la EC2 y del `.env`;
  - (c) despliegue manual por SSH: sin automatizar, no cubre el criterio 12 (CD).
- **Alternativas para Cloudflare:**
  - (i) **solo DNS** (sin proxy): Caddy obtiene el certificado de Let's Encrypt directamente; la IP del visitante llega a Caddy;
  - (ii) proxy y CDN de Cloudflare delante de Caddy: daría la CDN de FR-041, pero cambia el reto de los certificados, exige confiar en los rangos de Cloudflare y leer `CF-Connecting-IP` para la IP real, añade otro punto de falla y otra configuración que probar en el plazo, y los datos pasarían por la red de otro proveedor.
- **Decisión:** (a) e (i).
  - La CI no despliega ni guarda credenciales; `.github/workflows/despliegue-aws.yml` **no se versiona**.
  - El token de GitHub (solo lectura de Actions, limitado al repositorio) y las credenciales SMTP de la demo viven **en la EC2**, fuera del repositorio, separados del `.env` cuando sea posible.
  - Cloudflare queda solo como DNS. **FR-041 queda con la CDN no cumplida**, y así se documenta.
  - Nginx de la EC2 toma la IP real de `X-Forwarded-For` solo cuando la conexión viene del proxy de confianza (`set_real_ip_from`), con un override solo para la EC2.
  - Para el subdominio comodín (US8), Caddy necesita el reto DNS-01 con el plugin de Cloudflare y un token de API limitado a la zona.
- **Justificación:** cumple el principio XII sin enmienda; reutiliza los archivos de `despliegue-aws/` que ya funcionan; los secretos quedan en un solo lugar (la EC2); menos piezas que probar en el plazo.
- **Ventajas:** HTTPS automático y renovación sin intervención; la EC2 está siempre encendida (ya no depende del equipo del responsable); el CD es auditable en `publicaciones.jsonl`.
- **Desventajas:** sin CDN (los estáticos salen siempre de la EC2); hasta 5 minutos de espera por el sondeo; costo mensual de la EC2.
- **Riesgos aceptados:**
  - servidor único, **sin respaldos** de la base de datos ni alta disponibilidad;
  - cada publicación aplica migraciones sin vuelta atrás automática y deja la demo unos segundos sin servicio;
  - secretos SMTP y el token en la EC2 (quien entra a la EC2 los lee);
  - correos reales enviados a cuentas `@ejemplo.test`;
  - límites de emisión de Let's Encrypt;
  - falta de memoria al construir el frontend en la EC2;
  - corregir la IP real cambia cómo cuentan los límites por IP en vivo;
  - datos personales fuera del país.
- **Nota (2026-12-11, T145d): aviso por Telegram.**
  - Tras cada resultado (publicado, fallido o error), el actualizador puede avisar por Telegram con un mensaje corto y
    sin secretos.
  - Es opcional: sin `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID` no hace nada, y un envío fallido no cambia el
    resultado ni el código de salida.
  - No cambia la decisión: la CI sigue sin desplegar ni guardar credenciales, y el token del bot es otro secreto que
    vive solo en la EC2.
  - Ver [seguridad §4.6](../02-arquitectura-software/seguridad-y-privacidad.md#46-demo-publicada-en-la-ec2-009-fase-7-adr-037).
- **Relación con ADR-006 y ADR-030:** la EC2 única **no es el despliegue objetivo** (AWS con ALB y varias instancias, ADR-006) ni producción; se presenta como demostración. El balanceo entre réplicas sigue siendo el Nginx de ADR-030, ahora dentro de la EC2.
- **Drivers:** AC05, DA03.
