#!/usr/bin/env node
// Funcionalidad 009, fase 7 (US7; T142 reescrita el 2026-12-10; ADR-037, vía a): CD por extracción (pull-based) EN LA
// EC2. Lo lanza un temporizador de systemd cada 5 minutos (barberias-actualizador.timer); cada ejecución hace UNA
// comprobación y termina. Ningún flujo de .github/workflows/ despliega ni guarda credenciales (principio XII).
//
// Una ejecución:
//   1. Pide a la API de GitHub la última corrida VERDE (`status=success`) del flujo de la CI en `main` por `push`, con
//      un token de grano fino y de solo lectura (Actions: read; Contents: read si el repositorio es privado).
//   2. Si su SHA es nuevo, comprueba que la corrida tenga el artefacto `frontend-dist` (T141: solo se sube desde main
//      con backend, frontend y herramientas en verde).
//   3. Trae ese SHA a una copia de trabajo propia (ACTUALIZADOR_FUENTE), con checkout en modo detached.
//   4. Ejecuta despliegue-aws/desplegar.sh de ese SHA con DESPLIEGUE_SHA (sin pasarle el token).
//   5. Comprueba que el version.json servido por Nginx tenga ese SHA.
//   6. Registra la publicación en publicaciones.jsonl (SC-010: segundos desde el fin de la corrida verde).
//
// Si algo falla, lo registra (nunca el token), no actualiza la versión publicada registrada y no reintenta el mismo
// SHA: espera la siguiente corrida verde. Lo que ya estaba levantado sigue corriendo si el fallo ocurre antes de
// `docker compose up` (traer el código, validar la configuración o compilar la interfaz).
// Sin token, o con un 401 o un 403: registra el error; tras 3 errores seguidos espera 1 hora entre intentos y lo
// registra una sola vez (análisis M10).
//
// Variables (archivo propio en la EC2, permisos 600, separado del .env; ejemplo en actualizador.env.example):
//   GITHUB_TOKEN_LECTURA, ACTUALIZADOR_REPO (dueño/repositorio), ACTUALIZADOR_FLUJO (plataforma-barberias.yml),
//   ACTUALIZADOR_RAMA (main), ACTUALIZADOR_ARTEFACTO (frontend-dist), ACTUALIZADOR_ESTADO (~/barberias-actualizador),
//   ACTUALIZADOR_FUENTE (~/barberias-fuente), ACTUALIZADOR_URL_VERSION (http://127.0.0.1:8080/version.json),
//   ACTUALIZADOR_API (https://api.github.com).
//   Opcionales: TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID (T145d).
//
// Aviso por Telegram (T145d): tras cada resultado que se registra (publicado, fallido o error), si están las dos
// variables, envía un mensaje corto con el resultado, el SHA corto, el número de corrida, los segundos desde el fin
// de la CI y, si falló, la etapa y el motivo. Nunca incluye tokens, rutas ni contenido del .env. Sin las variables no
// hace nada. Si el envío falla, solo lo anota en el registro del servicio (journald): no cambia el resultado ni el
// código de salida. desplegar.sh no recibe estas variables.
//
// Códigos de salida: 0 sin cambios, publicado o en espera; 1 error (registrado); 2 configuración incompleta.
import { spawn } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ESPERA_TRAS_ERRORES_MS = 60 * 60 * 1000;
export const ERRORES_ANTES_DE_ESPERAR = 3;
const CANDADO_VIEJO_MS = 2 * 60 * 60 * 1000;

/** Configuración a partir del entorno. El token nunca se guarda en el objeto que se registra. */
export function configuracionDesdeEntorno(entorno = process.env) {
  const casa = homedir();
  return {
    token: entorno.GITHUB_TOKEN_LECTURA ?? '',
    repo: entorno.ACTUALIZADOR_REPO ?? '',
    flujo: entorno.ACTUALIZADOR_FLUJO ?? 'plataforma-barberias.yml',
    rama: entorno.ACTUALIZADOR_RAMA ?? 'main',
    artefacto: entorno.ACTUALIZADOR_ARTEFACTO ?? 'frontend-dist',
    estado: entorno.ACTUALIZADOR_ESTADO ?? join(casa, 'barberias-actualizador'),
    fuente: entorno.ACTUALIZADOR_FUENTE ?? join(casa, 'barberias-fuente'),
    urlVersion: entorno.ACTUALIZADOR_URL_VERSION ?? 'http://127.0.0.1:8080/version.json',
    api: (entorno.ACTUALIZADOR_API ?? 'https://api.github.com').replace(/\/+$/, ''),
    telegramToken: entorno.TELEGRAM_BOT_TOKEN ?? '',
    telegramChat: entorno.TELEGRAM_CHAT_ID ?? '',
  };
}

