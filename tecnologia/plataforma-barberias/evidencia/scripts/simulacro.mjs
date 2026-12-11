#!/usr/bin/env node
// T120 de 009 (US5, PR22, FR-027; research R07): la parte en Node del simulacro de respaldo y restauración. Compara
// los conteos de las dos bases, evalúa RLS y escribe el acta. No se conecta a ninguna base: lee los archivos que dejó
// evidencia/scripts/simulacro-respaldo.(sh|ps1), que es el único que usa el superusuario (excepción acotada).
//
//   node evidencia/scripts/simulacro.mjs --carpeta <dir> --origen <conteos.txt> --restaurada <conteos.txt>
//        --rls <rls.txt> --sin-tenant <n> --respaldo-ms <ms> --restauracion-ms <ms> --tamano <bytes>
//        [--comando "<línea>"] [--aplicacion-detenida si|no]
//
// Códigos: 0 el acta dice "cumple"; 2 el acta dice "no cumple" (se escribe igual); 1 error de argumentos.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Metas de EQ-22 (docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md). */
export const RPO_HORAS = 24;
export const RTO_HORAS = 4;

/** Pares "tabla|n" de `psql -At`. */
export function leerPares(texto) {
  const r = {};
  for (const linea of String(texto).split(/\r?\n/)) {
    const m = /^([^|]+)\|(\d+)\s*$/.exec(linea.trim());
    if (m) r[m[1]] = Number(m[2]);
  }
  return r;
}

/** Filas "tabla|t|t" (relrowsecurity, relforcerowsecurity) de `psql -At`. */
export function leerRls(texto) {
  const r = [];
  for (const linea of String(texto).split(/\r?\n/)) {
    const m = /^([^|]+)\|([tf])\|([tf])\s*$/.exec(linea.trim());
    if (m) r.push({ tabla: m[1], rls: m[2] === 't', forzada: m[3] === 't' });
  }
  return r;
}

/** Diferencias tabla por tabla; una sola fila de diferencia basta para que no sean iguales. */
export function compararConteos(origen, restaurada) {
  const tablas = [...new Set([...Object.keys(origen), ...Object.keys(restaurada)])].sort();
  const diferencias = [];
  for (const tabla of tablas) {
    const a = origen[tabla] ?? null;
    const b = restaurada[tabla] ?? null;
    if (a !== b) diferencias.push({ tabla, origen: a, restaurada: b });
  }
  return { iguales: diferencias.length === 0, tablas: tablas.length, diferencias };
}

/**
 * Tablas con columna `tenant_id` que NO llevan RLS por diseño, cada una con su motivo documentado. Lista cerrada:
 * cualquier otra tabla con `tenant_id` sin RLS activa y forzada hace que el simulacro no cumpla.
 */
export const SIN_RLS_POR_DISENO = {
  provider_event:
    'tabla de la plataforma: notificaciones del proveedor de pagos, `tenant_id` puede ser nulo (migración ' +
    '`0015_pagos`, constitución 1.3.1; docs/02-arquitectura-software/multi-tenancy-y-datos.md §3.2)',
};

/** Veredicto del simulacro: conteos iguales, RLS activa y forzada, 0 filas sin tenant y tiempos dentro de EQ-22. */
export function evaluarSimulacro(d) {
  const conteos = compararConteos(d.conteosOrigen, d.conteosRestaurada);
  const porDiseno = d.rls.filter((x) => (!x.rls || !x.forzada) && SIN_RLS_POR_DISENO[x.tabla]);
  const sinRls = d.rls.filter((x) => (!x.rls || !x.forzada) && !SIN_RLS_POR_DISENO[x.tabla]);
  const rlsOk = d.rls.length > 0 && sinRls.length === 0;
  const sinTenantOk = d.filasSinTenant === 0;
  const rtoOk = d.restauracionMs <= RTO_HORAS * 3_600_000;
  const rpoOk = d.respaldoMs <= RPO_HORAS * 3_600_000;
  return {
    conteos,
    sinRls,
    porDiseno,
    rlsOk,
    sinTenantOk,
    rtoOk,
    rpoOk,
    cumple: conteos.iguales && rlsOk && sinTenantOk && rtoOk && rpoOk,
  };
}

