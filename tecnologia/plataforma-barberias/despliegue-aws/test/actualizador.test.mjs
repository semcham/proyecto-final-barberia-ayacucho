// T135 de 009 (US7, fase 7, reescrita el 2026-12-10; ADR-037, vía a): el actualizador de la EC2 con una API de GitHub
// falsa y comandos simulados. No usa la red, no ejecuta git ni desplegar.sh y nunca ve un token real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ejecutarActualizacion,
  ERRORES_ANTES_DE_ESPERAR,
  ESPERA_TRAS_ERRORES_MS,
  mensajeTelegram,
} from '../actualizador/actualizar.mjs';

const TOKEN = 'token-de-prueba-que-no-debe-aparecer-0123456789';
const SHA_1 = 'a'.repeat(40);
const SHA_2 = 'b'.repeat(40);

function corrida(extra = {}) {
  return {
    id: 1001,
    run_number: 50,
    head_sha: SHA_1,
    head_branch: 'main',
    event: 'push',
    conclusion: 'success',
    updated_at: '2026-12-11T10:00:00Z',
    ...extra,
  };
}

/** GitHub y Nginx falsos. `version` es lo que sirve /version.json después de desplegar. */
class Mundo {
  constructor() {
    this.corrida = corrida();
    this.estadoRuns = 200;
    this.estadoArtefactos = 200;
    this.artefactos = [{ name: 'frontend-dist', expired: false }];
    this.version = null;
    this.desplegarCodigo = 0;
    this.pedidos = [];
    this.comandos = [];
    this.head = null;
  }

  /** Telegram falso (T145d): 'ok', un código HTTP o 'sin-red'. Guarda cada envío. */
  telegramModo = 'ok';
  telegram = [];

  fetch = async (url, init = {}) => {
    const { hostname, pathname } = new URL(url);
    if (hostname === 'api.telegram.org') {
      this.telegram.push({ url: String(url), metodo: init.method, cuerpo: JSON.parse(init.body) });
      if (this.telegramModo === 'sin-red') throw new TypeError('fetch failed');
      if (this.telegramModo !== 'ok') return new Response('{}', { status: this.telegramModo });
      return Response.json({ ok: true });
    }
    this.pedidos.push({ url: String(url), headers: init.headers ?? {} });
    if (pathname === '/version.json') {
      return this.version ? Response.json({ sha: this.version }) : new Response('no', { status: 404 });
    }
    if (/\/actions\/workflows\/[^/]+\/runs$/.test(pathname)) {
      if (this.estadoRuns !== 200) return new Response('{}', { status: this.estadoRuns });
      return Response.json({ workflow_runs: this.corrida ? [this.corrida] : [] });
    }
    if (/\/actions\/runs\/\d+\/artifacts$/.test(pathname)) {
      if (this.estadoArtefactos !== 200) return new Response('{}', { status: this.estadoArtefactos });
      return Response.json({ artifacts: this.artefactos });
    }
    return new Response('{}', { status: 404 });
  };

  ejecutar = async (comando, argumentos, opciones = {}) => {
    this.comandos.push({ comando, argumentos, env: opciones.env ?? {} });
    if (comando === 'git' && argumentos.includes('checkout')) this.head = argumentos.at(-1);
    if (comando === 'git' && argumentos.includes('rev-parse')) return { codigo: 0, salida: `${this.head}\n` };
    if (comando === 'bash') {
      if (this.desplegarCodigo === 0) this.version = opciones.env.DESPLIEGUE_SHA;
      return { codigo: this.desplegarCodigo, salida: '' };
    }
    return { codigo: 0, salida: '' };
  };
}

