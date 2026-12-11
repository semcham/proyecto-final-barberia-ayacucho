# SDD (Spec-Driven Development) y Spec Kit

**SDD** es la forma de **especificar antes de implementar**: la especificación es el artefacto principal y guía el plan, las tareas y el código. No es un estilo arquitectónico ni un marco de gestión.

## 1. Flujo aplicado

![Flujo de SDD con Spec Kit](../../img/flujo-sdd.png)

_Figura 1. Flujo de SDD que siguen las funcionalidades 001, 002, 003 y 006._

<details>
<summary>Código fuente del diagrama (Mermaid)</summary>

```mermaid
flowchart TB
    A["Constitución 1.8.0"] --> B["Especificación<br/>spec.md"]
    B --> C["Plan y ADR<br/>plan.md"]
    C --> D["Tareas<br/>tasks.md"]
    D --> E["Implementación"]
    E --> F["Verificación<br/>pruebas y quickstart"]
    F -.->|"ajustes"| B

    classDef implementado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef planificado fill:#e8eef7,stroke:#3b5b8c,color:#1f2d4a
    classDef externo fill:#fff3e0,stroke:#ef6c00,color:#e65100
    classDef datos fill:#e3f2fd,stroke:#1565c0,color:#0d47a1
    classDef rechazo fill:#ffebee,stroke:#c62828,color:#b71c1c
    class A,B,C,D,E,F implementado
```

</details>

Leyenda: todos los pasos se aplicaron en las cuatro funcionalidades. Entre la especificación y el plan se usó `/speckit-clarify` cuando hubo dudas, y entre las tareas y la implementación, `/speckit-analyze` para revisar la consistencia.

Evidencia: `.specify/memory/constitution.md` (versión 1.8.0), `specs/001-registro-acceso-barberia/`, `specs/002-catalogo-citas-cliente/`, `specs/003-suscripciones-pagos/` y `specs/006-escalado-cache-balanceo/` (cada una con `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md` y `tasks.md`).

| Paso                   | Contenido en este proyecto                                                                                                                               | Relación con el backlog                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Constitución           | `.specify/memory/constitution.md` (1.8.0, doce principios): monolito modular, 4 capas, aislamiento de tenant, sin datos de tarjeta, pruebas obligatorias | Vincula todas las HU                    |
| Especificación         | Por funcionalidad: HU, escenarios, límites                                                                                                               | Una especificación por HU o grupo de HU |
| Requisitos y criterios | RF y criterios de aceptación de [02](../01-analisis-de-sistema/02-historias-del-usuario.md)                                                              | HU → RF                                 |
| Diseño técnico         | Decisiones y diagramas ya documentados ([ADR](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md), C4)                                           | ADR                                     |
| Tareas                 | Lista ordenada derivada del plan                                                                                                                         | Sprint Backlog                          |
| Implementación         | Código por módulo                                                                                                                                        | Incremento                              |
| Verificación           | Pruebas PRnn contra EQ y criterios                                                                                                                       | DoD                                     |

## 2. Estructura de carpetas

```text
.specify/memory/constitution.md       constitución del proyecto (1.8.0)
specs/
  001-registro-acceso-barberia/       implementada
  002-catalogo-citas-cliente/         implementada
  003-suscripciones-pagos/            implementada (pasarela simulada)
  004-notificaciones-reprogramacion/  implementada (correo con Mailpit, WhatsApp simulado)
  005-asistente-ia-reportes/          implementada (proveedor de IA falso; OpenRouter solo en desarrollo)
  006-escalado-cache-balanceo/        implementada
  007-indicadores-datos-personales/   implementada (sin las partes que su especificación deja como no construidas)
  008-adelanto-reserva-qr/            implementada (verificación manual del pago)
  009-evidencia-calidad/              cerrada con limitaciones (2026-12-11): fases 0 a 6 en local
                                      (arranque, k6, E2E, Nginx y PR03, cobertura, base de datos);
                                      7, demo en una EC2 con Caddy (sin CDN; SC-010 cumple, 291 s);
                                      8, subdominio preparado en local, no publicado;
                                      10 (2026-12-11), rendimiento móvil y rediseño
                                      visual: especificada y aclarada, sin construir
  010-acceso-verificado/              implementada
  011-carga-masiva-catalogo/          implementada
docs/                                 análisis, arquitectura, diseño, C4, gestión (ADR en 07-decisiones)
tecnologia/plataforma-barberias/      backend/ y frontend/: la aplicación
```

