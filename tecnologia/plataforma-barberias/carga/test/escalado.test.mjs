// T079 de 009 (US4, US4-2, FR-023; research R06): el resumen de PR03 se calcula del summary de k6 (contadores por
// ventana de 10 s y por réplica) y de los instantes del alta que registra carga/escalado/agregar-instancia. El throughput
// "antes" (2 réplicas) y "después" (3 réplicas) sale solo de ventanas completas; las solicitudes perdidas durante el alta
// (errores de red y 5xx) se cuentan aparte; el veredicto frente a EQ-03 (≥ 1,6 veces y 0 perdidas) nunca se omite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTANCIAS,
  VENTANA_S,
  VENTANAS,
  calcularEscalado,
  generarResumenEscalado,
  umbralesDeVentanas,
  ventanaDe,
} from '../escalado/resumen-escalado.mjs';

/**
 * Summary de k6 mínimo con la forma real: una submétrica por ventana y réplica (escalado_ok) y por ventana
 * (escalado_perdidas). `ventanas` es un mapa índice → { 'backend-1': n, ..., perdidas: n }.
 */
function summary(ventanas, extra = {}) {
  const metrics = {};
  for (let v = 0; v < VENTANAS; v++) {
    const etiqueta = String(v).padStart(2, '0');
    const datos = ventanas[v] ?? {};
    for (const i of INSTANCIAS) {
      metrics[`escalado_ok{ventana:${etiqueta},instancia:${i}}`] = {
        type: 'counter',
        values: { count: datos[i] ?? 0, rate: 0 },
        thresholds: { 'count>=0': { ok: true } },
      };
    }
    metrics[`escalado_perdidas{ventana:${etiqueta}}`] = {
      type: 'counter',
      values: { count: datos.perdidas ?? 0, rate: 0 },
      thresholds: { 'count>=0': { ok: true } },
    };
  }
  return { metrics: { ...metrics, ...(extra.metrics ?? {}) }, setup_data: { token: 'no-debe-salir' } };
}

/** 2 réplicas a 10 solicitudes por segundo cada una hasta los 60 s; alta a los 60 s, recarga a los 85 s; luego 3. */
function escenario({ porReplicaDespues = 11, perdidasAlta = 0, conTercera = true } = {}) {
  const v = {};
  // Ventana 0: la preparación (sin tráfico). Ventana 1: la primera con tráfico (calentamiento, se descarta).
  v[1] = { 'backend-1': 60, 'backend-2': 60 };
  for (let i = 2; i <= 5; i++) v[i] = { 'backend-1': 100, 'backend-2': 100 };
  // 60–100 s: el alta (backend-3 arranca, está lista y Nginx recarga a los 85 s).
  for (let i = 6; i <= 9; i++) v[i] = { 'backend-1': 100, 'backend-2': 100 };
  v[7].perdidas = perdidasAlta;
  for (let i = 10; i <= 20; i++) {
    v[i] = {
      'backend-1': porReplicaDespues * 10,
      'backend-2': porReplicaDespues * 10,
      'backend-3': conTercera ? porReplicaDespues * 10 : 0,
    };
  }
  v[21] = { 'backend-1': 40, 'backend-2': 40, 'backend-3': conTercera ? 40 : 0 }; // última, incompleta
  return v;
}

const EVENTOS = { altaInicio: 60, lista: 80, recarga: 85, fin: 215 };

test('ventanaDe: ventanas de 10 s desde el origen; fuera de rango, null', () => {
  assert.equal(VENTANA_S, 10);
  assert.equal(ventanaDe(1_000_000, 1_000_000), '00');
  assert.equal(ventanaDe(1_009_999, 1_000_000), '00');
  assert.equal(ventanaDe(1_010_000, 1_000_000), '01');
  assert.equal(ventanaDe(999_999, 1_000_000), null);
  assert.equal(ventanaDe(1_000_000 + VENTANAS * 10_000, 1_000_000), null);
});

