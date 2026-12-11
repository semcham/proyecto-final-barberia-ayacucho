// T113 de 009 (US5, PR22, FR-027; research R07): el acta del simulacro de respaldo y restauración.
// - La comparación de conteos detecta una diferencia de una sola fila.
// - El acta dice "no cumple" si RLS no está activa en una tabla de negocio o si los conteos difieren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compararConteos, evaluarSimulacro, generarActa, leerPares } from '../simulacro.mjs';

const ORIGEN = { appointment: 260_000, tenant: 52, customer_profile: 250, outbox_event: 10 };

const RLS_ACTIVA = [
  { tabla: 'appointment', rls: true, forzada: true },
  { tabla: 'customer_profile', rls: true, forzada: true },
];

const BASE = {
  conteosOrigen: ORIGEN,
  conteosRestaurada: { ...ORIGEN },
  rls: RLS_ACTIVA,
  filasSinTenant: 0,
  respaldoMs: 4_200,
  restauracionMs: 9_800,
  tamanoBytes: 31_457_280,
  fecha: '2026-12-10T12:00:00.000Z',
  comando: 'evidencia/scripts/simulacro-respaldo.sh',
};

test('provider_event sin RLS es una excepción documentada (lista cerrada); otra tabla sin RLS no cumple', () => {
  const conPlataforma = {
    ...BASE,
    rls: [...RLS_ACTIVA, { tabla: 'provider_event', rls: false, forzada: false }],
  };
  const e = evaluarSimulacro(conPlataforma);
  assert.equal(e.cumple, true);
  assert.deepEqual(
    e.porDiseno.map((x) => x.tabla),
    ['provider_event'],
  );
  assert.match(
    generarActa(conPlataforma),
    /sin RLS por diseño \(lista cerrada\)[\s\S]*provider_event`: tabla de la plataforma/,
  );
  const otra = { ...BASE, rls: [...RLS_ACTIVA, { tabla: 'payment', rls: false, forzada: false }] };
  assert.equal(evaluarSimulacro(otra).cumple, false);
});

test('lee pares "tabla|n" de psql -At', () => {
  assert.deepEqual(leerPares('appointment|260000\ntenant|52\n\n'), { appointment: 260_000, tenant: 52 });
});

test('detecta una diferencia de una sola fila', () => {
  const r = compararConteos(ORIGEN, { ...ORIGEN, appointment: 259_999 });
  assert.equal(r.iguales, false);
  assert.deepEqual(r.diferencias, [{ tabla: 'appointment', origen: 260_000, restaurada: 259_999 }]);
});

test('detecta una tabla que falta en la base restaurada', () => {
  const restaurada = { ...ORIGEN };
  delete restaurada.tenant;
  const r = compararConteos(ORIGEN, restaurada);
  assert.equal(r.iguales, false);
  assert.deepEqual(r.diferencias, [{ tabla: 'tenant', origen: 52, restaurada: null }]);
});

test('con conteos iguales, RLS activa y 0 filas sin tenant, cumple', () => {
  const e = evaluarSimulacro(BASE);
  assert.equal(e.cumple, true);
  assert.match(generarActa(BASE), /Veredicto: \*\*cumple\*\*/);
});

test('si los conteos difieren en una fila, el acta dice "no cumple"', () => {
  const datos = { ...BASE, conteosRestaurada: { ...ORIGEN, customer_profile: 249 } };
  assert.equal(evaluarSimulacro(datos).cumple, false);
  const acta = generarActa(datos);
  assert.match(acta, /Veredicto: \*\*no cumple\*\*/);
  assert.match(acta, /customer_profile/);
});

test('si RLS no está activa o no está forzada en una tabla de negocio, el acta dice "no cumple"', () => {
  for (const fila of [
    { tabla: 'appointment', rls: false, forzada: false },
    { tabla: 'appointment', rls: true, forzada: false },
  ]) {
    const datos = { ...BASE, rls: [fila, RLS_ACTIVA[1]] };
    assert.equal(evaluarSimulacro(datos).cumple, false);
    assert.match(generarActa(datos), /Veredicto: \*\*no cumple\*\*/);
  }
});

test('si barberias_app sin tenant ve alguna fila, el acta dice "no cumple"', () => {
  assert.equal(evaluarSimulacro({ ...BASE, filasSinTenant: 3 }).cumple, false);
});

test('el acta compara los tiempos con RPO ≤ 24 h y RTO ≤ 4 h y explica la excepción acotada', () => {
  const acta = generarActa(BASE);
  assert.match(acta, /RTO/);
  assert.match(acta, /RPO/);
  assert.match(acta, /## Excepción acotada/);
  assert.match(acta, /barberias_restaurada/);
});
