// T112 de 009 (US5, FR-024; research R07, análisis A7): `extraer-planes` con un registro de ejemplo de auto_explain en
// JSON, tal como lo imprime `docker compose logs db` (con el prefijo del servicio en cada línea).
// - Separa las consultas críticas por patrón (horarios libres, agenda, reserva, reportes e indicadores).
// - Dice el índice usado o "Seq Scan".
// - Nunca descarta un plan sin índice.
// - Descarta cualquier `Query Parameters` y los valores literales: solo queda el texto con $1, $2…
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clasificar,
  extraerPlanes,
  generarResumenPlanes,
  indicesDelPlan,
  limpiarPlan,
  resumirPlanes,
} from '../extraer-planes.mjs';

/** Un bloque de auto_explain como lo deja `docker compose logs db`. */
function bloque({ query, plan, parametros, duracion = '1.234' }) {
  const cuerpo = {
    'Query Text': query,
    ...(parametros ? { 'Query Parameters': parametros } : {}),
    Plan: plan,
  };
  const lineas = JSON.stringify(cuerpo, null, 2).split('\n');
  return [
    `db-1  | 2026-12-10 10:00:00.000 UTC [77] LOG:  duration: ${duracion} ms  plan:`,
    ...lineas.map((l) => `db-1  | \t${l}`),
  ].join('\n');
}

const HORARIOS = {
  query:
    'select "barber_id", "starts_at", "ends_at", "status" from "appointment" where "tenant_id" = $1 and "barber_id" in ($2, $3) and "status" in ($4, $5) and "starts_at" < $6 and "ends_at" > $7',
  plan: {
    'Node Type': 'Index Scan',
    'Index Name': 'appointment_agenda',
    'Relation Name': 'appointment',
    'Index Cond':
      "((tenant_id = '0193aaaa-0000-7000-8000-000000000001'::uuid) AND (starts_at < '2026-12-11 05:00:00+00'::timestamp with time zone))",
    Filter: "((status)::text = ANY ('{PENDIENTE,CONFIRMADA}'::text[]))",
    'Total Cost': 8.31,
    'Actual Total Time': 0.05,
    'Actual Rows': 3,
  },
};

const REPORTE_SIN_INDICE = {
  query:
    'select count(*) as "total", count(*) FILTER (WHERE status = \'PENDIENTE\') as "pendientes" from "appointment" where "appointment"."tenant_id" = $1 and "appointment"."starts_at" >= $2 and "appointment"."starts_at" < $3',
  plan: {
    'Node Type': 'Aggregate',
    'Total Cost': 3100.5,
    'Actual Total Time': 21.4,
    Plans: [
      {
        'Node Type': 'Seq Scan',
        'Relation Name': 'appointment',
        Filter: "((tenant_id = '0193aaaa-0000-7000-8000-000000000001'::uuid))",
        'Total Cost': 3000.1,
      },
    ],
  },
};

const RESERVA = {
  query:
    'insert into "appointment" ("id", "tenant_id", "barber_id", "customer_id") values ($1, $2, $3, $4) returning "id"',
  plan: {
    'Node Type': 'ModifyTable',
    Operation: 'Insert',
    'Relation Name': 'appointment',
    'Total Cost': 0.01,
  },
  parametros: "$1 = '0193bbbb-0000-7000-8000-000000000002', $2 = 'cliente@ejemplo.test'",
};

const OTRA = {
  query: 'select "id" from "tenant" where "slug" = $1',
  plan: { 'Node Type': 'Index Scan', 'Index Name': 'tenant_slug_key', 'Relation Name': 'tenant' },
};

const REGISTRO = [
  'db-1  | 2026-12-10 09:59:59.000 UTC [1] LOG:  database system is ready to accept connections',
  bloque(HORARIOS),
  bloque(REPORTE_SIN_INDICE),
  bloque(RESERVA),
  bloque(OTRA),
].join('\n');

test('extrae cada bloque de auto_explain del registro de Compose, aunque traiga el prefijo del servicio', () => {
  const planes = extraerPlanes(REGISTRO);
  assert.equal(planes.length, 4);
  assert.equal(planes[0].duracionMs, 1.234);
});

test('clasifica las consultas críticas por patrón y deja fuera las demás', () => {
  const tipos = extraerPlanes(REGISTRO).map((p) => clasificar(p['Query Text']));
  assert.deepEqual(tipos, ['horarios', 'reportes', 'reserva', null]);
  assert.equal(
    clasificar(
      'select "month", "status", "appointments" from "platform_appointment_counts" where "month" >= $1',
    ),
    'indicadores',
  );
  assert.equal(
    clasificar(
      'select "id", "barber_id" from "appointment" where "tenant_id" = $1 and "starts_at" >= $2 and "starts_at" < $3 order by "starts_at"',
    ),
    'agenda',
  );
});

test('indica el índice usado o "Seq Scan", también en los nodos hijos', () => {
  const [horarios, reporte] = extraerPlanes(REGISTRO);
  assert.deepEqual(indicesDelPlan(horarios.Plan), ['appointment_agenda']);
  assert.deepEqual(indicesDelPlan(reporte.Plan), ['Seq Scan (appointment)']);
});

test('nunca descarta un plan sin índice: el resumen lo muestra con "Seq Scan"', () => {
  const resumen = resumirPlanes(extraerPlanes(REGISTRO));
  const reportes = resumen.find((r) => r.tipo === 'reportes');
  assert.ok(reportes, 'el plan de reportes sin índice está');
  assert.deepEqual(reportes.indices, ['Seq Scan (appointment)']);
  assert.equal(resumen.length, 3, 'las 3 críticas del ejemplo, sin la que no es crítica');
});

test('el INSERT de la reserva dice "no aplica (INSERT)" y los tiempos salen redondeados', () => {
  const registro = [bloque({ ...RESERVA, duracion: '6.960000000000001' }), bloque(HORARIOS)].join('\n');
  const md = generarResumenPlanes(resumirPlanes(extraerPlanes(registro)));
  assert.match(md, /\| reserva \| no aplica \(INSERT\) \| 1 \| 0\.01 \| 6\.96 ms \/ 6\.96 ms \|/);
  assert.doesNotMatch(md, /6\.96000/);
});

test('descarta Query Parameters y los valores literales: solo quedan $1, $2…', () => {
  const limpios = extraerPlanes(REGISTRO).map(limpiarPlan);
  const texto = JSON.stringify(limpios);
  assert.doesNotMatch(texto, /Query Parameters/);
  assert.doesNotMatch(texto, /cliente@ejemplo\.test/);
  assert.doesNotMatch(texto, /0193aaaa-0000-7000-8000-000000000001/);
  assert.doesNotMatch(texto, /0193bbbb/);
  assert.doesNotMatch(texto, /2026-12-11 05:00:00/);
  assert.match(limpios[0]['Query Text'], /\$1/);
  assert.match(limpios[0]['Query Text'], /\$7/);
  // La estructura del plan sigue: el nodo, el índice y los costos.
  assert.equal(limpios[0].Plan['Index Name'], 'appointment_agenda');
  assert.equal(limpios[0].Plan['Total Cost'], 8.31);
});