const si = (x) => (x ? 'cumple' : 'no cumple');
const segundos = (ms) => `${Math.round(ms / 100) / 10} s`;
const mb = (b) => `${Math.round((b / 1024 ** 2) * 10) / 10} MB`;

/** Acta del simulacro en Markdown (evidencia/base-de-datos/<fecha>-simulacro-pr22/acta.md). */
export function generarActa(d) {
  const e = evaluarSimulacro(d);
  const l = ['# Acta del simulacro de respaldo y restauración (PR22, EQ-22)', ''];
  l.push(`- Fecha: ${d.fecha}.`);
  l.push(`- Comando: \`${d.comando}\`.`);
  if (d.aplicacionDetenida !== undefined) {
    l.push(
      `- Réplicas del backend detenidas durante el respaldo y los conteos: ${d.aplicacionDetenida ? 'sí' : 'no'}` +
        ' (así los conteos del origen corresponden al mismo instante que el respaldo).',
    );
  }
  l.push(`- Veredicto: **${si(e.cumple)}**.`, '');

  l.push('## Pasos', '');
  l.push('1. `pg_dump -Fc` de la base `barberias`, dentro del contenedor `db`.');
  l.push('2. `createdb barberias_restaurada` en el mismo servidor (los roles son globales y ya existen).');
  l.push('3. `pg_restore` del respaldo en `barberias_restaurada`.');
  l.push(
    '4. Conteos por tabla en las dos bases, RLS en la restaurada y una consulta como `barberias_app` sin tenant.',
  );
  l.push('5. `dropdb barberias_restaurada`, siempre, también si un paso falla.', '');

  l.push('## Resultados', '', '| Comprobación | Cifra | Meta | Veredicto |', '| --- | --- | --- | --- |');
  l.push(
    `| Conteos por tabla | ${e.conteos.tablas} tablas, ${e.conteos.diferencias.length} con diferencias | 0 diferencias | ${si(e.conteos.iguales)} |`,
  );
  l.push(
    `| RLS activa y forzada en las tablas con \`tenant_id\` | ${d.rls.length - e.sinRls.length - e.porDiseno.length} de ` +
      `${d.rls.length - e.porDiseno.length} (más ${e.porDiseno.length} sin RLS por diseño) | todas, salvo las de la ` +
      `lista cerrada | ${si(e.rlsOk)} |`,
  );
  l.push(
    `| Filas visibles para \`barberias_app\` sin tenant (\`appointment\`) | ${d.filasSinTenant} | 0 | ${si(e.sinTenantOk)} |`,
  );
  l.push(
    `| Tiempo del respaldo (\`pg_dump\`) | ${segundos(d.respaldoMs)} | cabe en la ventana del RPO ≤ ${RPO_HORAS} h | ${si(e.rpoOk)} |`,
  );
  l.push(
    `| Tiempo de la restauración (\`createdb\` + \`pg_restore\`) | ${segundos(d.restauracionMs)} | RTO ≤ ${RTO_HORAS} h | ${si(e.rtoOk)} |`,
  );
  l.push(`| Tamaño del respaldo | ${mb(d.tamanoBytes)} | — | — |`, '');

  if (e.conteos.diferencias.length > 0) {
    l.push('### Tablas con diferencias', '', '| Tabla | Origen | Restaurada |', '| --- | --- | --- |');
    for (const x of e.conteos.diferencias)
      l.push(`| ${x.tabla} | ${x.origen ?? 'no existe'} | ${x.restaurada ?? 'no existe'} |`);
    l.push('');
  }
  if (e.sinRls.length > 0) {
    l.push('### Tablas sin RLS activa y forzada', '');
    for (const x of e.sinRls) l.push(`- \`${x.tabla}\`: rls=${x.rls}, forzada=${x.forzada}`);
    l.push('');
  }
  if (e.porDiseno.length > 0) {
    l.push('### Tablas con `tenant_id` sin RLS por diseño (lista cerrada)', '');
    for (const x of e.porDiseno) l.push(`- \`${x.tabla}\`: ${SIN_RLS_POR_DISENO[x.tabla]}.`);
    l.push('');
  }

  l.push('## Conteos', '', '| Tabla | Origen | Restaurada |', '| --- | --- | --- |');
  const tablas = [...new Set([...Object.keys(d.conteosOrigen), ...Object.keys(d.conteosRestaurada)])].sort();
  for (const t of tablas)
    l.push(`| ${t} | ${d.conteosOrigen[t] ?? '—'} | ${d.conteosRestaurada[t] ?? '—'} |`);
  l.push('');

  l.push(
    '## Qué mide y qué no',
    '',
    '- El RTO medido es el de la restauración de **esta** base en el mismo servidor; no incluye crear el servidor,',
    '  la red ni los roles (en un servidor nuevo, `db/init/01-roles.sql` va antes del `pg_restore`).',
    `- El RPO depende de cada cuánto se respalde: con un respaldo diario se pierden como mucho ${RPO_HORAS} h. Aquí se`,
    '  comprueba que el respaldo cabe holgadamente en esa ventana; no hay respaldos programados (ni aquí ni en la EC2 de',
    '  producción).',
    '',
  );

  l.push(
    '## Excepción acotada',
    '',
    'El respaldo, la creación y el borrado de `barberias_restaurada` y la restauración usan el superusuario `postgres`.',
    'Con FORCE ROW LEVEL SECURITY en todas las tablas de negocio, un rol sin `BYPASSRLS` (incluido el dueño',
    '`barberias_owner`) solo ve las filas del tenant de su sesión: un `pg_dump` con ese rol sale vacío o parcial. Solo',
    'el superusuario o un rol con `BYPASSRLS` pueden respaldar todo, como hacen los respaldos administrados.',
    '',
    '- Solo dentro del contenedor `db` (`docker compose exec db …`), con su conexión local; la contraseña no sale del',
    '  contenedor.',
    '- Solo en `evidencia/scripts/simulacro-respaldo.(sh|ps1)`. Nunca en la aplicación, la semilla, el volumen ni otro',
    '  script que lea o escriba datos de negocio (lo comprueba `evidencia/scripts/revisar-superusuario.mjs` en la CI).',
    '- No crea roles ni da `BYPASSRLS` a nadie. La base `barberias` solo se lee; su volumen no se toca.',
    '',
  );
  return l.join('\n');
}

