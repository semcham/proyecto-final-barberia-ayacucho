# Medición de carga: volumen

- Escenario: Consultas críticas con volumen (horarios libres, agenda y reportes).
- Carga: 4 llegadas por segundo (constant-arrival-rate) durante 2 minutos, rotando entre las consultas.
- Atributo: FR-026 (US5); metas de EQ-01 para horarios y de 005 SC-005 para reportes.
- Carpeta: `evidencia/carga/2026-12-10-2149-volumen-130k/` (con `crudo.json` y `entorno.json`).
- Veredicto: **no cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de horarios libres | < 800 ms | 1347.8 ms | no cumple |
| p95 de reportes (30 días) | < 2000 ms | 1683 ms | cumple |
| Respuestas 5xx | 0 | 0 | cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 470.7 ms | 226.2 ms | 1176.6 ms | 1695 ms | 3567 ms |

## Otras consultas (sin meta propia: solo la cifra)

| Consulta | Solicitudes | Mediana | p95 | Máxima |
| --- | --- | --- | --- | --- |
| Agenda del día | 160 | 339.9 ms | 1806.6 ms | 3123 ms |
| Reserva del propietario (solo con K6_RESERVAR=1) | 0 | sin dato | sin dato | sin dato |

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
| backend-1 | 239 | 49.8 % |
| backend-2 | 241 | 50.2 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 480 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
