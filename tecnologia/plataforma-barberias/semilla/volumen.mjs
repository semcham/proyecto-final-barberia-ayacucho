#!/usr/bin/env node
// T118 de 009 (US5, FR-026; research R07, análisis M4): volumen de citas para medir las consultas críticas.
//
//   COMPOSE_PROJECT_NAME=barberias-verificacion node semilla/volumen.mjs --citas 52000
//   (después --citas 130000 y --citas 260000: acumula; o ./semilla/volumen.sh / .\semilla\volumen.ps1)
//
// 1. Guardián del proyecto (código 6 sin hacer nada).
// 2. Crea por la API PÚBLICA las barberías `volumen-*` (50 por defecto) con su horario, un servicio de 30 min, 5
//    barberos con su disponibilidad y 5 clientes presenciales; el estado (ids y la cuenta de cada propietario, con
//    contraseñas al azar de esta copia) queda en evidencia/base-de-datos/no-versionado/volumen-estado.json, que git
//    ignora. Si se corta, la siguiente ejecución sigue donde quedó.
// 3. Inserta las citas DENTRO de la base, por conjuntos, con semilla/volumen.sql: psql en el contenedor db como
//    barberias_app (la URL de desarrollo de Compose), una transacción por barbería con set_config('app.tenant_id').
// 4. Mide primero una muestra (10 000 citas) y proyecta el tiempo del resto; si pasa de 45 min termina con el código 7
//    y propone el mayor múltiplo de 52 000 que cabe (las citas de la muestra quedan cargadas y así se dice).
// 5. Guarda evidencia/base-de-datos/<AAAA-MM-DD-HHMM>-volumen-<N>k/ (resumen.md, crudo.json, entorno.json).
//
// Otras órdenes: --exportar-k6 (escribe en la salida las variables K6_SLUG, K6_CORREO y K6_CONTRASENA de la primera
// barbería, para `eval` en carga/medir.sh; nunca se escriben en un archivo versionado).
//
// Códigos: 0 cargado; 1 error; 6 guardián; 7 la proyección supera los 45 min.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CODIGO_PROYECTO, exigirProyectoAparte } from '../scripts/lib/proyecto.mjs';
import { crearApi } from './lib/api.mjs';

export const CODIGO_PROYECCION = 7;
export const FRANJAS_POR_DIA = 20;
export const INICIO_MINUTO = 9 * 60;
export const DURACION_MIN = 30;
export const PASO_PROPUESTA = 52_000;
export const LIMITE_MINUTOS = 45;

/**
 * Franja de la cita i de una barbería (la misma fórmula que semilla/volumen.sql).
 * @returns {{ barbero: string, cliente: string, dia: number, minuto: number, estado: string }}
 */
export function franja(i, { barberos, clientes }) {
  const nb = barberos.length;
  const porDia = nb * FRANJAS_POR_DIA;
  const d = Math.floor(i / porDia);
  const r = i % porDia;
  const b = r % nb;
  const f = Math.floor(r / nb);
  const dia = d % 2 === 0 ? -(d / 2 + 1) : (d + 1) / 2;
  const estado =
    dia < 0
      ? i % 10 === 0
        ? 'CANCELADA'
        : i % 10 === 1
          ? 'NO_ASISTIO'
          : 'COMPLETADA'
      : i % 5 === 0
        ? 'PENDIENTE'
        : 'CONFIRMADA';
  return {
    barbero: barberos[b],
    cliente: clientes[(b + d) % clientes.length],
    dia,
    minuto: INICIO_MINUTO + f * DURACION_MIN,
    estado,
  };
}

/** Las franjas de las citas desde..desde+cantidad-1. */
export function generarFranjas({ desde, cantidad, barberos, clientes }) {
  if (clientes.length < barberos.length) {
    throw new Error(
      `Hacen falta al menos ${barberos.length} clientes (uno por barbero): con ${clientes.length} un cliente quedaría ` +
        'en dos sillas a la vez.',
    );
  }
  const r = [];
  for (let i = desde; i < desde + cantidad; i++) r.push(franja(i, { barberos, clientes }));
  return r;
}

