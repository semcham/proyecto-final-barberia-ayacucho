# Medición de carga: horarios

- Escenario: Horarios libres de días distintos.
- Carga: 50 usuarios virtuales durante 2 minutos.
- Atributo: EQ-01 (PR01).
- Carpeta: `evidencia/carga/2026-12-07-1320-horarios/` (con `crudo.json` y `entorno.json`).
- Veredicto: **no cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de la latencia | < 800 ms | 7530.4 ms | no cumple |
| Respuestas 5xx | 0 | 0 | cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 2498.3 ms | 2136.1 ms | 5554.4 ms | 7530.4 ms | 14411.2 ms |

## Errores por causa

| Causa | Solicitudes |
| --- | --- |
| 5xx | 0 |
| 429 (límite de solicitudes) | 0 |
| Error de red | 0 |
| Otro estado no previsto | 0 |
| 409 (horario ocupado, no es error) | 0 |
| **Tasa de error técnico** | 0 % |

## Reparto entre réplicas (cabecera `X-Instancia`)

| Réplica | Solicitudes | Porcentaje |
| --- | --- | --- |
| backend-1 | 1206 | 50 % |
| backend-2 | 1206 | 50 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 2412 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
