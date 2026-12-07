// T049 y T052 de 009 (US2): ejecuta los 5 recorridos y, pasen o no, genera el informe filtrado que se versiona.
// Devuelve el código de Playwright. Se usa dentro del contenedor `e2e` (docker compose --profile e2e run --rm e2e).
import { spawnSync } from 'node:child_process';
import { selloAhora } from './apoyo/sello.mjs';
import { escribirInformeFiltrado } from './informe-filtrado.mjs';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const sello = (process.env.E2E_SELLO ??= selloAhora());
const raiz = process.env.E2E_EVIDENCIA ?? '/evidencia/e2e';

const resultado = spawnSync('npx', ['playwright', 'test', '--project=recorridos', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});
const crudo = join(raiz, 'no-versionado', sello, 'crudo.json');
if (existsSync(crudo)) {
  console.log(`Informe filtrado: ${escribirInformeFiltrado({ crudo, destino: raiz, sello })}`);
} else {
  console.error(`No se generó ${crudo}: no hay informe filtrado de esta corrida.`);
}
process.exit(resultado.status ?? 1);