const TITULOS = {
  publicado: 'Despliegue publicado',
  fallido: 'Despliegue fallido',
  'error-api': 'Error del actualizador: API de GitHub',
  'error-autenticacion': 'Error del actualizador: autenticación con GitHub',
};

/**
 * Texto del aviso de Telegram para una línea de publicaciones.jsonl. Solo campos conocidos: el motivo pasa por un
 * filtro que oculta los secretos dados y cualquier ruta absoluta, y se recorta.
 * @param {Record<string, unknown>} linea
 * @param {string[]} [secretos]
 */
export function mensajeTelegram(linea, secretos = []) {
  const limpiar = (texto) => {
    let t = String(texto);
    for (const s of secretos) if (s) t = t.split(s).join('[oculto]');
    return t.replace(/(?:[A-Za-z]:)?(?:[\\/][\w.@~-]+){2,}[\\/]?/g, '[ruta]').slice(0, 200);
  };
  const partes = [TITULOS[linea.resultado] ?? `Actualizador: ${limpiar(linea.resultado)}`];
  if (typeof linea.sha === 'string') partes.push(`SHA: ${linea.sha.slice(0, 7)}`);
  if (Number.isInteger(linea.numero)) partes.push(`Corrida: n.º ${linea.numero}`);
  if (Number.isFinite(linea.segundosDesdeFinCi)) {
    partes.push(`Desde el fin de la CI: ${linea.segundosDesdeFinCi} s`);
  }
  if (linea.etapa) partes.push(`Etapa: ${limpiar(linea.etapa)}`);
  if (linea.motivo) partes.push(`Motivo: ${limpiar(linea.motivo)}`);
  return partes.join('\n');
}

/**
 * Envía el aviso si están TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID. Nunca lanza: un fallo solo se anota con `log`, sin la
 * URL (lleva el token) ni el mensaje de error completo.
 * @returns {Promise<'sin-configurar' | 'enviado' | 'fallido'>}
 */
