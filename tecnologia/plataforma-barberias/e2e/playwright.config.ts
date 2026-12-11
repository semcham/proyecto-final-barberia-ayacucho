// T049 de 009 (US2; research R05): Playwright en la imagen oficial, como un cliente más de la red de Compose.
// - retries: 0 y un solo worker: un reintento ocultaría la inestabilidad que se evalúa (FR-015).
// - Trazas, capturas y videos SOLO de las fallas, y el informe HTML y el JSON crudo, en
//   /evidencia/e2e/no-versionado/<sello>/ (ignorado por git). De ahí informe-filtrado.mjs genera el único informe que
//   se versiona (análisis A6).
// - El sello se fija una vez en el proceso principal: los workers lo heredan por el entorno.
import { defineConfig } from '@playwright/test';
import { selloAhora } from './apoyo/sello.mjs';

const sello = (process.env.E2E_SELLO ??= selloAhora());
const raiz = process.env.E2E_EVIDENCIA ?? '/evidencia/e2e';
const noVersionado = `${raiz}/no-versionado/${sello}`;

export default defineConfig({
  // Puentes locales hacia el frontend y la pasarela simulada (ver apoyo/puentes.mjs).
  globalSetup: './apoyo/global.ts',
  retries: 0,
  workers: 1,
  fullyParallel: false,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  outputDir: `${noVersionado}/resultados`,
  reporter: [
    ['list'],
    ['html', { outputFolder: `${noVersionado}/html`, open: 'never' }],
    ['json', { outputFile: `${noVersionado}/crudo.json` }],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
  projects: [
    { name: 'recorridos', testDir: './recorridos' },
    {
      // Accesibilidad: sin trazas, capturas ni videos (la sesión del administrador de la plataforma no debe quedar
      // en ningún archivo, ni siquiera en no-versionado/).
      name: 'calidad-web',
      testDir: './calidad-web',
      use: { trace: 'off', screenshot: 'off', video: 'off' },
    },
    {
      // 009, fase 8 (T157): subdominio por barbería contra el Nginx local con el override de la EC2. Chromium resuelve
      // el dominio publicado hacia el puente local del 8080; nada sale a internet.
      name: 'subdominio',
      testDir: './subdominio',
      use: {
        launchOptions: {
          args: [
            '--host-resolver-rules=MAP ayacuchobarber.shop 127.0.0.1, MAP *.ayacuchobarber.shop 127.0.0.1',
          ],
        },
      },
    },
  ],
});
