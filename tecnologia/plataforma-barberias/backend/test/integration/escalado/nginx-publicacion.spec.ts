import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Publica } from '../../../src/host/solicitud';
import { type AppDePrueba, crearApp } from '../../helpers/app';
import { sembrarBarberia } from '../../helpers/fixtures';
import {
  ARCHIVO_CON_HASH_PUBLICACION,
  DOMINIO_DE_PRUEBA,
  iniciarNginxPublicacion,
  MARCA_INDEX_PUBLICACION,
  type NginxPublicacionDePrueba,
  pedirConHost,
} from '../../helpers/nginx-publicacion';
import { cerrarPools } from '../../helpers/test-db';

// T132 de 009 (US7, fase 7, reescrita el 2026-12-10; ADR-037; docs/05-gestion/04-pruebas.md §5.6): la IP real del
// visitante detrás de Caddy en la EC2.
//
// 1. Confirma el hallazgo con la configuración de hoy (sin set_real_ip_from): dos visitantes distintos detrás del proxy
//    llegan al backend con la misma IP y comparten el contador de intentos de inicio de sesión (cuenta + IP, EQ-12).
// 2. Con el override de la EC2 (despliegue-aws/nginx/web.ec2.conf.template): desde el proxy de confianza, el backend ve
//    la IP de X-Forwarded-For (la última no confiable de la cadena) y dos IP no comparten el contador; desde otra
//    dirección, X-Forwarded-For se ignora. Los Host reservados redirigen a la raíz y la interfaz sigue igual.
//
// El cliente de la prueba hace de Caddy. La dirección con la que Nginx lo ve (la puerta del puente de Docker, como
// 172.28.0.1 en la EC2) se averigua con la configuración de hoy y se usa como IP_PROXY_CONFIABLE.

jest.setTimeout(300_000);

/** Ruta solo de prueba: la IP que la aplicación usa para límites y auditoría (`req.ip`). */
@Controller('prueba-ip')
class IpDePruebaController {
  @Get()
  @Publica()
  ip(@Req() solicitud: Request) {
    return { ip: solicitud.ip };
  }
}

const VISITANTE_A = '203.0.113.7';
const VISITANTE_B = '198.51.100.8';
const INMUTABLE = 'public, max-age=31536000, immutable';

