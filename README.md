<div align="center">

# 💈 Plataforma SaaS multi-tenant para la gestión y reserva de citas en barberías de Ayacucho

**Documentación de arquitectura de software · Proyecto final de IS-488**

![Curso](https://img.shields.io/badge/curso-IS--488%20Arquitectura%20de%20Software-1f6feb)
![Semestre](https://img.shields.io/badge/semestre-2026--II-8957e5)
![Estilo](https://img.shields.io/badge/estilo-monolito%20modular-2da44e)
![Multi-tenancy](https://img.shields.io/badge/multi--tenancy-tenant__id%20%2B%20RLS-d29922)
![Modelo](<https://img.shields.io/badge/modelo-C4%20(4%20niveles)-0969da>)
![Estado](<https://img.shields.io/badge/estado-001%20a%20008%2C%20010%20y%20011%20implementadas%20(007%20en%20parte%2C%20009%20cerrada%20con%20limitaciones)-2da44e>)
[![CI plataforma-barberias](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/workflows/plataforma-barberias.yml/badge.svg?branch=main)](https://github.com/semcham/proyecto-final-barberia-ayacucho/actions/workflows/plataforma-barberias.yml)

_Una sola plataforma web para que muchas barberías administren sus servicios, barberos, horarios y citas, con datos aislados por barbería._

</div>

---

## 📌 Datos del proyecto

| Campo                     | Valor                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Autor**                 | Sem Torres                                                                                               |
| **Curso**                 | IS-488 Arquitectura de Software                                                                          |
| **Escuela / Universidad** | Escuela Profesional de Ingeniería de Sistemas, Universidad Nacional de San Cristóbal de Huamanga (UNSCH) |
| **Semestre**              | 2026-II                                                                                                  |
| **Entregable**            | Documentación de arquitectura y aplicación construida por funcionalidades (SDD con Spec Kit)             |
| **Nombre comercial**      | Pendiente de aprobación. En todo el repositorio se usa "la plataforma" o "el sistema".                   |

## 🎯 1. Descripción del caso de estudio

Plataforma **web** SaaS en la que varias barberías gestionan servicios, barberos, horarios, citas y usuarios desde una misma solución. Cada barbería es un _tenant_ con datos y permisos aislados. El modelo comercial es **prueba gratuita + suscripción**.

**Qué hace hoy** (implementado y probado en local con Docker Compose): registro de barberías con roles, catálogo y reservas sin duplicados, cuenta de cliente, suscripciones con pago por Yape (pasarela **simulada**) o transferencia con comprobante, administrador de la plataforma con segundo factor, avisos y recordatorio de citas por correo (contra Mailpit) o WhatsApp (**simulado**) con reprogramación y acciones por enlace, adelanto de reserva por QR de Yape o Plin de la barbería (verificado **a mano** por el propietario: la plataforma no recibe el dinero), reportes por período en tablas para el propietario, un asistente de IA de solo lectura para el cliente (servicios, barberos y horarios libres) y para el propietario (resumen de citas y servicios más pedidos), en el que el modelo solo clasifica la pregunta y la respuesta sale de plantillas con los datos del backend (en las pruebas y en Docker Compose, con un proveedor de IA **falso**; OpenRouter solo en desarrollo), solicitudes de acceso, rectificación y eliminación de datos personales del cliente y del barbero, atendidas **a mano** por el propietario, e indicadores agregados de uso para el administrador de la plataforma (barberías por estado, citas por mes y usuarios por tipo, sin datos de personas) (007), PostgreSQL con aislamiento por barbería, Redis como caché y un balanceador Nginx delante de dos réplicas del backend. Estado: de los 38 RF (RF01–RF38), 37 implementados y 1 parcial (RF32: el propietario no puede registrar solicitudes sobre su propia cuenta, y no están la oposición, la anonimización ni los avisos). 010 agregó RF36 a RF38 el 2026-11-23.

**Qué no está construido** (decidido en la especificación de 007): las solicitudes del propietario sobre su propia cuenta, la oposición, la anonimización del perfil, los avisos de las solicitudes y la vista de la auditoría para el administrador.

**Demo publicada:** <https://ayacuchobarber.shop>, en **una sola EC2** de AWS con Caddy (HTTPS de Let's Encrypt), comprobada el 2026-12-11 con el commit `fa14d88` ([evidencia](tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md): 9 de 10 comprobaciones cumplen; la CDN no). Las contraseñas de las cuentas publicadas no están en el repositorio.

**Limitaciones conocidas** (lista completa en [009 §3](specs/009-evidencia-calidad/contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11)):

- una sola EC2 sin balanceador externo ni alta disponibilidad;
- sin respaldos automatizados de la base de datos;
- pagos y WhatsApp **simulados**;
- el asistente de IA usa el **proveedor simulado**, no un proveedor real: en producción `IA_PROVEEDOR=falso` (comprobación manual del 2026-12-11, sin archivo de evidencia);
- correo por SMTP real configurado pero **sin validar**;
- sin CDN (Cloudflare solo como DNS);
- sin subdominios por barbería publicados: `/b/slug` es la única dirección;
- el despliegue automático por extracción funciona en la EC2, pero su primer intento (corrida 133) falló porque un contenedor dejó `backend/dist` como root. Desde la corrección, publica solo: la corrida 135 tardó 291 s, con SC-010 cumplido en tiempo (267 s y 291 s, menos de 15 min). Que una corrida roja no se publica solo está probado en las pruebas;
- las cifras de carga y escalado son del equipo local, no de AWS.

**Qué está planificado** (diseñado, sin código todavía): el proveedor de IA de producción, el proveedor de pagos real, los proveedores reales de correo y WhatsApp, el despliegue en la nube con varios servidores (AWS con Application Load Balancer) y la publicación del subdominio por barbería. La fase 10 de 009 (rendimiento en celular y rediseño visual oscuro con logo nuevo) está **especificada y aclarada desde el 2026-12-11, sin construir**: la paleta está aprobada y el oscuro será el tema por defecto, conservando el claro y "sistema"; sus metas son metas, no resultados ([spec de 009](specs/009-evidencia-calidad/spec.md#desviaciones)). La fase 8 de 009 (subdominio `<slug>.ayacuchobarber.shop`) está preparada y probada en local, pero **no publicada**: falta el DNS comodín y el certificado DNS-01; el backend no usa el host para decidir la barbería. La fase 6 de 009 (volumen, planes, pool y simulacro de respaldo) está medida en local, y la fase 7 es la demo publicada de arriba. La fase 2 de 009 (carga con k6) está construida y medida en local, sin cumplir EQ-01 ni EQ-02, la fase 3 (E2E con Playwright, axe y Lighthouse) está construida y ejecutada en local, y la fase 4 (interfaz de producción servida por Nginx en el 8080 y PR03 con una tercera réplica) está construida y medida en local, sin cumplir el throughput de EQ-03 y con 0 solicitudes perdidas, y la fase 5 (cobertura sin umbral, insignia de la CI y las 11 pruebas de tiempo frágiles estabilizadas sin quitar aserciones) está construida y ejecutada en local ([pruebas §2.9](docs/05-gestion/04-pruebas.md)).

> **Analogía.** Se parece a un servicio por suscripción (prueba gratuita y planes), pero el suscriptor es una **barbería**, no una persona, y los datos de cada una están aislados de las demás, como en una plataforma de tiendas en línea.

### Decisiones de alcance cerradas

| Decisión            | Detalle                                                                                                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plataforma          | **Solo web** (navegador, diseño responsive). La aplicación móvil nativa queda como **evolución futura**.                                                                                                                                                                                    |
| Pagos               | Solo la **suscripción de las barberías**. El pago de citas por parte de los clientes queda fuera del MVP; el adelanto de reserva (RF35, implementado en 008) lo paga el cliente por QR directo a la barbería, sin pasar por la plataforma (ADR-033, con la enmienda 1.5.0 del principio V). |
| Estilo              | **Monolito modular** de 6 módulos (5 de negocio + núcleo compartido).                                                                                                                                                                                                                       |
| Organización lógica | **4 capas** con enfoque **Clean Architecture**.                                                                                                                                                                                                                                             |
| Multi-tenancy       | **Base compartida** con `tenant_id` + **Row-Level Security** en PostgreSQL.                                                                                                                                                                                                                 |
| Notificaciones      | Correo y WhatsApp con consentimiento (**implementado**, funcionalidad 004; correo contra Mailpit y WhatsApp **simulado**).                                                                                                                                                                  |

## 🗺️ 2. Mapa de lectura

El orden sigue el proceso del curso (Guías 02, 03 y 04): _primero se analizan las necesidades, luego se toman las decisiones de arquitectura_.

> **Núcleo y complementos.** Lo que pide la Guía 04 es: `docs/01-analisis-de-sistema` (01 a 08), `arquitectura-inicial`, `estilo`, `enfoque` y `componentes` de `docs/02-arquitectura-software`, `docs/03-diseño-de-software/diseño-interno`, `docs/04-modelo-c4`, `img` y `tecnologia` (la aplicación en `tecnologia/plataforma-barberias`). El resto (contexto del negocio, tácticas, multi-tenancy, caché, despliegue, seguridad, tecnologías, gestión y trazabilidad) son **complementos** propios de este proyecto SaaS.

### Análisis

| Paso                                                       | Documento                                                                                            |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 0. Necesidad del negocio, problema, objetivos y evidencias | [00-contexto-negocio-y-evidencias.md](docs/00-contexto-negocio-y-evidencias.md)                      |
| 1. Actores                                                 | [01-actores.md](docs/01-analisis-de-sistema/01-actores.md)                                           |
| 2. Historias de usuario                                    | [02-historias-del-usuario.md](docs/01-analisis-de-sistema/02-historias-del-usuario.md)               |
| 3. Requisitos funcionales                                  | [03-requisitos-funcionales.md](docs/01-analisis-de-sistema/03-requisitos-funcionales.md)             |
| 4. Atributos de calidad                                    | [04-atributos-de-calidad.md](docs/01-analisis-de-sistema/04-atributos-de-calidad.md)                 |
| 5. Restricciones                                           | [05-restricciones.md](docs/01-analisis-de-sistema/05-restricciones.md)                               |
| 6. Drivers arquitectónicos                                 | [06-driver-arquitectonicos.md](docs/01-analisis-de-sistema/06-driver-arquitectonicos.md)             |
| 7. Decisiones arquitectónicas (ADR)                        | [07-decisiones-arquitectonicas.md](docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)     |
| 8. Escenarios de calidad                                   | [08-escenarios-atributos-calidad.md](docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md) |

### Arquitectura y diseño

| Tema                                         | Documento                                                                                      |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Arquitectura inicial (3 capas → 4 capas)     | [arquitectura-inicial.md](docs/02-arquitectura-software/arquitectura-inicial.md)               |
| Estilo: monolito modular                     | [estilo-arquitectonico.md](docs/02-arquitectura-software/estilo-arquitectonico.md)             |
| Enfoque: Clean Architecture y 4 capas        | [enfoque-arquitectonico.md](docs/02-arquitectura-software/enfoque-arquitectonico.md)           |
| Tácticas                                     | [tacticas-arquitectonicas.md](docs/02-arquitectura-software/tacticas-arquitectonicas.md)       |
| Componentes                                  | [componentes-arquitectonicos.md](docs/02-arquitectura-software/componentes-arquitectonicos.md) |
| Multi-tenancy y datos                        | [multi-tenancy-y-datos.md](docs/02-arquitectura-software/multi-tenancy-y-datos.md)             |
| API REST: las 103 rutas, errores y contratos | [api-rest.md](docs/02-arquitectura-software/api-rest.md)                                       |
| Guía de la API (primeros pasos con curl)     | [guia-de-la-api.md](docs/02-arquitectura-software/guia-de-la-api.md)                           |
| Caché con Redis                              | [estrategia-de-cache.md](docs/02-arquitectura-software/estrategia-de-cache.md)                 |
| Despliegue y escalabilidad                   | [despliegue-y-escalabilidad.md](docs/02-arquitectura-software/despliegue-y-escalabilidad.md)   |
| Seguridad y privacidad                       | [seguridad-y-privacidad.md](docs/02-arquitectura-software/seguridad-y-privacidad.md)           |
| Tecnologías                                  | [tecnologias.md](docs/02-arquitectura-software/tecnologias.md)                                 |
| Diseño interno, patrones y SOLID             | [diseño-interno/](docs/03-diseño-de-software/diseño-interno/)                                  |

### Modelo C4

| Nivel                   | Documento                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| 1. Contexto del sistema | [Nivel1-DiagramadeContextodelSistema.md](docs/04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md) |
| 2. Contenedores         | [Nivel2-DiagramadeContenedores.md](docs/04-modelo-c4/Nivel2-DiagramadeContenedores.md)             |
| 3. Componentes          | [Nivel3-Diagrama-de-Componentes.md](docs/04-modelo-c4/Nivel3-Diagrama-de-Componentes.md)           |
| 4. Código               | [Nivel4-DiagramadeCodigo.md](docs/04-modelo-c4/Nivel4-DiagramadeCodigo.md)                         |

### Gestión y trazabilidad

| Tema                                                              | Documento                                                                            |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Scrum                                                             | [01-scrum.md](docs/05-gestion/01-scrum.md)                                           |
| Backlog y sprints                                                 | [02-backlog-y-sprints.md](docs/05-gestion/02-backlog-y-sprints.md)                   |
| Desarrollo guiado por especificaciones (SDD)                      | [03-sdd-spec-kit.md](docs/05-gestion/03-sdd-spec-kit.md)                             |
| Pruebas                                                           | [04-pruebas.md](docs/05-gestion/04-pruebas.md)                                       |
| Riesgos                                                           | [05-riesgos.md](docs/05-gestion/05-riesgos.md)                                       |
| MVP y evolución                                                   | [06-mvp-y-evolucion.md](docs/05-gestion/06-mvp-y-evolucion.md)                       |
| Guion de exposición y defensa                                     | [07-guion-exposicion-y-defensa.md](docs/05-gestion/07-guion-exposicion-y-defensa.md) |
| Adopción y capacitación de usuarios                               | [08-adopcion-y-capacitacion.md](docs/05-gestion/08-adopcion-y-capacitacion.md)       |
| **Trazabilidad** HU → RF → AC/EQ → DA → ADR → componente → prueba | [trazabilidad.md](docs/trazabilidad.md)                                              |

## 🧱 3. Estructura del proyecto

```text
proyecto-final-barberia-ayacucho/
│
├── README.md                                  ← este archivo
│
├── docs/                                      ← toda la documentación
│   ├── 00-contexto-negocio-y-evidencias.md    necesidad, problema, objetivos, alcance, evidencias
│   │
│   ├── 01-analisis-de-sistema/                qué necesita el sistema
│   │   ├── 01-actores.md
│   │   ├── 02-historias-del-usuario.md        HU01–HU29
│   │   ├── 03-requisitos-funcionales.md       RF01–RF38
│   │   ├── 04-atributos-de-calidad.md         AC01–AC06
│   │   ├── 05-restricciones.md                RC01–RC16
│   │   ├── 06-driver-arquitectonicos.md       DA01–DA12
│   │   ├── 07-decisiones-arquitectonicas.md   ADR-001–ADR-033
│   │   └── 08-escenarios-atributos-calidad.md EQ-01–EQ-24
│   │
│   ├── 02-arquitectura-software/              cómo se organiza el sistema
│   │   ├── arquitectura-inicial.md
│   │   ├── estilo-arquitectonico.md
│   │   ├── enfoque-arquitectonico.md
│   │   ├── componentes-arquitectonicos.md
│   │   ├── tacticas-arquitectonicas.md
│   │   ├── api-rest.md
│   │   ├── guia-de-la-api.md
│   │   ├── multi-tenancy-y-datos.md
│   │   ├── estrategia-de-cache.md
│   │   ├── despliegue-y-escalabilidad.md
│   │   ├── seguridad-y-privacidad.md
│   │   └── tecnologias.md
│   │
│   ├── 03-diseño-de-software/
│   │   └── diseño-interno/
│   │       ├── diseño-interno-de-modulos.md
│   │       ├── patrones-de-diseño.md
│   │       └── principios-de-diseño.md
│   │
│   ├── 04-modelo-c4/                          los cuatro niveles del modelo C4
│   │   ├── Nivel1-DiagramadeContextodelSistema.md
│   │   ├── Nivel2-DiagramadeContenedores.md
│   │   ├── Nivel3-Diagrama-de-Componentes.md
│   │   └── Nivel4-DiagramadeCodigo.md
│   │
│   ├── 05-gestion/                            cómo se organiza el trabajo
│   │   ├── 01-scrum.md
│   │   ├── 02-backlog-y-sprints.md
│   │   ├── 03-sdd-spec-kit.md
│   │   ├── 04-pruebas.md
│   │   ├── 05-riesgos.md
│   │   ├── 06-mvp-y-evolucion.md
│   │   ├── 07-guion-exposicion-y-defensa.md
│   │   └── 08-adopcion-y-capacitacion.md
│   │
│   └── trazabilidad.md                        matriz que une todo lo anterior
│
├── img/                                       diagramas en PNG, al mismo nivel que docs (código Mermaid en cada documento)
│
├── specs/                                     especificaciones de Spec Kit (una carpeta por funcionalidad)
│   ├── 001-registro-acceso-barberia/          spec, plan, tareas, contratos, guía rápida
│   ├── 002-catalogo-citas-cliente/
│   ├── 003-suscripciones-pagos/
│   ├── 004-notificaciones-reprogramacion/
│   ├── 005-asistente-ia-reportes/
│   ├── 006-escalado-cache-balanceo/
│   ├── 007-indicadores-datos-personales/
│   ├── 008-adelanto-reserva-qr/
│   ├── 009-evidencia-calidad/
│   ├── 010-acceso-verificado/
│   └── 011-carga-masiva-catalogo/
│
├── .github/workflows/                         integración continua (formato, lint, build y pruebas)
│
└── tecnologia/                                ← recursos tecnológicos
    └── plataforma-barberias/                  ← la aplicación (se construye con SDD y Spec Kit)
        ├── README.md                          qué contiene y cómo ejecutarla
        ├── docker-compose.yml                 entorno local: db, redis, preparar-backend, backend-1, backend-2,
        │                                      nginx, pasarela-simulada, mailpit, whatsapp-simulado, frontend
        │                                      y semilla (perfil herramientas)
        ├── db/init/                           roles de PostgreSQL
        ├── nginx/                             balanceador local
        ├── backend/                           NestJS: M01 a M06 (ver estructura del backend)
        │   └── simulador-pagos/               pasarela de pagos simulada (fuera del monolito)
        └── frontend/                          React con Vite y TypeScript, sistema de diseño propio con Radix UI
            ├── src/styles/                    tokens del sistema de diseño (tema claro y oscuro)
            ├── src/components/                ui/ (componentes base), app/ y plataforma/ (estructura), marca/
            ├── src/pages/                     acceso, panel/ (barbería), publico/ (reserva), cliente/, plataforma/
            └── public/                        favicon, robots.txt e img/ (fotos de marca y su licencia)
```

Las imágenes de los diagramas están en `img/` y se incrustan con rutas relativas. Cada una trae su código Mermaid editable en un bloque desplegable.

### Estructura del backend

Se ubica en `tecnologia/plataforma-barberias/backend/src/`.

Seis módulos (cinco de negocio y un núcleo compartido). Hoy existen los seis: **M01 a M06** (M04 desde la funcionalidad 005). Los módulos con dos responsabilidades cercanas se dividen en submódulos, y cada submódulo lleva las mismas cuatro capas (Clean Architecture). La regla de dependencia apunta siempre hacia el dominio.

```text
backend/src/
├── host/                         raíz de composición: guardias de autenticación y rol, filtro de errores, salud, tareas
├── modules/
│   ├── acceso-barberias/         M01   submódulos: identidad, barberias, clientes, solicitudes-datos (007)
│   ├── asistente-reportes/       M04   submódulos: reportes, asistente, comun (005)
│   ├── catalogo-citas/           M02   submódulos: catalogo, citas
│   ├── notificaciones/           M05   avisos por correo y WhatsApp (004 y 008)
│   └── suscripciones-pagos/      M03   submódulos: suscripciones, pagos, plataforma, adelantos
│
│   cada submódulo contiene:
│       presentation/    controladores y DTO
│       application/     casos de uso y puertos
│       domain/          entidades y reglas
│       infrastructure/  repositorios y adaptadores
│
└── shared/                       M06   contexto de tenant, transacción con RLS, auditoría, caché, límites,
                                        reloj y zona horaria, resiliencia, tareas programadas,
                                        registro de indicadores de la plataforma (007)
```

Si el sistema crece, un submódulo puede promoverse a módulo (o extraerse como servicio) sin cambiar su contrato. Ver [estilo-arquitectonico.md](docs/02-arquitectura-software/estilo-arquitectonico.md#41-cómo-crece-el-sistema).

## 🧭 4. Vista rápida de la arquitectura

| Aspecto                        | Decisión                                                                                                                                                                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estilo                         | Monolito modular, 6 módulos (con submódulos) y dependencias permitidas explícitas                                                                                                                                                                        |
| Capas                          | Presentación, aplicación, dominio e infraestructura                                                                                                                                                                                                      |
| Aislamiento entre barberías    | `tenant_id` firmado en el token + Row-Level Security                                                                                                                                                                                                     |
| Reservas sin duplicados        | Restricción de exclusión en PostgreSQL (`EXCLUDE USING gist`)                                                                                                                                                                                            |
| Caché                          | Redis como caché selectiva y para contadores no críticos (límite general de solicitudes); nunca fuente de verdad. Contadores de seguridad y de costo en PostgreSQL                                                                                       |
| Pagos                          | Puerto `PaymentGateway` con una pasarela **simulada**; notificación firmada e idempotente; conciliación; transferencia con comprobante                                                                                                                   |
| Administrador de la plataforma | Fuera de las barberías, con segundo factor (TOTP) y rol de base de solo lectura (ADR-031)                                                                                                                                                                |
| IA (implementado, 005)         | Puerto `AIProvider` (falso en pruebas y Compose; OpenRouter solo en desarrollo; producción por decidir); intención cerrada, herramientas de solo lectura por rol, respuesta con plantillas, cuotas en PostgreSQL y registro sin texto (ADR-027, ADR-028) |
| Notificaciones (implementado)  | Puerto `NotificationChannel` (correo y WhatsApp), asíncrono, con respaldo por correo                                                                                                                                                                     |
| Despliegue                     | Local: Nginx + dos réplicas del backend con Docker Compose (ADR-030). Nube (desplegado): una EC2 de AWS con Caddy (HTTPS) en `ayacuchobarber.shop`, DNS en Cloudflare, sin CDN, sin balanceador ni respaldos ([pruebas §5](docs/05-gestion/04-pruebas.md#5-despliegue-de-demostración-en-aws-ec2-única-y-pruebas-contra-la-demo-publicada-2026-12-08)). Planificado: Application Load Balancer (ADR-006) |
| Interfaz web                   | React + Vite + TypeScript; sistema de diseño propio (tema claro y oscuro) con Radix UI; WCAG 2.2 AA; pantallas con carga diferida (ADR-014, 016, 018)                                                                                                    |
| Sesión en el navegador         | Token de acceso solo en memoria; renovación con cookie HttpOnly; indicador `hay_sesion` (ADR-010, 017)                                                                                                                                                   |

## ▶️ Cómo ejecutar la aplicación

```bash
# bash (Linux, macOS o WSL)
cd tecnologia/plataforma-barberias
bash scripts/preparar-entorno.sh                          # crea el .env de desarrollo con claves y sales nuevas
docker compose up -d                                      # compila y migra una sola vez; luego arrancan las réplicas
docker compose --profile herramientas run --rm semilla    # dos barberías de ejemplo (idempotente)
```

```powershell
# PowerShell
cd tecnologia/plataforma-barberias
.\scripts\preparar-entorno.ps1
docker compose up -d
docker compose --profile herramientas run --rm semilla
```

`preparar-entorno` nunca escribe en un `.env` que ya exista: solo informa los nombres de las variables que le faltan
(funcionalidad 009, US3). Las cuentas de la demo local están en el [README de la semilla](tecnologia/plataforma-barberias/semilla/README.md).

Aplicación web en <http://localhost:5173>, API (por Nginx) en <http://localhost:3000/api/v1/salud> y pasarela simulada en <http://localhost:3100>. Ejecución sin Docker, comprobaciones (las mismas del CI) y notas del entorno en el [README de la aplicación](tecnologia/plataforma-barberias/README.md). Guías con los escenarios de validación: [001](specs/001-registro-acceso-barberia/quickstart.md), [002](specs/002-catalogo-citas-cliente/quickstart.md), [003](specs/003-suscripciones-pagos/quickstart.md) y [006](specs/006-escalado-cache-balanceo/quickstart.md).

## 🔎 5. Reglas de rigor aplicadas

- Cada dato de Perú o Ayacucho lleva fuente, nivel (nacional o regional) y estado de verificación. Ninguna cifra nacional se atribuye a Ayacucho.
- Los umbrales numéricos son **metas propuestas por validar** con pruebas. Los precios de planes son **ejemplos hipotéticos**.
- Cada componente se etiqueta como **implementado, prototipado, planificado o futuro**. Hoy están **implementadas** las funcionalidades 001 (registro, acceso con roles y aislamiento), 002 (catálogo, citas y cuenta de cliente), 003 (suscripciones y pagos, con la pasarela simulada), 006 (balanceador, dos réplicas y Redis), 004 (notificaciones y reprogramación, con correo contra Mailpit y WhatsApp simulado), 008 (adelanto de reserva, con verificación manual del pago), 005 (asistente de IA y reportes, con el proveedor de IA falso), 007 (indicadores de la plataforma y solicitudes sobre datos personales, sin las partes que su especificación deja como no construidas), 010 (correo verificado del cliente, recuperación de la contraseña y textos legales publicados) y 011 (carga masiva de servicios y barberos). 009 (evidencia de calidad y despliegue) quedó **cerrada con limitaciones** el 2026-12-11: fases 0 y 1 construidas (gobierno, arranque reproducible y semilla) fase 2 (carga con k6, medida en local el 2026-12-07: no cumple EQ-01 ni EQ-02) y fase 3 (5 recorridos E2E con Playwright, 5 de 5 en 5 corridas locales, y axe y Lighthouse automatizados, el 2026-12-07) y fase 4 (interfaz de producción en Nginx en el 8080 y PR03, medido en local el 2026-12-07: 1,35× frente a 1,6×, no cumple, con 0 solicitudes perdidas) y fase 5 (cobertura medida en local el 2026-12-08, en una corrida aparte: backend líneas 98.2 % y ramas 84.23 %, frontend líneas 94.49 % y ramas 83.57 %; y las 11 pruebas frágiles, sin fallas en 3 corridas completas seguidas; [pruebas §2.9](docs/05-gestion/04-pruebas.md)) y fase 6 (base de datos con volumen, planes, pool y simulacro PR22, en local el 2026-12-10), fase 7 (demo en una sola EC2 con Caddy en `https://ayacuchobarber.shop`, comprobada el 2026-12-11; sin CDN; despliegue automático funcionando y SC-010 cumplido en tiempo, 267 s y 291 s) y fase 8 (subdominio por barbería preparado y probado en local, **no publicado**) ([desviaciones](specs/009-evidencia-calidad/spec.md#desviaciones); [limitaciones](specs/009-evidencia-calidad/contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11)). Últimos totales completos en local (corrida final del cierre de 009, 2026-12-11): backend, unitarias 1 242, integración 2 408 (3 omitidas sin credenciales ni llave) y arquitectura 64; frontend 424; **4 138 pasan y 0 fallan**; detalle en [pruebas §5](docs/05-gestion/04-pruebas.md). Lo único desplegado en la nube es esa demo en una EC2; la arquitectura objetivo (ALB y varias instancias) no. El estado de cada componente está en la [trazabilidad](docs/trazabilidad.md).
- Diagramas en Mermaid (compatibles con GitHub). Citas en APA 7.

## 🏷️ 6. Convenciones

**Identificadores**

| Código    | Significado             |
| --------- | ----------------------- |
| `HU01`    | Historia de usuario     |
| `RF01`    | Requisito funcional     |
| `AC01`    | Atributo de calidad     |
| `EQ-01`   | Escenario de calidad    |
| `RC01`    | Restricción             |
| `DA01`    | Driver arquitectónico   |
| `ADR-001` | Decisión arquitectónica |
| `M01`     | Módulo / componente     |
| `T01`     | Táctica                 |
| `PR01`    | Prueba                  |

**Commits:** `feat`, `fix`, `chore`, `docs`, `test`, `refactor`. Ejemplo: `docs: agregar escenarios de calidad`.

## 📚 7. Referencias del proyecto

Fuentes de consulta que respaldan las decisiones de esta documentación. Las citas completas en APA 7 y el nivel de verificación de cada dato están en [00-contexto-negocio-y-evidencias.md](docs/00-contexto-negocio-y-evidencias.md).

**Modelado y arquitectura**

- Brown, S. _The C4 model for visualising software architecture_. <https://c4model.com>
- Martin, R. C. (2017). _Clean Architecture: A Craftsman's Guide to Software Structure and Design_. Prentice Hall.
- Bass, L., Clements, P., & Kazman, R. (2021). _Software Architecture in Practice_ (4.ª ed.). Addison-Wesley.
- Mermaid. _Documentación de diagramas como código_. <https://mermaid.js.org>

**Datos y multi-tenancy**

- PostgreSQL. _Row Security Policies_. <https://www.postgresql.org/docs/current/ddl-rowsecurity.html>
- PostgreSQL. _Range Types y restricciones de exclusión_. <https://www.postgresql.org/docs/current/rangetypes.html>
- Redis. _Documentación oficial_. <https://redis.io/docs/>

**Pagos y mensajería (proveedores candidatos, sin contratar)**

- Culqi. _Documentación para desarrolladores_. <https://docs.culqi.com>
- Meta. _WhatsApp Business Platform_. <https://developers.facebook.com/docs/whatsapp>

**Proceso de trabajo**

- Schwaber, K., & Sutherland, J. _La Guía de Scrum_. <https://scrumguides.org>
- GitHub. _Spec Kit_ (desarrollo guiado por especificaciones). <https://github.com/github/spec-kit>
- American Psychological Association. (2020). _Publication Manual of the American Psychological Association_ (7.ª ed.).

**Marco legal (Perú)**

- Ley N.° 29733, Ley de Protección de Datos Personales, y su reglamento. Verificar el texto vigente en El Peruano y en <https://www.gob.pe>. Esta documentación no constituye asesoría legal.

**Material del curso**

- Guías 02, 03 y 04 de IS-488 Arquitectura de Software (UNSCH, 2026-II) y material de diagramas C4.

---

<div align="center">

**Sem Torres** · Escuela Profesional de Ingeniería de Sistemas · UNSCH · 2026-II

</div>
