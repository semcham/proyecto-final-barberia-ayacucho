#!/usr/bin/env node
// T146 de 009 (US7, fase 7, reescrita el 2026-12-10; ADR-037): evidencia de la demo publicada en la EC2 con Caddy y
// Cloudflare solo DNS. Solo hace lecturas HTTP públicas (HEAD y GET), sin sesión ni datos.
//
//   node evidencia/scripts/evidencia-despliegue.mjs [--dominio ayacuchobarber.shop] [--etiqueta publicacion]
//        [--conectar 127.0.0.1:8443] [--conectar-http 127.0.0.1:8088] [--inseguro] [--sin-dns]
//
// --conectar y --conectar-http envían las solicitudes a otra dirección con el Host y el SNI del dominio (como
// `curl --resolve`): sirven para la verificación local con un Caddy con `tls internal` (T148). --inseguro acepta ese
// certificado local; contra la EC2 no se usa.
//
// Guarda en evidencia/despliegue/<fecha>-<etiqueta>/: resumen.md y cabeceras.json, ya filtrados:
//   - sin set-cookie, sin cf-ray (solo si estaba) y sin cabeceras con tokens o credenciales;
//   - sin IPs públicas: el DNS se resume (cuántos registros A), y cualquier IPv4 pública en un valor se reemplaza.
// La parte de CDN se registra tal cual: sin `cf-cache-status`, "CDN: no cumplida" (decisión del responsable, ADR-037).
//
// Códigos: 0 evidencia guardada (cumpla o no); 1 error.
import { request as pedirHttp } from 'node:http';
import { request as pedirHttps } from 'node:https';
import { resolve4 } from 'node:dns/promises';
import { connect } from 'node:tls';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const PLATAFORMA = fileURLToPath(new URL('../..', import.meta.url));

/** Cabeceras que se guardan; el resto no aporta a la evidencia y podría llevar datos del servidor. */
const CABECERAS_UTILES = [
  'cache-control',
  'content-type',
  'content-encoding',
  'vary',
  'location',
  'server',
  'strict-transport-security',
  'cf-cache-status',
  'x-content-type-options',
  'referrer-policy',
];
const CABECERA_SENSIBLE = /cookie|token|auth|key|secret|session|cf-ray|cf-connecting|x-forwarded|x-real-ip/i;

export function ipv4Publica(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = p;
  const privada =
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127);
  const documentacion = /^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(ip);
  return !privada && !documentacion;
}

/** Reemplaza las IPv4 públicas de un texto por <ip-publica>. */
export function sinIpsPublicas(texto) {
  return String(texto).replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, (ip) =>
    ipv4Publica(ip) ? '<ip-publica>' : ip,
  );
}

/** Solo las cabeceras útiles, sin las sensibles y sin IPs públicas. `cf-ray` se reduce a si estaba o no. */
export function filtrarCabeceras(cabeceras) {
  const salida = {};
  for (const [nombre, valor] of Object.entries(cabeceras)) {
    const clave = nombre.toLowerCase();
    if (CABECERA_SENSIBLE.test(clave) || !CABECERAS_UTILES.includes(clave)) continue;
    salida[clave] = sinIpsPublicas(Array.isArray(valor) ? valor.join(', ') : valor);
  }
  if (Object.keys(cabeceras).some((n) => n.toLowerCase() === 'cf-ray')) salida['cf-ray (presente)'] = 'sí';
  return salida;
}

