// T059 de 009: ejecuta calidad-web/lighthouse.mjs dentro de Playwright, para reutilizar el inicio de sesión de cada
// pantalla (pantallas.ts). No usa el navegador de la prueba: lighthouse.mjs abre el suyo, con el puerto de depuración.
import { test } from '@playwright/test';
import { medirLighthouse } from './lighthouse.mjs';
import {
  administradorDelEntorno,
  iniciarSesion,
  PANTALLAS,
  type Pantalla,
  RUTAS,
  rutaReserva,
} from './pantallas';

test('lighthouse: 4 pantallas en móvil y en escritorio', async () => {
  test.setTimeout(30 * 60_000);
  const admin = administradorDelEntorno();
  const rutas = { ...RUTAS, reserva: await rutaReserva() };
  const { carpeta, objetivo, archivos } = await medirLighthouse({
    sello: process.env.E2E_SELLO!,
    pantallas: PANTALLAS,
    rutas,
    iniciarSesion: (page, pantalla) =>
      iniciarSesion(page, pantalla as Pantalla, pantalla === 'plataforma' ? admin : undefined),
  });
  console.log(`Lighthouse (${objetivo.descripcion}): ${archivos.length} informes en ${carpeta}`);
});
