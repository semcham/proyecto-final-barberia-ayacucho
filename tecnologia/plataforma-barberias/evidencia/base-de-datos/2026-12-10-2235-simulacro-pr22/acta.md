# Acta del simulacro de respaldo y restauración (PR22, EQ-22)

- Fecha: 2026-12-11T03:41:10.227Z.
- Comando: `evidencia/scripts/simulacro-respaldo.ps1`.
- Réplicas del backend detenidas durante el respaldo y los conteos: sí (así los conteos del origen corresponden al mismo instante que el respaldo).
- Veredicto: **cumple**.

## Pasos

1. `pg_dump -Fc` de la base `barberias`, dentro del contenedor `db`.
2. `createdb barberias_restaurada` en el mismo servidor (los roles son globales y ya existen).
3. `pg_restore` del respaldo en `barberias_restaurada`.
4. Conteos por tabla en las dos bases, RLS en la restaurada y una consulta como `barberias_app` sin tenant.
5. `dropdb barberias_restaurada`, siempre, también si un paso falla.

## Resultados

| Comprobación | Cifra | Meta | Veredicto |
| --- | --- | --- | --- |
| Conteos por tabla | 51 tablas, 0 con diferencias | 0 diferencias | cumple |
| RLS activa y forzada en las tablas con `tenant_id` | 36 de 36 (más 1 sin RLS por diseño) | todas, salvo las de la lista cerrada | cumple |
| Filas visibles para `barberias_app` sin tenant (`appointment`) | 0 | 0 | cumple |
| Tiempo del respaldo (`pg_dump`) | 10.5 s | cabe en la ventana del RPO ≤ 24 h | cumple |
| Tiempo de la restauración (`createdb` + `pg_restore`) | 77.4 s | RTO ≤ 4 h | cumple |
| Tamaño del respaldo | 26.6 MB | — | — |

### Tablas con `tenant_id` sin RLS por diseño (lista cerrada)

- `provider_event`: tabla de la plataforma: notificaciones del proveedor de pagos, `tenant_id` puede ser nulo (migración `0015_pagos`, constitución 1.3.1; docs/02-arquitectura-software/multi-tenancy-y-datos.md §3.2).

## Conteos

| Tabla | Origen | Restaurada |
| --- | --- | --- |
| account_activation | 9 | 9 |
| account_link | 48 | 48 |
| account_link_attempt | 0 | 0 |
| action_link_attempt | 0 | 0 |
| appointment | 261797 | 261797 |
| appointment_link_use | 0 | 0 |
| appointment_reschedule | 0 | 0 |
| appointment_status_history | 391800 | 391800 |
| assistant_question | 8 | 8 |
| assistant_quota | 9 | 9 |
| audit_log | 3634 | 3634 |
| auth_session | 219 | 219 |
| barber | 310 | 310 |
| barber_service | 374 | 374 |
| booking_deposit | 0 | 0 |
| booking_deposit_file | 0 | 0 |
| booking_deposit_payment | 0 | 0 |
| booking_deposit_settings | 0 | 0 |
| business_hours | 439 | 439 |
| catalog_batch | 0 | 0 |
| consent_record | 298 | 298 |
| customer_notification_preference | 0 | 0 |
| customer_profile | 298 | 298 |
| data_subject_request | 0 | 0 |
| kysely_migration | 38 | 38 |
| kysely_migration_lock | 1 | 1 |
| login_attempt | 11 | 11 |
| membership | 136 | 136 |
| notification | 2754 | 2754 |
| outbox_event | 3670 | 3670 |
| payment | 8 | 8 |
| payment_receipt | 0 | 0 |
| payment_receipt_file | 0 | 0 |
| plan | 3 | 3 |
| platform_admin | 4 | 4 |
| platform_audit_log | 10 | 10 |
| platform_challenge | 5 | 5 |
| platform_session | 5 | 5 |
| provider_event | 8 | 8 |
| receipt_upload_counter | 0 | 0 |
| role | 4 | 4 |
| scheduled_job_run | 1797 | 1797 |
| service | 79 | 79 |
| subscription | 79 | 79 |
| subscription_period | 8 | 8 |
| tenant | 79 | 79 |
| terms_acceptance | 158 | 158 |
| time_off | 0 | 0 |
| user_account | 136 | 136 |
| whatsapp_consent | 0 | 0 |
| working_hours | 2165 | 2165 |

## Qué mide y qué no

- El RTO medido es el de la restauración de **esta** base en el mismo servidor; no incluye crear el servidor,
  la red ni los roles (en un servidor nuevo, `db/init/01-roles.sql` va antes del `pg_restore`).
- El RPO depende de cada cuánto se respalde: con un respaldo diario se pierden como mucho 24 h. Aquí se
  comprueba que el respaldo cabe holgadamente en esa ventana; no hay respaldos programados (ni aquí ni en la EC2 de
  producción).

## Excepción acotada

El respaldo, la creación y el borrado de `barberias_restaurada` y la restauración usan el superusuario `postgres`.
Con FORCE ROW LEVEL SECURITY en todas las tablas de negocio, un rol sin `BYPASSRLS` (incluido el dueño
`barberias_owner`) solo ve las filas del tenant de su sesión: un `pg_dump` con ese rol sale vacío o parcial. Solo
el superusuario o un rol con `BYPASSRLS` pueden respaldar todo, como hacen los respaldos administrados.

- Solo dentro del contenedor `db` (`docker compose exec db …`), con su conexión local; la contraseña no sale del
  contenedor.
- Solo en `evidencia/scripts/simulacro-respaldo.(sh|ps1)`. Nunca en la aplicación, la semilla, el volumen ni otro
  script que lea o escriba datos de negocio (lo comprueba `evidencia/scripts/revisar-superusuario.mjs` en la CI).
- No crea roles ni da `BYPASSRLS` a nadie. La base `barberias` solo se lee; su volumen no se toca.