test('umbralesDeVentanas: un umbral que siempre se cumple por ventana y réplica, para que k6 publique la submétrica', () => {
  const u = umbralesDeVentanas();
  assert.deepEqual(u['escalado_ok{ventana:00,instancia:backend-3}'], ['count>=0']);
  assert.deepEqual(u[`escalado_perdidas{ventana:${String(VENTANAS - 1).padStart(2, '0')}}`], ['count>=0']);
  assert.equal(Object.keys(u).length, VENTANAS * (INSTANCIAS.length + 1));
});

test('throughput antes y después solo con ventanas completas y estables; 2 → 3 réplicas con 1,65× cumple', () => {
  const r = calcularEscalado(summary(escenario({ porReplicaDespues: 11 })), EVENTOS);
  // Antes: ventanas 2 a 5 (la 1 es de calentamiento; la 6 empieza en el alta). 200 cada 10 s = 20/s.
  assert.deepEqual(r.antes.ventanas, ['02', '03', '04', '05']);
  assert.equal(r.antes.porSegundo, 20);
  // Después: desde la recarga + 10 s (95 s → la primera ventana completa empieza en 100 s), sin la última incompleta.
  assert.deepEqual(r.despues.ventanas, ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20']);
  assert.equal(r.despues.porSegundo, 33);
  assert.equal(r.razon, 1.65);
  assert.equal(r.perdidasAlta, 0);
  assert.equal(r.veredicto, 'cumple');
  assert.deepEqual(
    r.repartoDespues.map((x) => [x.nombre, x.cuenta]),
    [
      ['backend-1', 1210],
      ['backend-2', 1210],
      ['backend-3', 1210],
      ['sin-instancia', 0],
    ],
  );
});

test('menos de 1,6× no cumple, y la cifra real se conserva', () => {
  const r = calcularEscalado(summary(escenario({ porReplicaDespues: 7 })), EVENTOS);
  assert.equal(r.despues.porSegundo, 21);
  assert.equal(r.razon, 1.05);
  assert.equal(r.veredicto, 'no cumple');
  const md = generarResumenEscalado(summary(escenario({ porReplicaDespues: 7 })), EVENTOS, {});
  assert.match(md, /\| Throughput con 3 réplicas frente a 2 \| ≥ 1,6× \| 1,05× \| no cumple \|/);
});

test('una solicitud perdida durante el alta no cumple aunque el throughput sí', () => {
  const r = calcularEscalado(summary(escenario({ porReplicaDespues: 11, perdidasAlta: 2 })), EVENTOS);
  assert.equal(r.razon, 1.65);
  assert.equal(r.perdidasAlta, 2);
  assert.equal(r.veredicto, 'no cumple');
});

test('si backend-3 no recibió tráfico, el resumen lo dice', () => {
  const md = generarResumenEscalado(summary(escenario({ conTercera: false })), EVENTOS, {});
  assert.match(md, /backend-3 no recibió ninguna solicitud/);
});

test('sin ventanas medidas: sin dato, nunca "cumple"', () => {
  const r = calcularEscalado(summary({}), EVENTOS);
  assert.equal(r.razon, null);
  assert.equal(r.veredicto, 'sin dato');
  const md = generarResumenEscalado(summary({}), EVENTOS, {});
  assert.match(md, /Veredicto: \*\*sin dato\*\*/);
});

test('el resumen aclara que las instancias comparten la CPU de un solo equipo y cita PR02 de la fase 2', () => {
  const md = generarResumenEscalado(summary(escenario()), EVENTOS, {
    carpeta: '2026-12-07-1900-escalado-pr03',
    tasa: 40,
  });
  assert.match(md, /las instancias comparten la CPU de un solo equipo/);
  assert.match(md, /2026-12-07-1323-reserva/);
  assert.match(md, /EQ-03/);
  assert.doesNotMatch(md, /no-debe-salir/);
});
