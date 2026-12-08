#!/usr/bin/env node
// T090 de 009 (US6; research R08; FR-029 y SC-008): guarda un informe de cobertura en
// `evidencia/cobertura/<fecha>-<lado>/`: copia el coverage-summary.json tal cual y escribe resumen.md con las líneas,
// las ramas, las funciones y las sentencias, las exclusiones del lado, la fecha y si la corrida fue con COBERTURA=1.
// Las cifras salen del JSON sin redondear ni retocar; si falta un dato dice "sin dato" y nunca suma los archivos para
// inventar un total. Sin umbral (FR-030).
//
//   node evidencia/scripts/guardar-cobertura.mjs --lado backend --origen backend/coverage/coverage-summary.json \
//        --cobertura-1 --comando "npm run test:cobertura"
//   node evidencia/scripts/guardar-cobertura.mjs --lado frontend --origen frontend/coverage/coverage-summary.json \
//        --comando "npm run test:cobertura"
//
// Códigos: 0 guardado; 1 error de argumentos o archivo inexistente (no escribe nada).
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Lo que cada lado deja fuera de la cobertura (backend/jest.cobertura-opciones.ts y frontend/vite.config.ts). */
export const EXCLUSIONES = Object.freeze({
  backend: Object.freeze([
    'solo se instrumenta `src/`',
    '`test/` (pruebas)',
    '`simulador-pagos/` y `simulador-whatsapp/` (simuladores de desarrollo)',
    '`scripts/` (scripts de demostración y de operación)',
    '`migrations/` (se prueban por integración, pero no son lógica que se cubra)',
    '`*.d.ts` (declaraciones de tipos, sin código ejecutable)',
  ]),
  frontend: Object.freeze([
    'solo se instrumenta `src/`',
    '`test/**` (pruebas)',
    '`src/api/schema*.d.ts` (tipos generados de la API, sin código ejecutable)',
  ]),
});

const METRICAS = [
  ['lineas', 'lines', 'Líneas'],
  ['ramas', 'branches', 'Ramas'],
  ['funciones', 'functions', 'Funciones'],
  ['sentencias', 'statements', 'Sentencias'],
];

/** `AAAA-MM-DD-HHMM` en la hora del equipo, como las demás carpetas de evidencia/. */
export function selloDeFecha(ahora = new Date()) {
  const d = (n) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${d(ahora.getMonth() + 1)}-${d(ahora.getDate())}-${d(ahora.getHours())}${d(ahora.getMinutes())}`;
}

function fechaLegible(ahora) {
  const s = selloDeFecha(ahora);
  return `${s.slice(0, 10)} ${s.slice(11, 13)}:${s.slice(13, 15)}`;
}

function metricaValida(m) {
  return (
    m !== null &&
    typeof m === 'object' &&
    typeof m.pct === 'number' &&
    typeof m.covered === 'number' &&
    typeof m.total === 'number'
  );
}

/** Los totales del resumen: solo los de la clave `total`; lo que falte queda en null. */
export function totalesDe(resumen) {
  const total = resumen && typeof resumen === 'object' ? resumen.total : undefined;
  const salida = {};
  for (const [clave, original] of METRICAS) {
    const m = total?.[original];
    salida[clave] = metricaValida(m) ? { pct: m.pct, cubiertas: m.covered, total: m.total } : null;
  }
  return salida;
}

/** El texto de resumen.md (función sin efectos). */
export function generarResumenCobertura({ lado, resumen, ahora = new Date(), cobertura1 = false, comando }) {
  if (!EXCLUSIONES[lado]) throw new Error(`Lado desconocido: ${lado}`);
  const t = totalesDe(resumen);
  const filas = METRICAS.map(([clave, , nombre]) => {
    const m = t[clave];
    return m
      ? `| ${nombre} | ${m.pct} % | ${m.cubiertas} de ${m.total} |`
      : `| ${nombre} | sin dato | sin dato |`;
  });
  const corrida = cobertura1
    ? 'con `COBERTURA=1`: corrida aparte, con la instrumentación; las metas de tiempo se registran pero no se exigen, y las aserciones de comportamiento siguen activas. **Esta corrida no cuenta para SC-009** (las 3 corridas completas sin cobertura).'
    : 'sin `COBERTURA=1`.';
  return [
    `# Cobertura del ${lado} (${fechaLegible(ahora)})`,
    '',
    `- **Fecha:** ${fechaLegible(ahora)} (hora del equipo).`,
    ...(comando ? [`- **Comando:** \`${comando}\`.`] : []),
    `- **Corrida:** ${corrida}`,
    '- **Sin umbral** (FR-030): la cobertura se mide y se publica tal como sale; nunca hace fallar una corrida.',
    '- Cifras **tal como salieron** de `coverage-summary.json` (clave `total`), sin redondear ni retocar. Si falta un dato dice "sin dato": no se suman los archivos para inventar un total.',
    '',
    '| Métrica | Porcentaje | Cubiertas |',
    '| --- | --- | --- |',
    ...filas,
    '',
    '## Exclusiones',
    '',
    ...EXCLUSIONES[lado].map((e) => `- ${e}`),
    '',
  ].join('\n');
}

/** Copia el JSON y escribe resumen.md; devuelve la carpeta. */
export function guardarCobertura({
  lado,
  origen,
  destinoBase = join(RAIZ, 'evidencia', 'cobertura'),
  ahora = new Date(),
  cobertura1 = false,
  comando,
}) {
  if (!EXCLUSIONES[lado]) throw new Error(`Lado desconocido: ${lado} (backend o frontend).`);
  if (!origen || !existsSync(origen)) throw new Error(`No existe el archivo de cobertura: ${origen}`);
  const resumen = JSON.parse(readFileSync(origen, 'utf8'));
  const texto = generarResumenCobertura({ lado, resumen, ahora, cobertura1, comando });
  const carpeta = join(destinoBase, `${selloDeFecha(ahora)}-${lado}`);
  mkdirSync(carpeta, { recursive: true });
  copyFileSync(origen, join(carpeta, 'coverage-summary.json'));
  writeFileSync(join(carpeta, 'resumen.md'), texto);
  return carpeta;
}

function argumentos(argv) {
  const o = { cobertura1: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--cobertura-1') {
      o.cobertura1 = true;
      continue;
    }
    const v = argv[i + 1];
    if (a === '--lado') o.lado = v;
    else if (a === '--origen') o.origen = v;
    else if (a === '--destino') o.destinoBase = v;
    else if (a === '--comando') o.comando = v;
    else throw new Error(`Argumento desconocido: ${a}`);
    i++;
  }
  if (!o.lado || !o.origen) throw new Error('Faltan --lado o --origen.');
  return o;
}

function principal() {
  try {
    const o = argumentos(process.argv.slice(2));
    const carpeta = guardarCobertura({
      lado: o.lado,
      origen: resolve(o.origen),
      ...(o.destinoBase ? { destinoBase: resolve(o.destinoBase) } : {}),
      cobertura1: o.cobertura1,
      comando: o.comando,
    });
    console.log(`cobertura guardada en ${carpeta}`);
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal();
}
