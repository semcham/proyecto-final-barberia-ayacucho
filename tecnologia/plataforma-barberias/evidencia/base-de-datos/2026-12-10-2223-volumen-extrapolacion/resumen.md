# Volumen: 3 puntos medidos y extrapolación a 1 000 000 de citas (FR-026)

> **Estimación, no medición: recta por mínimos cuadrados con tres puntos; un cambio de plan del optimizador (por ejemplo, de un índice a un recorrido completo) invalidaría la recta.**

- p95: escenario `volumen` de k6 (4 llegadas por segundo durante 2 min, contra una barbería `volumen-*`, sin
  auto_explain). Costo: `Total Cost` estimado por el optimizador en el plan capturado con auto_explain (el mayor
  si hubo varias consultas del mismo tipo).
- Las citas se reparten entre 50 barberías: cada consulta lee solo la barbería medida (RLS y el índice por
  tenant), por eso el volumen total pesa poco mientras el plan use el índice. Los indicadores de la plataforma
  son la excepción: cuentan todas las barberías, y su costo crece con el volumen total.

| Serie | 52000 citas | 130000 citas | 260000 citas | Pendiente por cada 100 000 | R² | Estimación a 1000000 |
| --- | --- | --- | --- | --- | --- | --- |
| Horarios libres: p95 (ms) | 408.5 | 431.7 | 714.4 | 154.2 | 0.906 | 1833.3 (estimación) |
| Agenda: p95 (ms) | 608.7 | 573.5 | 1015 | 210.1 | 0.809 | 2523.5 (estimación) |
| Reportes de 30 días: p95 (ms) | 456.9 | 467.9 | 883.6 | 216.8 | 0.878 | 2451.7 (estimación) |
| Horarios libres: costo del plan | 55.7 | 116.4 | 255.2 | 97 | 0.994 | 969.7 (estimación) |
| Agenda: costo del plan | 178.3 | 309.9 | 476.5 | 141.8 | 0.994 | 1530.4 (estimación) |
| Reportes: costo del plan (consulta más cara) | 829.7 | 2742.4 | 5915.3 | 2444.6 | 1 | 24006.6 (estimación) |
| Indicadores de la plataforma: costo del plan | sin dato | sin dato | 13801.8 | sin dato | sin dato | sin dato (estimación) |

Carpetas de origen:

- 52000: `evidencia/carga/2026-12-10-2136-volumen-52k/` y `evidencia/base-de-datos/2026-12-10-2141-planes-52k/`
- 130000: `evidencia/carga/2026-12-10-2155-volumen-130k/` y `evidencia/base-de-datos/2026-12-10-2159-planes-130k/`
- 260000: `evidencia/carga/2026-12-10-2216-volumen-260k/` y `evidencia/base-de-datos/2026-12-10-2220-planes-260k/`

## Otras corridas del mismo volumen (registradas, fuera de la recta)

| Citas | Carpeta | p95 de horarios (ms) | p95 de reportes (ms) | Motivo |
| --- | --- | --- | --- | --- |
| 52000 | `evidencia/carga/2026-12-10-2126-volumen-52k/` | 590.7 | 574.3 | primera corrida, con el frontend (Vite) de la copia encendido; su resumen no trae la latencia general (falla del escenario, corregida) |
| 52000 | `evidencia/carga/2026-12-10-2131-volumen-52k/` | 1027.7 | 914.6 | con el frontend (Vite) de la copia encendido (≈60 % de CPU) y 1,7 GB libres en el equipo |
| 130000 | `evidencia/carga/2026-12-10-2149-volumen-130k/` | 1347.8 | 1683 | primera corrida tras reiniciar db y la carga masiva (caché fría) |
| 260000 | `evidencia/carga/2026-12-10-2211-volumen-260k/` | 841.7 | 948.2 | primera corrida tras la carga masiva (caché fría) |