function escenario(prueba) {
  return async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'actualizador-'));
    const mundo = new Mundo();
    const registro = [];
    let reloj = new Date('2026-12-11T10:03:00Z');
    const correr = (extra = {}, entornoExtra = {}) =>
      ejecutarActualizacion({
        config: {
          token: TOKEN,
          repo: 'duenio/repositorio',
          flujo: 'plataforma-barberias.yml',
          rama: 'main',
          artefacto: 'frontend-dist',
          estado: join(carpeta, 'estado'),
          fuente: join(carpeta, 'fuente'),
          urlVersion: 'http://127.0.0.1:8080/version.json',
          api: 'https://api.github.prueba',
          ...extra,
        },
        fetch: mundo.fetch,
        ejecutar: mundo.ejecutar,
        ahora: () => reloj,
        log: (t) => registro.push(t),
        entorno: { PATH: '/usr/bin', HOME: '/home/ubuntu', GITHUB_TOKEN_LECTURA: TOKEN, ...entornoExtra },
      });
    const publicaciones = () => {
      const ruta = join(carpeta, 'estado', 'publicaciones.jsonl');
      return existsSync(ruta)
        ? readFileSync(ruta, 'utf8')
            .trim()
            .split('\n')
            .filter(Boolean)
            .map((l) => JSON.parse(l))
        : [];
    };
    const avanzar = (ms) => (reloj = new Date(reloj.getTime() + ms));
    try {
      await prueba({ mundo, correr, publicaciones, registro, carpeta, avanzar });
    } finally {
      rmSync(carpeta, { recursive: true, force: true });
    }
  };
}

test(
  'publica una corrida verde de push en main: checkout del SHA, desplegar.sh y version.json',
  escenario(async ({ mundo, correr, publicaciones }) => {
    const r = await correr();
    assert.equal(r.resultado, 'publicado');
    const [consulta] = mundo.pedidos;
    const url = new URL(consulta.url);
    assert.equal(url.pathname, '/repos/duenio/repositorio/actions/workflows/plataforma-barberias.yml/runs');
    assert.equal(url.searchParams.get('branch'), 'main');
    assert.equal(url.searchParams.get('event'), 'push');
    assert.equal(url.searchParams.get('status'), 'success');
    assert.equal(consulta.headers.Authorization, `Bearer ${TOKEN}`);
    const git = mundo.comandos.filter((c) => c.comando === 'git').map((c) => c.argumentos.slice(2).join(' '));
    assert.ok(git.includes(`fetch --depth 1 origin ${SHA_1}`));
    assert.ok(git.includes(`checkout --force --detach ${SHA_1}`));
    const bash = mundo.comandos.find((c) => c.comando === 'bash');
    assert.match(bash.argumentos[0], /despliegue-aws[\\/]desplegar\.sh$/);
    assert.equal(bash.env.DESPLIEGUE_SHA, SHA_1);
    const [p] = publicaciones();
    assert.equal(p.resultado, 'publicado');
    assert.equal(p.sha, SHA_1);
    assert.equal(p.corrida, 1001);
    assert.equal(p.finCi, '2026-12-11T10:00:00Z');
    assert.equal(p.segundosDesdeFinCi, 180);
  }),
);

test(
  'desplegar.sh no recibe el token; git lo recibe solo en una cabecera por variables de entorno',
  escenario(async ({ mundo, correr }) => {
    await correr();
    const bash = mundo.comandos.find((c) => c.comando === 'bash');
    assert.ok(!JSON.stringify(bash).includes(TOKEN));
    assert.ok(
      !Object.keys(bash.env).some((k) => k === 'GITHUB_TOKEN_LECTURA' || k.startsWith('GIT_CONFIG_')),
    );
    for (const c of mundo.comandos.filter((x) => x.comando === 'git')) {
      assert.ok(!c.argumentos.join(' ').includes(TOKEN), 'el token nunca va en los argumentos');
      assert.ok(!c.argumentos.join(' ').includes('@github.com'), 'ni en la URL');
    }
    const fetchGit = mundo.comandos.find((c) => c.argumentos.includes('fetch'));
    assert.match(fetchGit.env.GIT_CONFIG_VALUE_0, /^AUTHORIZATION: basic /);
    assert.equal(fetchGit.env.GIT_TERMINAL_PROMPT, '0');
  }),
);

test(
  'con el mismo SHA ya publicado no hace nada (ni git ni desplegar.sh ni registro)',
  escenario(async ({ mundo, correr, publicaciones }) => {
    await correr();
    mundo.comandos = [];
    const r = await correr();
    assert.equal(r.resultado, 'sin-cambios');
    assert.deepEqual(mundo.comandos, []);
    assert.equal(publicaciones().length, 1);
  }),
);

