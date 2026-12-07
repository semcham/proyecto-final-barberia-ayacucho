// T060 de 009 (US2, FR-016, SC-004): resumen.md de calidad web a partir de los informes guardados de axe y de
// Lighthouse, TAL COMO SALIERON. Funciones puras (las prueba test/resumen-calidad.test.mjs) y una línea de comandos
// que lee las carpetas de evidencia.
//
// - axe: incumplimientos por gravedad, por pantalla y tamaño; cada `serious` o `critical` con su corrección o el
//   motivo para no corregirlo (de `decisiones.json`, junto a los informes). Si falta, se dice; nunca se omite.
// - Lighthouse: la puntuación de `performance` del JSON (0 a 1) y su valor por 100, sin redondear, y las métricas
//   con el texto que muestra el propio informe.
//
// Uso: node calidad-web/resumen.mjs <carpeta de accesibilidad> <carpeta de rendimiento-web> [<objetivo>]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const GRAVEDADES = ['critical', 'serious', 'moderate', 'minor'];
const METRICAS = [
  ['first-contentful-paint', 'FCP'],
  ['largest-contentful-paint', 'LCP'],
  ['total-blocking-time', 'TBT'],
  ['cumulative-layout-shift', 'CLS'],
  ['speed-index', 'Speed Index'],
];

/** @param {{ pantalla: string, tamano: string, informe: any }[]} informes */
export function resumirAxe(informes) {
  const filas = [];
  const graves = [];
  for (const { pantalla, tamano, informe } of informes) {
    const conteo = { critical: 0, serious: 0, moderate: 0, minor: 0 };
    for (const v of informe.violations ?? []) {
      if (v.impact in conteo) conteo[v.impact] += 1;
      if (v.impact === 'serious' || v.impact === 'critical') {
        graves.push({
          id: v.id,
          impact: v.impact,
          ayuda: v.help,
          pantalla,
          tamano,
          nodos: (v.nodes ?? []).length,
        });
      }
    }
    filas.push({ pantalla, tamano, conteo, aprobadas: (informe.passes ?? []).length });
  }
  return { filas, graves, version: informes[0]?.informe.testEngine?.version ?? null };
}

/** @param {{ pantalla: string, configuracion: string, informe: any }[]} informes */
export function resumirLighthouse(informes) {
  return informes.map(({ pantalla, configuracion, informe }) => ({
    pantalla,
    configuracion,
    version: informe.lighthouseVersion ?? null,
    puntuacion: informe.categories?.performance?.score ?? null,
    error: informe.runtimeError?.code ?? informe.categories?.performance?.error ?? null,
    metricas: Object.fromEntries(
      METRICAS.map(([id, nombre]) => [nombre, informe.audits?.[id]?.displayValue ?? 'sin dato']),
    ),
  }));
}

/** Valor por 100 sin redondear (lo que el informe HTML de Lighthouse redondea al mostrar). */
function porCien(score) {
  return Number((score * 100).toFixed(10)).toString();
}

/**
 * @param {{ axe: any[], lighthouse: any[], decisiones?: Record<string, string>, objetivo?: string, fecha?: string }} o
 */
