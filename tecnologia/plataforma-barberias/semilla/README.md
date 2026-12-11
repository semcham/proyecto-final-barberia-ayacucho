# Semilla de demostración (funcionalidad 009, US3)

Carga dos barberías de ejemplo **por la API pública**, como lo haría una persona: registro de la barbería, horario,
servicios, barberos, clientes y citas. No usa ningún rol de base de datos, así que la aplicación aplica sus propias
reglas: aislamiento por barbería, RLS, hash de contraseñas y consentimiento. Es **idempotente**: una segunda carga
dice "0 creadas" y **no cambia ninguna contraseña**.

## Uso

Con la demo levantada (`docker compose up -d`), desde `tecnologia/plataforma-barberias/`:

```bash
docker compose --profile herramientas run --rm semilla
```

Desde el equipo, con Node 22 o mayor:

```bash
node semilla/cargar-semilla.mjs --api http://localhost:3000/api/v1
```

La semilla **no** se carga sola al levantar la demo: se carga con este comando explícito.

Desde 010, un cliente necesita su correo **verificado** para reservar. La semilla verifica a cada cliente como lo haría
la persona: lee el enlace de `/verificar#…` del buzón de desarrollo (Mailpit) y lo usa. Por eso necesita Mailpit en
marcha. Desde el equipo, su dirección se indica con `--buzon` (por defecto `http://localhost:8025`); en Docker Compose
la toma de `SEMILLA_BUZON`.

## Cuentas de la demo LOCAL

Estas contraseñas son **valores de desarrollo**, versionados a propósito en `datos.json`. Solo sirven en la demo que
corre en tu propio equipo. La **demo publicada** usa otras contraseñas, generadas al azar y guardadas fuera del
repositorio: no son estas.

| Rol                   | Barbería (enlace)           | Correo                                                                | Contraseña (solo desarrollo) |
| --------------------- | --------------------------- | --------------------------------------------------------------------- | ---------------------------- |
| Propietario           | `/b/barberia-demo-centro`   | `propietario.centro@ejemplo.test`                                     | `DemoLocal-2026-Centro`      |
| Barbero (Carlos Demo) | `/b/barberia-demo-centro`   | `barbero.carlos@ejemplo.test`                                         | `DemoLocal-2026-Barbero`     |
| Clientes 1 a 6        | `/b/barberia-demo-centro`   | `cliente.centro.1@ejemplo.test` … `cliente.centro.6@ejemplo.test`     | `DemoLocal-2026-Cliente`     |
| Propietario           | `/b/barberia-demo-huamanga` | `propietario.huamanga@ejemplo.test`                                   | `DemoLocal-2026-Huamanga`    |
| Clientes 1 a 4        | `/b/barberia-demo-huamanga` | `cliente.huamanga.1@ejemplo.test` … `cliente.huamanga.4@ejemplo.test` | `DemoLocal-2026-Cliente`     |

Los clientes entran desde el enlace de su barbería (`/b/<slug>/ingresar`).

## Qué se siembra

|           | Barbería Demo Centro             | Barbería Demo Huamanga             |
| --------- | -------------------------------- | ---------------------------------- |
| Horario   | Lunes a sábado, de 09:00 a 19:00 | Martes a domingo, de 10:00 a 20:00 |
| Servicios | 4                                | 3                                  |
| Barberos  | 3 (Carlos Demo con su cuenta)    | 2                                  |
| Clientes  | 6                                | 4                                  |
| Citas     | 12 (3 canceladas)                | 8 (2 canceladas)                   |

- **Datos inventados:** ninguna persona real. Los correos son del dominio reservado `ejemplo.test` (RFC 2606/6761)
  y los teléfonos `+51 900 000 0NN` son ficticios.
- **Fechas:** las citas se reservan en los próximos **días de atención** de cada barbería, contados desde el día de
  la carga, y siempre en el futuro.
- **Idempotencia:**
  - una cita ya existe si el cliente tiene otra con el mismo barbero, servicio y hora local, en cualquier fecha;
  - las barberías se reconocen por la cuenta de su propietario y los clientes por la suya;
  - los servicios y barberos, por su nombre.

### Qué no se siembra, y por qué

- **Citas atendidas o del pasado:** la API no permite reservar en el pasado.
- **Citas pendientes de adelanto:** exigen activar el adelanto con el QR de la barbería (008). Las citas sembradas
  nacen confirmadas, y algunas se cancelan.
- **El administrador de la plataforma:** se crea con `npm run plataforma:crear-admin` (en `backend/`), que muestra
  el segundo factor una sola vez.

## Códigos de salida

| Código | Significado                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------------------------- |
| 0      | Todo existía o se creó                                                                                        |
| 1      | Error (la API respondió algo inesperado, o una cuenta existe con otra contraseña)                             |
| 3      | Se pasó `--reiniciar-contrasenas` en el modo local: se rechaza, porque el modo local nunca cambia contraseñas |
| 4      | En el modo publicación, una cuenta ya existe y la contraseña guardada no le sirve                             |

## Modo publicación (009, fase 7; T143)

`--modo publicacion --salida-cuentas <archivo>` reemplaza las contraseñas de `datos.json` por contraseñas al azar
(`lib/contrasenas.mjs`) y las guarda **solo** en `<archivo>` (permisos 600), antes de llamar a la API; nunca las
imprime. Si el archivo ya existe, reutiliza sus contraseñas; con `--reiniciar-contrasenas` genera otras (lo usa
`despliegue-aws/reiniciar-publicacion.sh`, que antes borra la base de la demo). El archivo no se versiona
(`.gitignore`: `**/cuentas-publicadas.json`); el formato, sin contraseñas reales, está en
[`despliegue-aws/cuentas-publicadas.example.json`](../despliegue-aws/cuentas-publicadas.example.json).

## Volumen de citas para medir la base (009, US5; T118)

`semilla/volumen.mjs` (o `volumen.sh` / `volumen.ps1`) crea por la API las barberías `volumen-*` e inserta las citas
dentro de la base con `volumen.sql`, para medir las consultas críticas. Solo en una **copia de verificación**: exige
`COMPOSE_PROJECT_NAME` con un proyecto propio (código 6 con el proyecto por defecto).

```bash
COMPOSE_PROJECT_NAME=barberias-verificacion ./semilla/volumen.sh --citas 52000
```

Deja `evidencia/base-de-datos/<AAAA-MM-DD-HHMM>-volumen-<N>k/`. Códigos: 0 cargado; 1 error; 6 guardián; 7 la
proyección de la muestra supera los 45 min (propone un tamaño menor).
