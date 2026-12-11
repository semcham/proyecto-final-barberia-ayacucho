#!/usr/bin/env node
// T117 de 009 (US5, FR-024; research R07, análisis A7): extrae del registro de PostgreSQL los planes que escribió
// auto_explain (con docker-compose.medicion.yml) para las consultas críticas: horarios libres, agenda, reserva,
// reportes e indicadores. Son los planes del SQL que de verdad envía la aplicación (Kysely), no de una copia.
//
//   COMPOSE_PROJECT_NAME=barberias-verificacion node evidencia/scripts/extraer-planes.mjs [--desde 2026-12-10T10:00:00]
//   (o: --registro <archivo> para leer un registro guardado en vez de `docker compose logs db`)
//
// Guarda en evidencia/base-de-datos/<AAAA-MM-DD-HHMM>-planes/: un JSON por consulta crítica distinta, crudo.json
// (todos los planes críticos), resumen.md (qué índice usa cada una) y entorno.json.
//
// Nunca guarda valores: quita `Query Parameters` (auto_explain no los escribe con log_parameter_max_length=0, pero si
// aparecieran se descartan) y cambia cada literal entre comillas por '?', en el texto y en las condiciones del plan,
// que en un plan a medida llevan los valores ligados (ids, fechas, correos). Del texto queda la forma con $1, $2…
//
// Códigos: 0 escrito; 1 error; 6 guardián del proyecto.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CODIGO_PROYECTO, exigirProyectoAparte } from '../../scripts/lib/proyecto.mjs';
import { construirEntorno, leerEquipo, leerGit, leerVariableDeContenedor } from './registrar-entorno.mjs';

const INICIO_DE_PLAN = /duration: ([\d.]+) ms\s+plan:\s*$/;
/** Prefijo de `docker compose logs` ("db-1  | "), si lo hay. */
const PREFIJO_COMPOSE = /^[\w.-]+\s+\|\s?/;

/** Patrones de las consultas críticas, en orden: la primera que coincide decide. */
export const CONSULTAS_CRITICAS = [
  { tipo: 'reserva', patrones: [/insert into "appointment"/] },
  { tipo: 'indicadores', patrones: [/"platform_appointment_counts"|"platform_membership_counts"/] },
  { tipo: 'horarios', patrones: [/from "appointment"/, /"barber_id" in \(/, /"ends_at" >/] },
  {
    tipo: 'reportes',
    patrones: [/from "appointment"/, /"starts_at" >=/, /count\(|group by/],
    excepto: /"customer_id" =/,
  },
  {
    tipo: 'agenda',
    patrones: [/from "appointment"/, /"starts_at" >=/, /"starts_at" </],
    excepto: /count\(|group by|"customer_id" =/,
  },
];

/** Tipo de consulta crítica de un texto SQL, o null si no es crítica. */
export function clasificar(texto) {
  const t = String(texto ?? '').toLowerCase();
  for (const c of CONSULTAS_CRITICAS) {
    if (c.patrones.every((p) => p.test(t)) && !(c.excepto && c.excepto.test(t))) return c.tipo;
  }
  return null;
}

/**
 * Bloques de auto_explain (formato JSON) de un registro de PostgreSQL, con o sin el prefijo de Compose.
 * @returns {Array<{ 'Query Text': string, Plan: object, duracionMs: number }>}
 */
export function extraerPlanes(registro) {
  const planes = [];
  let actual = null;
  for (const cruda of String(registro).split(/\r?\n/)) {
    const linea = cruda.replace(PREFIJO_COMPOSE, '');
    const inicio = INICIO_DE_PLAN.exec(linea);
    if (inicio) {
      actual = { duracionMs: Number(inicio[1]), lineas: [] };
      continue;
    }
    if (!actual) continue;
    actual.lineas.push(linea);
    if (/^\s*}\s*$/.test(linea)) {
      try {
        const json = JSON.parse(actual.lineas.join('\n'));
        planes.push({ ...json, duracionMs: actual.duracionMs });
        actual = null;
      } catch {
        // Todavía no cierra el objeto de primer nivel: se sigue leyendo.
      }
    }
  }
  return planes;
}

const LITERAL = /'(?:[^']|'')*'/g;

