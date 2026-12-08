# Medición de escalado: PR03 (agregar una tercera réplica con tráfico)

- Escenario: horarios libres de días distintos (`GET /api/v1/publico/{slug}/horarios`) con una tasa constante de
  llegadas (`constant-arrival-rate`, 80 por segundo durante 4m), a través de Nginx.
- Alta: con la carga en marcha se arranca `backend-3`, se espera a que responda `/salud/listo`, se escribe
  `nginx/upstream-extra/backend-3.conf` y se recarga Nginx (`nginx -s reload`). Sin cambios de código.
- Atributo: EQ-03 (PR03). Meta: throughput ≥ 1,6× y 0 solicitudes perdidas durante el alta.
- Carpeta: `evidencia/carga/2026-12-07-1912-escalado-pr03/` (con `crudo.json`, `eventos.json` y `entorno.json`).
- Veredicto: **no cumple**.

> **Aclaración (US4-2):** las instancias comparten la CPU de un solo equipo (Docker Desktop, 8 GB). Agregar una
> réplica en la misma máquina no agrega CPU: el resultado no representa lo que pasaría con máquinas separadas en la
> nube.

## Resultado frente a EQ-03

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| Throughput con 3 réplicas frente a 2 | ≥ 1,6× | 1,35× | no cumple |
| Solicitudes perdidas durante el alta (error de red o 5xx) | 0 | 0 | cumple |

## Throughput (respuestas 200 por segundo)

| Tramo | Ventanas de 10 s | Respuestas 200 | Por segundo |
| --- | --- | --- | --- |
| Antes del alta (2 réplicas) | 01–05 (5) | 2356 | 47,12 |
| Después de la recarga (3 réplicas) | 09–23 (15) | 9526 | 63,51 |

Se descartan la primera ventana con tráfico (calentamiento), la última (incompleta) y las 10 s
siguientes a la recarga.

## Instantes del alta (segundos desde el origen de las ventanas)

| Evento | Segundo |
| --- | --- |
| Arranque de backend-3 | 61 |
| backend-3 responde /salud/listo | 73 |
| Nginx recargado con backend-3 | 76 |
| Fin de k6 | 249 |

## Reparto después de la recarga (cabecera `X-Instancia`)

| Réplica | Respuestas 200 |
| --- | --- |
| backend-1 | 3200 |
| backend-2 | 3234 |
| backend-3 | 3092 |
| sin-instancia | 0 |

## Errores en toda la medición

| Causa | Solicitudes |
| --- | --- |
| Perdidas (error de red o 5xx) | 0 |
| 5xx | 0 |
| Error de red | 0 |
| 429 (límite de solicitudes) | 0 |
| Otro estado no previsto | 0 |
| Llegadas que k6 no inició (sin usuarios virtuales libres; no se enviaron) | 5242 |

p95 de la latencia en toda la medición: 6345,3 ms.

## Serie por ventana

| Ventana | Segundos | backend-1 | backend-2 | backend-3 | Total 200 | Perdidas |
| --- | --- | --- | --- | --- | --- | --- |
| 00 | 0–10 | 48 | 45 | 0 | 93 | 0 |
| 01 | 10–20 | 137 | 123 | 0 | 260 | 0 |
| 02 | 20–30 | 135 | 135 | 0 | 270 | 0 |
| 03 | 30–40 | 256 | 254 | 0 | 510 | 0 |
| 04 | 40–50 | 294 | 285 | 0 | 579 | 0 |
| 05 | 50–60 | 371 | 366 | 0 | 737 | 0 |
| 06 | 60–70 | 249 | 247 | 0 | 496 | 0 |
| 07 | 70–80 | 178 | 174 | 47 | 399 | 0 |
| 08 | 80–90 | 225 | 229 | 180 | 634 | 0 |
| 09 | 90–100 | 184 | 191 | 174 | 549 | 0 |
| 10 | 100–110 | 173 | 156 | 134 | 463 | 0 |
| 11 | 110–120 | 228 | 231 | 213 | 672 | 0 |
| 12 | 120–130 | 223 | 228 | 219 | 670 | 0 |
| 13 | 130–140 | 236 | 240 | 230 | 706 | 0 |
| 14 | 140–150 | 234 | 233 | 234 | 701 | 0 |
| 15 | 150–160 | 190 | 200 | 185 | 575 | 0 |
| 16 | 160–170 | 223 | 217 | 225 | 665 | 0 |
| 17 | 170–180 | 229 | 230 | 225 | 684 | 0 |
| 18 | 180–190 | 220 | 240 | 226 | 686 | 0 |
| 19 | 190–200 | 218 | 209 | 200 | 627 | 0 |
| 20 | 200–210 | 238 | 244 | 232 | 714 | 0 |
| 21 | 210–220 | 233 | 242 | 226 | 701 | 0 |
| 22 | 220–230 | 185 | 188 | 182 | 555 | 0 |
| 23 | 230–240 | 186 | 185 | 187 | 558 | 0 |
| 24 | 240–250 | 104 | 105 | 245 | 454 | 0 |

## PR02 (reservas con carga)

No se mide otra vez en la fase 4 (análisis M11): `/api/` del 8080 va al mismo `upstream api`. Se cita la medición de la fase 2: [`evidencia/carga/2026-12-07-1323-reserva/`](../2026-12-07-1323-reserva/resumen.md).
