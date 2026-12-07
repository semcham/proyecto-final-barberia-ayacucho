# Medición de carga: catalogo

> **Prueba de humo** (`K6_HUMO=1`, 1 usuario virtual durante 10 s): comprueba que el escenario corre; **no** es una medición.

- Escenario: Catálogo público por slug.
- Carga: 1 usuario virtual durante 10 s (humo).
- Atributo: EQ-01 (PR01).
- Carpeta: `evidencia/carga/2026-12-07-1310-catalogo-humo/` (con `crudo.json` y `entorno.json`).
- Veredicto: **cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de la latencia | < 800 ms | 19.6 ms | cumple |
| Respuestas 5xx | 0 | 0 | cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 13.2 ms | 11.1 ms | 16.4 ms | 19.6 ms | 472.7 ms |

## Errores por causa

| Causa | Solicitudes |
| --- | --- |
| 5xx | 0 |
| 429 (límite de solicitudes) | sin dato |
| Error de red | sin dato |
| Otro estado no previsto | sin dato |
| 409 (horario ocupado, no es error) | sin dato |
| **Tasa de error técnico** | 0 % |

## Reparto entre réplicas (cabecera `X-Instancia`)

| Réplica | Solicitudes | Porcentaje |
| --- | --- | --- |
| backend-1 | 363 | 49.9 % |
| backend-2 | 364 | 50.1 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 727 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
