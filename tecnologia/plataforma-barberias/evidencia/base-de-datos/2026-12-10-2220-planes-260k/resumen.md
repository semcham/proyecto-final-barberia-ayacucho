# Planes de ejecución de las consultas críticas (FR-024)

- Fuente: `auto_explain` de PostgreSQL con `docker-compose.medicion.yml` (`log_analyze=on`,
  `log_parameter_max_length=0`): el SQL que envía la aplicación, no una copia.
- Los valores literales de las condiciones se cambiaron por `?` y no se guardó ningún `Query Parameters`.
- Con `log_analyze` cada consulta es más lenta: estos tiempos **no** son las cifras de carga (US1).
- Carpeta: `evidencia/base-de-datos/2026-12-10-2220-planes-260k/`.
- Volumen: 260 000 citas en 50 barberías volumen-*; consultas de la barbería volumen-1 (escenario volumen de k6 en humo con K6_RESERVAR=1) y GET /plataforma/indicadores con un administrador creado para la corrida (plataforma:crear-admin).

| Consulta | Índice usado | Veces | Costo estimado | Tiempo (mediana / máx.) | Archivo |
| --- | --- | --- | --- | --- | --- |
| agenda | appointment_agenda | 11 | 476.46 | 2.103 ms / 6.568 ms | `agenda-1.json` |
| horarios | appointment_no_overlap_barber | 10 | 255.22 | 6.889 ms / 56.712 ms | `horarios-2.json` |
| indicadores | Seq Scan (membership) | 5 | 5.16 | 0.319 ms / 0.434 ms | `indicadores-3.json` |
| indicadores | Seq Scan (appointment) | 5 | 13801.81 | 808.662 ms / 1283.54 ms | `indicadores-4.json` |
| reportes | appointment_agenda | 10 | 5915.31 | 4.646 ms / 22.89 ms | `reportes-5.json` |
| reportes | appointment_agenda | 10 | 5842.81 | 3.833 ms / 10.729 ms | `reportes-6.json` |
| reportes | appointment_agenda, Seq Scan (barber) | 10 | 5851.42 | 4.804 ms / 14.45 ms | `reportes-7.json` |
| reportes | appointment_agenda | 10 | 908.89 | 6.75 ms / 17.931 ms | `reportes-8.json` |
| reportes | appointment_agenda | 10 | 5850.69 | 3.501 ms / 13.219 ms | `reportes-9.json` |
| reserva | no aplica (INSERT) | 2 | 0.01 | 18.266 ms / 34.203 ms | `reserva-10.json` |