/** Veredictos de la evidencia, a partir de las respuestas ya filtradas. */
export function evaluar(r, dominio) {
  const conProxyCloudflare =
    Object.values(r).some((x) => x?.cabeceras?.['cf-ray (presente)'] === 'sí') ||
    /cloudflare/i.test(r.raiz?.cabeceras?.server ?? '');
  return [
    ['HTTPS en la raíz (200)', r.raiz?.estado === 200],
    [
      'HTTP → HTTPS (301/308)',
      [301, 308].includes(r.http?.estado) &&
        (r.http?.cabeceras?.location ?? '').startsWith(`https://${dominio}`),
    ],
    [
      'www → raíz (301/308)',
      [301, 308].includes(r.www?.estado) &&
        (r.www?.cabeceras?.location ?? '').startsWith(`https://${dominio}/`),
    ],
    ['Raíz con no-cache', r.raiz?.cabeceras?.['cache-control'] === 'no-cache'],
    [
      'Archivo con hash con caché inmutable',
      /immutable/.test(r.archivo?.cabeceras?.['cache-control'] ?? '') && r.archivo?.estado === 200,
    ],
    ['Archivo con hash comprimido (gzip)', r.archivo?.cabeceras?.['content-encoding'] === 'gzip'],
    ['/api/v1/salud/listo responde listo', r.salud?.estado === 200 && /listo/.test(r.salud?.cuerpo ?? '')],
    ['/version.json con un SHA', /^[0-9a-f]{40}$/.test(r.version?.sha ?? '')],
    ['Cloudflare solo DNS (sin cf-ray ni server: cloudflare)', !conProxyCloudflare],
    ['CDN (cf-cache-status presente)', Boolean(r.archivo?.cabeceras?.['cf-cache-status'])],
  ];
}

function pedir({ https, destino, dominio, ruta, metodo = 'GET', host, inseguro, cabeceras = {} }) {
  const [direccion, puerto] = destino.split(':');
  const modulo = https ? pedirHttps : pedirHttp;
  return new Promise((resolver, rechazar) => {
    const solicitud = modulo(
      {
        host: direccion,
        port: Number(puerto),
        path: ruta,
        method: metodo,
        servername: https ? (host ?? dominio) : undefined,
        rejectUnauthorized: !inseguro,
        headers: { Host: host ?? dominio, 'User-Agent': 'evidencia-despliegue', ...cabeceras },
        timeout: 15_000,
      },
      (respuesta) => {
        const partes = [];
        respuesta.on('data', (p) => partes.push(p));
        respuesta.on('end', () => {
          let cuerpo = Buffer.concat(partes);
          if (respuesta.headers['content-encoding'] === 'gzip' && cuerpo.length) cuerpo = gunzipSync(cuerpo);
          resolver({
            estado: respuesta.statusCode,
            cabeceras: respuesta.headers,
            cuerpo: cuerpo.toString('utf8'),
          });
        });
      },
    );
    solicitud.on('timeout', () => solicitud.destroy(new Error('tiempo agotado')));
    solicitud.on('error', rechazar);
    solicitud.end();
  });
}

function certificado({ destino, dominio, inseguro }) {
  const [direccion, puerto] = destino.split(':');
  return new Promise((resolver, rechazar) => {
    const socket = connect(
      { host: direccion, port: Number(puerto), servername: dominio, rejectUnauthorized: !inseguro },
      () => {
        const c = socket.getPeerCertificate();
        resolver({
          emisor: c.issuer?.O ?? c.issuer?.CN ?? null,
          sujeto: c.subject?.CN ?? null,
          nombres: (c.subjectaltname ?? '').replace(/DNS:/g, '').split(', ').filter(Boolean),
          venceEl: c.valid_to ?? null,
          autorizado: socket.authorized,
        });
        socket.end();
      },
    );
    socket.setTimeout(15_000, () => socket.destroy(new Error('tiempo agotado')));
    socket.on('error', rechazar);
  });
}

function argumentos(argv) {
  const o = { dominio: 'ayacuchobarber.shop', etiqueta: 'publicacion', inseguro: false, dns: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dominio') o.dominio = argv[++i];
    else if (a === '--etiqueta') o.etiqueta = argv[++i];
    else if (a === '--conectar') o.conectar = argv[++i];
    else if (a === '--conectar-http') o.conectarHttp = argv[++i];
    else if (a === '--inseguro') o.inseguro = true;
    else if (a === '--sin-dns') o.dns = false;
    else throw new Error(`Argumento desconocido: ${a}`);
  }
  o.conectar ??= `${o.dominio}:443`;
  o.conectarHttp ??= `${o.dominio}:80`;
  return o;
}

const resumirRespuesta = (r) => ({ estado: r.estado, cabeceras: filtrarCabeceras(r.cabeceras) });

