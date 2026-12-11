// T119 de 009 (US5, FR-025): la fórmula del pool, N × Σ pools + migraciones + reserva frente a max_connections, y el
// guardián del proyecto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { POOLS_POR_DEFECTO, calcularPool, generarResumenPool, maximoDeInstancias } from '../pool.mjs';

const CLI = fileURLToPath(new URL('../pool.mjs', import.meta.url));
const BASE = { pools: POOLS_POR_DEFECTO, reserva: 3, maxConexiones: 100 };

test('con los pools por defecto (10 + 10 + 4) caben 2 y 3 instancias y como mucho 4', () => {
  const dos = calcularPool({ ...BASE, instancias: 2 });
  assert.equal(dos.porInstancia, 24);
  assert.equal(dos.total, 2 * 24 + 1 + 3);
  assert.equal(dos.cabe, true);
  const tres = calcularPool({ ...BASE, instancias: 3 });
  assert.equal(tres.total, 76);
  assert.equal(tres.holgura, 24);
  assert.equal(maximoDeInstancias(BASE), 4);
  assert.equal(calcularPool({ ...BASE, instancias: 5 }).cabe, false);
});

test('el resumen dice el origen de cada valor y la fórmula', () => {
  const md = generarResumenPool({
    pools: POOLS_POR_DEFECTO,
    origen: { app: 'a', publico: 'b', plataforma: 'c' },
    maxConexiones: 100,
    reservadasSu: 3,
    reservadas: 0,
    reserva: 3,
    calculos: [calcularPool({ ...BASE, instancias: 2 })],
    maximo: 4,
    muestras: [],
    maximosPorRol: {},
    maximoTotal: 0,
  });
  assert.match(md, /N × \(aplicación \+ públicas \+ plataforma\) \+ migraciones \+ reserva/);
  assert.match(md, /Máximo de instancias con estos pools: \*\*4\*\*/);
  assert.match(md, /Sin muestra/);
});

test('el resumen da el intervalo real de las muestras, no uno supuesto', () => {
  const muestra = (s) => ({
    instante: new Date(Date.UTC(2026, 11, 10, 3, 0, s)).toISOString(),
    filas: [{ rol: 'barberias_app', estado: 'idle', n: 5 }],
  });
  const md = generarResumenPool({
    pools: POOLS_POR_DEFECTO,
    origen: { app: 'a', publico: 'b', plataforma: 'c' },
    maxConexiones: 100,
    reservadasSu: 3,
    reservadas: 0,
    reserva: 3,
    calculos: [],
    maximo: 4,
    muestras: [muestra(0), muestra(3), muestra(6)],
    maximosPorRol: { barberias_app: { total: 5, activas: 0 } },
    maximoTotal: 5,
  });
  assert.match(md, /\(3 muestras, una cada 3 s en 6 s\)/);
  assert.doesNotMatch(md, /una por segundo/);
});

test('con el proyecto del responsable termina con el código 6 sin tocar nada', () => {
  const r = spawnSync(process.execPath, [CLI, '--segundos', '0'], {
    env: { ...process.env, COMPOSE_PROJECT_NAME: 'plataforma-barberias' },
    encoding: 'utf8',
  });
  assert.equal(r.status, 6, r.stderr);
});
