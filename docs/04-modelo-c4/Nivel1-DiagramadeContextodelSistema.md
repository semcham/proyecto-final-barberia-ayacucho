# C4 Nivel 1: Diagrama de contexto del sistema

**Propósito.** Mostrar la plataforma como una caja negra, quiénes la usan y con qué sistemas externos se relaciona. **Audiencia:** cualquier persona (evaluadores, propietarios, equipo). No muestra tecnologías internas.

**Buenas prácticas C4 aplicadas.** Notación consistente con una sola leyenda; pocas cajas; cada flecha lleva un verbo; este nivel es el "zoom out" del que parten los niveles 2, 3 y 4.

![C4 Nivel 1: contexto del sistema](../../img/c4-nivel1-contexto.png)

_Figura 1. C4 nivel 1: contexto del sistema._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart LR
    ADM(["Administrador<br/>de la plataforma"])
    OWN(["Propietario"])
    BAR(["Barbero"])
    CLI(["Cliente"])
    SYS["Plataforma de barberías<br/>[sistema]<br/>barberías, catálogo, citas,<br/>suscripciones y pagos"]
    PAY["Proveedor de pagos<br/>hoy: pasarela simulada"]
    AI["Proveedor de IA"]
    MSG["Correo y WhatsApp"]

    ADM -->|"suspende, activa planes,<br/>revisa comprobantes"| SYS
    OWN -->|"gestiona su barbería<br/>y paga la suscripción"| SYS
    BAR -->|"agenda y disponibilidad"| SYS
    CLI -->|"ingresa, verifica su correo y reserva"| SYS
    SYS -->|"cobra la suscripción [HTTPS]"| PAY
    PAY -->|"notificación firmada [HTTPS]"| SYS
    SYS -.->|"consultas"| AI
    SYS -.->|"avisos de cita"| MSG

    classDef persona fill:#ffffff,stroke:#424242,color:#212121
    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    class ADM,OWN,BAR,CLI persona
    class SYS implementado
    class PAY,AI,MSG externo
```

</details>

Leyenda: blanco = persona; azul grisáceo = sistema propio; naranja = sistema externo; azul claro = datos. Flecha discontinua = relación planificada. Correo y WhatsApp se agrupan en una caja para que el diagrama se lea de un vistazo; son dos servicios distintos (EXT-03 y EXT-04).

Evidencia: actores en [01-actores](../01-analisis-de-sistema/01-actores.md); rutas en `backend/src/modules/*/*/presentation/*.controller.ts`; pasarela simulada en `backend/simulador-pagos/` y `docker-compose.yml` (servicio `pasarela-simulada`); correo por SMTP contra Mailpit y WhatsApp simulado en `backend/src/modules/notificaciones/`, `backend/simulador-whatsapp/` y los servicios `mailpit` y `whatsapp-simulado` (004). IA (005): el puerto `AIProvider` y sus adaptadores en `backend/src/modules/asistente-reportes/asistente/infrastructure/` (falso, OpenRouter solo en desarrollo y "ninguno"). No hay proveedores reales de IA de producción, de correo ni de WhatsApp.

## Leyenda común de todos los diagramas

![Leyenda de colores](../../img/c4-leyenda.png)

_Figura 2. Convención de colores que usan todos los diagramas de `docs/`._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart LR
    L0(["Persona"]):::persona
    L1["Sistema propio"]:::implementado
    L3["Sistema externo"]:::externo
    L4[("Datos")]:::datos
    L0 -->|"usa o llama"| L1
    L1 -->|"lee y escribe"| L4
    L1 -.->|"uso opcional o por evento"| L3
    classDef persona fill:#ffffff,stroke:#424242,color:#212121
    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
```

</details>

En algunos diagramas se usa además rojo para una solicitud rechazada. Los diagramas de secuencia y entidad-relación no admiten colores por caja: su estado se indica en el título y en la línea "Leyenda" debajo de cada uno.

## Elementos y su origen

| Elemento                        | Tipo            | Origen (requisito)                                              | Estado                                                                                                                                                   |
| ------------------------------- | --------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administrador de la plataforma  | Persona         | HU01, HU19, HU26 / RF02, RF22, RF31                             | Implementado (003); indicadores agregados (RF31) en 007; la vista de la auditoría (HU26), no construida                                                  |
| Propietario de barbería         | Persona         | HU02–HU04, HU17, HU18, HU23, HU24 / RF01, RF06, RF20, RF29      | Implementado (001–005, 007 y 008); reportes e IA en 005; atiende las solicitudes sobre datos personales en 007 (sus propias solicitudes, no construidas) |
| Barbero                         | Persona         | HU09, HU14 / RF09, RF15, RF16                                   | Implementado (002); solicitudes sobre sus datos en 007                                                                                                   |
| Cliente                         | Persona         | HU06, HU10–HU13, HU22, HU25 / RF05, RF11–RF14, RF27, RF30, RF33 | Implementado (002, 004, 005 y 007): reprogramar y avisos (004), asistente de IA (005), solicitudes sobre sus datos (007)                                 |
| Plataforma SaaS                 | Sistema         | Todos los RF                                                    | De 38 RF, 37 implementados y 1 parcial (RF32)                                                                                                            |
| Proveedor de pagos              | Sistema externo | RF23–RF26, RC05, ADR-007, ADR-022                               | **Simulado** (pasarela simulada); proveedor real planificado (candidato: Culqi, sin contratar)                                                           |
| Proveedor de IA                 | Sistema externo | RF27, RF28, RC11, ADR-008, ADR-027                              | En pruebas y Compose, un proveedor **falso** (sin red); OpenRouter solo en desarrollo; producción planificada (sin elegir)                               |
| Servicio de correo              | Sistema externo | RF30, HU25                                                      | Integrado por SMTP (004), probado con Mailpit; proveedor de producción sin elegir                                                                        |
| Servicio de mensajería WhatsApp | Sistema externo | RF30, RF33, HU25, ADR-013                                       | Integrado con un simulador (004); proveedor real sin elegir (solo si es viable)                                                                          |

## Notas

- La plataforma es **solo web**: no aparece ninguna aplicación móvil nativa (evolución futura).
- Los clientes **no pagan citas** en esta etapa: el proveedor de pagos solo se relaciona con la suscripción de las barberías.
- Ningún sistema externo accede directamente a la base de datos.
- **Demo publicada (009, fase 7; ADR-037):** los usuarios llegan por `https://ayacuchobarber.shop`. **Cloudflare** solo resuelve el DNS (sin proxy ni CDN), **GitHub** solo es consultado por el actualizador de la EC2 (CD por extracción) y **Telegram** solo recibe, si está configurado, el aviso del resultado de cada despliegue (T145d). Son infraestructura del despliegue de demostración, no sistemas con los que la plataforma intercambie datos de negocio, por eso no se agregan al diagrama.

**Siguiente nivel:** [Nivel 2 – Contenedores](Nivel2-DiagramadeContenedores.md).