/** Reparto parejo de `total` entre `n` barberías (las primeras reciben una más si no divide exacto). */
export function repartir(total, n) {
  const base = Math.floor(total / n);
  const resto = total % n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

/**
 * Proyección del tiempo con el ritmo de la muestra.
 * @returns {{ codigo: 0 | 7, minutosProyectados: number, propuesta: number | null, mensaje: string }}
 */
export function evaluarMuestra({
  muestraCitas,
  muestraMs,
  objetivo,
  yaCargadas,
  limiteMin = LIMITE_MINUTOS,
  paso = PASO_PROPUESTA,
}) {
  const msPorCita = muestraMs / muestraCitas;
  const restantes = Math.max(0, objetivo - yaCargadas);
  const minutosProyectados = Math.round(((restantes * msPorCita) / 60_000) * 10) / 10;
  if (minutosProyectados <= limiteMin) {
    return {
      codigo: 0,
      minutosProyectados,
      propuesta: null,
      mensaje: `Proyección: ${minutosProyectados} min para las ${restantes} citas que faltan (límite ${limiteMin} min).`,
    };
  }
  const caben = Math.floor((limiteMin * 60_000) / msPorCita);
  const propuesta = Math.floor((yaCargadas + caben) / paso) * paso;
  return {
    codigo: CODIGO_PROYECCION,
    minutosProyectados,
    propuesta,
    mensaje:
      propuesta > 0
        ? `La proyección (${minutosProyectados} min) supera los ${limiteMin} min. Tamaño propuesto: --citas ${propuesta}.`
        : `La proyección (${minutosProyectados} min) supera los ${limiteMin} min y ningún múltiplo de ${paso} cabe.`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Orden: barberías por la API y citas con psql como barberias_app.

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ESTADO_POR_DEFECTO = join(RAIZ, 'evidencia/base-de-datos/no-versionado/volumen-estado.json');
const SQL = join(RAIZ, 'semilla/volumen.sql');
/** URL de desarrollo de Compose del rol de la aplicación (docker-compose.yml), dentro del contenedor db. */
const URL_APP = 'postgresql://barberias_app:barberias_app_dev@localhost:5432/barberias';
const HORARIO = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, inicio: '08:00', fin: '20:00' }));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fechaLima(d = new Date()) {
  return new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
}

function selloLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

const contrasena = () => `Volumen-${randomBytes(9).toString('base64url')}`;

function leerEstado(ruta) {
  if (!existsSync(ruta)) return { ancla: fechaLima(), barberias: [] };
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

function guardarEstado(ruta, estado) {
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, `${JSON.stringify(estado, null, 2)}\n`);
}

/** Crea una barbería `volumen-*` completa por la API. */
async function crearBarberia(api, n) {
  const correo = `propietario.volumen-${n}-${randomBytes(3).toString('hex')}@ejemplo.test`;
  const clave = contrasena();
  const registro = await api.post('/barberias', {
    nombreBarberia: `volumen-${String(n).padStart(2, '0')}`,
    propietario: { nombre: `Propietario volumen ${n}`, correo, contrasena: clave },
    aceptaciones: { terminosVersion: '2026-11', politicaDatosVersion: '2026-11' },
  });
  const sesion = registro.datos.sesion;
  const token = sesion.tokenAcceso;
  await api.put('/barberia/horario', { tramos: HORARIO }, { token });
  const servicio = (
    await api.post(
      '/servicios',
      { nombre: 'Corte de volumen', precio: '25.00', duracionMinutos: DURACION_MIN },
      { token },
    )
  ).datos.id;
  const barberos = [];
  for (let i = 1; i <= 5; i++) {
    const id = (
      await api.post('/barberos', { nombre: `Barbero volumen ${i}`, servicioIds: [servicio] }, { token })
    ).datos.id;
    await api.put(`/barberos/${id}/disponibilidad`, { tramos: HORARIO }, { token });
    barberos.push(id);
  }
  const clientes = [];
  for (let i = 1; i <= 5; i++) {
    const c = await api.post(
      '/clientes',
      {
        nombre: `Cliente volumen ${i}`,
        telefono: `+51 900 ${String(n).padStart(3, '0')} ${String(i).padStart(3, '0')}`,
        consentimientoVerbal: true,
        versionPoliticaDatos: '2026-11',
      },
      { token },
    );
    clientes.push(c.datos.id);
  }
  const ids = [sesion.usuario.barberia.id, sesion.usuario.id, servicio, ...barberos, ...clientes];
  if (!ids.every((x) => UUID.test(String(x))))
    throw new Error(`La barbería volumen-${n} devolvió un id inesperado.`);
  return {
    slug: sesion.usuario.barberia.slug,
    tenant: sesion.usuario.barberia.id,
    propietario: { id: sesion.usuario.id, correo, contrasena: clave },
    servicio,
    barberos,
    clientes,
  };
}