export async function avisarTelegram(config, linea, pedir, log) {
  if (!config.telegramToken || !config.telegramChat) return 'sin-configurar';
  try {
    const respuesta = await pedir(`https://api.telegram.org/bot${config.telegramToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: config.telegramChat,
        text: mensajeTelegram(linea, [config.telegramToken, config.token]),
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (respuesta.ok) return 'enviado';
    log(`aviso de Telegram no enviado: HTTP ${respuesta.status}`);
  } catch (error) {
    log(`aviso de Telegram no enviado: sin respuesta (${error?.name ?? 'Error'})`);
  }
  return 'fallido';
}

/** Ejecuta un comando sin shell, con la salida en el registro del servicio (journald). Devuelve código y stdout. */
export function ejecutarComando(comando, argumentos, opciones = {}) {
  return new Promise((resolver) => {
    const hijo = spawn(comando, argumentos, {
      cwd: opciones.cwd,
      env: opciones.env,
      stdio: ['ignore', opciones.capturar ? 'pipe' : 'inherit', 'inherit'],
    });
    let salida = '';
    hijo.stdout?.on('data', (parte) => (salida += parte.toString()));
    hijo.on('error', () => resolver({ codigo: 127, salida }));
    hijo.on('close', (codigo) => resolver({ codigo: codigo ?? 1, salida }));
  });
}

function leerJson(ruta, porDefecto) {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    return porDefecto;
  }
}

function escribirAtomico(ruta, texto) {
  const temporal = `${ruta}.${process.pid}.tmp`;
  writeFileSync(temporal, texto, { mode: 0o600 });
  renameSync(temporal, ruta);
}

/** Entorno para git con el token en una cabecera (variables GIT_CONFIG_*), nunca en la URL ni en la línea de órdenes. */
function entornoGit(base, token) {
  const credencial = Buffer.from(`x-access-token:${token}`).toString('base64');
  return {
    ...base,
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
    GIT_CONFIG_VALUE_0: `AUTHORIZATION: basic ${credencial}`,
  };
}

/** Copia del entorno sin los tokens (GitHub y Telegram) ni la configuración de git: es lo que recibe desplegar.sh. */
function entornoSinSecretos(base) {
  const limpio = {};
  for (const [clave, valor] of Object.entries(base)) {
    if (
      clave === 'GITHUB_TOKEN_LECTURA' ||
      clave.startsWith('GIT_CONFIG_') ||
      clave.startsWith('TELEGRAM_')
    ) {
      continue;
    }
    limpio[clave] = valor;
  }
  return limpio;
}

/**
 * Una comprobación completa. Todo lo externo se inyecta para poder probarlo con una API falsa.
 * @param {{
 *   config: ReturnType<typeof configuracionDesdeEntorno>, fetch?: typeof fetch,
 *   ejecutar?: typeof ejecutarComando, ahora?: () => Date, log?: (texto: string) => void,
 *   entorno?: Record<string, string | undefined>
 * }} o
 */
export async function ejecutarActualizacion(o) {
  const c = o.config;
  const pedir = o.fetch ?? fetch;
  const ejecutar = o.ejecutar ?? ejecutarComando;
  const ahora = o.ahora ?? (() => new Date());
  const log = o.log ?? ((texto) => console.log(texto));
  const entorno = o.entorno ?? process.env;

  mkdirSync(c.estado, { recursive: true, mode: 0o700 });
  const rutaEstado = join(c.estado, 'estado.json');
  const rutaPublicaciones = join(c.estado, 'publicaciones.jsonl');
  const rutaCandado = join(c.estado, 'actualizador.lock');

  // Candado: con cron (sin systemd) dos ejecuciones podrían solaparse durante un despliegue largo.
  // Se mide con el reloj real del sistema de archivos (no con `ahora`, que las pruebas simulan).
  if (existsSync(rutaCandado) && Date.now() - statSync(rutaCandado).mtimeMs < CANDADO_VIEJO_MS) {
    log('Otra ejecución del actualizador está en curso: no se hace nada.');
    return { resultado: 'ocupado' };
  }
  writeFileSync(rutaCandado, String(process.pid));
  // Líneas registradas en esta ejecución: se avisan por Telegram al final, sin cambiar el resultado.
  const registradas = [];
  try {
    const resultado = await comprobar();
    for (const linea of registradas) await avisarTelegram(c, linea, pedir, log);
    return resultado;
  } finally {
    rmSync(rutaCandado, { force: true });
  }

  async function comprobar() {
    const estado = leerJson(rutaEstado, {});
    const guardarEstado = () => escribirAtomico(rutaEstado, `${JSON.stringify(estado, null, 2)}\n`);
    const registrar = (entrada) => {
      const linea = { fecha: ahora().toISOString(), ...entrada };
      appendFileSync(rutaPublicaciones, `${JSON.stringify(linea)}\n`, { mode: 0o600 });
      registradas.push(linea);
      log(
        `${linea.resultado}${linea.motivo ? `: ${linea.motivo}` : ''}${linea.sha ? ` (${linea.sha})` : ''}`,
      );
    };

    if (estado.esperaHasta && ahora().getTime() < Date.parse(estado.esperaHasta)) {
      return { resultado: 'en-espera' };
    }

    const errorDeAutenticacion = (motivo) => {
      estado.erroresAutenticacion = (estado.erroresAutenticacion ?? 0) + 1;
      if (estado.erroresAutenticacion >= ERRORES_ANTES_DE_ESPERAR) {
        estado.esperaHasta = new Date(ahora().getTime() + ESPERA_TRAS_ERRORES_MS).toISOString();
      }
      // Se registra cada error hasta el tercero, y en el tercero, que empieza la espera de 1 hora (una sola vez).
      if (estado.erroresAutenticacion <= ERRORES_ANTES_DE_ESPERAR) {
        registrar({
          resultado: 'error-autenticacion',
          motivo:
            estado.erroresAutenticacion === ERRORES_ANTES_DE_ESPERAR
              ? `${motivo}; ${ERRORES_ANTES_DE_ESPERAR} errores seguidos: espera 1 hora entre intentos`
              : motivo,
        });
      }
      guardarEstado();
      return { resultado: 'error-autenticacion', codigo: 1 };
    };

    if (!c.token) return errorDeAutenticacion('sin token (GITHUB_TOKEN_LECTURA vacío)');

    const cabeceras = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${c.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'barberias-actualizador',
    };
    const consultar = async (ruta) => {
      const respuesta = await pedir(`${c.api}${ruta}`, {
        headers: cabeceras,
        signal: AbortSignal.timeout(20_000),
      });
      return { estado: respuesta.status, datos: respuesta.ok ? await respuesta.json() : null };
    };

    let corridas;
    try {
      const parametros = new URLSearchParams({
        branch: c.rama,
        event: 'push',
        status: 'success',
        per_page: '1',
      });
      corridas = await consultar(`/repos/${c.repo}/actions/workflows/${c.flujo}/runs?${parametros}`);
    } catch (error) {
      registrar({ resultado: 'error-api', motivo: `sin respuesta de GitHub (${error.name})` });
      return { resultado: 'error-api', codigo: 1 };
    }
    if (corridas.estado === 401 || corridas.estado === 403) {
      return errorDeAutenticacion(`GitHub respondió ${corridas.estado}`);
    }
    if (corridas.estado !== 200) {
      registrar({ resultado: 'error-api', motivo: `GitHub respondió ${corridas.estado}` });
      return { resultado: 'error-api', codigo: 1 };
    }
    if (estado.erroresAutenticacion || estado.esperaHasta) {
      delete estado.erroresAutenticacion;
      delete estado.esperaHasta;
      guardarEstado();
    }

    const corrida = corridas.datos?.workflow_runs?.[0];
    // Defensa: la consulta ya filtra, pero solo se publica una corrida verde de `push` en la rama configurada.
    if (
      !corrida ||
      corrida.conclusion !== 'success' ||
      corrida.head_branch !== c.rama ||
      corrida.event !== 'push'
    ) {
      return { resultado: 'sin-corrida-verde' };
    }
    const sha = corrida.head_sha;
    if (
      sha === estado.ultimoSha ||
      sha === estado.fallidoSha ||
      (estado.ultimaCorrida && corrida.run_number <= estado.ultimaCorrida)
    ) {
      return { resultado: 'sin-cambios', sha };
    }

    const base = { sha, corrida: corrida.id, numero: corrida.run_number, finCi: corrida.updated_at };
    const fallar = (etapa, motivo) => {
      estado.fallidoSha = sha;
      guardarEstado();
      registrar({ ...base, resultado: 'fallido', etapa, motivo });
      return { resultado: 'fallido', etapa, codigo: 1, sha };
    };

    const artefactos = await consultar(`/repos/${c.repo}/actions/runs/${corrida.id}/artifacts?per_page=100`);
    if (artefactos.estado === 401 || artefactos.estado === 403) {
      return errorDeAutenticacion(`GitHub respondió ${artefactos.estado} al pedir los artefactos`);
    }
    const conArtefacto = (artefactos.datos?.artifacts ?? []).some(
      (a) => a.name === c.artefacto && !a.expired,
    );
    if (artefactos.estado !== 200 || !conArtefacto) {
      return fallar('artefacto', `la corrida no tiene el artefacto ${c.artefacto} (T141)`);
    }

    // Traer el SHA. El token va en una cabecera por variables de entorno de git, no en la URL ni en los argumentos.
    const git = entornoGit(entornoSinSecretos(entorno), c.token);
    const fuente = resolve(c.fuente);
    if (!existsSync(join(fuente, '.git'))) {
      const clon = await ejecutar(
        'git',
        ['clone', '--no-checkout', `https://github.com/${c.repo}.git`, fuente],
        {
          env: git,
        },
      );
      if (clon.codigo !== 0) return fallar('git', `git clone terminó con ${clon.codigo}`);
    }
    for (const argumentos of [
      ['-C', fuente, 'fetch', '--depth', '1', 'origin', sha],
      ['-C', fuente, 'checkout', '--force', '--detach', sha],
    ]) {
      const r = await ejecutar('git', argumentos, { env: git });
      if (r.codigo !== 0) return fallar('git', `git ${argumentos[2]} terminó con ${r.codigo}`);
    }
    const cabeza = await ejecutar('git', ['-C', fuente, 'rev-parse', 'HEAD'], {
      env: entornoSinSecretos(entorno),
      capturar: true,
    });
    if (cabeza.codigo !== 0 || cabeza.salida.trim() !== sha) {
      return fallar('git', 'la copia de trabajo no quedó en el SHA de la corrida verde');
    }

    const plataforma = join(fuente, 'tecnologia', 'plataforma-barberias');
    const despliegue = await ejecutar(
      'bash',
      [join(plataforma, 'despliegue-aws', 'desplegar.sh'), plataforma],
      {
        env: { ...entornoSinSecretos(entorno), DESPLIEGUE_SHA: sha },
      },
    );
    if (despliegue.codigo !== 0) return fallar('desplegar', `desplegar.sh terminó con ${despliegue.codigo}`);

    let servido;
    try {
      const respuesta = await pedir(c.urlVersion, { signal: AbortSignal.timeout(10_000) });
      servido = respuesta.ok ? (await respuesta.json()).sha : `HTTP ${respuesta.status}`;
    } catch (error) {
      servido = `sin respuesta (${error.name})`;
    }
    if (servido !== sha) return fallar('version', `version.json servido: ${String(servido).slice(0, 60)}`);

    const publicado = ahora();
    estado.ultimoSha = sha;
    estado.ultimaCorrida = corrida.run_number;
    delete estado.fallidoSha;
    guardarEstado();
    const segundos = corrida.updated_at
      ? Math.round((publicado.getTime() - Date.parse(corrida.updated_at)) / 1000)
      : null;
    registrar({
      ...base,
      resultado: 'publicado',
      publicado: publicado.toISOString(),
      segundosDesdeFinCi: segundos,
    });
    return { resultado: 'publicado', sha, segundosDesdeFinCi: segundos };
  }
}

async function principal() {
  const config = configuracionDesdeEntorno();
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.repo)) {
    console.error('Falta ACTUALIZADOR_REPO (dueño/repositorio).');
    return 2;
  }
  const r = await ejecutarActualizacion({ config });
  return r.codigo ?? 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await principal();
}
