// T115 de 009 (US5; research R07, análisis C2): `revisar-superusuario` falla si `postgres` aparece como usuario de
// conexión (`-U postgres`, `postgres://postgres:`, `PGUSER=postgres`) en un archivo que no sea el simulacro
// (`evidencia/scripts/simulacro-respaldo.*`), `docker-compose.yml` (servicio `db`) o `db/init/`. Las excepciones
// anteriores a 009 están en una lista cerrada, archivo por archivo, con su motivo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EXCEPCIONES_PREVIAS, buscarUsos, permitido } from '../revisar-superusuario.mjs';

const CLI = fileURLToPath(new URL('../revisar-superusuario.mjs', import.meta.url));

test('detecta las tres formas de conectarse como postgres', () => {
  for (const linea of [
    'docker compose exec db psql -U postgres -d barberias',
    'const url = "postgres://postgres:clave@db:5432/barberias";',
    'PGUSER=postgres psql',
  ]) {
    assert.equal(buscarUsos(linea).length, 1, linea);
  }
});

test('no confunde la imagen, el nombre de la base ni los roles de la aplicación', () => {
  for (const linea of [
    'image: postgres:16',
    'postgres://barberias_app:barberias_app_dev@db:5432/barberias',
    'PostgreSQL 16 con RLS',
    'psql -U barberias_app',
  ]) {
    assert.deepEqual(buscarUsos(linea), [], linea);
  }
});

test('permite el simulacro, docker-compose.yml y db/init, y nada más fuera de la lista cerrada', () => {
  assert.equal(permitido('evidencia/scripts/simulacro-respaldo.sh'), true);
  assert.equal(permitido('evidencia/scripts/simulacro-respaldo.ps1'), true);
  assert.equal(permitido('docker-compose.yml'), true);
  assert.equal(permitido('db/init/01-roles.sql'), true);
  assert.equal(permitido('semilla/volumen.mjs'), false);
  assert.equal(permitido('semilla/volumen.sql'), false);
  assert.equal(permitido('evidencia/scripts/pool.mjs'), false);
  assert.equal(permitido('backend/src/shared/persistence/database.ts'), false);
  assert.equal(permitido('docker-compose.medicion.yml'), false);
});

test('las excepciones previas son archivos concretos con su motivo, nunca carpetas ni comodines', () => {
  assert.ok(EXCEPCIONES_PREVIAS.length > 0);
  for (const e of EXCEPCIONES_PREVIAS) {
    assert.match(e.archivo, /\.[a-z]+$/, e.archivo);
    assert.doesNotMatch(e.archivo, /[*?]/);
    assert.ok(e.motivo.length > 20, `motivo de ${e.archivo}`);
    assert.equal(permitido(e.archivo), true);
  }
});

function repositorio(archivos) {
  const raiz = mkdtempSync(join(tmpdir(), 'superusuario-'));
  for (const [ruta, contenido] of Object.entries(archivos)) {
    mkdirSync(join(raiz, ruta, '..'), { recursive: true });
    writeFileSync(join(raiz, ruta), contenido);
  }
  return raiz;
}

function revisar(raiz) {
  return spawnSync(process.execPath, [CLI, '--raiz', raiz], { encoding: 'utf8' });
}

test('falla (código 1) si un archivo nuevo se conecta como postgres, y nombra el archivo y la línea', () => {
  const raiz = repositorio({
    'evidencia/scripts/simulacro-respaldo.sh':
      'docker compose exec -T db pg_dump -U postgres -Fc barberias\n',
    'semilla/volumen.sh': 'echo hola\nPGUSER=postgres psql\n',
  });
  try {
    const r = revisar(raiz);
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /semilla\/volumen\.sh:2/);
    assert.doesNotMatch(r.stderr, /simulacro-respaldo/);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('pasa (código 0) con el simulacro y sin otros usos', () => {
  const raiz = repositorio({
    'evidencia/scripts/simulacro-respaldo.sh':
      'docker compose exec -T db pg_dump -U postgres -Fc barberias\n',
    'evidencia/scripts/simulacro-respaldo.ps1': 'docker compose exec -T db pg_restore -U postgres -d x\n',
    'docker-compose.yml': 'test: ["CMD-SHELL", "pg_isready -U postgres -d barberias"]\n',
    'semilla/volumen.sql': "SELECT set_config('app.tenant_id', :'tenant', true);\n",
    'node_modules/x/index.js': 'postgres://postgres:x@h/db\n',
  });
  try {
    const r = revisar(raiz);
    assert.equal(r.status, 0, r.stderr);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});
