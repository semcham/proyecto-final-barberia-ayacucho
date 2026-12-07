// T052 de 009 (US2; research R01 y R05, análisis A6): del informe JSON crudo de Playwright (en no-versionado/, junto a
// las trazas, las capturas, los videos y el HTML) se genera el único informe de Playwright que se versiona:
// título, archivo, estado, duración y mensaje de error de cada prueba, con tokens y correos enmascarados. Sin
// adjuntos, cabeceras, cuerpos, pila, salida estándar ni salida de error.
//
// Uso: node informe-filtrado.mjs [<crudo.json>] [<carpeta de evidencia/e2e>] [<sello>]
//   por defecto: /evidencia/e2e/no-versionado/$E2E_SELLO/crudo.json → /evidencia/e2e/$E2E_SELLO-corrida/informe.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PATRONES = [
  // Códigos de color de la terminal.
  [/\u001b\[[0-9;]*m/g, ''],
  [/otpauth:\/\/\S+/gi, '[otpauth oculto]'],
  [/\bBearer\s+\S+/gi, 'Bearer [oculto]'],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[JWT]'],
  // Tokens en enlaces: ?token=… y los fragmentos de /verificar#…, /restablecer#… y /e#….
  [/([?&]?token=)[^\s&"']+/gi, '$1[oculto]'],
  [/(\/(?:verificar|restablecer|e)#)[A-Za-z0-9_-]+/g, '$1[oculto]'],
  [/secret=[A-Za-z0-9]+/gi, 'secret=[oculto]'],
  [/\bset-cookie:[^\n]*/gi, 'set-cookie: [oculto]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[correo]'],
];

/** Enmascara tokens, URI otpauth, JWT y correos de un texto. */
export function enmascarar(texto) {
  return PATRONES.reduce((t, [patron, reemplazo]) => t.replace(patron, reemplazo), String(texto ?? ''));
}

/** Recorre las suites (anidadas) y devuelve una fila por prueba y proyecto. */
function recorrer(suite, prefijo, filas) {
  for (const spec of suite.specs ?? []) {
    for (const prueba of spec.tests ?? []) {
      const resultados = prueba.results ?? [];
      const ultimo = resultados[resultados.length - 1] ?? {};
      const fila = {
        titulo: [...prefijo, spec.title].join(' › '),
        archivo: spec.file ?? suite.file,
        estado: ultimo.status ?? 'skipped',
        duracionMs: resultados.reduce((suma, r) => suma + (r.duration ?? 0), 0),
      };
      const mensaje = ultimo.error?.message ?? ultimo.errors?.[0]?.message;
      if (mensaje && fila.estado !== 'passed') fila.error = enmascarar(mensaje).slice(0, 2000);
      filas.push(fila);
    }
  }
  for (const hija of suite.suites ?? []) recorrer(hija, [...prefijo, hija.title], filas);
}

/** Informe filtrado a partir del JSON crudo del reporter `json` de Playwright. */
export function filtrarInforme(crudo) {
  const pruebas = [];
  // La suite de primer nivel es el archivo: su título no se repite en cada prueba.
  for (const suite of crudo.suites ?? []) recorrer(suite, [], pruebas);
  const contar = (estado) => pruebas.filter((p) => p.estado === estado).length;
  return {
    herramienta: { nombre: 'playwright', version: crudo.config?.version ?? 'desconocida' },
    inicio: crudo.stats?.startTime ?? null,
    resumen: {
      total: pruebas.length,
      pasaron: contar('passed'),
      fallaron: pruebas.filter((p) => ['failed', 'timedOut', 'interrupted'].includes(p.estado)).length,
      omitidas: contar('skipped'),
      duracionMs: crudo.stats?.duration ?? pruebas.reduce((s, p) => s + p.duracionMs, 0),
    },
    erroresGlobales: (crudo.errors ?? []).map((e) => enmascarar(e.message ?? '').slice(0, 2000)),
    pruebas,
  };
}

/** Lee el crudo, filtra y escribe <destino>/<sello>-corrida/informe.json. Devuelve la ruta escrita. */
export function escribirInformeFiltrado({ crudo, destino, sello }) {
  const filtrado = { sello, ...filtrarInforme(JSON.parse(readFileSync(crudo, 'utf8'))) };
  const carpeta = join(destino, `${sello}-corrida`);
  mkdirSync(carpeta, { recursive: true });
  const ruta = join(carpeta, 'informe.json');
  writeFileSync(ruta, `${JSON.stringify(filtrado, null, 2)}\n`);
  return ruta;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sello = process.argv[4] ?? process.env.E2E_SELLO;
  if (!sello) {
    console.error('Falta el sello de la corrida (argumento o E2E_SELLO).');
    process.exit(1);
  }
  const raiz = process.env.E2E_EVIDENCIA ?? '/evidencia/e2e';
  const ruta = escribirInformeFiltrado({
    crudo: process.argv[2] ?? join(raiz, 'no-versionado', sello, 'crudo.json'),
    destino: process.argv[3] ?? raiz,
    sello,
  });
  console.log(`Informe filtrado: ${ruta}`);
}
