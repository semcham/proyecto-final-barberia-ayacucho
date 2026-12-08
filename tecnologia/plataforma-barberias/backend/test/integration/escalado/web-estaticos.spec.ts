import { type AppDePrueba, crearApp } from '../../helpers/app';
import { png } from '../../helpers/comprobantes';
import {
  ARCHIVO_CON_HASH,
  iniciarNginxWeb,
  MARCA_INDEX,
  type NginxWebDePrueba,
} from '../../helpers/nginx-web';
import { cerrarPools } from '../../helpers/test-db';

// T073 de 009 · US4 (FR-021; contracts/nginx-y-publicacion.md §1; despliegue §4.1): el `server` 8080 de Nginx sirve la
// interfaz compilada como en producción, con la misma configuración que Docker Compose (nginx.conf y las dos
// plantillas). Los archivos con hash llevan caché larga e inmutable; la página principal y las rutas de la aplicación,
// sin caché; `/api/` va al mismo `upstream api` que el puerto 80, con los mismos límites del cuerpo.

jest.setTimeout(300_000);

const INMUTABLE = 'public, max-age=31536000, immutable';

describe('Interfaz de producción: Nginx en el 8080 (US4)', () => {
  let instancia: AppDePrueba;
  let nginx: NginxWebDePrueba;

  const pedir = (ruta: string, init: RequestInit = {}) =>
    fetch(`${nginx.url}${ruta}`, { signal: AbortSignal.timeout(10_000), ...init });

  beforeAll(async () => {
    instancia = await crearApp({
      escuchar: true,
      entorno: { INSTANCIA_ID: 'backend-1', PROXIES_CONFIABLES: 'loopback' },
    });
    nginx = await iniciarNginxWeb({ backend: instancia.puerto as number });
  });

  afterAll(async () => {
    await nginx?.cerrar();
    await instancia?.cerrar();
    await cerrarPools();
  });

  it('un archivo con hash de /assets/ responde con caché larga e inmutable', async () => {
    const respuesta = await pedir(ARCHIVO_CON_HASH, { headers: { 'Accept-Encoding': 'identity' } });
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('cache-control')).toBe(INMUTABLE);
    expect(respuesta.headers.get('content-type')).toMatch(/javascript/);
    expect(respuesta.headers.get('content-encoding')).toBeNull();
    expect(await respuesta.text()).toContain('export const valor0');
  });

  it('comprime con gzip si el navegador lo acepta, sin perder la caché inmutable', async () => {
    const respuesta = await pedir(ARCHIVO_CON_HASH, { headers: { 'Accept-Encoding': 'gzip' } });
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('content-encoding')).toBe('gzip');
    expect(respuesta.headers.get('cache-control')).toBe(INMUTABLE);
    expect(respuesta.headers.get('vary') ?? '').toMatch(/Accept-Encoding/i);
  });

  it('un archivo de /assets/ que no existe da 404, no la página principal, y sin caché inmutable', async () => {
    const respuesta = await pedir('/assets/app-noexiste.js');
    expect(respuesta.status).toBe(404);
    expect(respuesta.headers.get('cache-control') ?? '').not.toContain('immutable');
    expect(await respuesta.text()).not.toContain(MARCA_INDEX);
  });

  it.each(['/', '/index.html'])('%s responde con la página principal y no-cache', async (ruta) => {
    const respuesta = await pedir(ruta);
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('cache-control')).toBe('no-cache');
    expect(respuesta.headers.get('content-type')).toMatch(/text\/html/);
    expect(await respuesta.text()).toContain(MARCA_INDEX);
  });

  it.each(['/app/agenda', '/registro', '/b/barberia-demo-centro'])(
    'la ruta de la aplicación %s responde con el index.html y no-cache',
    async (ruta) => {
      const respuesta = await pedir(ruta);
      expect(respuesta.status).toBe(200);
      expect(respuesta.headers.get('cache-control')).toBe('no-cache');
      expect(await respuesta.text()).toContain(MARCA_INDEX);
    },
  );

  it.each(['/favicon.svg', '/robots.txt'])('%s responde con caché corta (no inmutable)', async (ruta) => {
    const respuesta = await pedir(ruta);
    expect(respuesta.status).toBe(200);
    const cache = respuesta.headers.get('cache-control') ?? '';
    expect(cache).not.toContain('immutable');
    const maxAge = Number(/max-age=(\d+)/.exec(cache)?.[1]);
    expect(maxAge).toBeGreaterThan(0);
    expect(maxAge).toBeLessThanOrEqual(86_400);
  });

  it('/api/v1/salud/listo pasa al upstream api (la responde la aplicación, con su X-Instancia)', async () => {
    const respuesta = await pedir('/api/v1/salud/listo');
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('x-instancia')).toBe('backend-1');
    expect(await respuesta.json()).toEqual({ estado: 'listo' });
    expect(respuesta.headers.get('cache-control') ?? '').not.toContain('immutable');
  });

  it('no revela la versión de Nginx (server_tokens off)', async () => {
    const respuesta = await pedir('/');
    expect(respuesta.headers.get('server') ?? '').not.toMatch(/\d/);
  });

  it('/api/ tiene los mismos límites del cuerpo que el puerto 80: 16 KB en general y 6 MB en las subidas', async () => {
    // 20 KB en una ruta cualquiera: lo corta Nginx.
    const general = await pedir('/api/v1/citas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ relleno: 'x'.repeat(20 * 1024) }),
    });
    expect(general.status).toBe(413);

    const formulario = (bytes: number) => {
      const datos = new FormData();
      datos.append('archivo', new Blob([png(bytes)]), 'qr.png');
      return datos;
    };
    const subidas: [string, string][] = [
      ['PUT', '/api/v1/barberia/adelanto/qr'],
      ['POST', `/api/v1/citas/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}/adelanto/pago`],
      ['POST', `/api/v1/suscripcion/pagos/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}/comprobante`],
    ];
    for (const [method, ruta] of subidas) {
      // 7 MB: lo corta Nginx. 1 MB: pasa Nginx y la aplicación responde (401, sin sesión).
      const grande = await pedir(ruta, {
        method,
        body: formulario(7 * 1024 * 1024),
        signal: AbortSignal.timeout(30_000),
      });
      expect({ ruta, estado: grande.status }).toEqual({ ruta, estado: 413 });
      const mediano = await pedir(ruta, {
        method,
        body: formulario(1024 * 1024),
        signal: AbortSignal.timeout(30_000),
      });
      expect({ ruta, estado: mediano.status }).toEqual({ ruta, estado: 401 });
    }
  });
});