describe('Publicación en la EC2: IP real detrás de Caddy y Host reservados (US7)', () => {
  let instancias: [AppDePrueba, AppDePrueba];
  let sinOverride: NginxPublicacionDePrueba;
  let confiable: NginxPublicacionDePrueba;
  let noConfiable: NginxPublicacionDePrueba;
  /** Dirección con la que Nginx ve al cliente de la prueba (como la puerta del puente en la EC2). */
  let ipDelProxy: string;

  const levantar = (indice: 0 | 1) =>
    crearApp({
      escuchar: true,
      controladoresExtra: [IpDePruebaController],
      entorno: { INSTANCIA_ID: `backend-${indice + 1}`, PROXIES_CONFIABLES: 'loopback' },
    });

  const ipVista = async (nginx: NginxPublicacionDePrueba, xff?: string) => {
    const r = await pedirConHost(nginx, '/api/v1/prueba-ip', {
      cabeceras: xff ? { 'X-Forwarded-For': xff } : {},
    });
    expect(r.estado).toBe(200);
    return (JSON.parse(r.cuerpo) as { ip: string }).ip.replace(/^::ffff:/, '');
  };

  const ingresar = (nginx: NginxPublicacionDePrueba, xff: string, correo: string, contrasena: string) =>
    pedirConHost(nginx, '/api/v1/auth/login', {
      metodo: 'POST',
      cabeceras: { 'X-Forwarded-For': xff, 'Content-Type': 'application/json' },
      cuerpo: JSON.stringify({ correo, contrasena }),
    });

  /** 5 fallos desde el visitante A y después el ingreso correcto desde B (y desde A). */
  const fallosDesdeAyIngresoDesdeB = async (nginx: NginxPublicacionDePrueba) => {
    const barberia = await sembrarBarberia();
    for (let i = 0; i < 5; i += 1) {
      const fallo = await ingresar(nginx, VISITANTE_A, barberia.correo, 'contrasena-errada');
      expect(fallo.estado).toBe(401);
    }
    const desdeB = await ingresar(nginx, VISITANTE_B, barberia.correo, barberia.contrasena);
    const desdeA = await ingresar(nginx, VISITANTE_A, barberia.correo, barberia.contrasena);
    return { desdeB: desdeB.estado, desdeA: desdeA.estado };
  };

  beforeAll(async () => {
    instancias = [await levantar(0), await levantar(1)];
    const backends: [number, number] = [instancias[0].puerto as number, instancias[1].puerto as number];
    sinOverride = await iniciarNginxPublicacion({
      backends,
      ipProxyConfiable: '192.0.2.1',
      conOverride: false,
    });
    ipDelProxy = await ipVista(sinOverride);
    confiable = await iniciarNginxPublicacion({ backends, ipProxyConfiable: ipDelProxy });
    // 192.0.2.1 (TEST-NET-1, RFC 5737): nunca es la dirección del cliente de la prueba.
    noConfiable = await iniciarNginxPublicacion({ backends, ipProxyConfiable: '192.0.2.1' });
  });

  afterAll(async () => {
    await Promise.all([sinOverride?.cerrar(), confiable?.cerrar(), noConfiable?.cerrar()]);
    await Promise.all((instancias ?? []).map((instancia) => instancia.cerrar()));
    await cerrarPools();
  });

  describe('hallazgo de 04-pruebas §5.6, con la configuración de hoy (sin set_real_ip_from)', () => {
    it('el backend ve la dirección del proxy para todos los visitantes', async () => {
      console.info('Dirección del proxy vista por Nginx', ipDelProxy);
      expect(ipDelProxy).not.toBe(VISITANTE_A);
      expect(await ipVista(sinOverride, VISITANTE_A)).toBe(ipDelProxy);
      expect(await ipVista(sinOverride, VISITANTE_B)).toBe(ipDelProxy);
    });

    it('dos visitantes distintos comparten el contador de intentos: B queda bloqueado por los fallos de A', async () => {
      const r = await fallosDesdeAyIngresoDesdeB(sinOverride);
      console.info('Sin override: ingreso correcto tras 5 fallos de otro visitante', JSON.stringify(r));
      expect(r).toEqual({ desdeB: 429, desdeA: 429 });
    });
  });

  describe('con el override de la EC2 (web.ec2.conf.template)', () => {
    it('desde el proxy de confianza, el backend ve la IP del visitante', async () => {
      expect(await ipVista(confiable, VISITANTE_A)).toBe(VISITANTE_A);
      expect(await ipVista(confiable, VISITANTE_B)).toBe(VISITANTE_B);
    });

    it('lo que el visitante escriba a la izquierda de X-Forwarded-For se descarta (Caddy agrega la IP real)', async () => {
      expect(await ipVista(confiable, `10.9.9.9, 192.0.2.250, ${VISITANTE_A}`)).toBe(VISITANTE_A);
    });

    it('sin X-Forwarded-For, el backend ve la dirección de la conexión', async () => {
      expect(await ipVista(confiable)).toBe(ipDelProxy);
    });

    it('dos visitantes no comparten el contador: B entra y A sigue bloqueado', async () => {
      const r = await fallosDesdeAyIngresoDesdeB(confiable);
      console.info('Con override: ingreso correcto tras 5 fallos de otro visitante', JSON.stringify(r));
      expect(r).toEqual({ desdeB: 200, desdeA: 429 });
    });

    it('desde una dirección que no es de confianza, X-Forwarded-For se ignora', async () => {
      expect(await ipVista(noConfiable, VISITANTE_A)).toBe(ipDelProxy);
      expect(await ipVista(noConfiable, VISITANTE_B)).toBe(ipDelProxy);
    });

    it.each(['www', 'api', 'admin'])('el Host reservado %s.<dominio> responde 301 a la raíz', async (sub) => {
      const r = await pedirConHost(confiable, '/b/barberia-demo-centro?x=1', {
        host: `${sub}.${DOMINIO_DE_PRUEBA}`,
      });
      expect(r.estado).toBe(301);
      expect(r.cabeceras.location).toBe(`https://${DOMINIO_DE_PRUEBA}/b/barberia-demo-centro?x=1`);
    });

    it.each([
      DOMINIO_DE_PRUEBA,
      '127.0.0.1',
      'otro.ejemplo.test',
      `barberia-demo-centro.${DOMINIO_DE_PRUEBA}`,
    ])(
      'el Host %s no redirige: lo atiende el server de web.conf (sigue siendo el predeterminado del 8080)',
      async (host) => {
        const r = await pedirConHost(confiable, '/', { host });
        expect(r.estado).toBe(200);
        expect(r.cuerpo).toContain(MARCA_INDEX_PUBLICACION);
        expect(r.cabeceras['cache-control']).toBe('no-cache');
      },
    );

    it('la interfaz no cambia: /assets/* con caché inmutable y /api/v1/salud/listo por el upstream', async () => {
      const archivo = await pedirConHost(confiable, ARCHIVO_CON_HASH_PUBLICACION);
      expect(archivo.estado).toBe(200);
      expect(archivo.cabeceras['cache-control']).toBe(INMUTABLE);
      const salud = await pedirConHost(confiable, '/api/v1/salud/listo', { host: '127.0.0.1' });
      expect(salud.estado).toBe(200);
      expect(JSON.parse(salud.cuerpo)).toEqual({ estado: 'listo' });
    });

    it('el registro de acceso de Nginx muestra la IP del visitante, no la del proxy', async () => {
      await ipVista(confiable, VISITANTE_B);
      const registros = await confiable.registros();
      expect(registros).toMatch(
        new RegExp(`^${VISITANTE_B.replace(/\./g, '\\.')} .*GET /api/v1/prueba-ip`, 'm'),
      );
    });
  });
});