for (const [caso, extra] of [
  ['una corrida fallida', { conclusion: 'failure' }],
  ['una corrida de otra rama', { head_branch: 'otra-rama' }],
  ['una corrida de pull_request', { event: 'pull_request' }],
]) {
  test(
    `no publica ${caso} aunque la API la devuelva`,
    escenario(async ({ mundo, correr, publicaciones }) => {
      mundo.corrida = corrida(extra);
      const r = await correr();
      assert.equal(r.resultado, 'sin-corrida-verde');
      assert.deepEqual(mundo.comandos, []);
      assert.deepEqual(publicaciones(), []);
    }),
  );
}

test(
  'una corrida roja en main no publica nada: la última verde ya estaba publicada',
  escenario(async ({ mundo, correr, publicaciones }) => {
    await correr();
    // La CI de SHA_2 terminó en rojo: la consulta (status=success) sigue devolviendo la de SHA_1.
    mundo.comandos = [];
    assert.equal((await correr()).resultado, 'sin-cambios');
    assert.deepEqual(mundo.comandos, []);
    assert.equal(publicaciones().length, 1);
  }),
);

test(
  'no publica una corrida sin el artefacto frontend-dist (T141)',
  escenario(async ({ mundo, correr, publicaciones }) => {
    mundo.artefactos = [{ name: 'cobertura-backend', expired: false }];
    const r = await correr();
    assert.equal(r.resultado, 'fallido');
    assert.equal(r.etapa, 'artefacto');
    assert.deepEqual(mundo.comandos, []);
    assert.equal(publicaciones()[0].resultado, 'fallido');
  }),
);

test(
  'si version.json no coincide con el head_sha: registra el fallo, conserva la versión anterior y no reintenta ese SHA',
  escenario(async ({ mundo, correr, publicaciones }) => {
    await correr();
    mundo.corrida = corrida({ id: 1002, run_number: 51, head_sha: SHA_2 });
    mundo.ejecutar = (
      (original) =>
      async (...a) => {
        const r = await original(...a);
        if (a[0] === 'bash') mundo.version = 'c'.repeat(40);
        return r;
      }
    )(mundo.ejecutar);
    const r = await correr();
    assert.equal(r.resultado, 'fallido');
    assert.equal(r.etapa, 'version');
    mundo.comandos = [];
    assert.equal((await correr()).resultado, 'sin-cambios');
    assert.deepEqual(mundo.comandos, [], 'no reintenta el mismo SHA');
    const [primera, segunda] = publicaciones();
    assert.equal(primera.resultado, 'publicado');
    assert.equal(segunda.resultado, 'fallido');
    assert.equal(segunda.sha, SHA_2);
  }),
);

test(
  'si desplegar.sh falla: registra el fallo y la versión publicada registrada sigue siendo la anterior',
  escenario(async ({ mundo, correr, publicaciones, carpeta }) => {
    await correr();
    mundo.corrida = corrida({ id: 1002, run_number: 51, head_sha: SHA_2 });
    mundo.desplegarCodigo = 1;
    const r = await correr();
    assert.equal(r.resultado, 'fallido');
    assert.equal(r.etapa, 'desplegar');
    const estado = JSON.parse(readFileSync(join(carpeta, 'estado', 'estado.json'), 'utf8'));
    assert.equal(estado.ultimoSha, SHA_1);
    assert.equal(estado.fallidoSha, SHA_2);
    assert.equal(publicaciones().at(-1).resultado, 'fallido');
  }),
);

test(
  'nunca registra el token: ni en publicaciones.jsonl, ni en estado.json, ni en el registro',
  escenario(async ({ mundo, correr, registro, carpeta }) => {
    await correr();
    mundo.corrida = corrida({ id: 1002, run_number: 51, head_sha: SHA_2 });
    mundo.desplegarCodigo = 1;
    await correr();
    mundo.estadoRuns = 401;
    await correr();
    for (const archivo of ['publicaciones.jsonl', 'estado.json']) {
      assert.ok(!readFileSync(join(carpeta, 'estado', archivo), 'utf8').includes(TOKEN), archivo);
    }
    assert.ok(!registro.join('\n').includes(TOKEN));
  }),
);

test(
  'sin token: registra el error y no consulta a GitHub ni publica',
  escenario(async ({ mundo, correr, publicaciones }) => {
    const r = await correr({ token: '' });
    assert.equal(r.resultado, 'error-autenticacion');
    assert.deepEqual(mundo.pedidos, []);
    assert.deepEqual(mundo.comandos, []);
    assert.match(publicaciones()[0].motivo, /sin token/);
  }),
);

