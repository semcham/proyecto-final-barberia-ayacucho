# Pruebas k6 contra producción (AWS)

Fecha: 2026-12-08 · Herramienta: k6 v2.4.0 (imagen `grafana/k6`) · Origen: PC del desarrollador, una sola IP, por internet
Destino: `https://ayacuchobarber.shop/api/v1/publico/zero-fade` (EC2 `m7i-flex.large`, Caddy con HTTPS, Nginx, 2 réplicas del backend, PostgreSQL 16, Redis)

## Alcance

- Solo **lectura** del catálogo público. Los escenarios de `carga/escenarios/*.js` usan `prepararBarberia`, que crea una
  barbería, servicios y barberos y lee el correo de verificación en Mailpit; en producción eso dejaría datos de prueba y no
  funcionaría, porque allá el correo no pasa por Mailpit. Por eso se usan los scripts de `carga/produccion/`.
- `reserva.js` y `escalado/escalado.js` no se ejecutaron contra producción (`escalado.js` es solo local: necesita el reloj de
  la máquina virtual de Docker y arranca `backend-3` durante la carga).
- La comparación de 1 réplica contra 2 réplicas **no se midió** en AWS.

## Scripts

| Script                                 | Qué hace                                                                                                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `carga/produccion/lectura-publica.js`  | 4 usuarios virtuales, 60 s, pausa de 1 s. Umbrales: p95 < 800 ms y fallidas < 1 %                                                                                    |
| `carga/produccion/escalado-lectura.js` | Tasa de llegadas fija (`K6_TASA`, solicitudes por segundo). Imprime una línea `RESUMEN` con respuestas 200, 429, otros errores, iteraciones descartadas por k6 y p95 |

Desde la raíz del repositorio. La etiqueta `2.4.0` es la misma que fija el servicio `k6` de `docker-compose.yml`:

```bash
docker run --rm -i grafana/k6:2.4.0 run - < tecnologia/plataforma-barberias/carga/produccion/lectura-publica.js
docker run --rm -i -e K6_TASA=100 -e K6_MAX_VUS=600 grafana/k6:2.4.0 run - < tecnologia/plataforma-barberias/carga/produccion/escalado-lectura.js
```

Variables: `K6_API` (por defecto `https://ayacuchobarber.shop/api/v1`), `K6_SLUG` (`zero-fade`) y, en
`escalado-lectura.js`, `K6_TASA` (40), `K6_DURACION` (`90s`) y `K6_MAX_VUS` (300). Estos scripts no pasan por
`carga/medir`: no registran el entorno ni guardan evidencia en `evidencia/carga/`, y el repositorio no tiene el
resultado crudo de k6 de estas corridas: las cifras de abajo son el único registro.

## Resultado 1: verificación básica (`lectura-publica.js`)

| Métrica              | Corrida 1          | Corrida 2          | Umbral   |
| -------------------- | ------------------ | ------------------ | -------- |
| Solicitudes          | 152                | 191                | -        |
| p95 de duración      | 582,64 ms          | 244,13 ms          | < 800 ms |
| Promedio / mediana   | 260,52 / 222,31 ms | 178,76 / 169,76 ms | -        |
| Máximo               | 863,59 ms          | 325,62 ms          | -        |
| Solicitudes fallidas | 1,31 % (2 de 152)  | 0,00 % (0 de 191)  | < 1 %    |
| Umbral de duración   | Cumple             | Cumple             |          |
| Umbral de errores    | **No cumple**      | Cumple             |          |

Corrida 1: las 2 fallas fueron `connect: connection refused` en el puerto 443, en el segundo 22. Caddy llevaba más de 5 horas
activo y `journalctl -u caddy` no registró entradas en esos 30 minutos, es decir, no hubo reinicio. La causa no se determinó;
es probable un corte puntual de la red del origen. La corrida 2, hecha minutos después, salió sin errores.

## Resultado 2: carga de lectura con tasa fija, 2 réplicas (`escalado-lectura.js`, 90 s por tasa)

Para esta medición se subió temporalmente `PUBLICO_LIMITE_POR_MINUTO` en el servidor (el valor por defecto del repo es 120);
con el límite por defecto la prueba habría devuelto HTTP 429 y no habría medido el sistema. El valor se restaura al terminar.

| Tasa pedida | Respuestas 200 | 200 por segundo | HTTP 429 | Otros errores | Descartadas por k6 | p95     |
| ----------- | -------------- | --------------- | -------- | ------------- | ------------------ | ------- |
| 30/s        | 2655           | 29,5            | 0        | 38            | 8                  | 273 ms  |
| 60/s        | 5384           | 59,7            | 0        | 14            | 3                  | 261 ms  |
| 100/s       | 8971           | 99,5            | 0        | 11            | 19                 | 347 ms  |
| 150/s       | 13094          | 145,1           | 0        | 51            | 356                | 566 ms  |
| 250/s       | 21469          | 206,2           | 0        | 39            | 992                | 828 ms  |
| 400/s       | 27441          | 251,2           | 0        | 969           | 7594               | 2297 ms |

Lectura: hasta 100 solicitudes por segundo el servidor entrega lo que se le pide y el p95 se mantiene bajo 350 ms. Desde 150 por
segundo k6 empieza a descartar iteraciones, y el p95 sube a 566 ms. Con 250 por segundo entrega 206 por segundo (p95 828 ms)
y con 400 por segundo, 251 por segundo, con 969 respuestas de error y p95 de 2297 ms. El máximo observado fue de 251 respuestas
200 por segundo. En las tasas de 250 y 400 por segundo la prueba duró más de 90 s (104 s y 109 s) por el cierre de las
iteraciones pendientes.

## Limitaciones

- Una sola IP de origen, por internet y desde una PC con Docker en Windows: el origen de la carga también puede limitar el
  resultado. No se midió la CPU del servidor ni la de la PC durante la prueba, por lo que no se identificó el cuello de botella.
- Servidor único (una EC2, sin balanceador). No se comparó 1 réplica contra 2 ni se probó con servidores separados, así que
  este resultado no demuestra ganancia por escalado en la nube.
- La columna "Otros errores" agrupa respuestas distintas de 200 y 429 (tiempos agotados o conexiones cortadas); no se
  desglosó su causa.
- Solo lectura del catálogo público: no incluye reservas ni horarios.
- Los resultados de 50 usuarios virtuales (catálogo, horarios, reserva y escalado con réplicas) se midieron en un entorno
  local aislado y no son comparables con estas pruebas.
- Una iteración de la corrida 2 del resultado 1 tardó 8,8 s con una solicitud HTTP máxima de 326 ms; no se identificó la causa.
