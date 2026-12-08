// T081 de 009 (US4; análisis M6): Lighthouse y axe miden la interfaz de producción (Nginx en el 8080) si responde; si
// no, `vite preview`. El navegador abre el 8080 como http://localhost:8080 (puente TCP a nginx:8080), igual que vite
// preview por localhost:4173: Chromium solo guarda la cookie de renovación `Secure` en https o en localhost, y sin ella
// las pantallas con sesión se medirían como la página de inicio de sesión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elegirObjetivo } from '../calidad-web/objetivo.mjs';
import { PUENTES } from '../apoyo/puentes.mjs';

test('con el 8080 respondiendo, el objetivo es nginx-8080 y el navegador lo abre en localhost:8080', async () => {
  const pedidas = [];
  const objetivo = await elegirObjetivo(async (url) => {
    pedidas.push(url);
    return { ok: true };
  });
  assert.deepEqual(pedidas, ['http://nginx:8080/']);
  assert.equal(objetivo.nombre, 'nginx-8080');
  assert.equal(objetivo.base, 'http://localhost:8080');
  assert.match(objetivo.descripcion, /http:\/\/nginx:8080/);
});

test('sin el 8080 (error o respuesta no OK), el objetivo es vite preview por localhost:4173', async () => {
  for (const pedir of [
    async () => {
      throw new Error('ECONNREFUSED');
    },
    async () => ({ ok: false }),
  ]) {
    const objetivo = await elegirObjetivo(pedir);
    assert.equal(objetivo.nombre, 'vite-preview');
    assert.equal(objetivo.base, 'http://localhost:4173');
  }
});

test('hay un puente localhost:8080 → nginx:8080', () => {
  const puente = PUENTES.find((p) => p.puerto === 8080);
  assert.deepEqual(puente, { puerto: 8080, destino: 'nginx', puertoDestino: 8080 });
});
