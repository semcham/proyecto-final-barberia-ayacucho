# Medición de escalado: PR03 (agregar una tercera réplica con tráfico)

- Escenario: horarios libres de días distintos (`GET /api/v1/publico/{slug}/horarios`) con una tasa constante de
  llegadas (`constant-arrival-rate`, 40 por segundo durante 4m), a través de Nginx.
- Alta: con la carga en marcha se arranca `backend-3`, se espera a que responda `/salud/listo`, se escribe
  `nginx/upstream-extra/backend-3.conf` y se recarga Nginx (`nginx -s reload`). Sin cambios de código.
- Atributo: EQ-03 (PR03). Meta: throughput ≥ 1,6× y 0 solicitudes perdidas durante el alta.
- Carpeta: `evidencia/carga/2026-12-07-1906-escalado-pr03/` (con `crudo.json`, `eventos.json` y `entorno.json`).
- Veredicto: **no cumple**.

> **Aclaración (US4-2):** las instancias comparten la CPU de un solo equipo (Docker Desktop, 8 GB). Agregar una
> réplica en la misma máquina no agrega CPU: el resultado no representa lo que pasaría con máquinas separadas en la
> nube.

## Resultado frente a EQ-03

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| Throughput con 3 réplicas frente a 2 | ≥ 1,6× | 1,09× | no cumple |
| Solicitudes perdidas durante el alta (error de red o 5xx) | 0 | 0 | cumple |

## Throughput (respuestas 200 por segundo)

| Tramo | Ventanas de 10 s | Respuestas 200 | Por segundo |
| --- | --- | --- | --- |
| Antes del alta (2 réplicas) | 01–05 (5) | 1837 | 36,74 |
| Después de la recarga (3 réplicas) | 10–23 (14) | 5599 | 39,99 |

Se descartan la primera ventana con tráfico (calentamiento), la última (incompleta) y las 10 s
siguientes a la recarga.

## Instantes del alta (segundos desde el origen de las ventanas)

| Evento | Segundo |
| --- | --- |
| Arranque de backend-3 | 63 |
| backend-3 responde /salud/listo | 83 |
| Nginx recargado con backend-3 | 89 |
| Fin de k6 | 246 |

## Reparto después de la recarga (cabecera `X-Instancia`)

| Réplica | Respuestas 200 |
| --- | --- |
| backend-1 | 1865 |
| backend-2 | 1867 |
| backend-3 | 1867 |
| sin-instancia | 0 |

## Errores en toda la medición

| Causa | Solicitudes |
| --- | --- |
| Perdidas (error de red o 5xx) | 0 |
| 5xx | 0 |
| Error de red | 0 |
| 429 (límite de solicitudes) | 0 |
| Otro estado no previsto | 0 |
| Llegadas que k6 no inició (sin usuarios virtuales libres; no se enviaron) | 352 |

p95 de la latencia en toda la medición: 4922,9 ms.

## Serie por ventana

| Ventana | Segundos | backend-1 | backend-2 | backend-3 | Total 200 | Perdidas |
| --- | --- | --- | --- | --- | --- | --- |
| 00 | 0–10 | 71 | 70 | 0 | 141 | 0 |
| 01 | 10–20 | 208 | 220 | 0 | 428 | 0 |
| 02 | 20–30 | 208 | 202 | 0 | 410 | 0 |
| 03 | 30–40 | 181 | 185 | 0 | 366 | 0 |
| 04 | 40–50 | 205 | 194 | 0 | 399 | 0 |
| 05 | 50–60 | 117 | 117 | 0 | 234 | 0 |
| 06 | 60–70 | 146 | 154 | 0 | 300 | 0 |
| 07 | 70–80 | 150 | 177 | 0 | 327 | 0 |
| 08 | 80–90 | 158 | 152 | 13 | 323 | 0 |
| 09 | 90–100 | 211 | 183 | 144 | 538 | 0 |
| 10 | 100–110 | 132 | 134 | 134 | 400 | 0 |
| 11 | 110–120 | 133 | 133 | 133 | 399 | 0 |
| 12 | 120–130 | 125 | 126 | 121 | 372 | 0 |
| 13 | 130–140 | 142 | 140 | 146 | 428 | 0 |
| 14 | 140–150 | 129 | 132 | 129 | 390 | 0 |
| 15 | 150–160 | 135 | 133 | 136 | 404 | 0 |
| 16 | 160–170 | 134 | 133 | 133 | 400 | 0 |
| 17 | 170–180 | 135 | 135 | 135 | 405 | 0 |
| 18 | 180–190 | 133 | 134 | 133 | 400 | 0 |
| 19 | 190–200 | 133 | 133 | 134 | 400 | 0 |
| 20 | 200–210 | 128 | 125 | 120 | 373 | 0 |
| 21 | 210–220 | 139 | 142 | 147 | 428 | 0 |
| 22 | 220–230 | 134 | 133 | 133 | 400 | 0 |
| 23 | 230–240 | 133 | 134 | 133 | 400 | 0 |
| 24 | 240–250 | 61 | 61 | 62 | 184 | 0 |

## PR02 (reservas con carga)

No se mide otra vez en la fase 4 (análisis M11): `/api/` del 8080 va al mismo `upstream api`. Se cita la medición de la fase 2: [`evidencia/carga/2026-12-07-1323-reserva/`](../2026-12-07-1323-reserva/resumen.md).