function sinLiterales(valor) {
  if (typeof valor === 'string') return valor.replace(LITERAL, "'?'");
  if (Array.isArray(valor)) return valor.map(sinLiterales);
  if (valor && typeof valor === 'object') {
    const copia = {};
    for (const [k, v] of Object.entries(valor)) {
      if (k === 'Query Parameters') continue;
      copia[k] = sinLiterales(v);
    }
    return copia;
  }
  return valor;
}

/** El plan sin `Query Parameters` y sin valores literales (análisis A7). */
export function limpiarPlan(plan) {
  return sinLiterales(plan);
}

/** Índices que usa un plan (también en los nodos hijos), o "Seq Scan (<tabla>)" donde recorre la tabla entera. */
export function indicesDelPlan(nodo, acumulado = []) {
  if (!nodo || typeof nodo !== 'object') return acumulado;
  const tipo = nodo['Node Type'];
  if (nodo['Index Name'] && !acumulado.includes(nodo['Index Name'])) acumulado.push(nodo['Index Name']);
  if (tipo === 'Seq Scan') {
    const etiqueta = `Seq Scan (${nodo['Relation Name'] ?? 'tabla desconocida'})`;
    if (!acumulado.includes(etiqueta)) acumulado.push(etiqueta);
  }
  for (const hijo of nodo.Plans ?? []) indicesDelPlan(hijo, acumulado);
  return acumulado;
}

/**
 * Una fila por consulta crítica distinta (tipo y texto), con los índices, el costo y los tiempos. Ningún plan se
 * descarta por no usar índice: se muestra con "Seq Scan".
 */
export function resumirPlanes(planes) {
  const filas = new Map();
  for (const p of planes) {
    const tipo = clasificar(p['Query Text']);
    if (!tipo) continue;
    const limpio = limpiarPlan(p);
    const clave = `${tipo}|${limpio['Query Text']}`;
    const fila = filas.get(clave) ?? {
      tipo,
      consulta: limpio['Query Text'],
      veces: 0,
      indices: [],
      costoTotal: limpio.Plan?.['Total Cost'] ?? null,
      tiempoMaxMs: 0,
      tiempos: [],
      plan: limpio.Plan,
    };
    fila.veces++;
    for (const i of indicesDelPlan(p.Plan)) if (!fila.indices.includes(i)) fila.indices.push(i);
    fila.tiempos.push(p.duracionMs);
    fila.tiempoMaxMs = Math.max(fila.tiempoMaxMs, p.duracionMs);
    filas.set(clave, fila);
  }
  return [...filas.values()].sort((a, b) => a.tipo.localeCompare(b.tipo));
}

