// T060 de 009 (US2, FR-016): `npm run calidad-web` dentro del contenedor e2e. Lo lanza e2e/calidad-web.sh o .ps1.
//
// 1. Lee de la ENTRADA ESTÁNDAR tres líneas: correo, contraseña y URI otpauth:// del administrador de la plataforma
//    creado para esta corrida. Solo viven en memoria: se pasan por el entorno del proceso hijo de Playwright, nunca por
//    argumentos, nunca a un archivo ni a la salida.
// 2. Ejecuta el proyecto `calidad-web` de Playwright: axe (8 informes) y Lighthouse (8 informes).
// 3. Genera resumen.md en las dos carpetas, con las cifras tal como salieron.
// Termina con el código de Playwright.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { selloAhora } from '../apoyo/sello.mjs';
import { generarResumen, leerAxe, leerLighthouse } from './resumen.mjs';
import { elegirObjetivo } from './objetivo.mjs';
import { writeFileSync } from 'node:fs';

const entrada = process.stdin.isTTY ? '' : readFileSync(0, 'utf8');
const [correo, clave, uri] = entrada.split(/\r?\n/).map((l) => l.trim());
if (!correo || !clave || !uri?.startsWith('otpauth://')) {
  console.error(
    'Faltan las credenciales del administrador de la plataforma en la entrada estándar (usa e2e/calidad-web.sh o .ps1).',
  );
  process.exit(1);
}
const sello = (process.env.E2E_SELLO ||= selloAhora());
// axe mide el mismo objetivo que Lighthouse (lighthouse.mjs, elegirObjetivo): la interfaz construida, no el servidor
// de desarrollo.
const { base } = await elegirObjetivo();

const resultado = spawnSync('npx', ['playwright', 'test', '--project=calidad-web'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    E2E_BASE_URL: base,
    E2E_ADMIN_CORREO: correo,
    E2E_ADMIN_CLAVE: clave,
    E2E_ADMIN_TOTP_URI: uri,
  },
});

const carpetaAxe = `/evidencia/accesibilidad/${sello}`;
const raizLh = '/evidencia/rendimiento-web';
const carpetaLh = existsSync(raizLh) ? readdirSync(raizLh).find((n) => n.startsWith(`${sello}-`)) : undefined;
if (existsSync(carpetaAxe) && carpetaLh) {
  const objetivo = carpetaLh.endsWith('nginx-8080')
    ? 'interfaz de producción (Nginx en el 8080: `preparar-frontend` con `npm run build`; el navegador la abre en http://localhost:8080, puente TCP a http://nginx:8080)'
    : 'vite preview (`vite build` y `vite preview` en el contenedor frontend, puerto 4173; nunca el servidor de desarrollo)';
  const decisiones = existsSync(join(carpetaAxe, 'decisiones.json'))
    ? JSON.parse(readFileSync(join(carpetaAxe, 'decisiones.json'), 'utf8'))
    : {};
  const md = generarResumen({
    axe: leerAxe(carpetaAxe),
    lighthouse: leerLighthouse(join(raizLh, carpetaLh)),
    decisiones,
    objetivo,
    fecha: sello,
  });
  for (const carpeta of [carpetaAxe, join(raizLh, carpetaLh)]) writeFileSync(join(carpeta, 'resumen.md'), md);
  console.log(`resumen.md en ${carpetaAxe} y ${join(raizLh, carpetaLh)}`);
} else {
  console.error('Faltan informes de axe o de Lighthouse: no se generó resumen.md.');
}
process.exit(resultado.status ?? 1);
