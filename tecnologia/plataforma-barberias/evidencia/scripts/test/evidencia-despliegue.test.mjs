// T146 de 009 (US7, fase 7): el filtro y los veredictos de evidencia-despliegue, sin red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluar,
  filtrarCabeceras,
  ipv4Publica,
  resumenMarkdown,
  sinIpsPublicas,
} from '../evidencia-despliegue.mjs';

test('ipv4Publica distingue las direcciones públicas de las privadas, de loopback y de documentación', () => {
  for (const ip of ['8.8.8.8', '18.220.1.2', '104.16.0.1']) assert.equal(ipv4Publica(ip), true, ip);
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.28.0.1', '192.168.1.1', '203.0.113.7', '100.64.0.1']) {
    assert.equal(ipv4Publica(ip), false, ip);
  }
});

test('sinIpsPublicas reemplaza solo las IPs públicas', () => {
  assert.equal(sinIpsPublicas('de 18.220.1.2 hacia 172.28.0.1'), 'de <ip-publica> hacia 172.28.0.1');
});

test('filtrarCabeceras quita cookies, cf-ray, tokens y cabeceras de IP, y no guarda IPs públicas', () => {
  const filtradas = filtrarCabeceras({
    'Set-Cookie': 'refresh=abc; HttpOnly',
    'cf-ray': '8f00-LIM',
    authorization: 'Bearer x',
    'x-forwarded-for': '18.220.1.2',
    'x-real-ip': '18.220.1.2',
    'cache-control': 'no-cache',
    location: 'https://18.220.1.2/',
    'x-instancia': 'backend-1',
    server: 'Caddy',
  });
  assert.deepEqual(filtradas, {
    'cache-control': 'no-cache',
    location: 'https://<ip-publica>/',
    server: 'Caddy',
    'cf-ray (presente)': 'sí',
  });
});

const BUENA = {
  raiz: { estado: 200, cabeceras: { 'cache-control': 'no-cache', server: 'Caddy' } },
  archivo: {
    estado: 200,
    cabeceras: { 'cache-control': 'public, max-age=31536000, immutable', 'content-encoding': 'gzip' },
  },
  salud: { estado: 200, cabeceras: {}, cuerpo: '{"estado":"listo"}' },
  version: { estado: 200, cabeceras: {}, sha: 'a'.repeat(40) },
  www: { estado: 301, cabeceras: { location: 'https://ayacuchobarber.shop/' } },
  http: { estado: 308, cabeceras: { location: 'https://ayacuchobarber.shop/' } },
  certificado: { emisor: "Let's Encrypt", nombres: ['ayacuchobarber.shop'], autorizado: true },
};

test('evaluar: la demo con Caddy cumple todo salvo la CDN, que queda como no cumplida', () => {
  const veredictos = Object.fromEntries(evaluar(BUENA, 'ayacuchobarber.shop'));
  for (const [que, ok] of Object.entries(veredictos)) {
    if (que.startsWith('CDN')) assert.equal(ok, false, que);
    else assert.equal(ok, true, que);
  }
});

test('evaluar: con el proxy de Cloudflare delante, "solo DNS" no cumple', () => {
  const conProxy = structuredClone(BUENA);
  conProxy.raiz.cabeceras['cf-ray (presente)'] = 'sí';
  const veredictos = Object.fromEntries(evaluar(conProxy, 'ayacuchobarber.shop'));
  assert.equal(veredictos['Cloudflare solo DNS (sin cf-ray ni server: cloudflare)'], false);
});

test('el resumen marca "no cumple" en negrita y explica la CDN no cumplida', () => {
  const texto = resumenMarkdown(
    BUENA,
    { dominio: 'ayacuchobarber.shop', etiqueta: 'prueba', conectar: 'ayacuchobarber.shop:443' },
    new Date('2026-12-11T10:00:00Z'),
  );
  assert.match(texto, /\| CDN \(cf-cache-status presente\) \| \*\*no cumple\*\* \|/);
  assert.match(texto, /CDN no cumplida/);
  assert.doesNotMatch(texto, /\b\d{1,3}(?:\.\d{1,3}){3}\b/);
});
