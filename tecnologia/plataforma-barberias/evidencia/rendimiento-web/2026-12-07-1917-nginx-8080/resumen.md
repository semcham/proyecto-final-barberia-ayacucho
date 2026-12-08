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

## Comparación con `vite preview` (fase 3, T081)

Referencia: `evidencia/rendimiento-web/2026-12-07-1750-vite-preview/`, el mismo build de la interfaz servido por `vite preview` en el 4173. Las dos columnas salen de los JSON de cada carpeta, sin redondear ni retocar. Hay **una corrida por objetivo**. Lighthouse varía entre corridas en un mismo equipo, así que una diferencia de pocos puntos no prueba nada por sí sola.

| Pantalla | Configuración | vite preview (1750) | Nginx 8080 (1917) | Diferencia | TBT vite → 8080 | LCP vite → 8080 |
| --- | --- | --- | --- | --- | --- | --- |
| catalogo | movil | 53 | 66 | +13 | 1,860 ms → 860 ms | 5.2 s → 4.2 s |
| catalogo | escritorio | 96 | 70 | −26 | 130 ms → 580 ms | 1.1 s → 1.2 s |
| reserva | movil | 67 | 72 | +5 | 1,630 ms → 1,680 ms | 3.2 s → 2.1 s |
| reserva | escritorio | 92 | 98 | +6 | 190 ms → 120 ms | 1.2 s → 0.6 s |
| panel | movil | 74 | 79 | +5 | 1,120 ms → 940 ms | 2.5 s → 1.6 s |
| panel | escritorio | 92 | 100 | +8 | 120 ms → 10 ms | 1.6 s → 0.5 s |
| plataforma | movil | 90 | 97 | +7 | 380 ms → 210 ms | 2.1 s → 1.1 s |
| plataforma | escritorio | 99 | 100 | +1 | 20 ms → 0 ms | 0.9 s → 0.3 s |

Lectura:

- **La puntuación sube con Nginx en 7 de los 8 informes.** El LCP baja en todas las pantallas salvo catálogo escritorio. Esto concuerda con lo que el 8080 añade frente a `vite preview`: gzip para JS y CSS, y caché `immutable` en `/assets/`. Las cabeceras están en `evidencia/despliegue/2026-12-07-1905-cabeceras-local/`.
- **Catálogo escritorio baja de 96 a 70.** La causa visible en el informe es el TBT, que pasa de 130 ms a 580 ms, y el Speed Index, que pasa de 1.0 s a 1.9 s. FCP y LCP casi no cambian: 0.4 s → 0.4 s y 1.1 s → 1.2 s. El TBT mide trabajo de la CPU del navegador, no la entrega de archivos, y este equipo también ejecuta todos los contenedores. Con una sola corrida, la bajada no se puede atribuir a Nginx. Queda registrada tal como salió.
- **Móvil sigue por debajo de escritorio en todas las pantallas**, igual que en la fase 3: catálogo móvil 66, reserva móvil 72.
