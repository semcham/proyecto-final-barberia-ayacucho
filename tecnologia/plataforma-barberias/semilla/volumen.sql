-- T118 de 009 (US5; research R07, análisis M4): citas de volumen de UNA barbería `volumen-*`, por conjuntos.
--
-- Lo ejecuta semilla/volumen.mjs con psql dentro del contenedor db, conectado como barberias_app (sin BYPASSRLS) con
-- la URL de desarrollo de Compose; nunca con el superusuario ni con el dueño. No usa COPY FROM (PostgreSQL no lo
-- admite en tablas con RLS para un rol sin BYPASSRLS): INSERT … SELECT … FROM generate_series.
--
-- Variables de psql (-v): tenant, propietario, servicio, barberos y clientes (arreglos '{uuid,…}'), ancla (fecha
-- AAAA-MM-DD), desde y hasta (índices de cita: inserta las citas desde..hasta-1 de la barbería, así --citas acumula).
--
-- La franja de la cita i es la misma que calcula franja() en semilla/volumen.mjs (la prueba semilla/test/volumen.test.mjs
-- comprueba que no se solapan); si se cambia una, se cambia la otra:
--   por_dia = barberos × 20 franjas de 30 min (de 09:00 a 19:00); d = i / por_dia; r = i % por_dia;
--   barbero = r % barberos; franja = r / barberos;
--   día = ancla − (d/2 + 1) si d es par (pasado) y ancla + (d+1)/2 si es impar (futuro); el día del ancla queda libre;
--   cliente = (barbero + d) % clientes (a la misma hora, cada barbero tiene un cliente distinto).
-- Estados: en el pasado COMPLETADA, CANCELADA (i % 10 = 0) o NO_ASISTIO (i % 10 = 1); en el futuro CONFIRMADA o
-- PENDIENTE (i % 5 = 0). Las restricciones de exclusión de la migración 0011 lo comprueban al insertar.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('app.tenant_id', :'tenant', true);

WITH p AS (
  SELECT :'barberos'::uuid[] AS barberos,
         :'clientes'::uuid[] AS clientes,
         cardinality(:'barberos'::uuid[]) AS nb,
         cardinality(:'clientes'::uuid[]) AS nc,
         20 AS franjas,
         :'ancla'::date AS ancla
),
s AS (
  SELECT id, name, price, duration_min FROM service WHERE id = :'servicio'::uuid
),
g AS (
  SELECT i, i / (p.nb * p.franjas) AS d, i % (p.nb * p.franjas) AS r, p.barberos, p.clientes, p.nb, p.nc, p.ancla
  FROM p, generate_series(:desde::bigint, :hasta::bigint - 1) AS i
),
f AS (
  SELECT i, d, (r % nb)::int AS b, (r / nb)::int AS fr,
         (CASE WHEN d % 2 = 0 THEN -(d / 2 + 1) ELSE (d + 1) / 2 END)::int AS dia,
         barberos, clientes, nc, ancla
  FROM g
),
x AS (
  SELECT f.*,
         ((f.ancla + f.dia) + time '09:00' + f.fr * interval '30 minutes') AT TIME ZONE 'America/Lima' AS inicio,
         CASE
           WHEN f.dia < 0 THEN CASE f.i % 10 WHEN 0 THEN 'CANCELADA' WHEN 1 THEN 'NO_ASISTIO' ELSE 'COMPLETADA' END
           ELSE CASE WHEN f.i % 5 = 0 THEN 'PENDIENTE' ELSE 'CONFIRMADA' END
         END AS estado
  FROM f
),
nuevas AS (
  INSERT INTO appointment (
    id, tenant_id, barber_id, service_id, customer_id, service_name, price, duration_min,
    starts_at, ends_at, status, origin, created_by, cancelled_by, cancelled_at
  )
  SELECT gen_random_uuid(), :'tenant'::uuid, x.barberos[x.b + 1], s.id, x.clientes[(x.b + x.d) % x.nc + 1],
         s.name, s.price, s.duration_min,
         x.inicio, x.inicio + make_interval(mins => s.duration_min), x.estado, 'PRESENCIAL', :'propietario'::uuid,
         CASE WHEN x.estado = 'CANCELADA' THEN :'propietario'::uuid END,
         CASE WHEN x.estado = 'CANCELADA' THEN x.inicio - interval '1 day' END
  FROM x, s
  RETURNING id, status, created_at
)
INSERT INTO appointment_status_history (id, tenant_id, appointment_id, from_status, to_status, changed_by, changed_at)
SELECT gen_random_uuid(), :'tenant'::uuid, id, NULL, CASE WHEN status = 'PENDIENTE' THEN 'PENDIENTE' ELSE 'CONFIRMADA' END,
       :'propietario'::uuid, created_at
FROM nuevas
UNION ALL
SELECT gen_random_uuid(), :'tenant'::uuid, id, 'CONFIRMADA', status, :'propietario'::uuid, created_at
FROM nuevas
WHERE status IN ('COMPLETADA', 'CANCELADA', 'NO_ASISTIO');

COMMIT;
