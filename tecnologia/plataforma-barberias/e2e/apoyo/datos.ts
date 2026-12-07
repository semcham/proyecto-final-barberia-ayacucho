// 009 (US2; research R05): datos de prueba de los recorridos. Cada recorrido crea sus propias barberías y clientes
// con el prefijo `e2e-` y un sufijo al azar, por la API pública y con semilla/lib (como la semilla y la carga). De la
// semilla de la demo solo se LEEN las cuentas locales (contraseñas de desarrollo, que solo sirven en la demo local).
// Nunca se registran contraseñas, tokens ni el contenido de los correos.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { crearApi } from '../../semilla/lib/api.mjs';
import { leerTokenDeCuenta } from '../../semilla/lib/buzon.mjs';

export const API = process.env.E2E_API ?? 'http://nginx/api/v1';
export const BUZON = process.env.E2E_BUZON ?? 'http://mailpit:8025';
export const VERSION = { terminos: '2026-11', politica: '2026-11' };

export const api = crearApi({ base: API });

/** Sufijo corto y único de un recorrido. */
export function sufijo(): string {
  return `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
}

/** Contraseña al azar que cumple la política (al menos 10 caracteres, no común, sin el correo). */
export function contrasena(): string {
  return `E2e-${randomBytes(12).toString('base64url')}`;
}

interface CuentaSemilla {
  nombre: string;
  correo: string;
  contrasena: string;
}
interface BarberiaSemilla {
  nombre: string;
  slugEsperado: string;
  propietario: CuentaSemilla;
  clientes: (CuentaSemilla & { telefono: string })[];
  citas: { cliente: string; barbero: string; servicio: string; diaDeAtencion: number; hora: string }[];
  servicios: { nombre: string; precio: string; duracionMinutos: number }[];
}

/** semilla/datos.json (montado de solo lectura en /semilla). */
export const semilla: { barberias: BarberiaSemilla[] } = JSON.parse(
  readFileSync(new URL('../../semilla/datos.json', import.meta.url), 'utf8'),
);
export const CENTRO = semilla.barberias.find((b) => b.slugEsperado === 'barberia-demo-centro')!;
export const HUAMANGA = semilla.barberias.find((b) => b.slugEsperado === 'barberia-demo-huamanga')!;

/** Token de acceso de una cuenta (propietario o cliente) por la API. */
export async function tokenDe(correo: string, clave: string, barberia?: string): Promise<string> {
  const r = await api.post('/auth/login', { correo, contrasena: clave, ...(barberia ? { barberia } : {}) });
  return r.datos.tokenAcceso as string;
}

/** Cliente nuevo `e2e-<sufijo>@ejemplo.test` registrado por el enlace de la barbería y con el correo verificado. */
export async function crearClienteVerificado(slug: string, s = sufijo()) {
  const cuenta = {
    nombre: `Cliente E2E ${s}`,
    correo: `e2e-${s}@ejemplo.test`,
    telefono: `+51 900 ${String(parseInt(s.slice(-6), 36) % 1000).padStart(3, '0')} ${String(parseInt(s.slice(-3), 36) % 1000).padStart(3, '0')}`,
    contrasena: contrasena(),
  };
  const alta = await api.post('/clientes/registro', {
    barberia: slug,
    nombre: cuenta.nombre,
    correo: cuenta.correo,
    telefono: cuenta.telefono,
    contrasena: cuenta.contrasena,
    aceptaPoliticaDatos: true,
    versionPoliticaDatos: VERSION.politica,
  });
  if (alta.datos.usuario.correoVerificado === false) {
    const token = await leerTokenDeCuenta({ buzon: BUZON, correo: cuenta.correo, esperaMaximaMs: 120_000 });
    await api.post('/cuenta/verificacion', { token });
  }
  return cuenta;
}

/** El propietario (o un barbero) ingresa por /ingresar y llega a su panel. */
export async function ingresarAlPanel(page: Page, correo: string, clave: string) {
  await page.goto('/ingresar');
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page).toHaveURL(/\/app(\/|$|\?)/);
}

/** Un cliente ingresa por el enlace de su barbería. */
export async function ingresarComoCliente(page: Page, slug: string, correo: string, clave: string) {
  await page.goto(`/b/${slug}/ingresar`);
  await page.getByLabel('Correo').fill(correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
  await page.getByRole('button', { name: /^Ingresar/ }).click();
  await expect(page).not.toHaveURL(/\/ingresar/);
}

/** Fecha local (AAAA-MM-DD) de hoy + `dias` en America/Lima (UTC−5, sin horario de verano). */
export function fechaLocal(dias = 0): string {
  return new Date(Date.now() - 5 * 3600_000 + dias * 86_400_000).toISOString().slice(0, 10);
}
