// T123 de 009 (US5, FR-026): la recta de la extrapolación y la advertencia "estimación, no medición".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADVERTENCIA, ajustarRecta, generarResumenVolumen, predecir } from '../extrapolar-volumen.mjs';

test('la recta por mínimos cuadrados pasa por puntos alineados y predice 1 000 000', () => {
  const r = ajustarRecta([
    { x: 52_000, y: 100 },
    { x: 130_000, y: 139 },
    { x: 260_000, y: 204 },
  ]);
  assert.ok(Math.abs(r.pendiente - 0.0005) < 1e-9);
  assert.ok(Math.abs(r.r2 - 1) < 1e-9);
  assert.ok(Math.abs(predecir(r, 1_000_000) - 574) < 1e-6);
});

test('con menos de dos puntos con dato no hay recta, y no se inventa', () => {
  assert.equal(
    ajustarRecta([
      { x: 52_000, y: 100 },
      { x: 130_000, y: null },
    ]),
    null,
  );
  assert.equal(predecir(null, 1_000_000), null);
});

test('el resumen dice "Estimación, no medición" y marca cada estimación', () => {
  const punto = (citas, h) => ({
    citas,
    carga: `c-${citas}`,
    planes: `p-${citas}`,
    p95: { horarios: h, agenda: null, reportes: 2 * h },
    costo: { horarios: 8, reportes: 3000 },
  });
  const { markdown } = generarResumenVolumen([punto(52_000, 50), punto(130_000, 60), punto(260_000, 80)]);
  assert.match(markdown, /Estimación, no medición/);
  assert.ok(markdown.includes(ADVERTENCIA));
  assert.match(markdown, /\(estimación\)/);
  assert.match(markdown, /Agenda: p95 \(ms\) \| sin dato \| sin dato \| sin dato \| sin dato/);
});

test('las corridas fuera de la recta se listan con su cifra y su motivo; con un solo punto no hay estimación', () => {
  const punto = (citas, ind) => ({
    citas,
    carga: `c-${citas}`,
    planes: `p-${citas}`,
    p95: { horarios: 400, agenda: 500, reportes: 450 },
    costo: { horarios: 8, reportes: 3000, ...(ind ? { indicadores: ind } : {}) },
  });
  const otra = {
    citas: 130_000,
    carga: 'c-130k-1',
    p95: { horarios: 1347.8, reportes: 1683 },
    motivo: 'caché fría',
  };
  const { markdown } = generarResumenVolumen([punto(52_000), punto(260_000, 13801.81)], [otra]);
  assert.match(markdown, /\| 130000 \| `evidencia\/carga\/c-130k-1\/` \| 1347\.8 \| 1683 \| caché fría \|/);
  assert.match(
    markdown,
    /Indicadores de la plataforma: costo del plan \| sin dato \| 13801\.8 \| sin dato \| sin dato/,
  );
});
