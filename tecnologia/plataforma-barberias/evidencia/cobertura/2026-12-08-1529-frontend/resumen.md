# Cobertura del frontend (2026-12-08 15:29)

- **Fecha:** 2026-12-08 15:29 (hora del equipo).
- **Comando:** `npm run test:cobertura -- --maxWorkers=2 --minWorkers=1 (frontend: vitest run --coverage)`.
- **Corrida:** con `COBERTURA=1`: corrida aparte, con la instrumentación; las metas de tiempo se registran pero no se exigen, y las aserciones de comportamiento siguen activas. **Esta corrida no cuenta para SC-009** (las 3 corridas completas sin cobertura).
- **Sin umbral** (FR-030): la cobertura se mide y se publica tal como sale; nunca hace fallar una corrida.
- Cifras **tal como salieron** de `coverage-summary.json` (clave `total`), sin redondear ni retocar. Si falta un dato dice "sin dato": no se suman los archivos para inventar un total.

| Métrica | Porcentaje | Cubiertas |
| --- | --- | --- |
| Líneas | 94.49 % | 13641 de 14435 |
| Ramas | 83.57 % | 2645 de 3165 |
| Funciones | 86.45 % | 798 de 923 |
| Sentencias | 94.49 % | 13641 de 14435 |

## Exclusiones

- solo se instrumenta `src/`
- `test/**` (pruebas)
- `src/api/schema*.d.ts` (tipos generados de la API, sin código ejecutable)

## Notas de la corrida

- Corrida en la copia aislada `barberias-verificacion`, sin ninguna otra corrida en paralelo, 2026-12-08: **424 de 424 en verde** (46 archivos), en 8,1 min.
- `COBERTURA=1` solo afecta a `medirMeta` del backend; en el frontend la marca indica que es la misma corrida aparte de cobertura, que **no cuenta para SC-009**.
- Con los procesos por defecto de Vitest (7 en este equipo de 8 hilos y 7,8 GB, con Docker en marcha) hubo 3 intentos antes de este, y los 3 fallaron: la primera prueba de `carga-barberos` y la de `carga-servicios` (y una vez también la de `historial-pagos`) no vieron su página, cargada con `React.lazy`, en los 10 s de espera de `test/setup.ts`. Solas pasan, con cobertura y sin ella. Vitest no escribe la cobertura si una prueba falla, así que estas cifras son de la corrida con `--maxWorkers=2`.