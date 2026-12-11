#!/usr/bin/env node
// T123 de 009 (US5, FR-026; research R07): junta los tres puntos de volumen (52 000, 130 000 y 260 000 citas) y
// extrapola a 1 000 000 con una recta por mínimos cuadrados del p95 (k6) y del costo estimado del plan (auto_explain).
// Es una ESTIMACIÓN, no una medición: un cambio de plan del optimizador invalidaría la recta.
//
//   node evidencia/scripts/extrapolar-volumen.mjs --punto 52000:<carpeta de carga>:<carpeta de planes> \
//        --punto 130000:… --punto 260000:… [--otra <citas>:<carpeta de carga>:<motivo>]…
//
// --otra lista una corrida del mismo volumen que no entra en la recta, con su cifra y su motivo (nada se omite).
//
// Las carpetas son nombres dentro de evidencia/carga/ y evidencia/base-de-datos/. Guarda
// evidencia/base-de-datos/<AAAA-MM-DD-HHMM>-volumen/ (resumen.md y crudo.json). No se conecta a nada.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OBJETIVO = 1_000_000;
export const ADVERTENCIA =
  'Estimación, no medición: recta por mínimos cuadrados con tres puntos; un cambio de plan del optimizador (por ejemplo, ' +
  'de un índice a un recorrido completo) invalidaría la recta.';

/** Recta por mínimos cuadrados de [{x, y}] (sin puntos nulos); null si no hay al menos dos. */
export function ajustarRecta(puntos) {
  const p = puntos.filter((q) => typeof q.y === 'number' && Number.isFinite(q.y));
  if (p.length < 2) return null;
  const n = p.length;
  const mx = p.reduce((s, q) => s + q.x, 0) / n;
  const my = p.reduce((s, q) => s + q.y, 0) / n;
  const sxx = p.reduce((s, q) => s + (q.x - mx) ** 2, 0);
  const sxy = p.reduce((s, q) => s + (q.x - mx) * (q.y - my), 0);
  const pendiente = sxy / sxx;
  const intercepto = my - pendiente * mx;
  const sst = p.reduce((s, q) => s + (q.y - my) ** 2, 0);
  const sse = p.reduce((s, q) => s + (q.y - (intercepto + pendiente * q.x)) ** 2, 0);
  return { pendiente, intercepto, r2: sst === 0 ? 1 : 1 - sse / sst, puntos: n };
}

export function predecir(recta, x) {
  return recta ? recta.intercepto + recta.pendiente * x : null;
}

const SERIES = [
  {
    clave: 'horarios',
    titulo: 'Horarios libres: p95 (ms)',
    metrica: 'http_req_duration{consulta:horarios}',
    tipo: 'p95',
  },
  { clave: 'agenda', titulo: 'Agenda: p95 (ms)', metrica: 'http_req_duration{consulta:agenda}', tipo: 'p95' },
  {
    clave: 'reportes',
    titulo: 'Reportes de 30 días: p95 (ms)',
    metrica: 'http_req_duration{consulta:reportes}',
    tipo: 'p95',
  },
  { clave: 'horarios', titulo: 'Horarios libres: costo del plan', tipo: 'costo' },
  { clave: 'agenda', titulo: 'Agenda: costo del plan', tipo: 'costo' },
  { clave: 'reportes', titulo: 'Reportes: costo del plan (consulta más cara)', tipo: 'costo' },
  { clave: 'indicadores', titulo: 'Indicadores de la plataforma: costo del plan', tipo: 'costo' },
];

/** p95 de horarios y de reportes de un crudo.json de k6 (null si falta). */
export function p95DeK6(k6) {
  const p95 = {};
  for (const s of SERIES.filter((x) => x.tipo === 'p95'))
    p95[s.clave] = k6?.metrics?.[s.metrica]?.values?.['p(95)'] ?? null;
  return p95;
}

const redondo = (x) => (x === null || x === undefined ? 'sin dato' : String(Math.round(x * 10) / 10));

/**
 * Tabla de puntos y extrapolación en Markdown. `otras`: corridas del mismo volumen que no entran en la recta (con su
 * motivo); se muestran igual, con su cifra, para que ninguna medición quede fuera del registro.
 */