export async function recolectar(o) {
  const base = { dominio: o.dominio, inseguro: o.inseguro, destino: o.conectar, https: true };
  const r = {};
  const raiz = await pedir({ ...base, ruta: '/' });
  r.raiz = resumirRespuesta(raiz);
  const archivo = /(?:src|href)="(\/assets\/[^"]+\.js)"/.exec(raiz.cuerpo)?.[1];
  if (archivo) {
    r.archivo = {
      ruta: archivo,
      ...resumirRespuesta(await pedir({ ...base, ruta: archivo, cabeceras: { 'Accept-Encoding': 'gzip' } })),
    };
  }
  const salud = await pedir({ ...base, ruta: '/api/v1/salud/listo' });
  r.salud = { ...resumirRespuesta(salud), cuerpo: salud.cuerpo.slice(0, 60) };
  const version = await pedir({ ...base, ruta: '/version.json' });
  let sha = null;
  try {
    sha = JSON.parse(version.cuerpo).sha ?? null;
  } catch {
    sha = null;
  }
  r.version = { ...resumirRespuesta(version), sha };
  r.www = resumirRespuesta(await pedir({ ...base, ruta: '/', host: `www.${o.dominio}` }));
  r.http = resumirRespuesta(
    await pedir({ https: false, destino: o.conectarHttp, dominio: o.dominio, ruta: '/', metodo: 'HEAD' }),
  );
  r.certificado = await certificado({ destino: o.conectar, dominio: o.dominio, inseguro: o.inseguro });
  if (o.dns) {
    const contar = async (nombre) => {
      try {
        return (await resolve4(nombre)).length;
      } catch {
        return 0;
      }
    };
    r.dns = { registrosA_raiz: await contar(o.dominio), registrosA_www: await contar(`www.${o.dominio}`) };
  }
  return r;
}

export function resumenMarkdown(r, o, fecha) {
  const veredictos = evaluar(r, o.dominio);
  const filas = veredictos.map(([que, ok]) => `| ${que} | ${ok ? 'cumple' : '**no cumple**'} |`);
  return [
    `# Evidencia de la demo publicada (${o.etiqueta})`,
    '',
    `- Fecha: ${fecha.toISOString()}`,
    `- Dominio: ${o.dominio}${o.conectar === `${o.dominio}:443` ? '' : ' (verificación local: conexión redirigida, certificado local)'}`,
    `- Certificado: emisor ${r.certificado?.emisor ?? 'sin dato'}; nombres ${r.certificado?.nombres?.join(', ') || 'sin dato'}; vence ${r.certificado?.venceEl ?? 'sin dato'}; válido para el sistema: ${r.certificado?.autorizado ? 'sí' : 'no'}`,
    r.dns
      ? `- DNS: ${r.dns.registrosA_raiz} registro(s) A en la raíz y ${r.dns.registrosA_www} en www (las direcciones no se guardan)`
      : '- DNS: no consultado (--sin-dns)',
    `- version.json: ${r.version?.sha ?? 'sin SHA'}`,
    '',
    '| Comprobación | Resultado |',
    '| --- | --- |',
    ...filas,
    '',
    'La CDN no está activa por decisión del responsable (Cloudflare solo DNS, ADR-037): si la última fila dice',
    '"no cumple", es el resultado esperado y se registra así (FR-041, CDN no cumplida).',
    '',
  ].join('\n');
}

async function principal() {
  let o;
  try {
    o = argumentos(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  const fecha = new Date();
  // Hora local del equipo, como las demás carpetas de evidencia (AAAA-MM-DD-HHMM).
  const dos = (n) => String(n).padStart(2, '0');
  const sello = `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}`;
  const carpeta = resolve(PLATAFORMA, 'evidencia', 'despliegue', `${sello}-${o.etiqueta}`);
  let r;
  try {
    r = await recolectar(o);
  } catch (error) {
    console.error(`No se pudo recolectar la evidencia: ${sinIpsPublicas(error.message)}`);
    return 1;
  }
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(join(carpeta, 'cabeceras.json'), `${JSON.stringify(r, null, 2)}\n`);
  const resumen = resumenMarkdown(r, o, fecha);
  writeFileSync(join(carpeta, 'resumen.md'), resumen);
  console.log(resumen);
  console.log(`Evidencia en ${carpeta}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await principal();
}