for (const estadoHttp of [401, 403]) {
  test(
    `con ${estadoHttp}: registra cada error; al tercero espera 1 hora y lo registra una sola vez`,
    escenario(async ({ mundo, correr, publicaciones, avanzar }) => {
      mundo.estadoRuns = estadoHttp;
      for (let i = 1; i <= ERRORES_ANTES_DE_ESPERAR; i += 1) {
        assert.equal((await correr()).resultado, 'error-autenticacion');
        avanzar(5 * 60 * 1000);
      }
      const errores = publicaciones();
      assert.equal(errores.length, ERRORES_ANTES_DE_ESPERAR);
      assert.match(errores.at(-1).motivo, /espera 1 hora/);
      assert.deepEqual(mundo.comandos, []);

      // Durante la hora de espera no consulta a GitHub.
      const pedidos = mundo.pedidos.length;
      assert.equal((await correr()).resultado, 'en-espera');
      assert.equal(mundo.pedidos.length, pedidos);

      // Pasada la hora, otro error vuelve a esperar sin registrar otra línea.
      avanzar(ESPERA_TRAS_ERRORES_MS);
      assert.equal((await correr()).resultado, 'error-autenticacion');
      assert.equal(publicaciones().length, ERRORES_ANTES_DE_ESPERAR);
      assert.equal((await correr()).resultado, 'en-espera');

      // Con el token corregido, vuelve a publicar y deja de esperar.
      mundo.estadoRuns = 200;
      avanzar(ESPERA_TRAS_ERRORES_MS);
      assert.equal((await correr()).resultado, 'publicado');
    }),
  );
}

// --- T145d: aviso por Telegram (fetch falso, sin red; tokens inventados) ---

const TELEGRAM = { telegramToken: 'telegram-token-inventado-para-pruebas', telegramChat: 'chat-de-prueba' };

/** Comprueba lo común de cada aviso y devuelve su texto. */
function textoDelAviso(envio) {
  assert.equal(envio.metodo, 'POST');
  assert.equal(new URL(envio.url).pathname, `/bot${TELEGRAM.telegramToken}/sendMessage`);
  assert.equal(envio.cuerpo.chat_id, TELEGRAM.telegramChat);
  const texto = envio.cuerpo.text;
  for (const secreto of [TOKEN, TELEGRAM.telegramToken]) assert.ok(!texto.includes(secreto), 'sin tokens');
  assert.doesNotMatch(texto, /\/home\/|barberias-(fuente|secretos|actualizador)|\.env/, 'sin rutas ni .env');
  return texto;
}

test(
  'Telegram: avisa una publicación con el resultado, el SHA corto, la corrida y los segundos desde la CI',
  escenario(async ({ mundo, correr }) => {
    const r = await correr(TELEGRAM);
    assert.equal(r.resultado, 'publicado');
    assert.equal(mundo.telegram.length, 1);
    assert.equal(
      textoDelAviso(mundo.telegram[0]),
      ['Despliegue publicado', 'SHA: aaaaaaa', 'Corrida: n.º 50', 'Desde el fin de la CI: 180 s'].join('\n'),
    );
  }),
);

test(
  'Telegram: avisa un despliegue fallido con la etapa y el motivo',
  escenario(async ({ mundo, correr }) => {
    mundo.desplegarCodigo = 23;
    const r = await correr(TELEGRAM);
    assert.equal(r.resultado, 'fallido');
    assert.equal(
      textoDelAviso(mundo.telegram[0]),
      [
        'Despliegue fallido',
        'SHA: aaaaaaa',
        'Corrida: n.º 50',
        'Etapa: desplegar',
        'Motivo: desplegar.sh terminó con 23',
      ].join('\n'),
    );
  }),
);

test(
  'Telegram: avisa los errores del actualizador (API y autenticación) con su motivo',
  escenario(async ({ mundo, correr }) => {
    mundo.estadoRuns = 500;
    assert.equal((await correr(TELEGRAM)).resultado, 'error-api');
    mundo.estadoRuns = 401;
    assert.equal((await correr(TELEGRAM)).resultado, 'error-autenticacion');
    const [api, autenticacion] = mundo.telegram.map(textoDelAviso);
    assert.equal(api, 'Error del actualizador: API de GitHub\nMotivo: GitHub respondió 500');
    assert.equal(
      autenticacion,
      'Error del actualizador: autenticación con GitHub\nMotivo: GitHub respondió 401',
    );
  }),
);

