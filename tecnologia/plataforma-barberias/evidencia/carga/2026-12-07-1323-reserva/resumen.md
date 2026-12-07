# Medición de carga: reserva

- Escenario: Reserva de citas en horarios distintos.
- Carga: 20 llegadas por segundo (constant-arrival-rate) durante 5 minutos.
- Atributo: EQ-02 (PR02).
- Carpeta: `evidencia/carga/2026-12-07-1323-reserva/` (con `crudo.json` y `entorno.json`).
- Veredicto: **no cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de la latencia | < 1500 ms | 3213.5 ms | no cumple |
| Error técnico | < 1 % | 74.8 % | no cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 439.9 ms | 8.1 ms | 2069.7 ms | 3213.5 ms | 6723.8 ms |

## Errores por causa

| Causa | Solicitudes |
| --- | --- |
| 5xx | 0 |
| 429 (límite de solicitudes) | 4448 |
| Error de red | 0 |
| Otro estado no previsto | 0 |
| 409 (horario ocupado, no es error) | 0 |
| **Tasa de error técnico** | 74.8 % |

## Reparto entre réplicas (cabecera `X-Instancia`)

| Réplica | Solicitudes | Porcentaje |
| --- | --- | --- |
| backend-1 | 2974 | 50 % |
| backend-2 | 2974 | 50 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 5948 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