function psql(args, entrada) {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', URL_APP, '-X', '-q', '-At', ...args],
    {
      encoding: 'utf8',
      input: entrada,
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (r.status !== 0)
    throw new Error(`psql como barberias_app falló (código ${r.status}): ${r.stderr.trim()}`);
  return r.stdout;
}

/** Citas que ya tiene una barbería (con su tenant: RLS no deja ver las demás). */
function citasDe(b) {
  const sql = `SELECT set_config('app.tenant_id', '${b.tenant}', false) \\g /dev/null\nSELECT count(*) FROM appointment;\n`;
  return Number(psql([], sql).trim().split(/\s+/).pop());
}

function insertar(b, ancla, desde, hasta) {
  const vars = {
    tenant: b.tenant,
    propietario: b.propietario.id,
    servicio: b.servicio,
    barberos: `{${b.barberos.join(',')}}`,
    clientes: `{${b.clientes.join(',')}}`,
    ancla,
    desde: String(desde),
    hasta: String(hasta),
  };
  const args = Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`]);
  const inicio = Date.now();
  psql([...args, '-f', '-'], readFileSync(SQL, 'utf8'));
  return Date.now() - inicio;
}

function argumentos(argv) {
  const o = {
    api: 'http://localhost:3000/api/v1',
    barberias: 50,
    muestra: 10_000,
    estado: ESTADO_POR_DEFECTO,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--citas') o.citas = Number(v);
    else if (a === '--api') o.api = v;
    else if (a === '--barberias') o.barberias = Number(v);
    else if (a === '--muestra') o.muestra = Number(v);
    else if (a === '--estado') o.estado = resolve(v);
    else if (a === '--exportar-k6') {
      o.exportar = true;
      continue;
    } else throw new Error(`Argumento desconocido: ${a}`);
    i++;
  }
  if (!o.exportar && !(o.citas > 0))
    throw new Error('Falta --citas <n> (por ejemplo 52000, 130000 o 260000).');
  return o;
}

function resumenMd(d) {
  const l = [`# Volumen de citas: ${d.objetivo} (US5, FR-026)`, ''];
  l.push(`- Barberías \`volumen-*\`: ${d.barberias}; día ancla (Lima): ${d.ancla}.`);
  l.push(`- Citas antes: ${d.antes}; pedidas: ${d.objetivo}; después: ${d.despues ?? 'sin dato'}.`);
  l.push(
    `- Inserción: psql como \`barberias_app\` dentro del contenedor \`db\`, una transacción por barbería ` +
      '(`semilla/volumen.sql`); citas e historial de estados.',
  );
  l.push(
    `- Muestra: ${d.muestra.citas} citas en ${d.muestra.ms} ms (${Math.round((d.muestra.ms / d.muestra.citas) * 100) / 100} ms por cita).`,
  );
  l.push(`- ${d.proyeccion.mensaje}`);
  if (d.totalMs !== null) l.push(`- Tiempo total de la inserción: ${Math.round(d.totalMs / 100) / 10} s.`);
  if (d.proyeccion.codigo === CODIGO_PROYECCION) {
    l.push(
      `- **No se cargó el resto (código ${CODIGO_PROYECCION}).** Las citas de la muestra quedaron cargadas; el tamaño ` +
        'se baja como dice la propuesta.',
    );
  }
  l.push('', 'Detalle por barbería en `crudo.json`.', '');
  return l.join('\n');
}

async function principal() {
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
  const estado = leerEstado(o.estado);

  if (o.exportar) {
    const b = estado.barberias[0];
    if (!b) {
      console.error('Todavía no hay barberías de volumen: ejecuta antes --citas.');
      return 1;
    }
    // Solo para `eval` en carga/medir.sh: credenciales al azar de una cuenta de prueba de esta copia.
    process.stdout.write(
      `export K6_SLUG='${b.slug}' K6_CORREO='${b.propietario.correo}' K6_CONTRASENA='${b.propietario.contrasena}'\n`,
    );
    return 0;
  }

  const api = crearApi({ base: o.api });
  while (estado.barberias.length < o.barberias) {
    const n = estado.barberias.length + 1;
    estado.barberias.push(await crearBarberia(api, n));
    guardarEstado(o.estado, estado);
    console.log(`Barbería volumen ${n} de ${o.barberias} creada por la API.`);
  }
  const barberias = estado.barberias.slice(0, o.barberias);
  const objetivos = repartir(o.citas, barberias.length);
  const actuales = barberias.map(citasDe);
  const antes = actuales.reduce((s, x) => s + x, 0);
  const pendientes = barberias
    .map((b, k) => ({ b, desde: actuales[k], hasta: objetivos[k] }))
    .filter((x) => x.hasta > x.desde);

  const detalle = [];
  let cargadas = antes;
  let muestra = null;
  let proyeccion = null;
  const inicioTotal = Date.now();
  for (const p of pendientes) {
    const ms = insertar(p.b, estado.ancla, p.desde, p.hasta);
    detalle.push({ slug: p.b.slug, desde: p.desde, hasta: p.hasta, citas: p.hasta - p.desde, ms });
    cargadas += p.hasta - p.desde;
    if (!muestra && cargadas - antes >= o.muestra) {
      muestra = { citas: cargadas - antes, ms: Date.now() - inicioTotal };
      proyeccion = evaluarMuestra({
        muestraCitas: muestra.citas,
        muestraMs: muestra.ms,
        objetivo: o.citas,
        yaCargadas: cargadas,
      });
      console.log(proyeccion.mensaje);
      if (proyeccion.codigo === CODIGO_PROYECCION) break;
    }
  }
  const totalMs = proyeccion?.codigo === CODIGO_PROYECCION ? null : Date.now() - inicioTotal;
  if (!muestra) {
    muestra = { citas: cargadas - antes, ms: Date.now() - inicioTotal };
    proyeccion = {
      codigo: 0,
      mensaje: `Faltaban menos citas (${muestra.citas}) que la muestra (${o.muestra}): se cargaron sin proyectar.`,
    };
  }
  const despues = barberias.map(citasDe).reduce((s, x) => s + x, 0);

  const nombre = `${selloLocal()}-volumen-${Math.round(o.citas / 1000)}k`;
  const carpeta = join(RAIZ, 'evidencia/base-de-datos', nombre);
  mkdirSync(carpeta, { recursive: true });
  const datos = {
    objetivo: o.citas,
    barberias: barberias.length,
    ancla: estado.ancla,
    antes,
    despues,
    muestra,
    proyeccion,
    totalMs,
    detalle,
  };
  writeFileSync(join(carpeta, 'crudo.json'), `${JSON.stringify(datos, null, 2)}\n`);
  writeFileSync(join(carpeta, 'resumen.md'), resumenMd(datos));
  spawnSync(
    process.execPath,
    [
      join(RAIZ, 'evidencia/scripts/registrar-entorno.mjs'),
      '--carpeta',
      carpeta,
      '--herramienta',
      'psql',
      '--imagen',
      'postgres:16',
      '--objetivo',
      'db',
      '--comando',
      `semilla/volumen --citas ${o.citas}`,
    ],
    { stdio: 'inherit' },
  );
  console.log(
    `Citas en las barberías volumen-*: ${despues}. Evidencia en evidencia/base-de-datos/${nombre}/`,
  );
  return proyeccion.codigo === CODIGO_PROYECCION ? CODIGO_PROYECCION : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().then(
    (codigo) => {
      process.exitCode = codigo;
    },
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
