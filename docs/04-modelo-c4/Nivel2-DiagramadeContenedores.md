# C4 Nivel 2: Diagrama de contenedores

**Propósito.** Abrir la caja de la plataforma y mostrar las aplicaciones y almacenes de datos que la componen. **Audiencia:** equipo técnico y evaluadores.

> En C4, **contenedor** es una aplicación o almacén de datos ejecutable por separado (no necesariamente Docker). El backend es **un solo contenedor** (monolito modular); sus módulos se muestran en el nivel 3 como componentes.

**Zoom del nivel 1.** Se mantienen las relaciones del nivel 1: las personas usan la plataforma (ahora, mediante la interfaz web); la plataforma (ahora, el backend) se relaciona con la pasarela de pagos y con IA, correo y WhatsApp (hoy con proveedores simulados: IA falsa, Mailpit y simulador de WhatsApp).

![C4 Nivel 2: contenedores](../../img/c4-nivel2-contenedores.png)

_Figura 1. C4 nivel 2: contenedores._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart TB
    USR(["Personas<br/>4 roles"])
    subgraph LIMITE["Plataforma de barberías"]
        WEB["Interfaz web<br/>React + Vite<br/>en local: build servido por Nginx :8080<br/>(desarrollo: Vite :5173)"]
        API["Backend<br/>NestJS, monolito modular<br/>2 réplicas en local"]
        PG[("PostgreSQL 16<br/>fuente de verdad, RLS")]
        RD[("Redis 7.4<br/>caché y límites")]
    end
    PAY["Pasarela de pagos<br/>hoy: simulada"]
    EXT["IA, correo y WhatsApp<br/>hoy: proveedor de IA falso,<br/>Mailpit y simulador de WhatsApp"]
    USR -->|"usa [HTTPS]"| WEB
    WEB -->|"API REST /api/v1 [JSON]"| API
    API -->|"SQL"| PG
    API -.->|"caché opcional"| RD
    API -->|"sesión de pago"| PAY
    PAY -->|"notificación firmada"| API
    API -->|"consultas y avisos"| EXT

    classDef persona fill:#ffffff,stroke:#424242,color:#212121
    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef planificado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    class USR persona
    class WEB,API implementado
    class PG,RD datos
    class PAY,EXT externo
