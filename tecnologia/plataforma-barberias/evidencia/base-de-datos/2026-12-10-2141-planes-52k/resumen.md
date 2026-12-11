# Planes de ejecución de las consultas críticas (FR-024)

- Fuente: `auto_explain` de PostgreSQL con `docker-compose.medicion.yml` (`log_analyze=on`,
  `log_parameter_max_length=0`): el SQL que envía la aplicación, no una copia.
- Los valores literales de las condiciones se cambiaron por `?` y no se guardó ningún `Query Parameters`.
- Con `log_analyze` cada consulta es más lenta: estos tiempos **no** son las cifras de carga (US1).
- Carpeta: `evidencia/base-de-datos/2026-12-10-2141-planes-52k/`.
- Volumen: 52 000 citas en 50 barberías volumen-*; consultas de la barbería volumen-1 (escenario volumen de k6 en humo con K6_RESERVAR=1).

| Consulta | Índice usado | Veces | Costo estimado | Tiempo (mediana / máx.) | Archivo |
| --- | --- | --- | --- | --- | --- |
| agenda | appointment_agenda | 6 | 178.34 | 2.606 ms / 10.719 ms | `agenda-1.json` |
| horarios | appointment_no_overlap_barber | 6 | 55.74 | 4.775 ms / 9.386 ms | `horarios-2.json` |
| reportes | appointment_agenda | 6 | 829.65 | 6.96 ms / 35.359 ms | `reportes-3.json` |
| reportes | appointment_agenda | 6 | 816.87 | 1.16 ms / 17.818 ms | `reportes-4.json` |
| reportes | appointment_agenda, Seq Scan (barber) | 6 | 824.28 | 1.662 ms / 39.477 ms | `reportes-5.json` |
| reportes | appointment_agenda | 6 | 189.81 | 8.729 ms / 20.298 ms | `reportes-6.json` |
| reportes | appointment_agenda | 6 | 818.04 | 0.794 ms / 6.053 ms | `reportes-7.json` |
| reserva | no aplica (INSERT) | 5 | 0.01 | 12.932 ms / 24.273 ms | `reserva-8.json` |

**Sin plan en este registro:** indicadores. La aplicación no ejecutó esas consultas mientras auto_explain estaba activo; no se completan con un plan copiado.
