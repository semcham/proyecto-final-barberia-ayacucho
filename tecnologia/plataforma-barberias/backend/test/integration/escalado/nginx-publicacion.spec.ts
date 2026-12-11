import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Publica } from '../../../src/host/solicitud';
import { type AppDePrueba, crearApp } from '../../helpers/app';
import {
  sembrarBarberia,
  sembrarBarbero,
  sembrarCita,
  sembrarCliente,
  sembrarServicio,
} from '../../helpers/fixtures';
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

    // El subdominio de una barbería ya no está en esta lista: desde la fase 8 lo atiende su propio server (abajo).
    it.each([DOMINIO_DE_PRUEBA, '127.0.0.1', 'otro.ejemplo.test'])(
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

  // T156 de 009 (US8, fase 8; FR-043 a FR-046; SC-011): el subdominio por barbería, PREPARADO en Nginx y NO publicado
  // (Caddy no acepta aún el comodín). Se ejercita con el Host, sin DNS ni certificado.
  describe('subdominio por barbería (fase 8): el host solo elige la página pública', () => {
    const FECHA = '2030-01-09';
    let a: Awaited<ReturnType<typeof sembrarBarberia>>;
    let b: Awaited<ReturnType<typeof sembrarBarberia>>;
    let datosDeA: string[];
    let datosDeB: string[];
    let tokenDeA: string;

    /** Servicio, barbero, cliente y una cita el día FECHA. Devuelve sus ids y nombres, para buscarlos en la respuesta. */
    const sembrarDatos = async (tenantId: string, marca: string) => {
      const servicio = await sembrarServicio({ tenantId, nombre: `Corte ${marca}` });
      const barbero = await sembrarBarbero({
        tenantId,
        nombre: `Barbero ${marca}`,
        servicios: [servicio.servicioId],
      });
      const cliente = await sembrarCliente({ tenantId, nombre: `Cliente sembrado ${marca}` });
      const citaId = await sembrarCita({
        tenantId,
        barberoId: barbero.barberoId,
        servicioId: servicio.servicioId,
        clienteId: cliente.clienteId,
        inicio: new Date(`${FECHA}T15:00:00Z`),
      });
      return [
        servicio.servicioId,
        barbero.barberoId,
        cliente.clienteId,
        citaId,
        `Barbero ${marca}`,
        `Cliente sembrado ${marca}`,
      ];
    };

    const pedirConToken = (ruta: string, host: string, token?: string) =>
      pedirConHost(confiable, ruta, {
        host,
        cabeceras: token ? { Authorization: `Bearer ${token}` } : {},
      });

    beforeAll(async () => {
      a = await sembrarBarberia();
      b = await sembrarBarberia();
      datosDeA = await sembrarDatos(a.tenantId, `A-${a.slug}`);
      datosDeB = await sembrarDatos(b.tenantId, `B-${b.slug}`);
      const ingreso = await pedirConHost(confiable, '/api/v1/auth/login', {
        host: `${b.slug}.${DOMINIO_DE_PRUEBA}`,
        metodo: 'POST',
        cabeceras: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.60' },
        cuerpo: JSON.stringify({ correo: a.correo, contrasena: a.contrasena }),
      });
      expect(ingreso.estado).toBe(200);
      tokenDeA = (JSON.parse(ingreso.cuerpo) as { tokenAcceso: string }).tokenAcceso;
      expect(tokenDeA).toEqual(expect.any(String));
    });

    it.each([
      ['la agenda', `/api/v1/agenda?fecha=${FECHA}`],
      ['los clientes', '/api/v1/clientes?buscar=sembrado'],
      ['los reportes', `/api/v1/reportes?desde=${FECHA}&hasta=${FECHA}`],
    ])(
      'con el token de A desde el subdominio de B, %s devuelven lo mismo que desde la raíz: solo datos de A',
      async (_que, ruta) => {
        const desdeB = await pedirConToken(ruta, `${b.slug}.${DOMINIO_DE_PRUEBA}`, tokenDeA);
        const desdeRaiz = await pedirConToken(ruta, DOMINIO_DE_PRUEBA, tokenDeA);
        expect(desdeB.estado).toBe(200);
        expect(desdeRaiz.estado).toBe(200);
        expect(JSON.parse(desdeB.cuerpo)).toEqual(JSON.parse(desdeRaiz.cuerpo));
        for (const dato of datosDeB) expect(desdeB.cuerpo).not.toContain(dato);
      },
    );

    it('la agenda y los clientes de A sí traen los datos de A (la comparación no es trivial)', async () => {
      const host = `${b.slug}.${DOMINIO_DE_PRUEBA}`;
      const [, , clienteDeA, citaDeA] = datosDeA;
      const agenda = await pedirConToken(`/api/v1/agenda?fecha=${FECHA}`, host, tokenDeA);
      expect(agenda.cuerpo).toContain(citaDeA);
      const clientes = await pedirConToken('/api/v1/clientes?buscar=sembrado', host, tokenDeA);
      expect((JSON.parse(clientes.cuerpo) as { id: string }[]).map((c) => c.id)).toEqual([clienteDeA]);
    });

    it('desde el subdominio de B y sin token, la ruta privada responde 401', async () => {
      const r = await pedirConToken(`/api/v1/agenda?fecha=${FECHA}`, `${b.slug}.${DOMINIO_DE_PRUEBA}`);
      expect(r.estado).toBe(401);
    });

    it('GET / en el subdominio responde 302 relativo a /b/<slug>, sin caché', async () => {
      const r = await pedirConHost(confiable, '/', { host: `${a.slug}.${DOMINIO_DE_PRUEBA}` });
      expect(r.estado).toBe(302);
      expect(r.cabeceras.location).toBe(`/b/${a.slug}`);
      expect(r.cabeceras['cache-control']).toBe('no-cache');
    });

    it('un slug sin barbería también redirige a /b/<slug> (responde igual que un /b/ desconocido)', async () => {
      const r = await pedirConHost(confiable, '/', { host: `no-existe-ninguna.${DOMINIO_DE_PRUEBA}` });
      expect(r.estado).toBe(302);
      expect(r.cabeceras.location).toBe('/b/no-existe-ninguna');
    });

    it('en el subdominio, el resto se sirve igual que en la raíz: /b/<slug>, /assets/* y /api/', async () => {
      const host = `${a.slug}.${DOMINIO_DE_PRUEBA}`;
      const pagina = await pedirConHost(confiable, `/b/${a.slug}`, { host });
      expect(pagina.estado).toBe(200);
      expect(pagina.cuerpo).toContain(MARCA_INDEX_PUBLICACION);
      expect(pagina.cabeceras['cache-control']).toBe('no-cache');
      const archivo = await pedirConHost(confiable, ARCHIVO_CON_HASH_PUBLICACION, { host });
      expect(archivo.cabeceras['cache-control']).toBe(INMUTABLE);
      const salud = await pedirConHost(confiable, '/api/v1/salud/listo', { host });
      expect(JSON.parse(salud.cuerpo)).toEqual({ estado: 'listo' });
    });

    it.each(['www', 'api', 'admin', 'app', 'plataforma', 'demo'])(
      'el reservado %s no redirige a /b/: va a la raíz',
      async (sub) => {
        const r = await pedirConHost(confiable, '/', { host: `${sub}.${DOMINIO_DE_PRUEBA}` });
        expect(r.estado).toBe(301);
        expect(r.cabeceras.location).toBe(`https://${DOMINIO_DE_PRUEBA}/`);
      },
    );

    it('un Host con mayúsculas o con puerto no rompe nada', async () => {
      const mayusculas = await pedirConHost(confiable, '/', {
        host: `${a.slug.toUpperCase()}.AYACUCHOBARBER.SHOP`,
      });
      expect(mayusculas.estado).toBe(302);
      expect(mayusculas.cabeceras.location).toBe(`/b/${a.slug}`);
      const conPuerto = await pedirConHost(confiable, '/', { host: `${a.slug}.${DOMINIO_DE_PRUEBA}:8443` });
      expect(conPuerto.estado).toBe(302);
      expect(conPuerto.cabeceras.location).toBe(`/b/${a.slug}`);
    });

    it('una etiqueta de 63 caracteres coincide y una de 64 no (no cabe en el DNS)', async () => {
      const de63 = `a${'b'.repeat(62)}`;
      const r63 = await pedirConHost(confiable, '/', { host: `${de63}.${DOMINIO_DE_PRUEBA}` });
      expect(r63.estado).toBe(302);
      const r64 = await pedirConHost(confiable, '/', { host: `${de63}c.${DOMINIO_DE_PRUEBA}` });
      expect(r64.estado).toBe(200);
      expect(r64.cuerpo).toContain(MARCA_INDEX_PUBLICACION);
    });

    it.each([
      ['un punto del dominio reemplazado', 'barberia-demo-centro.ayacuchobarberXshop'],
      ['un guion al inicio del slug', `-barberia.${DOMINIO_DE_PRUEBA}`],
      ['dos guiones seguidos', `barberia--centro.${DOMINIO_DE_PRUEBA}`],
      ['un nivel de más', `a.b.${DOMINIO_DE_PRUEBA}`],
    ])('%s no coincide: lo atiende el server predeterminado', async (_caso, host) => {
      const r = await pedirConHost(confiable, '/', { host });
      expect(r.estado).toBe(200);
      expect(r.cuerpo).toContain(MARCA_INDEX_PUBLICACION);
    });

    it('/b/<slug> en la raíz responde igual que antes (FR-044)', async () => {
      const r = await pedirConHost(confiable, `/b/${a.slug}`);
      expect(r.estado).toBe(200);
      expect(r.cuerpo).toContain(MARCA_INDEX_PUBLICACION);
      expect(r.cabeceras['cache-control']).toBe('no-cache');
    });
  });
});
