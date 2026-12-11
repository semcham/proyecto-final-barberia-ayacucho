#!/usr/bin/env node
// T119 de 009 (US5, FR-025; research R07): el pool de conexiones por instancia y el total con N instancias frente al
// máximo de la base, y una muestra de pg_stat_activity durante un escenario de k6.
//
//   COMPOSE_PROJECT_NAME=barberias-verificacion node evidencia/scripts/pool.mjs [--segundos 130]
//   (lanzar el escenario de k6 en otra terminal mientras muestrea; con --segundos 0 solo calcula)
//
// - Tamaños de los pools: printenv de backend-1, uno por uno (DB_POOL_APP_MAX, DB_POOL_PUBLICO_MAX,
//   DB_POOL_PLATAFORMA_MAX); si no están definidos, el valor por defecto de backend/src/shared/config/configuracion.ts.
// - Dueño: solo las migraciones (preparar-backend, `migrate.ts` con max: 1); la aplicación no abre un pool del dueño.
// - max_connections, superuser_reserved_connections y reserved_connections: SHOW, como barberias_app.
// - pg_stat_activity, como barberias_app: solo conteos por rol y estado. Sin pg_read_all_stats, PostgreSQL no muestra el
//   estado de las conexiones de otros roles: se cuentan como "(no visible)", nunca se inventa.
//
// Guarda en evidencia/base-de-datos/<AAAA-MM-DD-HHMM>-pool/ (resumen.md, crudo.json, entorno.json).
// Códigos: 0 escrito; 1 error; 6 guardián.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CODIGO_PROYECTO, exigirProyectoAparte } from '../../scripts/lib/proyecto.mjs';
import { construirEntorno, leerEquipo, leerGit, leerVariableDeContenedor } from './registrar-entorno.mjs';

/** Valores por defecto de backend/src/shared/config/configuracion.ts (pools). */
export const POOLS_POR_DEFECTO = Object.freeze({ app: 10, publico: 10, plataforma: 4 });
/** Conexiones de las migraciones: preparar-backend corre `migrate.ts` con un pool de 1, antes de las réplicas. */
export const MIGRACIONES = 1;

/** Total de conexiones con N instancias: N × Σ pools + migraciones + reserva, frente a max_connections. */
export function calcularPool({ pools, instancias, migraciones = MIGRACIONES, reserva, maxConexiones }) {
  const porInstancia = pools.app + pools.publico + pools.plataforma;
  const total = instancias * porInstancia + migraciones + reserva;
  return {
    instancias,
    porInstancia,
    total,
    maxConexiones,
    holgura: maxConexiones - total,
    cabe: total <= maxConexiones,
  };
}

/** Máximo de instancias que caben con esos pools. */
export function maximoDeInstancias({ pools, migraciones = MIGRACIONES, reserva, maxConexiones }) {
  const porInstancia = pools.app + pools.publico + pools.plataforma;
  return Math.max(0, Math.floor((maxConexiones - migraciones - reserva) / porInstancia));
}

const URL_APP = 'postgresql://barberias_app:barberias_app_dev@localhost:5432/barberias';

function psqlApp(sql) {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', URL_APP, '-X', '-At', '-F', '|', '-c', sql],
    {
      encoding: 'utf8',
    },
  );
  if (r.status !== 0) throw new Error(`psql como barberias_app falló: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function selloLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** resumen.md del pool. */
export function generarResumenPool(d) {
  const l = ['# Pool de conexiones (FR-025)', ''];
  l.push('| Pool (por instancia) | Rol | Tamaño | Origen del valor |', '| --- | --- | --- | --- |');
  l.push(`| Aplicación | \`barberias_app\` | ${d.pools.app} | ${d.origen.app} |`);
  l.push(`| Lecturas públicas | \`barberias_publico\` | ${d.pools.publico} | ${d.origen.publico} |`);
  l.push(
    `| Plataforma (solo lectura) | \`barberias_plataforma\` | ${d.pools.plataforma} | ${d.origen.plataforma} |`,
  );
  l.push(
    `| Migraciones (una vez, \`preparar-backend\`) | \`barberias_owner\` | ${MIGRACIONES} | \`migrate.ts\` |`,
    '',
  );
  l.push(
    `- \`max_connections\` = ${d.maxConexiones}; reserva = \`superuser_reserved_connections\` (${d.reservadasSu}) + ` +
      `\`reserved_connections\` (${d.reservadas}) = ${d.reserva}.`,
  );
  l.push(
    '- Fórmula: N × (aplicación + públicas + plataforma) + migraciones + reserva ≤ max_connections.',
    '',
  );
  l.push(
    '| Instancias | Por instancia | Total | max_connections | Holgura | ¿Cabe? |',
    '| --- | --- | --- | --- | --- | --- |',
  );
  for (const c of d.calculos) {
    l.push(
      `| ${c.instancias} | ${c.porInstancia} | ${c.total} | ${c.maxConexiones} | ${c.holgura} | ${c.cabe ? 'sí' : 'no'} |`,
    );
  }
  l.push('', `Máximo de instancias con estos pools: **${d.maximo}**.`, '');
  if (d.muestras.length > 0) {
    // El intervalo real sale de los instantes: cada muestra es un `docker compose exec` y tarda más de 1 s.
    const n = d.muestras.length;
    const lapso =
      n > 1 ? (Date.parse(d.muestras[n - 1].instante) - Date.parse(d.muestras[0].instante)) / 1000 : 0;
    const cada =
      n > 1
        ? `, una cada ${(Math.round((lapso / (n - 1)) * 10) / 10).toString()} s en ${Math.round(lapso)} s`
        : '';
    l.push(
      `## pg_stat_activity durante la carga (${n} muestras${cada})`,
      '',
      '| Rol | Máximo de conexiones | Máximo activas |',
      '| --- | --- | --- |',
    );
    for (const [rol, m] of Object.entries(d.maximosPorRol).sort())
      l.push(`| ${rol} | ${m.total} | ${m.activas} |`);
    l.push(
      '',
      `Máximo de conexiones a la base en una muestra: **${d.maximoTotal}** de ${d.maxConexiones}.`,
      '',
      'Como `barberias_app` no tiene `pg_read_all_stats`, PostgreSQL no muestra el estado de las conexiones de otros',
      'roles: "Máximo activas" solo es exacto para `barberias_app`; para los demás roles cuenta 0 y se anota así.',
      '',
    );
  } else {
    l.push('Sin muestra de `pg_stat_activity` (se ejecutó con `--segundos 0`).', '');
  }
  return l.join('\n');
}

