import { request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GenericContainer, type StartedTestContainer, TestContainers, Wait } from 'testcontainers';
import { IMAGEN_NGINX } from './nginx';

/**
 * T131 de 009 (US7, fase 7, reescrita el 2026-12-10; ADR-037): Nginx con la configuración **de la EC2**: las mismas
 * plantillas que Docker Compose (`nginx/nginx.conf`, `default.conf.template` y `web.conf.template`) más el override
 * `despliegue-aws/nginx/web.ec2.conf.template` (IP real detrás de Caddy y Host reservados), con un `dist` de prueba.
 *
 * Simula Caddy: el cliente de la prueba hace de proxy de confianza. `IP_PROXY_CONFIABLE` es la dirección con la que
 * Nginx ve llegar al cliente de la prueba (la puerta del puente de Docker, como 172.28.0.1 en la EC2); la prueba la
 * averigua antes con la configuración sin override. Con otra dirección, X-Forwarded-For se ignora.
 * `BACKEND_1` y `BACKEND_2` apuntan a las instancias que corren en este proceso (túnel de Testcontainers).
 *
 * Fase 8 (T156): el mismo override trae el server del subdominio por barbería; `pedirConHost` con
 * `Host: <slug>.ayacuchobarber.shop` lo ejercita sin DNS ni certificado.
 */

const RAIZ = join(__dirname, '..', '..', '..');
const RAIZ_NGINX = join(RAIZ, 'nginx');
export const OVERRIDE_EC2 = join(RAIZ, 'despliegue-aws', 'nginx', 'web.ec2.conf.template');
export const DOMINIO_DE_PRUEBA = 'ayacuchobarber.shop';
export const MARCA_INDEX_PUBLICACION = 'index-de-prueba-publicacion';
export const ARCHIVO_CON_HASH_PUBLICACION = '/assets/app-5e1d2c3b.js';

export interface NginxPublicacionDePrueba {
  url: string;
  puerto: number;
  host: string;
  registros(): Promise<string>;
  cerrar(): Promise<void>;
}

function crearDist(): string {
  const dist = mkdtempSync(join(tmpdir(), 'dist-publicacion-'));
  mkdirSync(join(dist, 'assets'));
  writeFileSync(
    join(dist, 'index.html'),
    `<!doctype html><html lang="es"><head><title>${MARCA_INDEX_PUBLICACION}</title></head><body></body></html>\n`,
  );
  writeFileSync(join(dist, ARCHIVO_CON_HASH_PUBLICACION.slice(1)), 'export const x = 1;\n');
  return dist;
}

/**
 * @param opciones.backends puertos de las dos instancias en proceso.
 * @param opciones.ipProxyConfiable dirección o CIDR de confianza para `set_real_ip_from`.
 * @param opciones.conOverride `false` levanta la configuración de hoy, sin el override de la EC2 (para confirmar el
 *   hallazgo de 04-pruebas §5.6).
 */
export async function iniciarNginxPublicacion(opciones: {
  backends: [number, number];
  ipProxyConfiable: string;
  conOverride?: boolean;
}): Promise<NginxPublicacionDePrueba> {
  const [puerto1, puerto2] = opciones.backends;
  await TestContainers.exposeHostPorts(puerto1, puerto2);
  const dist = crearDist();
  const archivos = [
    { source: join(RAIZ_NGINX, 'nginx.conf'), target: '/etc/nginx/nginx.conf' },
    {
      source: join(RAIZ_NGINX, 'templates', 'default.conf.template'),
      target: '/etc/nginx/templates/default.conf.template',
    },
    {
      source: join(RAIZ_NGINX, 'templates', 'web.conf.template'),
      target: '/etc/nginx/templates/web.conf.template',
    },
  ];
  if (opciones.conOverride !== false) {
    // El mismo nombre de destino que monta docker-compose.aws.yml.
    archivos.push({ source: OVERRIDE_EC2, target: '/etc/nginx/templates/web.ec2.conf.template' });
  }
  let contenedor: StartedTestContainer;
  try {
    contenedor = await new GenericContainer(IMAGEN_NGINX)
      .withCopyFilesToContainer(archivos)
      .withCopyDirectoriesToContainer([{ source: dist, target: '/usr/share/nginx/html' }])
      .withEnvironment({
        BACKEND_1: `host.testcontainers.internal:${puerto1}`,
        BACKEND_2: `host.testcontainers.internal:${puerto2}`,
        IP_PROXY_CONFIABLE: opciones.ipProxyConfiable,
        DOMINIO_PUBLICO: DOMINIO_DE_PRUEBA,
        // Fase 8 (T158): el mismo dominio con los puntos escapados, como en docker-compose.aws.yml.
        DOMINIO_PUBLICO_REGEX: DOMINIO_DE_PRUEBA.replace(/\./g, '\\.'),
      })
      .withExposedPorts(80, 8080)
      .withWaitStrategy(Wait.forHttp('/nginx-salud', 80).forStatusCode(200))
      .start();
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
  const host = contenedor.getHost();
  const puerto = contenedor.getMappedPort(8080);
  return {
    url: `http://${host}:${puerto}`,
    puerto,
    host,
    async registros() {
      const flujo = await contenedor.logs();
      return new Promise<string>((resolver) => {
        let texto = '';
        flujo.on('data', (parte: Buffer | string) => (texto += parte.toString()));
        setTimeout(() => {
          flujo.destroy();
          resolver(texto);
        }, 300);
      });
    },
    async cerrar() {
      await contenedor.stop();
    },
  };
}

export interface RespuestaCruda {
  estado: number;
  cabeceras: Record<string, string | string[] | undefined>;
  cuerpo: string;
}

/**
 * Solicitud HTTP con un `Host` elegido (fetch no permite cambiarlo) y sin seguir redirecciones, como Caddy al
 * reenviar a Nginx.
 */
export function pedirConHost(
  nginx: NginxPublicacionDePrueba,
  ruta: string,
  opciones: { host?: string; cabeceras?: Record<string, string>; metodo?: string; cuerpo?: string } = {},
): Promise<RespuestaCruda> {
  return new Promise((resolver, rechazar) => {
    const solicitud = request(
      {
        host: nginx.host,
        port: nginx.puerto,
        path: ruta,
        method: opciones.metodo ?? 'GET',
        headers: { Host: opciones.host ?? DOMINIO_DE_PRUEBA, ...(opciones.cabeceras ?? {}) },
        timeout: 10_000,
      },
      (respuesta) => {
        let cuerpo = '';
        respuesta.setEncoding('utf8');
        respuesta.on('data', (parte: string) => (cuerpo += parte));
        respuesta.on('end', () =>
          resolver({ estado: respuesta.statusCode ?? 0, cabeceras: respuesta.headers, cuerpo }),
        );
      },
    );
    solicitud.on('timeout', () => solicitud.destroy(new Error('tiempo agotado')));
    solicitud.on('error', rechazar);
    if (opciones.cuerpo) solicitud.write(opciones.cuerpo);
    solicitud.end();
  });
}
