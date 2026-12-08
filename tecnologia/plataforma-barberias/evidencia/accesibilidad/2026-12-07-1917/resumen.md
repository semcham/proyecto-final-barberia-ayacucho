# Calidad web (2026-12-07-1917)

- **Objetivo medido:** interfaz de producción (Nginx en el 8080: `preparar-frontend` con `npm run build`; el navegador la abre en http://localhost:8080, puente TCP a http://nginx:8080).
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
| catalogo | escritorio | 0.7 | 70 | 0.4 s | 1.2 s | 580 ms | 0.001 | 1.9 s |
| catalogo | movil | 0.66 | 66 | 0.8 s | 4.2 s | 860 ms | 0.001 | 1.4 s |
| panel | escritorio | 1 | 100 | 0.2 s | 0.5 s | 10 ms | 0.004 | 0.6 s |
| panel | movil | 0.79 | 79 | 0.6 s | 1.6 s | 940 ms | 0 | 1.5 s |
| plataforma | escritorio | 1 | 100 | 0.2 s | 0.3 s | 0 ms | 0.001 | 0.5 s |
| plataforma | movil | 0.97 | 97 | 0.7 s | 1.1 s | 210 ms | 0 | 1.4 s |
| reserva | escritorio | 0.98 | 98 | 0.2 s | 0.6 s | 120 ms | 0 | 0.6 s |
| reserva | movil | 0.72 | 72 | 0.7 s | 2.1 s | 1,680 ms | 0 | 1.4 s |

