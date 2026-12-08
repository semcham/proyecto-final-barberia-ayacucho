// T089 de 009 (US6; research R08; FR-029): `guardar-cobertura` copia el coverage-summary.json y escribe resumen.md
// con las líneas y las ramas, las exclusiones, la fecha y si la corrida fue con COBERTURA=1. Las cifras salen tal
// como están en el JSON: si falta un dato, dice "sin dato" y nunca inventa un total.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  EXCLUSIONES,
  generarResumenCobertura,
  guardarCobertura,
  selloDeFecha,
  totalesDe,
} from '../guardar-cobertura.mjs';

const CLI = fileURLToPath(new URL('../guardar-cobertura.mjs', import.meta.url));

/** Un coverage-summary.json como el que escriben Jest (istanbul) y Vitest (v8): total y un archivo. */
const EJEMPLO = {
  total: {
    lines: { total: 1200, covered: 1003, skipped: 0, pct: 83.58 },
    statements: { total: 1300, covered: 1080, skipped: 0, pct: 83.07 },
    functions: { total: 300, covered: 240, skipped: 0, pct: 80 },
    branches: { total: 500, covered: 351, skipped: 0, pct: 70.2 },
  },
  'src/a.ts': {
    lines: { total: 10, covered: 10, skipped: 0, pct: 100 },
    statements: { total: 10, covered: 10, skipped: 0, pct: 100 },
    functions: { total: 1, covered: 1, skipped: 0, pct: 100 },
    branches: { total: 2, covered: 2, skipped: 0, pct: 100 },
  },
};

const AHORA = new Date(2026, 11, 8, 9, 5);

test('el resumen tiene las líneas y las ramas tal como están en el JSON, con sus conteos', () => {
  const texto = generarResumenCobertura({
    lado: 'backend',
    resumen: EJEMPLO,
    ahora: AHORA,
    cobertura1: true,
    comando: 'npm run test:cobertura',
  });
  assert.match(texto, /\| Líneas \| 83\.58 % \| 1003 de 1200 \|/);
  assert.match(texto, /\| Ramas \| 70\.2 % \| 351 de 500 \|/);
  assert.match(texto, /\| Funciones \| 80 % \| 240 de 300 \|/);
  assert.match(texto, /\| Sentencias \| 83\.07 % \| 1080 de 1300 \|/);
  assert.match(texto, /npm run test:cobertura/);
});

test('el resumen dice la fecha, las exclusiones del lado y que no hay umbral', () => {
  const texto = generarResumenCobertura({
    lado: 'frontend',
    resumen: EJEMPLO,
    ahora: AHORA,
    cobertura1: false,
  });
  assert.match(texto, /2026-12-08 09:05/);
  for (const exclusion of EXCLUSIONES.frontend) assert.ok(texto.includes(exclusion), exclusion);
  assert.match(texto, /[Ss]in umbral/);
});

test('dice si la corrida fue con COBERTURA=1 (no cuenta para SC-009) o no', () => {
  const con = generarResumenCobertura({ lado: 'backend', resumen: EJEMPLO, ahora: AHORA, cobertura1: true });
  assert.match(con, /COBERTURA=1/);
  assert.match(con, /no cuenta para SC-009/);
  const sin = generarResumenCobertura({
    lado: 'frontend',
    resumen: EJEMPLO,
    ahora: AHORA,
    cobertura1: false,
  });
  assert.match(sin, /sin `COBERTURA=1`/);
});

test('si falta un dato no inventa un total: "sin dato", y nunca suma los archivos', () => {
  const sinRamas = { total: { lines: EJEMPLO.total.lines }, 'src/a.ts': EJEMPLO['src/a.ts'] };
  const t = totalesDe(sinRamas);
  assert.equal(t.lineas.pct, 83.58);
  assert.equal(t.ramas, null);
  const texto = generarResumenCobertura({
    lado: 'backend',
    resumen: sinRamas,
    ahora: AHORA,
    cobertura1: false,
  });
  assert.match(texto, /\| Ramas \| sin dato \| sin dato \|/);

  const sinTotal = { 'src/a.ts': EJEMPLO['src/a.ts'] };
  assert.deepEqual(totalesDe(sinTotal), { lineas: null, ramas: null, funciones: null, sentencias: null });
  const vacio = generarResumenCobertura({
    lado: 'backend',
    resumen: sinTotal,
    ahora: AHORA,
    cobertura1: false,
  });
  assert.doesNotMatch(vacio, /100 %/, 'no toma las cifras de un archivo como si fueran el total');
});

test('guarda el JSON tal cual y el resumen en evidencia/cobertura/<fecha>-<lado>/', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'cobertura-'));
  try {
    const origen = join(raiz, 'coverage-summary.json');
    writeFileSync(origen, JSON.stringify(EJEMPLO));
    const carpeta = guardarCobertura({
      lado: 'backend',
      origen,
      destinoBase: join(raiz, 'evidencia', 'cobertura'),
      ahora: AHORA,
      cobertura1: true,
    });
    assert.equal(carpeta, join(raiz, 'evidencia', 'cobertura', `${selloDeFecha(AHORA)}-backend`));
    assert.deepEqual(JSON.parse(readFileSync(join(carpeta, 'coverage-summary.json'), 'utf8')), EJEMPLO);
    assert.match(readFileSync(join(carpeta, 'resumen.md'), 'utf8'), /83\.58 %/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('la línea de comandos rechaza un lado desconocido o un archivo que no existe, sin escribir nada', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'cobertura-'));
  try {
    const destino = join(raiz, 'evidencia');
    mkdirSync(destino);
    const malLado = spawnSync(
      process.execPath,
      [CLI, '--lado', 'otro', '--origen', join(raiz, 'x.json'), '--destino', destino],
      { encoding: 'utf8' },
    );
    assert.equal(malLado.status, 1, malLado.stderr);
    const sinArchivo = spawnSync(
      process.execPath,
      [CLI, '--lado', 'backend', '--origen', join(raiz, 'no-existe.json'), '--destino', destino],
      { encoding: 'utf8' },
    );
    assert.equal(sinArchivo.status, 1, sinArchivo.stderr);
    assert.deepEqual(readdirSync(destino), []);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});
