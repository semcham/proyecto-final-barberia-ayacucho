# Planes de ejecución de las consultas críticas (FR-024)

- Fuente: `auto_explain` de PostgreSQL con `docker-compose.medicion.yml` (`log_analyze=on`,
  `log_parameter_max_length=0`): el SQL que envía la aplicación, no una copia.
- Los valores literales de las condiciones se cambiaron por `?` y no se guardó ningún `Query Parameters`.
- Con `log_analyze` cada consulta es más lenta: estos tiempos **no** son las cifras de carga (US1).
- Carpeta: `evidencia/base-de-datos/2026-12-10-2159-planes-130k/`.
- Volumen: 130 000 citas en 50 barberías volumen-*; consultas de la barbería volumen-1 (escenario volumen de k6 en humo con K6_RESERVAR=1).

| Consulta | Índice usado | Veces | Costo estimado | Tiempo (mediana / máx.) | Archivo |
| --- | --- | --- | --- | --- | --- |
| agenda | appointment_agenda | 8 | 309.93 | 2.921 ms / 7.581 ms | `agenda-1.json` |
| horarios | appointment_no_overlap_barber | 9 | 116.4 | 16.685 ms / 25.301 ms | `horarios-2.json` |
| reportes | appointment_agenda | 9 | 2742.41 | 5.451 ms / 26.181 ms | `reportes-3.json` |
| reportes | appointment_agenda | 9 | 2710.9 | 3.265 ms / 6.327 ms | `reportes-4.json` |
| reportes | appointment_agenda, Seq Scan (barber) | 9 | 2718.7 | 10.352 ms / 18.09 ms | `reportes-5.json` |
| reportes | appointment_agenda | 9 | 77.95 | 12.84 ms / 32.578 ms | `reportes-6.json` |
| reportes | appointment_agenda | 9 | 2714.19 | 1.632 ms / 18.407 ms | `reportes-7.json` |
| reserva | no aplica (INSERT) | 3 | 0.01 | 21.996 ms / 24.072 ms | `reserva-8.json` |

**Sin plan en este registro:** indicadores. La aplicación no ejecutó esas consultas mientras auto_explain estaba activo; no se completan con un plan copiado.
