// T030 de 009 (research R01, análisis M2): `registrar-entorno` escribe entorno.json solo con variables de una lista
// blanca, leídas una por una; toma el SHA de git o de EVIDENCIA_GIT_SHA, y si no hay ninguno dice "desconocido"; con
// el proyecto por defecto del responsable termina con el código 6 sin hacer nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LISTA_BLANCA, construirEntorno, leerGit } from '../registrar-entorno.mjs';

const CLI = fileURLToPath(new URL('../registrar-entorno.mjs', import.meta.url));

/** Un contenedor falso que respondería cualquier variable, también las sensibles, si se le preguntara. */
function contenedorFalso() {
  const preguntadas = [];
  const valores = {
    PUBLICO_LIMITE_POR_MINUTO: '100000',
    CACHE_CATALOGO_ACTIVA: 'true',
    INSTANCIA_ID: 'backend-1',
    JWT_PRIVATE_KEY: 'CLAVE-SECRETA-NO-DEBE-SALIR',
    INTENTOS_SAL_IP: 'SAL-SECRETA-NO-DEBE-SALIR',
  };
  return {
    preguntadas,
    leerVariable(nombre) {
      preguntadas.push(nombre);
      return valores[nombre];
    },
  };
}

const BASE = {
  comando: './carga/medir.sh reserva',
  proyecto: 'barberias-verificacion',
  equipo: { cpu: 'cpu de prueba', nucleos: 8, memoriaGB: 3.7, cargaPromedio: [0, 0, 0], so: 'linux' },
  herramienta: { nombre: 'k6', version: '2.4.0', imagen: 'grafana/k6:2.4.0' },
  objetivo: 'nginx:80',
  git: { sha: 'abc123', sucio: false },
  ahora: new Date('2026-12-07T10:00:00-05:00'),
};

test('la lista blanca es la de la tarea y no tiene nada sensible', () => {
  assert.deepEqual([...LISTA_BLANCA].sort(), [
    'CACHE_CATALOGO_ACTIVA',
    'CACHE_HORARIOS_ACTIVA',
    'DB_POOL_APP_MAX',
    'DB_POOL_PUBLICO_MAX',
    'IA_FALSO_MODO',
    'IA_PROVEEDOR',
    'INSTANCIA_ID',
    'PUBLICO_LIMITE_POR_MINUTO',
  ]);
  for (const nombre of LISTA_BLANCA) assert.doesNotMatch(nombre, /KEY|SAL|SECRET|PASSWORD|TOKEN|LLAVE|CLAVE/);
});

test('solo pregunta y escribe variables de la lista blanca: una sensible no aparece', () => {
  const c = contenedorFalso();
  const e = construirEntorno({ ...BASE, leerVariable: c.leerVariable });
  assert.deepEqual([...c.preguntadas].sort(), [...LISTA_BLANCA].sort());
  for (const clave of Object.keys(e.configuracion)) assert.ok(LISTA_BLANCA.includes(clave), clave);
  const texto = JSON.stringify(e);
  assert.doesNotMatch(texto, /JWT_PRIVATE_KEY|INTENTOS_SAL_IP|NO-DEBE-SALIR/);
  assert.equal(e.configuracion.PUBLICO_LIMITE_POR_MINUTO, '100000');
  assert.equal(
    e.configuracion.CACHE_HORARIOS_ACTIVA,
    null,
    'una variable sin valor queda en null, no se inventa',
  );
});

test('entorno.json tiene la forma del data-model', () => {
  const e = construirEntorno({ ...BASE, leerVariable: contenedorFalso().leerVariable });
  assert.deepEqual(Object.keys(e).sort(), [
    'comando',
    'configuracion',
    'equipo',
    'fecha',
    'git',
    'herramienta',
    'objetivo',
    'proyecto',
  ]);
  assert.match(e.fecha, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(e.proyecto, 'barberias-verificacion');
});

test('sin .git toma el SHA de EVIDENCIA_GIT_SHA', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'sin-git-'));
  try {
    const git = leerGit({ cwd: carpeta, entorno: { EVIDENCIA_GIT_SHA: 'f00dcafe1234' } });
    assert.equal(git.sha, 'f00dcafe1234');
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('sin .git y sin EVIDENCIA_GIT_SHA escribe "desconocido" y nunca inventa uno', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'sin-git-'));
  try {
    const git = leerGit({ cwd: carpeta, entorno: {} });
    assert.equal(git.sha, 'desconocido');
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test('con el proyecto por defecto del responsable, o sin proyecto, termina con el código 6 sin escribir nada', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'entorno-'));
  try {
    for (const proyecto of ['plataforma-barberias', '']) {
      const env = { ...process.env, COMPOSE_PROJECT_NAME: proyecto };
      const r = spawnSync(process.execPath, [CLI, '--carpeta', carpeta, '--herramienta', 'k6'], {
        env,
        encoding: 'utf8',
      });
      assert.equal(r.status, 6, `${proyecto}: ${r.stderr}`);
      assert.equal(existsSync(join(carpeta, 'entorno.json')), false);
    }
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});
