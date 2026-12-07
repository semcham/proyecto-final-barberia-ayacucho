# Medición de carga: reserva

> **Prueba de humo** (`K6_HUMO=1`, 1 usuario virtual durante 10 s): comprueba que el escenario corre; **no** es una medición.

- Escenario: Reserva de citas en horarios distintos.
- Carga: 1 usuario virtual durante 10 s (humo).
- Atributo: EQ-02 (PR02).
- **Sin medición:** no hubo ninguna solicitud medida (la preparación abortó o no llegó a medir).
- Carpeta: `evidencia/carga/2026-12-07-1332-reserva-humo/` (con `crudo.json` y `entorno.json`).
- Veredicto: **sin medición**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de la latencia | < 1500 ms | sin dato | sin dato |
| Error técnico | < 1 % | sin dato | sin dato |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| sin dato | sin dato | sin dato | sin dato | sin dato |

## Errores por causa

| Causa | Solicitudes |
| --- | --- |
| 5xx | sin dato |
| 429 (límite de solicitudes) | sin dato |
| Error de red | sin dato |
| Otro estado no previsto | sin dato |
| 409 (horario ocupado, no es error) | sin dato |
| **Tasa de error técnico** | 0 % |

## Reparto entre réplicas (cabecera `X-Instancia`)

| Réplica | Solicitudes | Porcentaje |
| --- | --- | --- |
| backend-1 | 0 | sin dato |
| backend-2 | 0 | sin dato |
| sin-instancia | 0 | sin dato |
| **Total medido** | 0 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
