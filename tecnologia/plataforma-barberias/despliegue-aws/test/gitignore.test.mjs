// T133 de 009 (US7, fase 7, reescrita el 2026-12-10; ADR-037): los secretos de la demo publicada nunca entran a git y
// los ejemplos sí. Usa `git check-ignore` (sin -v para no depender del formato), desde tecnologia/plataforma-barberias/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLATAFORMA = fileURLToPath(new URL('../..', import.meta.url));

/** true si git ignora la ruta (código 0 de check-ignore), false si no (código 1). */
function ignorada(ruta) {
  const r = spawnSync('git', ['check-ignore', '-q', '--no-index', ruta], { cwd: PLATAFORMA });
  assert.ok(r.status === 0 || r.status === 1, `git check-ignore falló con ${r.status}: ${r.stderr}`);
  return r.status === 0;
}

const IGNORADAS = [
  '.env',
  'despliegue-aws/aws.env',
  'despliegue-aws/actualizador/actualizador.env',
  'despliegue-aws/secretos/token',
  'despliegue-aws/cuentas-publicadas.json',
  'cuentas-publicadas.json',
  'semilla/cuentas-publicadas.json',
];

const VERSIONADAS = [
  '.env.example',
  'despliegue-aws/aws.env.example',
  'despliegue-aws/actualizador/actualizador.env.example',
  'despliegue-aws/cuentas-publicadas.example.json',
  'despliegue-aws/Caddyfile',
  'despliegue-aws/Caddyfile.comodin.example',
  'despliegue-aws/docker-compose.aws.yml',
  'despliegue-aws/desplegar.sh',
  'despliegue-aws/nginx/web.ec2.conf.template',
];

for (const ruta of IGNORADAS) {
  test(`git ignora ${ruta}`, () => assert.equal(ignorada(ruta), true));
}

for (const ruta of VERSIONADAS) {
  test(`git NO ignora ${ruta}`, () => assert.equal(ignorada(ruta), false));
}
