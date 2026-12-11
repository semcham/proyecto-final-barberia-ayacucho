#!/usr/bin/env node
// T121 de 009 (US5; research R07, análisis C2): comprueba que el superusuario de PostgreSQL solo se usa como usuario
// de conexión donde se permite: el simulacro de respaldo (excepción acotada), la configuración de db en
// docker-compose.yml y db/init/. Busca las formas de conectarse con ese usuario: la opción -U o --username, una URL
// cuyo usuario es el superusuario y la variable PGUSER.
//
//   node evidencia/scripts/revisar-superusuario.mjs [--raiz <carpeta de la plataforma>]
//
// Revisa los archivos versionados (git ls-files) o, sin git, todos los archivos de texto de la carpeta, salvo
// node_modules, dist, coverage y las carpetas no-versionado. Códigos: 0 sin usos fuera de lo permitido; 1 con usos
// (archivo:línea, sin mostrar contraseñas).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SU = 'postgres';

/** Formas de conectarse como el superusuario (la imagen `postgres:16` o el nombre de la base no cuentan). */
const PATRONES = [
  new RegExp(String.raw`(?:^|[\s"'\x60(=])-U\s*["']?${SU}(?![\w.-])`),
  new RegExp(String.raw`--username[=\s]+["']?${SU}(?![\w.-])`),
  new RegExp(String.raw`${SU}(?:ql)?://${SU}(?=[:@])`),
  new RegExp(String.raw`\bPGUSER\s*=\s*["']?${SU}(?![\w.-])`),
];

/** Donde se permite (research R07): el simulacro, la configuración de db y db/init. */
const PERMITIDOS = [
  'evidencia/scripts/simulacro-respaldo.sh',
  'evidencia/scripts/simulacro-respaldo.ps1',
  'docker-compose.yml',
];
const CARPETAS_PERMITIDAS = ['db/init/'];

/** Este detector y su prueba nombran los patrones a propósito. */
const PROPIOS = [
  'evidencia/scripts/revisar-superusuario.mjs',
  'evidencia/scripts/test/superusuario.test.mjs',
];

/**
 * Usos anteriores a 009, archivo por archivo y con su motivo. La lista es cerrada: un archivo nuevo que se conecte como
 * superusuario hace fallar la revisión. No incluye carpetas ni comodines.
 */
export const EXCEPCIONES_PREVIAS = Object.freeze([
  {
    archivo: 'README.md',
    motivo:
      'Instrucciones manuales para el responsable (crear roles de 001, 003 y 007 en un volumen existente con psql ' +
      'dentro del contenedor db); son administración de roles, no lectura ni escritura de datos de negocio.',
  },
  {
    archivo: 'backend/scripts/demo-avisos.ts',
    motivo:
      'Demostración de 004 contra la base de desarrollo (MEDIR_DB_SUPERUSUARIO), anterior a 009; no es de la aplicación.',
  },
  {
    archivo: 'backend/scripts/demo-caida.ts',
    motivo:
      'Demostración de caídas de 006 (PR04 y PR05) contra la base de desarrollo, anterior a 009; no es de la aplicación.',
  },
  {
    archivo: 'backend/scripts/demo-vencimiento.ts',
    motivo:
      'Demostración del vencimiento de 003 contra la base de desarrollo, anterior a 009; no es de la aplicación.',
  },
  {
    archivo: 'backend/scripts/medir-horarios.ts',
    motivo:
      'Medición de horarios de 006 (PR01) que prepara datos de prueba en la base de desarrollo, anterior a 009.',
  },
]);

const IGNORADAS = ['node_modules', 'dist', 'coverage', '.git', 'no-versionado'];
const BINARIOS = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|dump|woff2?|ttf|eot|mp4|webm|zst)$/i;

/** Líneas que usan el superusuario como usuario de conexión. */
export function buscarUsos(texto) {
  const usos = [];
  String(texto)
    .split(/\r?\n/)
    .forEach((linea, i) => {
      if (PATRONES.some((p) => p.test(linea))) usos.push({ linea: i + 1 });
    });
  return usos;
}

/** ¿Se permite el superusuario en este archivo (ruta relativa a la plataforma, con /)? */
export function permitido(ruta) {
  return (
    PERMITIDOS.includes(ruta) ||
    CARPETAS_PERMITIDAS.some((c) => ruta.startsWith(c)) ||
    PROPIOS.includes(ruta) ||
    EXCEPCIONES_PREVIAS.some((e) => e.archivo === ruta)
  );
}

function archivosDeGit(raiz) {
  const r = spawnSync(
    'git',
    ['-C', raiz, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '.'],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (r.status !== 0) return null;
  return r.stdout.split('\0').filter(Boolean);
}

function archivosDeCarpeta(raiz, carpeta = raiz, salida = []) {
  for (const nombre of readdirSync(carpeta)) {
    if (IGNORADAS.includes(nombre)) continue;
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) archivosDeCarpeta(raiz, ruta, salida);
    else salida.push(relative(raiz, ruta).split(sep).join('/'));
  }
  return salida;
}

/** Usos fuera de lo permitido en la carpeta `raiz`. */
export function revisar(raiz) {
  const esRepositorio = spawnSync('git', ['-C', raiz, 'rev-parse', '--show-prefix'], { encoding: 'utf8' });
  const archivos = (esRepositorio.status === 0 ? archivosDeGit(raiz) : null) ?? archivosDeCarpeta(raiz);
  const hallazgos = [];
  for (const ruta of archivos) {
    if (BINARIOS.test(ruta) || ruta.split('/').some((p) => IGNORADAS.includes(p)) || permitido(ruta))
      continue;
    let texto;
    try {
      texto = readFileSync(join(raiz, ruta), 'utf8');
    } catch {
      continue;
    }
    for (const u of buscarUsos(texto)) hallazgos.push(`${ruta}:${u.linea}`);
  }
  return hallazgos;
}

function principal() {
  const i = process.argv.indexOf('--raiz');
  const raiz = resolve(i >= 0 ? process.argv[i + 1] : fileURLToPath(new URL('../..', import.meta.url)));
  const hallazgos = revisar(raiz);
  if (hallazgos.length > 0) {
    console.error(
      `El superusuario "${SU}" se usa como usuario de conexión fuera del simulacro de respaldo (excepción acotada de ` +
        `009, research R07):\n${hallazgos.map((h) => `  ${h}`).join('\n')}`,
    );
    return 1;
  }
  console.log('revisar-superusuario: sin usos del superusuario fuera de lo permitido.');
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal();
}
