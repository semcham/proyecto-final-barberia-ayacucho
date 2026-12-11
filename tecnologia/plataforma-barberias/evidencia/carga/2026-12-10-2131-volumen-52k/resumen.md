# Medición de carga: volumen

- Escenario: Consultas críticas con volumen (horarios libres, agenda y reportes).
- Carga: 4 llegadas por segundo (constant-arrival-rate) durante 2 minutos, rotando entre las consultas.
- Atributo: FR-026 (US5); metas de EQ-01 para horarios y de 005 SC-005 para reportes.
- Carpeta: `evidencia/carga/2026-12-10-2131-volumen-52k/` (con `crudo.json` y `entorno.json`).
- Veredicto: **no cumple**.

## Umbrales

| Métrica | Meta | Cifra | Veredicto |
| --- | --- | --- | --- |
| p95 de horarios libres | < 800 ms | 1027.7 ms | no cumple |
| p95 de reportes (30 días) | < 2000 ms | 914.6 ms | cumple |
| Respuestas 5xx | 0 | 0 | cumple |

## Latencia de las solicitudes medidas

| Media | Mediana | p90 | p95 | Máxima |
| --- | --- | --- | --- | --- |
| 422.5 ms | 230.3 ms | 823 ms | 1206.2 ms | 5171.5 ms |

## Otras consultas (sin meta propia: solo la cifra)

| Consulta | Solicitudes | Mediana | p95 | Máxima |
| --- | --- | --- | --- | --- |
| Agenda del día | 158 | 334.7 ms | 1430.7 ms | 4481.3 ms |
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
| backend-1 | 237 | 50.1 % |
| backend-2 | 236 | 49.9 % |
| sin-instancia | 0 | 0 % |
| **Total medido** | 473 | la suma cuadra |

## Comparabilidad con 006

Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales
concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras
absolutas entre sí (FR-012).