function argumentos(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) {
    const clave = argv[i].replace(/^--/, '');
    if (argv[i + 1] === undefined) throw new Error(`Falta el valor de ${argv[i]}`);
    o[clave] = argv[i + 1];
  }
  for (const r of [
    'carpeta',
    'origen',
    'restaurada',
    'rls',
    'sin-tenant',
    'respaldo-ms',
    'restauracion-ms',
  ]) {
    if (o[r] === undefined) throw new Error(`Falta --${r}`);
  }
  return o;
}

function principal() {
  let o;
  try {
    o = argumentos(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  const datos = {
    conteosOrigen: leerPares(readFileSync(o.origen, 'utf8')),
    conteosRestaurada: leerPares(readFileSync(o.restaurada, 'utf8')),
    rls: leerRls(readFileSync(o.rls, 'utf8')),
    filasSinTenant: Number(o['sin-tenant']),
    respaldoMs: Number(o['respaldo-ms']),
    restauracionMs: Number(o['restauracion-ms']),
    tamanoBytes: Number(o.tamano ?? 0),
    fecha: new Date().toISOString(),
    comando: o.comando ?? 'evidencia/scripts/simulacro-respaldo',
    aplicacionDetenida:
      o['aplicacion-detenida'] === undefined ? undefined : o['aplicacion-detenida'] === 'si',
  };
  const carpeta = resolve(o.carpeta);
  mkdirSync(carpeta, { recursive: true });
  const acta = generarActa(datos);
  writeFileSync(join(carpeta, 'acta.md'), acta);
  const e = evaluarSimulacro(datos);
  writeFileSync(
    join(carpeta, 'crudo.json'),
    `${JSON.stringify({ ...datos, veredicto: e.cumple ? 'cumple' : 'no cumple', diferencias: e.conteos.diferencias }, null, 2)}\n`,
  );
  console.log(`Acta en ${o.carpeta}/acta.md: ${e.cumple ? 'cumple' : 'NO CUMPLE'}.`);
  return e.cumple ? 0 : 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal();
}