```

</details>

Leyenda: la [leyenda común](Nivel1-DiagramadeContextodelSistema.md#leyenda-común-de-todos-los-diagramas). La línea discontinua hacia Redis indica que el backend funciona sin él. El balanceador Nginx no aparece porque es despliegue: está en la [comunicación del entorno local](../02-arquitectura-software/despliegue-y-escalabilidad.md#21-entorno-escalado-local-funcionalidad-006).

Evidencia: `frontend/` (React 19, Vite 6), `backend/` (NestJS 11), `docker-compose.yml` (servicios `db`, `redis`, `backend-1`, `backend-2`, `pasarela-simulada` y, desde 009 fase 4, `preparar-frontend` y el volumen `frontend-dist`), `nginx/templates/web.conf.template`, `backend/src/shared/cache/` y `backend/src/shared/persistence/`.

> **Imagen pendiente de regenerar:** el código Mermaid de arriba ya muestra que, en local, Nginx sirve la interfaz compilada en el 8080 (009, fase 4); la figura PNG (`img/c4-nivel2-contenedores.png`) todavía es la anterior.

## Contenedores

| Contenedor                 | Responsabilidad                                                                            | Tecnología                                                           | Origen           | ADR                         | Estado                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ---------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Interfaz web               | Presentación para los cuatro roles y el administrador; consume la API; sin reglas críticas | React 19, Vite 6 y TypeScript; sistema de diseño propio con Radix UI | RC01, RC03, AC06 | ADR-002, 014, 016, 017, 018 | Implementado (001, 002 y 003): registro, ingreso, panel, catálogo público, reservas, suscripción y `/plataforma`. En local, como en producción: archivos compilados servidos por Nginx en el 8080 con caché inmutable para `assets/` (009, fase 4); en desarrollo, Vite (5173) |
| Backend monolítico modular | Casos de uso, reglas, seguridad e integraciones; módulos con 4 capas; sin estado           | TypeScript con NestJS 11                                             | Todos los RF     | ADR-001, 002, 011           | Implementado: M01, M02, M03, M04 (005), M05 (004) y M06 (parcial)                                                |
| PostgreSQL                 | Fuente de verdad: datos de negocio, restricciones de exclusión, RLS, auditoría             | PostgreSQL 16                                                        | RC04, RF12       | ADR-003, 004, 009, 015      | Implementado: 39 tablas (migraciones 0001 a 0027; las 7 de 004 desde la 0021)                                    |
| Redis                      | Caché del catálogo público y contadores del límite por IP                                  | Redis 7.4, sin persistencia                                          | AC05, DA03       | ADR-005, 029                | Implementado (006)                                                                                               |
| Pasarela simulada          | Hace de proveedor de pagos en local (fuera del monolito; nunca en producción)              | Node 22, `node:http`                                                 | RF23–RF26        | ADR-022                     | Implementado (003)                                                                                               |

## Relaciones con sistemas externos (protocolos)

| Relación                                                                                                               | Protocolo                                                                                           | Observación                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Backend ↔ Proveedor de pagos                                                                                           | HTTP en local con el simulador (HTTPS con el proveedor real); notificación firmada hacia el backend | La notificación no lleva token de usuario sino la firma HMAC del proveedor                                              |
| Backend → Proveedor de IA (005: OpenRouter solo en desarrollo; el falso no sale del proceso; producción _planificada_) | HTTPS (`fetch` con tiempo límite)                                                                   | Solo la pregunta, el contexto, la fecha, la zona y las intenciones del rol; sin catálogo, datos de clientes ni secretos |
| Backend → Servicio de correo (004)                                                                                     | SMTP (`nodemailer`); en desarrollo, Mailpit                                                         | Correo es el canal base y de respaldo                                                                                   |
| Backend → Servicio de WhatsApp (004, simulado)                                                                         | HTTP contra el simulador `whatsapp-simulado`; el proveedor real (HTTPS) está planificado            | Solo con consentimiento del cliente                                                                                     |

## Notas

- **Balanceador de carga:** pertenece al **despliegue**, no a la arquitectura lógica. En local es **Nginx** delante de dos réplicas (ADR-030); en la nube sería el **Application Load Balancer de AWS** (planificado). Ver [despliegue-y-escalabilidad.md](../02-arquitectura-software/despliegue-y-escalabilidad.md). Las réplicas son copias del **mismo** contenedor backend.
- **Servidor de la interfaz (009, fase 4):** en local, el **mismo Nginx** sirve los archivos estáticos de la interfaz compilada en el puerto 8080 (`WEB_PUERTO`) y reenvía `/api/` al mismo grupo de réplicas, en el mismo origen. Es despliegue, como el balanceador; en la nube serían S3 con CloudFront (planificado, [despliegue §4.1](../02-arquitectura-software/despliegue-y-escalabilidad.md#41-aplicación-web-archivos-estáticos)).
- **Demo publicada (009, fase 7; ADR-037):** en una sola EC2, **Caddy** termina el HTTPS (Let's Encrypt) delante de ese mismo Nginx, que escucha solo en `127.0.0.1:8080` y toma la IP real del visitante de `X-Forwarded-For` solo desde la puerta del puente de Docker. **Cloudflare** es solo el DNS (sin proxy ni CDN). Es despliegue, no un contenedor nuevo de la arquitectura, y no es el despliegue objetivo ([despliegue §2.3](../02-arquitectura-software/despliegue-y-escalabilidad.md#23-publicación-de-demostración-en-una-ec2-funcionalidad-009-fase-7-adr-037)).
- El backend es el **único** componente que accede a PostgreSQL y Redis. Ni la interfaz web ni los sistemas externos tienen acceso directo a la base de datos.
- Los pagos se tratan solo en el backend; la interfaz redirige a la página alojada del proveedor (hoy, la del simulador) y no maneja datos de tarjeta (RC12).
- No existe un contenedor de aplicación móvil: queda como evolución futura.

**Anterior:** [Nivel 1](Nivel1-DiagramadeContextodelSistema.md) · **Siguiente:** [Nivel 3 – Componentes](Nivel3-Diagrama-de-Componentes.md).