## 3. Spec Kit (herramienta en uso)

Spec Kit es un conjunto de herramientas de código abierto para desarrollo guiado por especificaciones (repositorio `github/spec-kit`). Lo registrado en el README consultado:

| Elemento                  | Lo leído                                                                                                                  | Estado                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Requisitos                | Python 3.11 o superior y `uv`                                                                                             | Primaria; verificar                              |
| Instalación               | `uv tool install specify-cli`                                                                                             | Primaria; verificar                              |
| Inicialización            | `specify init my-project --integration copilot`                                                                           | Primaria; verificar                              |
| Comandos del flujo núcleo | `/speckit-constitution`, `/speckit-specify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`, `/speckit-converge` | Primaria; **la sintaxis cambia entre versiones** |

> **Comandos usados en este repositorio:** `/speckit-constitution`, `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-analyze` e `/speckit-implement` (definidos en `.claude/skills/`). Otras versiones de Spec Kit los nombran con punto (`/speckit.constitution`); antes de cambiar de versión, confirmar con `specify --help`.

## 4. Cómo se conecta con el resto

- Cada especificación referencia su HU, sus RF, los EQ que debe cumplir y los ADR que respeta.
- La verificación usa las pruebas PRnn de [04-pruebas.md](04-pruebas.md).
- Una especificación se considera terminada cuando cumple el DoD ([01-scrum.md](01-scrum.md#4-definition-of-done-dod)).

## 5. Los 22 puntos de SDD y dónde están en el repositorio

| N.° | Punto SDD                    | Archivo                                                                                                                                                 |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Constitución del proyecto    | `.specify/memory/constitution.md` (1.8.0)                                                                                                               |
| 2   | Contexto y problema          | [00-contexto](../00-contexto-negocio-y-evidencias.md)                                                                                                   |
| 3   | Actores                      | [01-actores](../01-analisis-de-sistema/01-actores.md)                                                                                                   |
| 4   | Alcance y exclusiones        | [README](../../README.md), [05-restricciones](../01-analisis-de-sistema/05-restricciones.md)                                                            |
| 5   | Historias de usuario         | [02-historias-del-usuario](../01-analisis-de-sistema/02-historias-del-usuario.md)                                                                       |
| 6   | Requisitos funcionales       | [03-requisitos-funcionales](../01-analisis-de-sistema/03-requisitos-funcionales.md)                                                                     |
| 7   | Atributos de calidad         | [04-atributos-de-calidad](../01-analisis-de-sistema/04-atributos-de-calidad.md)                                                                         |
| 8   | Restricciones                | [05-restricciones](../01-analisis-de-sistema/05-restricciones.md)                                                                                       |
| 9   | Drivers                      | [06-driver-arquitectonicos](../01-analisis-de-sistema/06-driver-arquitectonicos.md)                                                                     |
| 10  | Escenarios de calidad        | [08-escenarios](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md)                                                                           |
| 11  | Decisiones (ADR)             | [07-decisiones](../01-analisis-de-sistema/07-decisiones-arquitectonicas.md)                                                                             |
| 12  | Modelo de datos              | [multi-tenancy-y-datos](../02-arquitectura-software/multi-tenancy-y-datos.md)                                                                           |
| 13  | Diseño de API                | [api-rest](../02-arquitectura-software/api-rest.md)                                                                                                     |
| 14  | Estilo y componentes         | [estilo](../02-arquitectura-software/estilo-arquitectonico.md), [componentes](../02-arquitectura-software/componentes-arquitectonicos.md)               |
| 15  | Seguridad y privacidad       | [seguridad-y-privacidad](../02-arquitectura-software/seguridad-y-privacidad.md)                                                                         |
| 16  | IA con herramientas cerradas | Especificaciones de ejemplo IA-001 e IA-002 (sección 6, anteriores a 005); lo construido, en [specs/005](../../specs/005-asistente-ia-reportes/spec.md) |
| 17  | Diseño interno               | [diseño interno](../03-diseño-de-software/diseño-interno/)                                                                                              |
| 18  | Modelo C4                    | [modelo C4](../04-modelo-c4/)                                                                                                                           |
| 19  | Despliegue                   | [despliegue-y-escalabilidad](../02-arquitectura-software/despliegue-y-escalabilidad.md)                                                                 |
| 20  | Pruebas                      | [04-pruebas](04-pruebas.md)                                                                                                                             |
| 21  | Backlog y sprints            | [02-backlog-y-sprints](02-backlog-y-sprints.md)                                                                                                         |
| 22  | Trazabilidad                 | [trazabilidad](../trazabilidad.md)                                                                                                                      |

## 6. Especificaciones de ejemplo

Son ejemplos cortos para la exposición. Las especificaciones completas son los `spec.md` de cada carpeta de `specs/`.

### US-001 Reserva de cita (HU-10 a HU-12 · RF11, RF12 · EQ de consistencia)

**Como** cliente **quiero** reservar un servicio con un barbero en un horario libre **para** asegurar mi atención.

| Criterio | Dado / Cuando / Entonces                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------- |
| CA1      | Dado un horario libre, cuando el cliente confirma, entonces se crea la cita en estado CONFIRMADA                                  |
| CA2      | Dado un horario ya ocupado, cuando otro cliente intenta reservarlo, entonces recibe 409 `HORARIO_NO_DISPONIBLE` y no se crea nada |
| CA3      | Dadas 200 solicitudes simultáneas por el mismo horario, entonces solo una cita queda creada                                       |
| CA4      | Dada una barbería con suscripción vencida o suspendida, entonces la reserva se rechaza con 403                                    |
| CA5      | Dado un cliente de otra barbería, entonces no puede ver ni modificar esta cita (RLS)                                              |

Fuera de alcance: cobro de la cita (los pagos son solo de la suscripción). Verificación: `backend/test/integration/citas/reservar.spec.ts`, `concurrencia-reservas.spec.ts` (PR16), `suscripciones/restricciones-estado.spec.ts` y `aislamiento/aislamiento-tenant.spec.ts`. Estado: **implementado** (002 y 003; especificación completa en `specs/002-catalogo-citas-cliente/spec.md`).

### IA-001 Interpretar una solicitud de reserva (RF27) · ejemplo anterior a 005

> **Implementado de otra forma en 005** ([especificación](../../specs/005-asistente-ia-reportes/spec.md), ADR-028): las intenciones del cliente son `servicios`, `barberos` y `horarios_libres`; no hay `proponer_reserva`: el asistente ofrece ir a Reservar con los datos elegidos y la reserva la confirma el cliente allí. El registro va en `assistant_question`, sin texto. Esta ficha queda como el ejemplo de especificación con que se enseñó el método.

| Elemento                | Descripción                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Entrada                 | Texto libre del cliente, por ejemplo "quiero corte mañana por la tarde"                                            |
| Salida esperada         | JSON validado: `{ "intencion": "CONSULTAR_DISPONIBILIDAD", "servicio": "corte", "fecha": "…", "franja": "tarde" }` |
| Herramientas permitidas | `consultar_catalogo`, `consultar_disponibilidad`, `proponer_reserva`                                               |
| Reglas                  | La IA **propone**; la reserva solo se crea cuando el cliente confirma y la ejecuta el caso de uso de M02           |
| Prohibido               | Consultar la base de datos libremente, ejecutar SQL, ver otro tenant, cobrar, inventar horarios                    |
| Si falla                | Mensaje de contingencia y flujo manual de reserva (EQ de degradación)                                              |
| Registro                | Intención, herramienta y resultado, sin datos sensibles innecesarios (tablas por definir en 005)                   |
| Verificación            | Entradas ambiguas, intento de inyección de instrucciones y proveedor caído                                         |

### IA-002 Consulta administrativa (RF28) · ejemplo anterior a 005

> **Implementado en 005** con las herramientas `resumen_citas` y `servicios_mas_pedidos`, con las mismas cifras que los reportes (`CifrasDelPeriodo`); si el asistente no está disponible, ofrece las tablas de los reportes. Un barbero o un cliente no accede a reportes (403).

| Elemento                | Descripción                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| Entrada                 | "¿Cuántas citas tengo hoy?", "resumen de la semana"                                         |
| Herramientas permitidas | `resumen_agenda`, `reporte_citas` (solo lectura)                                            |
| Reglas                  | Solo el rol PRO (propietario); el tenant sale del token; ninguna herramienta modifica datos |
| Si falla                | Se indica que el asistente no está disponible y se ofrece el reporte estándar               |
| Verificación            | Un barbero o cliente no accede a reportes; no aparecen datos de otras barberías             |
