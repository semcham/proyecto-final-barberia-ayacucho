# Medición de carga: volumen

> **Prueba de humo** (`K6_HUMO=1`, 1 usuario virtual durante 10 s): comprueba que el escenario corre; **no** es una medición.

- Escenario: Consultas críticas con volumen (horarios libres, agenda y reportes).
- Carga: 1 usuario virtual durante 10 s (humo).
- Atributo: FR-026 (US5); metas de EQ-01 para horarios y de 005 SC-005 para reportes.
- Carpeta: `evidencia/carga/2026-12-10-2221-volumen-260k-planes-humo/` (con `crudo.json` y `entorno.json`).
- Veredicto: **cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de horarios libres | < 800 ms | 622.5 ms | cumple |
| p95 de reportes (30 días) | < 2000 ms | 276.8 ms | cumple |
| Respuestas 5xx | 0 | 0 | cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 242.2 ms | 195.5 ms | 424.1 ms | 497.6 ms | 793.5 ms |

## Otras consultas (sin meta propia: solo la cifra)

| Consulta | Solicitudes | Mediana | p95 | Máxima |
| --- | --- | --- | --- | --- |
| Agenda del día | 11 | 297.4 ms | 395.9 ms | 424.1 ms |
| Reserva del propietario (solo con K6_RESERVAR=1) | 10 | 179.8 ms | 659.3 ms | 791.5 ms |

## Errores por causa

| Causa | Solicitudes |
| --- | --- |
| 5xx | 0 |
| 429 (límite de solicitudes) | 0 |
| Error de red | 0 |
| Otro estado no previsto | 0 |
| 409 (horario ocupado, no es error) | 8 |
| **Tasa de error técnico** | 0 % |

## Reparto entre réplicas (cabecera `X-Instancia`)

| Réplica | Solicitudes | Porcentaje |
| --- | --- | --- |
| backend-1 | 21 | 51.2 % |
| backend-2 | 20 | 48.8 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 41 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