export function generarResumenVolumen(puntos, otras = []) {
  const l = [`# Volumen: ${puntos.length} puntos medidos y extrapolación a 1 000 000 de citas (FR-026)`, ''];
  l.push(`> **${ADVERTENCIA}**`, '');
  l.push(
    '- p95: escenario `volumen` de k6 (4 llegadas por segundo durante 2 min, contra una barbería `volumen-*`, sin',
    '  auto_explain). Costo: `Total Cost` estimado por el optimizador en el plan capturado con auto_explain (el mayor',
    '  si hubo varias consultas del mismo tipo).',
    '- Las citas se reparten entre 50 barberías: cada consulta lee solo la barbería medida (RLS y el índice por',
    '  tenant), por eso el volumen total pesa poco mientras el plan use el índice. Los indicadores de la plataforma',
    '  son la excepción: cuentan todas las barberías, y su costo crece con el volumen total.',
    '',
  );
  const encabezado = [
    'Serie',
    ...puntos.map((p) => `${p.citas} citas`),
    'Pendiente por cada 100 000',
    'R²',
    `Estimación a ${OBJETIVO}`,
  ];
  l.push(`| ${encabezado.join(' | ')} |`, `| ${encabezado.map(() => '---').join(' | ')} |`);
  const filas = [];
  for (const s of SERIES) {
    const valores = puntos.map((p) => (s.tipo === 'p95' ? p.p95[s.clave] : p.costo[s.clave]) ?? null);
    const recta = ajustarRecta(puntos.map((p, i) => ({ x: p.citas, y: valores[i] })));
    const estimacion = predecir(recta, OBJETIVO);
    filas.push({ serie: s.titulo, valores, recta, estimacion });
    l.push(
      `| ${s.titulo} | ${valores.map(redondo).join(' | ')} | ${recta ? redondo(recta.pendiente * 100_000) : 'sin dato'} | ` +
        `${recta ? Math.round(recta.r2 * 1000) / 1000 : 'sin dato'} | ${redondo(estimacion)} (estimación) |`,
    );
  }
  l.push('');
  l.push('Carpetas de origen:', '');
  for (const p of puntos)
    l.push(`- ${p.citas}: \`evidencia/carga/${p.carga}/\` y \`evidencia/base-de-datos/${p.planes}/\``);
  l.push('');
  if (otras.length > 0) {
    l.push(
      '## Otras corridas del mismo volumen (registradas, fuera de la recta)',
      '',
      '| Citas | Carpeta | p95 de horarios (ms) | p95 de reportes (ms) | Motivo |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const o of otras)
      l.push(
        `| ${o.citas} | \`evidencia/carga/${o.carga}/\` | ${redondo(o.p95.horarios)} | ${redondo(o.p95.reportes)} | ${o.motivo} |`,
      );
    l.push('');
  }
  return { markdown: l.join('\n'), filas };
}

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const leerK6 = (carga) =>
  JSON.parse(readFileSync(join(RAIZ, 'evidencia/carga', carga, 'crudo.json'), 'utf8'));

/** --otra <citas>:<carpeta de carga>:<motivo> */
function leerOtra(texto) {
  const [citas, carga, ...motivo] = texto.split(':');
  return { citas: Number(citas), carga, motivo: motivo.join(':'), p95: p95DeK6(leerK6(carga)) };
}

function leerPunto(texto) {
  const [citas, carga, planes] = texto.split(':');
  const p95 = p95DeK6(leerK6(carga));
  const filas = JSON.parse(readFileSync(join(RAIZ, 'evidencia/base-de-datos', planes, 'crudo.json'), 'utf8'));
  const costo = {};
  for (const f of filas) {
    if (typeof f.costoTotal === 'number') costo[f.tipo] = Math.max(costo[f.tipo] ?? 0, f.costoTotal);
  }
  return { citas: Number(citas), carga, planes, p95, costo };
}

function selloLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function principal() {
  const puntos = [];
  const otras = [];
  for (let i = 2; i < process.argv.length; i += 2) {
    if (process.argv[i] === '--punto') puntos.push(leerPunto(process.argv[i + 1]));
    else if (process.argv[i] === '--otra') otras.push(leerOtra(process.argv[i + 1]));
    else {
      console.error(`Argumento desconocido: ${process.argv[i]}`);
      return 1;
    }
  }
  if (puntos.length < 2) {
    console.error('Hacen falta al menos dos --punto <citas>:<carpeta de carga>:<carpeta de planes>.');
    return 1;
  }
  puntos.sort((a, b) => a.citas - b.citas);
  otras.sort((a, b) => a.citas - b.citas);
  const { markdown, filas } = generarResumenVolumen(puntos, otras);
  const nombre = `${selloLocal()}-volumen-extrapolacion`;
  const carpeta = join(RAIZ, 'evidencia/base-de-datos', nombre);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, 'resumen.md'), markdown);
  writeFileSync(
    join(carpeta, 'crudo.json'),
    `${JSON.stringify({ advertencia: ADVERTENCIA, puntos, otras, filas }, null, 2)}\n`,
  );
  console.log(`Extrapolación en evidencia/base-de-datos/${nombre}/resumen.md`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal();
}