export function generarResumen({ axe, lighthouse, decisiones = {}, objetivo = 'sin registrar', fecha }) {
  const a = resumirAxe(axe);
  const l = resumirLighthouse(lighthouse);
  const lineas = [
    `# Calidad web${fecha ? ` (${fecha})` : ''}`,
    '',
    `- **Objetivo medido:** ${objetivo}.`,
    `- **Herramientas:** axe-core ${a.version ?? 'sin informes'} y Lighthouse ${l[0]?.version ?? 'sin informes'}.`,
    '- Cifras y conteos **tal como salieron** de los JSON de esta carpeta; nada se redondea ni se retoca.',
    '',
    '## Accesibilidad (axe: wcag2a, wcag2aa, wcag21a y wcag21aa)',
    '',
  ];
  if (a.filas.length === 0) lineas.push('Sin informes de axe.', '');
  else {
    lineas.push(
      '| Pantalla | Tamaño | critical | serious | moderate | minor | Reglas aprobadas |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...a.filas.map(
        (f) =>
          `| ${f.pantalla} | ${f.tamano} | ${GRAVEDADES.map((g) => f.conteo[g]).join(' | ')} | ${f.aprobadas} |`,
      ),
      '',
    );
    lineas.push('### Incumplimientos serious y critical', '');
    if (a.graves.length === 0) lineas.push('Ninguno.', '');
    else {
      lineas.push(
        '| Regla | Gravedad | Pantalla | Tamaño | Elementos | Corrección o motivo |',
        '| --- | --- | --- | --- | --- | --- |',
        ...a.graves.map(
          (g) =>
            `| ${g.id} (${g.ayuda}) | ${g.impact} | ${g.pantalla} | ${g.tamano} | ${g.nodos} | ${
              decisiones[`${g.id}@${g.pantalla}`] ??
              decisiones[g.id] ??
              'sin corrección ni motivo registrados'
            } |`,
        ),
        '',
      );
    }
  }
  lineas.push('## Rendimiento (Lighthouse, categoría performance)', '');
  if (l.length === 0) lineas.push('Sin informes de Lighthouse.', '');
  else {
    lineas.push(
      `| Pantalla | Configuración | Puntuación (0–1, del JSON) | Por 100 | ${METRICAS.map(([, n]) => n).join(' | ')} |`,
      `| --- | --- | --- | --- | ${METRICAS.map(() => '---').join(' | ')} |`,
      ...l.map((f) => {
        const puntuacion =
          f.puntuacion === null
            ? `sin puntuación (${f.error ?? 'sin código de error'})`
            : String(f.puntuacion);
        const cien = f.puntuacion === null ? '—' : porCien(f.puntuacion);
        return `| ${f.pantalla} | ${f.configuracion} | ${puntuacion} | ${cien} | ${METRICAS.map(([, n]) => f.metricas[n]).join(' | ')} |`;
      }),
      '',
    );
  }
  return `${lineas.join('\n')}\n`;
}

function leerJson(ruta) {
  const datos = readFileSync(ruta);
  return JSON.parse(ruta.endsWith('.gz') ? gunzipSync(datos).toString('utf8') : datos.toString('utf8'));
}

/** Informes de axe: <carpeta>/<pantalla>-<tamaño>.json. */
export function leerAxe(carpeta) {
  return readdirSync(carpeta)
    .filter((n) => /^[a-z-]+-\d+x\d+\.json$/.test(n))
    .sort()
    .map((n) => {
      const [, pantalla, tamano] = /^([a-z-]+)-(\d+x\d+)\.json$/.exec(n);
      return { pantalla, tamano, informe: leerJson(join(carpeta, n)) };
    });
}

/** Informes de Lighthouse: <carpeta>/<pantalla>-<movil|escritorio>.json(.gz). */
export function leerLighthouse(carpeta) {
  return readdirSync(carpeta)
    .filter((n) => /^[a-z-]+-(movil|escritorio)\.json(\.gz)?$/.test(n))
    .sort()
    .map((n) => {
      const [, pantalla, configuracion] = /^([a-z-]+)-(movil|escritorio)\.json/.exec(n);
      return { pantalla, configuracion, informe: leerJson(join(carpeta, n)) };
    });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [carpetaAxe, carpetaLh, objetivo, fecha] = process.argv.slice(2);
  if (!carpetaAxe || !carpetaLh) {
    console.error(
      'Uso: node calidad-web/resumen.mjs <carpeta de accesibilidad> <carpeta de rendimiento-web> [<objetivo>] [<sello>]',
    );
    process.exit(1);
  }
  const rutaDecisiones = join(carpetaAxe, 'decisiones.json');
  const decisiones = existsSync(rutaDecisiones) ? leerJson(rutaDecisiones) : {};
  const md = generarResumen({
    axe: leerAxe(carpetaAxe),
    lighthouse: leerLighthouse(carpetaLh),
    decisiones,
    objetivo: objetivo ?? 'sin registrar',
    fecha,
  });
  for (const carpeta of [carpetaAxe, carpetaLh]) writeFileSync(join(carpeta, 'resumen.md'), md);
  console.log(`resumen.md escrito en ${carpetaAxe} y ${carpetaLh}`);
}
