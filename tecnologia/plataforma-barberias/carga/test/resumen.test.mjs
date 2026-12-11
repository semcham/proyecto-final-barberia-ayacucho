// T029 de 009 (US1, FR-009, FR-010; research R02): el resumen de una medición de k6 se genera de su summary.json, con
// la meta, la cifra y "cumple" o "no cumple"; un 409 no es error técnico y un 429 o un 5xx sí; el reparto por réplica
// suma el total; un umbral incumplido nunca se omite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCENARIOS,
  clasificarRespuesta,
  crudoSinSecretos,
  generarResumen,
  repartoPorInstancia,
  veredictos,
} from '../lib/resumen.mjs';

/** Un summary.json de k6 mínimo, con la forma real de `handleSummary(data)`. */
function summary({ p95 = 420, rateError = 0, fallaLatencia = false, fallaError = false } = {}) {
  return {
    metrics: {
      'http_req_duration{fase:medicion}': {
        type: 'trend',
        contains: 'time',
        values: { avg: 210.5, med: 180.2, 'p(90)': 350.1, 'p(95)': p95, max: 990.3, min: 12.4 },
        thresholds: { 'p(95)<1500': { ok: !fallaLatencia } },
      },
      'http_reqs{fase:medicion}': {
        type: 'counter',
        contains: 'default',
        values: { count: 100, rate: 20 },
        thresholds: { 'count>=0': { ok: true } },
      },
      error_tecnico: {
        type: 'rate',
        contains: 'default',
        values: {
          rate: rateError,
          passes: Math.round(rateError * 100),
          fails: 100 - Math.round(rateError * 100),
        },
        thresholds: { 'rate<0.01': { ok: !fallaError } },
      },
      errores_5xx: { type: 'counter', contains: 'default', values: { count: 0, rate: 0 } },
      errores_429: { type: 'counter', contains: 'default', values: { count: 3, rate: 0.01 } },
      errores_red: { type: 'counter', contains: 'default', values: { count: 0, rate: 0 } },
      errores_otro: { type: 'counter', contains: 'default', values: { count: 0, rate: 0 } },
      ocupado: { type: 'counter', contains: 'default', values: { count: 12, rate: 0.04 } },
      'por_instancia{instancia:backend-1}': {
        type: 'counter',
        contains: 'default',
        values: { count: 51, rate: 1 },
        thresholds: { 'count>=0': { ok: true } },
      },
      'por_instancia{instancia:backend-2}': {
        type: 'counter',
        contains: 'default',
        values: { count: 47, rate: 1 },
        thresholds: { 'count>=0': { ok: true } },
      },
      'por_instancia{instancia:sin-instancia}': {
        type: 'counter',
        contains: 'default',
        values: { count: 2, rate: 0 },
        thresholds: { 'count>=0': { ok: true } },
      },
    },
  };
}

test('cada escenario tiene sus metas de EQ-01 o EQ-02', () => {
  assert.deepEqual(Object.keys(ESCENARIOS).sort(), ['catalogo', 'horarios', 'reserva', 'volumen']);
  assert.match(JSON.stringify(ESCENARIOS.catalogo), /800/);
  assert.match(JSON.stringify(ESCENARIOS.horarios), /800/);
  assert.match(JSON.stringify(ESCENARIOS.reserva), /1500/);
});

test('el escenario volumen (EQ-22) mide horarios <800 y reportes <2000, y agenda y reserva solo como cifra', () => {
  const v = JSON.stringify(ESCENARIOS.volumen);
  assert.match(v, /800/);
  assert.match(v, /2000/);
  assert.deepEqual(
    ESCENARIOS.volumen.informativas.map((i) => i.clave),
    ESCENARIOS.volumen.informativas.map((i) => i.clave).filter((c) => /agenda|reserva/.test(c)),
  );
});

test('volumen: una consulta informativa sin solicitudes dice "sin dato", no 0 ms', () => {
  const s = summary();
  s.metrics['http_reqs{consulta:agenda}'] = { type: 'counter', values: { count: 160, rate: 1.3 } };
  s.metrics['http_req_duration{consulta:agenda}'] = {
    type: 'trend',
    values: { med: 190.6, 'p(95)': 716.4, max: 1231.8 },
  };
  s.metrics['http_reqs{consulta:reserva}'] = { type: 'counter', values: { count: 0, rate: 0 } };
  s.metrics['http_req_duration{consulta:reserva}'] = {
    type: 'trend',
    values: { med: 0, 'p(95)': 0, max: 0 },
  };
  const md = generarResumen('volumen', s);
  assert.match(md, /\| Agenda del día \| 160 \| 190\.6 ms \| 716\.4 ms \| 1231\.8 ms \|/);
  assert.match(
    md,
    /\| Reserva del propietario \(solo con K6_RESERVAR=1\) \| 0 \| sin dato \| sin dato \| sin dato \|/,
  );
});

test('un 409 se cuenta en ocupado y no es error técnico', () => {
  assert.deepEqual(clasificarRespuesta(409), { categoria: 'ocupado', errorTecnico: false });
});

