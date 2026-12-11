# Pool de conexiones (FR-025)

| Pool (por instancia) | Rol | Tamaño | Origen del valor |
| --- | --- | --- | --- |
| Aplicación | `barberias_app` | 10 | `DB_POOL_APP_MAX` en backend-1 |
| Lecturas públicas | `barberias_publico` | 10 | `DB_POOL_PUBLICO_MAX` en backend-1 |
| Plataforma (solo lectura) | `barberias_plataforma` | 4 | valor por defecto de `configuracion.ts` |
| Migraciones (una vez, `preparar-backend`) | `barberias_owner` | 1 | `migrate.ts` |

- `max_connections` = 100; reserva = `superuser_reserved_connections` (3) + `reserved_connections` (0) = 3.
- Fórmula: N × (aplicación + públicas + plataforma) + migraciones + reserva ≤ max_connections.

| Instancias | Por instancia | Total | max_connections | Holgura | ¿Cabe? |
| --- | --- | --- | --- | --- | --- |
| 2 | 24 | 52 | 100 | 48 | sí |
| 3 | 24 | 76 | 100 | 24 | sí |

Máximo de instancias con estos pools: **4**.

## pg_stat_activity durante la carga (41 muestras, una cada 2.7 s en 109 s)

| Rol | Máximo de conexiones | Máximo activas |
| --- | --- | --- |
| barberias_app | 7 | 1 |
| barberias_plataforma | 2 | 0 |
| barberias_publico | 2 | 0 |

Máximo de conexiones a la base en una muestra: **11** de 100.

Como `barberias_app` no tiene `pg_read_all_stats`, PostgreSQL no muestra el estado de las conexiones de otros
roles: "Máximo activas" solo es exacto para `barberias_app`; para los demás roles cuenta 0 y se anota así.
