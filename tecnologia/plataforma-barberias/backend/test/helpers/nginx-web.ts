import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GenericContainer, type StartedTestContainer, TestContainers, Wait } from 'testcontainers';
import { IMAGEN_NGINX } from './nginx';

/**
 * T072 de 009 (US4, FR-021): Nginx con **la misma configuración** que Docker Compose para la interfaz de producción:
 * `nginx/nginx.conf`, `nginx/templates/default.conf.template` (el `upstream api` y el puerto 80) y
 * `nginx/templates/web.conf.template` (el `server` del 8080). Sigue el patrón de `test/helpers/nginx.ts`.
 *
 * En lugar del volumen `frontend-dist`, copia un `dist` de prueba con un `index.html`, un archivo con hash en
 * `assets/` y los dos archivos de la raíz (`favicon.svg` y `robots.txt`). `BACKEND_1` y `BACKEND_2` apuntan a la misma
 * instancia de la aplicación que corre en este proceso (expuesta con `TestContainers.exposeHostPorts`).
 */

const RAIZ_NGINX = join(__dirname, '..', '..', '..', 'nginx');

/** Marca del `index.html` de prueba: así se reconoce que una ruta respondió con la página principal. */
export const MARCA_INDEX = 'index-de-prueba-web-estaticos';
/** Archivo con hash del `dist` de prueba, con el formato de Vite (`assets/<nombre>-<hash>.js`). */
export const ARCHIVO_CON_HASH = '/assets/app-3f9a1c2b.js';

/** JavaScript de prueba de unos 8 KB: más que el mínimo de gzip, para que la compresión se note. */
const JS_DE_PRUEBA = Array.from(
  { length: 200 },
  (_, i) => `export const valor${i} = 'contenido repetido para comprimir ${i}';`,
).join('\n');

export interface NginxWebDePrueba {
  /** URL base del `server` 8080 publicada en el equipo, p. ej. `http://localhost:49160`. */
  url: string;
  cerrar(): Promise<void>;
}

function crearDistDePrueba(): string {
  const dist = mkdtempSync(join(tmpdir(), 'dist-web-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(
    join(dist, 'index.html'),
    `<!doctype html><html lang="es"><head><meta charset="UTF-8" /><title>${MARCA_INDEX}</title>` +
      `<script type="module" src="${ARCHIVO_CON_HASH}"></script></head><body><div id="root"></div></body></html>\n`,
  );
  writeFileSync(join(dist, ARCHIVO_CON_HASH.slice(1)), `${JS_DE_PRUEBA}\n`);
  writeFileSync(
    join(dist, 'favicon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>\n',
  );
  writeFileSync(join(dist, 'robots.txt'), 'User-agent: *\nDisallow: /app\nDisallow: /activar\n');
  return dist;
}

export async function iniciarNginxWeb(opciones: { backend: number }): Promise<NginxWebDePrueba> {
  const plantillaWeb = join(RAIZ_NGINX, 'templates', 'web.conf.template');
  if (!existsSync(plantillaWeb)) {
    throw new Error(
      'Falta nginx/templates/web.conf.template: no hay server 8080 para la interfaz de producción.',
    );
  }
  const dist = crearDistDePrueba();
  await TestContainers.exposeHostPorts(opciones.backend);
  const destino = `host.testcontainers.internal:${opciones.backend}`;
  let contenedor: StartedTestContainer;
  try {
    contenedor = await new GenericContainer(IMAGEN_NGINX)
      .withCopyFilesToContainer([
        { source: join(RAIZ_NGINX, 'nginx.conf'), target: '/etc/nginx/nginx.conf' },
        {
          source: join(RAIZ_NGINX, 'templates', 'default.conf.template'),
          target: '/etc/nginx/templates/default.conf.template',
        },
        { source: plantillaWeb, target: '/etc/nginx/templates/web.conf.template' },
      ])
      .withCopyDirectoriesToContainer([{ source: dist, target: '/usr/share/nginx/html' }])
      .withEnvironment({ BACKEND_1: destino, BACKEND_2: destino })
      .withExposedPorts(80, 8080)
      .withWaitStrategy(Wait.forHttp('/nginx-salud', 80).forStatusCode(200))
      .start();
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
  const url = `http://${contenedor.getHost()}:${contenedor.getMappedPort(8080)}`;
  return {
    url,
    async cerrar() {
      await contenedor.stop();
    },
  };
}