function mediana(xs) {
  const o = [...xs].sort((a, b) => a - b);
  if (o.length === 0) return null;
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

const TIPOS = ['horarios', 'agenda', 'reserva', 'reportes', 'indicadores'];

/** resumen.md de la carpeta de planes. */
export function generarResumenPlanes(filas, { carpeta, nota } = {}) {
  const l = ['# Planes de ejecución de las consultas críticas (FR-024)', ''];
  l.push(
    '- Fuente: `auto_explain` de PostgreSQL con `docker-compose.medicion.yml` (`log_analyze=on`,',
    '  `log_parameter_max_length=0`): el SQL que envía la aplicación, no una copia.',
    '- Los valores literales de las condiciones se cambiaron por `?` y no se guardó ningún `Query Parameters`.',
    '- Con `log_analyze` cada consulta es más lenta: estos tiempos **no** son las cifras de carga (US1).',
  );
  if (carpeta) l.push(`- Carpeta: \`evidencia/base-de-datos/${carpeta}/\`.`);
  if (nota) l.push(`- ${nota}`);
  l.push('', '| Consulta | Índice usado | Veces | Costo estimado | Tiempo (mediana / máx.) | Archivo |');
  l.push('| --- | --- | --- | --- | --- | --- |');
  const ms = (x) => `${Math.round(x * 1000) / 1000} ms`;
  filas.forEach((f, n) => {
    const med = mediana(f.tiempos);
    // Un INSERT no lee por índice: sus restricciones de exclusión se comprueban fuera del plan.
    const sinIndice = f.plan?.['Node Type'] === 'ModifyTable' ? 'no aplica (INSERT)' : 'sin dato';
    l.push(
      `| ${f.tipo} | ${f.indices.join(', ') || sinIndice} | ${f.veces} | ${f.costoTotal ?? 'sin dato'} | ` +
        `${med === null ? 'sin dato' : ms(med)} / ${ms(f.tiempoMaxMs)} | \`${f.tipo}-${n + 1}.json\` |`,
    );
  });
  const faltan = TIPOS.filter((t) => !filas.some((f) => f.tipo === t));
  if (faltan.length > 0) {
    l.push(
      '',
      `**Sin plan en este registro:** ${faltan.join(', ')}. La aplicación no ejecutó esas consultas mientras auto_explain ` +
        'estaba activo; no se completan con un plan copiado.',
    );
  }
  l.push('');
  return l.join('\n');
}

function argumentos(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--desde') o.desde = v;
    else if (a === '--registro') o.registro = v;
    else if (a === '--carpeta') o.carpeta = v;
    else if (a === '--nota') o.nota = v;
    else throw new Error(`Argumento desconocido: ${a}`);
    i++;
  }
  return o;
}

export function selloLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function principal() {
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
  let registro;
  if (o.registro) {
    registro = readFileSync(o.registro, 'utf8');
  } else {
    const args = [
      'compose',
      'logs',
      '--no-color',
      '--no-log-prefix',
      ...(o.desde ? ['--since', o.desde] : []),
      'db',
    ];
    const r = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });
    if (r.status !== 0) {
      console.error(`docker compose logs db falló (código ${r.status}).`);
      return 1;
    }
    registro = `${r.stdout}\n${r.stderr}`;
  }
  const filas = resumirPlanes(extraerPlanes(registro));
  if (filas.length === 0) {
    console.error(
      'No hay planes de consultas críticas en el registro: ¿está db levantada con docker-compose.medicion.yml?',
    );
    return 1;
  }
  const nombre = o.carpeta ?? `${selloLocal()}-planes`;
  const carpeta = resolve('evidencia/base-de-datos', nombre);
  mkdirSync(carpeta, { recursive: true });
  filas.forEach((f, n) => {
    writeFileSync(
      join(carpeta, `${f.tipo}-${n + 1}.json`),
      `${JSON.stringify({ 'Query Text': f.consulta, indices: f.indices, veces: f.veces, Plan: f.plan }, null, 2)}\n`,
    );
  });
  writeFileSync(
    join(carpeta, 'crudo.json'),
    `${JSON.stringify(
      filas.map(({ plan: _plan, ...resto }) => resto),
      null,
      2,
    )}\n`,
  );
  writeFileSync(join(carpeta, 'resumen.md'), generarResumenPlanes(filas, { carpeta: nombre, nota: o.nota }));
  const version = spawnSync('docker', ['compose', 'exec', '-T', 'db', 'postgres', '--version'], {
    encoding: 'utf8',
  });
  const entorno = construirEntorno({
    comando: `evidencia/scripts/extraer-planes ${process.argv.slice(2).join(' ')}`.trim(),
    proyecto: guardia.proyecto,
    equipo: leerEquipo(),
    herramienta: {
      nombre: 'auto_explain',
      version: version.status === 0 ? version.stdout.trim() : 'desconocida',
      imagen: 'postgres:16',
    },
    objetivo: 'db (docker-compose.medicion.yml)',
    git: leerGit(),
    leerVariable: leerVariableDeContenedor('backend-1'),
  });
  writeFileSync(join(carpeta, 'entorno.json'), `${JSON.stringify(entorno, null, 2)}\n`);
  console.log(`${filas.length} consultas críticas con plan en evidencia/base-de-datos/${nombre}/`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal();
}