test('un 429, un 5xx, un error de red o un estado no previsto sí son error técnico', () => {
  assert.deepEqual(clasificarRespuesta(429), { categoria: 'error_429', errorTecnico: true });
  for (const estado of [500, 502, 503, 504]) {
    assert.deepEqual(
      clasificarRespuesta(estado),
      { categoria: 'error_5xx', errorTecnico: true },
      String(estado),
    );
  }
  assert.deepEqual(clasificarRespuesta(0), { categoria: 'error_red', errorTecnico: true });
  assert.deepEqual(clasificarRespuesta(404), { categoria: 'error_otro', errorTecnico: true });
  assert.deepEqual(clasificarRespuesta(422), { categoria: 'error_otro', errorTecnico: true });
});

test('un 200 o un 201 esperados no son error', () => {
  assert.deepEqual(clasificarRespuesta(200), { categoria: 'ok', errorTecnico: false });
  assert.deepEqual(clasificarRespuesta(201), { categoria: 'ok', errorTecnico: false });
});

test('la tabla trae la meta, la cifra y "cumple" cuando se cumple', () => {
  const md = generarResumen('reserva', summary({ p95: 420 }));
  assert.match(md, /\| p95 de la latencia \| < 1500 ms \| 420(\.0+)? ms \| cumple \|/);
  assert.match(md, /\| Error técnico \| < 1 % \| 0(\.0+)? % \| cumple \|/);
});

test('un umbral incumplido dice "no cumple" con la cifra real y nunca se omite', () => {
  const md = generarResumen(
    'reserva',
    summary({ p95: 2210.7, rateError: 0.75, fallaLatencia: true, fallaError: true }),
  );
  assert.match(md, /\| p95 de la latencia \| < 1500 ms \| 2210\.7 ms \| no cumple \|/);
  assert.match(md, /\| Error técnico \| < 1 % \| 75(\.0+)? % \| no cumple \|/);
  const v = veredictos('reserva', summary({ p95: 2210.7, fallaLatencia: true }));
  assert.equal(v.length, 2);
  assert.equal(v.find((x) => x.metrica === 'p95 de la latencia').cumple, false);
});

test('sin el dato de un umbral, el veredicto es "sin dato" y la fila sigue en la tabla', () => {
  const s = summary();
  delete s.metrics.error_tecnico;
  const md = generarResumen('reserva', s);
  assert.match(md, /\| Error técnico \| < 1 % \| sin dato \| sin dato \|/);
});

test('el reparto por instancia suma el total de solicitudes medidas', () => {
  const r = repartoPorInstancia(summary());
  assert.equal(r.total, 100);
  assert.equal(
    r.instancias.reduce((s, x) => s + x.cuenta, 0),
    r.total,
  );
  assert.deepEqual(
    r.instancias.map((x) => x.nombre),
    ['backend-1', 'backend-2', 'sin-instancia'],
  );
  assert.equal(r.cuadra, true);
  const md = generarResumen('reserva', summary());
  assert.match(md, /backend-1 \| 51 \| 51(\.0+)? %/);
});

test('el resumen separa los errores técnicos por causa y cuenta los 409 aparte', () => {
  const md = generarResumen('reserva', summary());
  assert.match(md, /429 \(límite de solicitudes\) \| 3/);
  assert.match(md, /409 \(horario ocupado, no es error\) \| 12/);
});

test('crudo.json no guarda setup_data (los tokens de los clientes de carga) y conserva las métricas tal cual', () => {
  const data = {
    ...summary(),
    setup_data: { slug: 'carga-x', clientes: ['eyJhbGciOi.token.firmado'] },
    state: {},
  };
  const crudo = crudoSinSecretos(data);
  assert.equal('setup_data' in crudo, false);
  assert.deepEqual(crudo.metrics, data.metrics);
  assert.deepEqual(crudo.state, data.state);
  assert.equal('setup_data' in data, true, 'no modifica el objeto original');
});

test('sin solicitudes medidas (setup abortado), nada "cumple": el veredicto es "sin medición"', () => {
  const s = summary();
  s.metrics['http_reqs{fase:medicion}'].values.count = 0;
  const v = veredictos('reserva', s);
  assert.deepEqual(
    v.map((x) => x.cumple),
    [null, null],
  );
  const md = generarResumen('reserva', s);
  assert.match(md, /Veredicto: \*\*sin medición\*\*/);
  assert.match(md, /\| p95 de la latencia \| < 1500 ms \| sin dato \| sin dato \|/);
  assert.doesNotMatch(md, /\| cumple \|/);
});

test('los escenarios de lectura exigen 5xx = 0', () => {
  const s = summary();
  s.metrics['http_req_duration{fase:medicion}'].thresholds = { 'p(95)<800': { ok: true } };
  s.metrics.errores_5xx.thresholds = { 'count<1': { ok: true } };
  const v = veredictos('catalogo', s);
  assert.deepEqual(
    v.map((x) => [x.metrica, x.cumple]),
    [
      ['p95 de la latencia', true],
      ['Respuestas 5xx', true],
    ],
  );
});
