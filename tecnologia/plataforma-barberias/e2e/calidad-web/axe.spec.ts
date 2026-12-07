// T058 de 009 (US2, FR-016; research R05): accesibilidad con axe de las 4 pantallas, a 360 × 800 y a 1 366 × 768,
// con las etiquetas wcag2a, wcag2aa, wcag21a y wcag21aa. Guarda el JSON completo de axe por pantalla y tamaño en
// /evidencia/accesibilidad/<sello>/. NO falla por incumplimientos: los lista resumen.mjs (SC-004).
// Este proyecto corre sin trazas, capturas ni videos (playwright.config.ts): la sesión del administrador no queda en
// ningún archivo.
import { mkdirSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';
import {
  administradorDelEntorno,
  esperarPantalla,
  iniciarSesion,
  PANTALLAS,
  RUTAS,
  rutaReserva,
} from './pantallas';

const TAMANOS = [
  { nombre: '360x800', width: 360, height: 800 },
  { nombre: '1366x768', width: 1366, height: 768 },
];
const ETIQUETAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const carpeta = `/evidencia/accesibilidad/${process.env.E2E_SELLO}`;

test.beforeAll(() => {
  mkdirSync(carpeta, { recursive: true });
});

for (const pantalla of PANTALLAS) {
  test(`axe: ${pantalla}`, async ({ page }) => {
    await iniciarSesion(page, pantalla, pantalla === 'plataforma' ? administradorDelEntorno() : undefined);
    const ruta = pantalla === 'reserva' ? await rutaReserva() : RUTAS[pantalla];
    for (const tamano of TAMANOS) {
      await page.setViewportSize({ width: tamano.width, height: tamano.height });
      await page.goto(ruta);
      await esperarPantalla(page);
      const resultado = await new AxeBuilder({ page }).withTags(ETIQUETAS).analyze();
      writeFileSync(
        `${carpeta}/${pantalla}-${tamano.nombre}.json`,
        `${JSON.stringify(resultado, null, 2)}\n`,
      );
    }
  });
}
