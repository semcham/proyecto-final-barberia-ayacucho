# Calidad web (2026-12-07-1730)

- **Objetivo medido:** vite preview (`vite build` y `vite preview` en el contenedor frontend, puerto 4173; nunca el servidor de desarrollo).
- **Herramientas:** axe-core 4.14.1 y Lighthouse 13.6.0.
- Cifras y conteos **tal como salieron** de los JSON de esta carpeta; nada se redondea ni se retoca.

## Accesibilidad (axe: wcag2a, wcag2aa, wcag21a y wcag21aa)

| Pantalla | Tamaño | critical | serious | moderate | minor | Reglas aprobadas |
| --- | --- | --- | --- | --- | --- | --- |
| catalogo | 1366x768 | 0 | 0 | 0 | 0 | 24 |
| catalogo | 360x800 | 0 | 0 | 0 | 0 | 24 |
| panel | 1366x768 | 0 | 0 | 0 | 0 | 23 |
| panel | 360x800 | 0 | 0 | 0 | 0 | 23 |
| reserva | 1366x768 | 0 | 1 | 0 | 0 | 24 |
| reserva | 360x800 | 0 | 1 | 0 | 0 | 24 |

### Incumplimientos serious y critical

| Regla | Gravedad | Pantalla | Tamaño | Elementos | Corrección o motivo |
| --- | --- | --- | --- | --- | --- |
| label-content-name-mismatch (Elements must have their visible text as part of their accessible name) | serious | reserva | 1366x768 | 32 | Corregido en frontend/src: los botones de día (pages/publico/Reservar.tsx) y el menú de la cuenta (components/app/DisenoCliente.tsx) llevan el nombre en texto sr-only en vez de aria-label, con lo visible incluido (Hoy, Mañana, el nombre). Prueba de Vitest en test/pages/cliente-reserva.spec.tsx. Medido otra vez en evidencia/accesibilidad/2026-12-07-1750/: 0 incumplimientos. En esta corrida faltan los 2 informes de axe y los 2 de Lighthouse de plataforma: el recorrido de ingreso falló por un selector del propio recorrido (getByLabel Correo coincidía también con el formulario), corregido antes de la segunda corrida. |
| label-content-name-mismatch (Elements must have their visible text as part of their accessible name) | serious | reserva | 360x800 | 32 | Corregido en frontend/src: los botones de día (pages/publico/Reservar.tsx) y el menú de la cuenta (components/app/DisenoCliente.tsx) llevan el nombre en texto sr-only en vez de aria-label, con lo visible incluido (Hoy, Mañana, el nombre). Prueba de Vitest en test/pages/cliente-reserva.spec.tsx. Medido otra vez en evidencia/accesibilidad/2026-12-07-1750/: 0 incumplimientos. En esta corrida faltan los 2 informes de axe y los 2 de Lighthouse de plataforma: el recorrido de ingreso falló por un selector del propio recorrido (getByLabel Correo coincidía también con el formulario), corregido antes de la segunda corrida. |

## Rendimiento (Lighthouse, categoría performance)

| Pantalla | Configuración | Puntuación (0–1, del JSON) | Por 100 | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| catalogo | escritorio | 0.97 | 97 | 0.5 s | 1.2 s | 70 ms | 0.001 | 0.9 s |
| catalogo | movil | 0.57 | 57 | 1.1 s | 4.6 s | 1,800 ms | 0.001 | 2.6 s |
| panel | escritorio | 0.94 | 94 | 0.4 s | 1.2 s | 160 ms | 0.004 | 0.7 s |
| panel | movil | 0.75 | 75 | 0.9 s | 2.5 s | 990 ms | 0 | 1.4 s |
| reserva | escritorio | 0.95 | 95 | 0.3 s | 1.2 s | 130 ms | 0 | 0.5 s |
| reserva | movil | 0.69 | 69 | 0.9 s | 3.1 s | 1,430 ms | 0 | 1.4 s |

