# Cobertura del backend (2026-12-08 15:29)

- **Fecha:** 2026-12-08 15:29 (hora del equipo).
- **Comando:** `npm run test:cobertura (backend: jest --config jest.cobertura.config.ts --runInBand, unidad e integración)`.
- **Corrida:** con `COBERTURA=1`: corrida aparte, con la instrumentación; las metas de tiempo se registran pero no se exigen, y las aserciones de comportamiento siguen activas. **Esta corrida no cuenta para SC-009** (las 3 corridas completas sin cobertura).
- **Sin umbral** (FR-030): la cobertura se mide y se publica tal como sale; nunca hace fallar una corrida.
- Cifras **tal como salieron** de `coverage-summary.json` (clave `total`), sin redondear ni retocar. Si falta un dato dice "sin dato": no se suman los archivos para inventar un total.

| Métrica | Porcentaje | Cubiertas |
| --- | --- | --- |
| Líneas | 98.2 % | 9728 de 9906 |
| Ramas | 84.23 % | 2500 de 2968 |
| Funciones | 97.41 % | 2338 de 2400 |
| Sentencias | 96.8 % | 11013 de 11377 |

## Exclusiones

- solo se instrumenta `src/`
- `test/` (pruebas)
- `simulador-pagos/` y `simulador-whatsapp/` (simuladores de desarrollo)
- `scripts/` (scripts de demostración y de operación)
- `migrations/` (se prueban por integración, pero no son lógica que se cubra)
- `*.d.ts` (declaraciones de tipos, sin código ejecutable)

## Notas de la corrida

- Corrida en la copia aislada `barberias-verificacion`, con `IA_PROVEEDOR=falso`, sin ninguna otra corrida en paralelo; terminó el 2026-12-08 a las 15:03, en 65,5 min.
- Pruebas: **3 613 pasan, 1 falla, 3 omitidas** (240 archivos, unidad e integración en un solo proceso). La que falló es de `balanceador` (una de las 11 frágiles): "límite del cuerpo por Nginx en 008: un QR de 4 MB se guarda; 7 MB da 413; el pago del adelanto pasa Nginx", con `write ECONNRESET` y `TimeoutError` al enviar los 4 MB con la instrumentación. En las 3 corridas sin cobertura (T107) no falló. Jest escribe la cobertura aunque falle una prueba: las cifras de arriba son las de esta corrida.