// T060 de 009 (US2, FR-016, SC-004): el resumen de calidad web se genera de los informes de axe y de Lighthouse tal
// como salieron. Ningún incumplimiento serious o critical se omite, y las puntuaciones no se redondean ni se retocan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumirAxe, resumirLighthouse, generarResumen } from '../calidad-web/resumen.mjs';

function axe(pantalla, tamano, violaciones) {
  return {
    pantalla,
    tamano,
    informe: {
      testEngine: { name: 'axe-core', version: '4.14.0' },
      url: `http://frontend/${pantalla}`,
      violations: violaciones.map(([id, impact, nodos]) => ({
        id,
        impact,
        help: `Ayuda de ${id}`,
        nodes: Array.from({ length: nodos }, () => ({ target: ['x'] })),
      })),
      passes: [{ id: 'ok' }],
      incomplete: [],
    },
  };
}

function lh(pantalla, configuracion, score, extra = {}) {
  return {
    pantalla,
    configuracion,
    informe: {
      lighthouseVersion: '13.6.0',
      categories: { performance: { score } },
      audits: {
        'first-contentful-paint': { displayValue: '1.2 s', numericValue: 1234.5 },
        'largest-contentful-paint': { displayValue: '2.5 s', numericValue: 2500.25 },
        'total-blocking-time': { displayValue: '30 ms', numericValue: 30 },
        'cumulative-layout-shift': { displayValue: '0.01', numericValue: 0.0123 },
        'speed-index': { displayValue: '1.9 s', numericValue: 1900 },
      },
      ...extra,
    },
  };
}

test('cuenta los incumplimientos de axe por gravedad y lista los serious y critical', () => {
  const r = resumirAxe([
    axe('catalogo', '360x800', [
      ['color-contrast', 'serious', 3],
      ['region', 'moderate', 1],
    ]),
    axe('catalogo', '1366x768', [['button-name', 'critical', 1]]),
  ]);
  assert.deepEqual(r.filas[0].conteo, { critical: 0, serious: 1, moderate: 1, minor: 0 });
  assert.deepEqual(r.filas[1].conteo, { critical: 1, serious: 0, moderate: 0, minor: 0 });
  assert.deepEqual(
    r.graves.map((g) => [g.id, g.impact, g.pantalla, g.tamano, g.nodos]),
    [
      ['color-contrast', 'serious', 'catalogo', '360x800', 3],
      ['button-name', 'critical', 'catalogo', '1366x768', 1],
    ],
  );
});

test('las puntuaciones de Lighthouse salen tal cual (0–1 del JSON y su valor por 100, sin redondear)', () => {
  const r = resumirLighthouse([lh('catalogo', 'movil', 0.37), lh('catalogo', 'escritorio', 0.995)]);
  assert.equal(r[0].puntuacion, 0.37);
  assert.equal(r[1].puntuacion, 0.995);
  const md = generarResumen({
    axe: [],
    lighthouse: [lh('catalogo', 'escritorio', 0.995)],
    objetivo: 'vite preview',
  });
  assert.match(md, /0\.995/);
  assert.match(md, /99\.5/);
  assert.match(md, /2\.5 s/);
});

test('una puntuación nula dice "sin puntuación" con el error de Lighthouse, nunca un número', () => {
  const r = resumirLighthouse([lh('panel', 'movil', null, { runtimeError: { code: 'NO_FCP' } })]);
  assert.equal(r[0].puntuacion, null);
  const md = generarResumen({
    axe: [],
    lighthouse: [lh('panel', 'movil', null, { runtimeError: { code: 'NO_FCP' } })],
  });
  assert.match(md, /sin puntuación \(NO_FCP\)/);
});

test('cada incumplimiento grave aparece con su corrección o su motivo; si no hay, lo dice y no se omite', () => {
  const informes = [
    axe('reserva', '360x800', [
      ['color-contrast', 'serious', 2],
      ['aria-allowed-role', 'minor', 1],
    ]),
  ];
  const sinMotivo = generarResumen({ axe: informes, lighthouse: [] });
  assert.match(sinMotivo, /color-contrast/);
  assert.match(sinMotivo, /sin corrección ni motivo registrados/);
  const conMotivo = generarResumen({
    axe: informes,
    lighthouse: [],
    decisiones: { 'color-contrast': 'Corregido en tokens.css (prueba de Vitest).' },
  });
  assert.match(conMotivo, /Corregido en tokens\.css/);
  assert.doesNotMatch(conMotivo, /sin corrección ni motivo registrados/);
});

test('el resumen dice contra qué se midió y las versiones de las herramientas', () => {
  const md = generarResumen({
    axe: [axe('catalogo', '360x800', [])],
    lighthouse: [lh('catalogo', 'movil', 0.5)],
    objetivo: 'vite preview (http://frontend:4173)',
  });
  assert.match(md, /vite preview \(http:\/\/frontend:4173\)/);
  assert.match(md, /axe-core 4\.14\.0/);
  assert.match(md, /Lighthouse 13\.6\.0/);
});
