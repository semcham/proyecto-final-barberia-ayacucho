# Calidad web (2026-12-07-1750)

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
| plataforma | 1366x768 | 0 | 0 | 0 | 0 | 23 |
| plataforma | 360x800 | 0 | 0 | 0 | 0 | 24 |
| reserva | 1366x768 | 0 | 0 | 0 | 0 | 24 |
| reserva | 360x800 | 0 | 0 | 0 | 0 | 24 |

### Incumplimientos serious y critical

Ninguno.

## Rendimiento (Lighthouse, categoría performance)

| Pantalla | Configuración | Puntuación (0–1, del JSON) | Por 100 | FCP | LCP | TBT | CLS | Speed Index |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| catalogo | escritorio | 0.96 | 96 | 0.4 s | 1.1 s | 130 ms | 0.001 | 1.0 s |
| catalogo | movil | 0.53 | 53 | 1.1 s | 5.2 s | 1,860 ms | 0.001 | 2.8 s |
| panel | escritorio | 0.92 | 92 | 0.5 s | 1.6 s | 120 ms | 0.004 | 1.1 s |
| panel | movil | 0.74 | 74 | 0.9 s | 2.5 s | 1,120 ms | 0 | 1.5 s |
| plataforma | escritorio | 0.99 | 99 | 0.4 s | 0.9 s | 20 ms | 0.001 | 0.8 s |
| plataforma | movil | 0.9 | 90 | 0.9 s | 2.1 s | 380 ms | 0 | 1.6 s |
| reserva | escritorio | 0.92 | 92 | 0.3 s | 1.2 s | 190 ms | 0 | 0.5 s |
| reserva | movil | 0.67 | 67 | 0.9 s | 3.2 s | 1,630 ms | 0 | 1.6 s |