test(
  'Telegram: sin las dos variables no envía nada y no es un error',
  escenario(async ({ mundo, correr, registro }) => {
    assert.equal((await correr()).resultado, 'publicado');
    mundo.corrida = corrida({ id: 1002, run_number: 51, head_sha: SHA_2 });
    assert.equal((await correr({ telegramToken: TELEGRAM.telegramToken })).resultado, 'publicado');
    mundo.corrida = corrida({ id: 1003, run_number: 52, head_sha: 'c'.repeat(40) });
    assert.equal((await correr({ telegramChat: TELEGRAM.telegramChat })).resultado, 'publicado');
    assert.deepEqual(mundo.telegram, []);
    assert.ok(!registro.join('\n').includes('Telegram'));
  }),
);

for (const modo of [401, 'sin-red']) {
  test(
    `Telegram: un envío fallido (${modo}) solo se anota y no cambia el resultado ni el código`,
    escenario(async ({ mundo, correr, registro, publicaciones }) => {
      mundo.telegramModo = modo;
      const publicado = await correr(TELEGRAM);
      assert.deepEqual(publicado, { resultado: 'publicado', sha: SHA_1, segundosDesdeFinCi: 180 });
      mundo.corrida = corrida({ id: 1002, run_number: 51, head_sha: SHA_2 });
      mundo.desplegarCodigo = 1;
      const fallido = await correr(TELEGRAM);
      assert.deepEqual(fallido, { resultado: 'fallido', etapa: 'desplegar', codigo: 1, sha: SHA_2 });
      assert.equal(mundo.telegram.length, 2, 'lo intentó las dos veces');
      const avisos = registro.filter((t) => t.startsWith('aviso de Telegram no enviado'));
      assert.equal(avisos.length, 2);
      assert.match(avisos[0], modo === 401 ? /HTTP 401$/ : /sin respuesta \(TypeError\)$/);
      assert.ok(!registro.join('\n').includes(TELEGRAM.telegramToken), 'el registro no muestra el token');
      assert.deepEqual(
        publicaciones().map((p) => p.resultado),
        ['publicado', 'fallido'],
        'publicaciones.jsonl no cambia',
      );
    }),
  );
}

test(
  'Telegram: desplegar.sh no recibe TELEGRAM_BOT_TOKEN ni TELEGRAM_CHAT_ID',
  escenario(async ({ mundo, correr }) => {
    await correr(TELEGRAM, {
      TELEGRAM_BOT_TOKEN: TELEGRAM.telegramToken,
      TELEGRAM_CHAT_ID: TELEGRAM.telegramChat,
    });
    for (const c of mundo.comandos) {
      assert.ok(!Object.keys(c.env).some((k) => k.startsWith('TELEGRAM_')), c.comando);
      assert.ok(!JSON.stringify(c.env).includes(TELEGRAM.telegramToken), c.comando);
    }
  }),
);

test('Telegram: el motivo oculta los secretos dados y las rutas absolutas, y se recorta', () => {
  const texto = mensajeTelegram(
    {
      resultado: 'fallido',
      etapa: 'git',
      motivo: `falló en /home/ubuntu/barberias-fuente/x con secreto-xyz; ${'z'.repeat(300)}`,
    },
    ['secreto-xyz'],
  );
  assert.doesNotMatch(texto, /secreto-xyz|\/home\/ubuntu/);
  assert.match(texto, /Motivo: falló en \[ruta\] con \[oculto\]; z+$/);
  assert.ok(texto.split('\n').at(-1).length <= 'Motivo: '.length + 200);
});

test(
  'un candado reciente de otra ejecución hace que no haga nada',
  escenario(async ({ mundo, correr, carpeta }) => {
    await correr();
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(join(carpeta, 'estado'), { recursive: true });
    writeFileSync(join(carpeta, 'estado', 'actualizador.lock'), '1');
    mundo.pedidos = [];
    assert.equal((await correr()).resultado, 'ocupado');
    assert.deepEqual(mundo.pedidos, []);
  }),
);