async function principal() {
  const guardia = exigirProyectoAparte();
  if (!guardia.ok) {
    console.error(guardia.mensaje);
    return CODIGO_PROYECTO;
  }
  const i = process.argv.indexOf('--segundos');
  const segundos = i >= 0 ? Number(process.argv[i + 1]) : 130;
  const leer = leerVariableDeContenedor('backend-1');
  const pools = {};
  const origen = {};
  for (const [clave, variable] of [
    ['app', 'DB_POOL_APP_MAX'],
    ['publico', 'DB_POOL_PUBLICO_MAX'],
    ['plataforma', 'DB_POOL_PLATAFORMA_MAX'],
  ]) {
    const v = leer(variable);
    pools[clave] = v ? Number(v) : POOLS_POR_DEFECTO[clave];
    origen[clave] = v ? `\`${variable}\` en backend-1` : 'valor por defecto de `configuracion.ts`';
  }
  const maxConexiones = Number(psqlApp('SHOW max_connections'));
  const reservadasSu = Number(psqlApp('SHOW superuser_reserved_connections'));
  const reservadas = Number(psqlApp('SHOW reserved_connections'));
  const reserva = reservadasSu + reservadas;
  const calculos = [2, 3].map((instancias) => calcularPool({ pools, instancias, reserva, maxConexiones }));
  const maximo = maximoDeInstancias({ pools, reserva, maxConexiones });

  const muestras = [];
  const consulta =
    "SELECT coalesce(usename::text, '(sin rol)'), coalesce(state, '(no visible)'), count(*) FROM pg_stat_activity " +
    "WHERE datname = 'barberias' AND pid <> pg_backend_pid() GROUP BY 1, 2";
  const fin = Date.now() + segundos * 1000;
  while (Date.now() < fin) {
    const filas = psqlApp(consulta)
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => {
        const [rol, estadoConexion, n] = l.split('|');
        return { rol, estado: estadoConexion, n: Number(n) };
      });
    muestras.push({ instante: new Date().toISOString(), filas });
    await esperar(1000);
  }
  const maximosPorRol = {};
  let maximoTotal = 0;
  for (const m of muestras) {
    const porRol = {};
    let total = 0;
    for (const f of m.filas) {
      porRol[f.rol] ??= { total: 0, activas: 0 };
      porRol[f.rol].total += f.n;
      if (f.estado === 'active') porRol[f.rol].activas += f.n;
      total += f.n;
    }
    maximoTotal = Math.max(maximoTotal, total);
    for (const [rol, x] of Object.entries(porRol)) {
      maximosPorRol[rol] ??= { total: 0, activas: 0 };
      maximosPorRol[rol].total = Math.max(maximosPorRol[rol].total, x.total);
      maximosPorRol[rol].activas = Math.max(maximosPorRol[rol].activas, x.activas);
    }
  }

  const datos = {
    pools,
    origen,
    maxConexiones,
    reservadasSu,
    reservadas,
    reserva,
    calculos,
    maximo,
    muestras,
    maximosPorRol,
    maximoTotal,
  };
  const nombre = `${selloLocal()}-pool`;
  const carpeta = resolve('evidencia/base-de-datos', nombre);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, 'crudo.json'), `${JSON.stringify(datos, null, 2)}\n`);
  writeFileSync(join(carpeta, 'resumen.md'), generarResumenPool(datos));
  const entorno = construirEntorno({
    comando: `evidencia/scripts/pool.mjs --segundos ${segundos}`,
    proyecto: guardia.proyecto,
    equipo: leerEquipo(),
    herramienta: { nombre: 'psql', version: 'postgres:16', imagen: 'postgres:16' },
    objetivo: 'db',
    git: leerGit(),
    leerVariable: leer,
  });
  writeFileSync(join(carpeta, 'entorno.json'), `${JSON.stringify(entorno, null, 2)}\n`);
  console.log(`Pool en evidencia/base-de-datos/${nombre}/ (máximo ${maximoTotal} conexiones en la muestra).`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().then(
    (c) => {
      process.exitCode = c;
    },
    (e) => {
      console.error(e.message);
      process.exitCode = 1;
    },
  );
}
