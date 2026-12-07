// 009 (US2, FR-016): las 4 pantallas que miden axe y Lighthouse, y cómo se llega a cada una con su sesión.
// - catalogo: /b/<slug> de la barbería A de la semilla, sin sesión.
// - reserva: el paso "Día y hora" de la reserva, con un cliente nuevo y verificado de A.
// - panel: el inicio del panel del propietario de A (cuenta local de la semilla).
// - plataforma: el inicio del panel de la plataforma, con un administrador creado para la corrida
//   (plataforma:crear-admin --contrasena-desde-entorno) y el TOTP calculado en memoria desde la URI.
// Ninguna contraseña, token ni URI se escribe en la salida ni en un archivo.
import { expect, type Page } from '@playwright/test';
import { codigoNuevo, pasoTotp } from '../apoyo/totp.mjs';
import { api, CENTRO, crearClienteVerificado, ingresarAlPanel, ingresarComoCliente } from '../apoyo/datos';

export type Pantalla = 'catalogo' | 'reserva' | 'panel' | 'plataforma';
export const PANTALLAS: Pantalla[] = ['catalogo', 'reserva', 'panel', 'plataforma'];
export const SLUG = CENTRO.slugEsperado;

export interface Administrador {
  correo: string;
  clave: string;
  uri: string;
}

/** Credenciales del administrador de la corrida, que calidad-web/ejecutar.mjs recibe por la entrada estándar. */
export function administradorDelEntorno(): Administrador {
  const { E2E_ADMIN_CORREO: correo, E2E_ADMIN_CLAVE: clave, E2E_ADMIN_TOTP_URI: uri } = process.env;
  if (!correo || !clave || !uri) {
    throw new Error(
      'Faltan las credenciales del administrador de la plataforma (usa e2e/calidad-web.sh o .ps1).',
    );
  }
  return { correo, clave, uri };
}

/** Dirección del paso "Día y hora" de la reserva: servicio y barbero de A ya elegidos. */
export async function rutaReserva(): Promise<string> {
  const catalogo = (await api.get(`/publico/${SLUG}`)).datos;
  const servicio = catalogo.servicios[0];
  const barbero = catalogo.barberos.find((b: { servicioIds: string[] }) =>
    b.servicioIds.includes(servicio.id),
  );
  return `/b/${SLUG}/reservar?${new URLSearchParams({ servicio: servicio.id, barbero: barbero.id })}`;
}

export const RUTAS: Record<Exclude<Pantalla, 'reserva'>, string> = {
  catalogo: `/b/${SLUG}`,
  panel: '/app',
  plataforma: '/plataforma',
};

/** Deja `page` con la sesión que pide la pantalla. */
export async function iniciarSesion(page: Page, pantalla: Pantalla, admin?: Administrador): Promise<void> {
  if (pantalla === 'catalogo') return;
  if (pantalla === 'reserva') {
    const cliente = await crearClienteVerificado(SLUG);
    await ingresarComoCliente(page, SLUG, cliente.correo, cliente.contrasena);
    return;
  }
  if (pantalla === 'panel') {
    await ingresarAlPanel(page, CENTRO.propietario.correo, CENTRO.propietario.contrasena);
    return;
  }
  if (!admin) throw new Error('La pantalla de la plataforma necesita el administrador de la corrida.');
  await page.goto('/plataforma/ingresar');
  // Por rol: el formulario se llama "Correo y contraseña" y getByLabel('Correo') también lo encontraría.
  await page.getByRole('textbox', { name: 'Correo', exact: true }).fill(admin.correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(admin.clave);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  // El servidor no acepta dos veces el mismo paso TOTP: siempre un paso nuevo.
  const { codigo } = await codigoNuevo(admin.uri, pasoTotp(admin.uri));
  await page.getByLabel('Código de 6 dígitos', { exact: true }).fill(codigo);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page).toHaveURL(/\/plataforma\/?$/);
}

/** Espera a que la pantalla termine de cargar sus datos (sin esqueletos ni pantallas de carga). */
export async function esperarPantalla(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
}
