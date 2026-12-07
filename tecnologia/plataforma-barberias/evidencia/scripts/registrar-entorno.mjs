#!/usr/bin/env node
// T031 de 009 (research R01, análisis M2): escribe `entorno.json` en la carpeta de una medición: fecha, comando, SHA de
// git, proyecto de Compose, equipo, herramienta y **solo** las variables de una lista blanca, leídas una por una del
// contenedor con `docker compose exec -T <servicio> printenv <VAR>`. Nunca lee el .env ni vuelca `docker compose
// config`, que imprimiría sus secretos.
//
//   node evidencia/scripts/registrar-entorno.mjs --carpeta evidencia/carga/<fecha>-<escenario> \
//        --herramienta k6 --version 2.4.0 --imagen grafana/k6:2.4.0 --objetivo nginx:80 --comando "<línea>"
//
// Códigos: 0 escrito; 1 error de argumentos; 6 si COMPOSE_PROJECT_NAME falta o es el del responsable (no hace nada).
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, platform, release } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CODIGO_PROYECTO, exigirProyectoAparte } from '../../scripts/lib/proyecto.mjs';

/** Variables que se pueden registrar: ninguna es secreta (research R01). */
export const LISTA_BLANCA = Object.freeze([
  'PUBLICO_LIMITE_POR_MINUTO',
  'CACHE_CATALOGO_ACTIVA',
  'CACHE_HORARIOS_ACTIVA',
  'DB_POOL_APP_MAX',
  'DB_POOL_PUBLICO_MAX',
  'IA_PROVEEDOR',
  'IA_FALSO_MODO',
  'INSTANCIA_ID',
]);

/**
 * SHA de git del árbol de trabajo; sin `.git` (la copia de verificación), el de EVIDENCIA_GIT_SHA; si tampoco hay,
 * "desconocido". Nunca inventa uno.
 */
export function leerGit({ cwd = process.cwd(), entorno = process.env } = {}) {
  const r = spawnSync('git', ['-C', cwd, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  if (r.status === 0 && /^[0-9a-f]{7,40}$/.test(r.stdout.trim())) {
    const estado = spawnSync('git', ['-C', cwd, 'status', '--porcelain'], { encoding: 'utf8' });
    return { sha: r.stdout.trim(), sucio: estado.status === 0 ? estado.stdout.trim() !== '' : null };
  }
  const sha = (entorno.EVIDENCIA_GIT_SHA ?? '').trim();
  if (/^[0-9a-f]{7,40}$/i.test(sha)) return { sha, sucio: null };
  return { sha: 'desconocido', sucio: null };
}

/** Datos del equipo que ve Docker (CPU, núcleos y memoria de la máquina virtual de Docker Desktop, si la hay). */
export function leerEquipo() {
  const info = spawnSync('docker', ['info', '--format', '{{json .}}'], { encoding: 'utf8' });
  let docker = {};
  try {
    docker = info.status === 0 ? JSON.parse(info.stdout) : {};
  } catch {
    docker = {};
  }
  return {
    cpu: cpus()[0]?.model?.trim() ?? 'desconocida',
    nucleos: Number(docker.NCPU) || cpus().length,
    memoriaGB: docker.MemTotal ? Math.round((Number(docker.MemTotal) / 1024 ** 3) * 100) / 100 : null,
    // En Windows `os.loadavg()` siempre devuelve ceros: se registra tal cual, con la nota del sistema.
    cargaPromedio: loadavg().map((x) => Math.round(x * 100) / 100),
    so: `${platform()} ${release()}; Docker ${docker.ServerVersion ?? 'desconocido'} (${docker.OperatingSystem ?? 'desconocido'})`,
  };
}

/** Lee una variable del contenedor del servicio, sin pasar por el .env; null si no está definida. */
export function leerVariableDeContenedor(servicio) {
  return (nombre) => {
    const r = spawnSync('docker', ['compose', 'exec', '-T', servicio, 'printenv', nombre], {
      encoding: 'utf8',
    });
    return r.status === 0 ? r.stdout.trim() : undefined;
  };
}

/** Arma el contenido de entorno.json (función sin efectos: la prueba la usa con un contenedor falso). */
export function construirEntorno({
  comando,
  proyecto,
  equipo,
  herramienta,
  objetivo,
  git,
  leerVariable,
  ahora,
}) {
  const configuracion = {};
  for (const nombre of LISTA_BLANCA) {
    const valor = leerVariable(nombre);
    configuracion[nombre] = valor === undefined || valor === '' ? null : String(valor);
  }
  return {
    fecha: (ahora ?? new Date()).toISOString(),
    comando,
    git,
    proyecto,
    equipo,
    herramienta,
    configuracion,
    objetivo,
  };
}

function argumentos(argv) {
  const o = { servicio: 'backend-1', objetivo: 'nginx:80', version: 'desconocida', imagen: 'desconocida' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--carpeta') o.carpeta = v;
    else if (a === '--herramienta') o.herramienta = v;
    else if (a === '--version') o.version = v;
    else if (a === '--imagen') o.imagen = v;
    else if (a === '--objetivo') o.objetivo = v;
    else if (a === '--comando') o.comando = v;
    else if (a === '--servicio') o.servicio = v;
    else throw new Error(`Argumento desconocido: ${a}`);
    i++;
  }
  if (!o.carpeta || !o.herramienta) throw new Error('Faltan --carpeta o --herramienta.');
  return o;
}

function principal() {
  // El guardián va primero: con el proyecto del responsable no se toca nada (código 6).
  const guardia = exigirProyectoAparte();
  if (!guardia.ok) {
    console.error(guardia.mensaje);
    return CODIGO_PROYECTO;
  }
  let o;
  try {
    o = argumentos(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  const entorno = construirEntorno({
    comando: o.comando ?? `registrar-entorno ${process.argv.slice(2).join(' ')}`,
    proyecto: guardia.proyecto,
    equipo: leerEquipo(),
    herramienta: { nombre: o.herramienta, version: o.version, imagen: o.imagen },
    objetivo: o.objetivo,
    git: leerGit(),
    leerVariable: leerVariableDeContenedor(o.servicio),
  });
  const carpeta = resolve(o.carpeta);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, 'entorno.json'), `${JSON.stringify(entorno, null, 2)}\n`);
  console.log(`entorno.json escrito en ${o.carpeta}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal();
}
