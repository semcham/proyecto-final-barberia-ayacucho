# Medición de carga: horarios

> **Prueba de humo** (`K6_HUMO=1`, 1 usuario virtual durante 10 s): comprueba que el escenario corre; **no** es una medición.

- Escenario: Horarios libres de días distintos.
- Carga: 1 usuario virtual durante 10 s (humo).
- Atributo: EQ-01 (PR01).
- Carpeta: `evidencia/carga/2026-12-07-1312-horarios-humo/` (con `crudo.json` y `entorno.json`).
- Veredicto: **cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de la latencia | < 800 ms | 104.7 ms | cumple |
| Respuestas 5xx | 0 | 0 | cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 47.6 ms | 36.2 ms | 80.1 ms | 104.7 ms | 344.3 ms |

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
| backend-1 | 102 | 49.8 % |
| backend-2 | 103 | 50.2 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 205 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
