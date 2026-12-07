// T059 de 009 (US2, FR-016; research R05): Lighthouse (solo `performance`) de las 4 pantallas, en móvil (360 px, con
// limitación de red y CPU simuladas) y en escritorio. Guarda el JSON completo, tal como sale, en
// /evidencia/rendimiento-web/<sello>-<objetivo>/<pantalla>-<movil|escritorio>.json (.json.gz si pasa de 5 MB).
//
// Playwright abre Chromium con un perfil persistente y --remote-debugging-port; ahí inicia la sesión que pide cada
// pantalla, y Lighthouse se conecta al MISMO navegador por ese puerto, con disableStorageReset (si no, borraría la
// sesión). Así no viaja ninguna contraseña en la URL.
//
// Objetivo: la interfaz de producción (http://nginx:8080, fase 4) si responde; si no, `vite preview`
// (http://localhost:4173 por el puente local, que el lanzador calidad-web.sh/.ps1 levanta en el contenedor frontend).
// Nunca el servidor de desarrollo.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';
import { abrirPuentes } from '../apoyo/puentes.mjs';

const PUERTO_DEPURACION = 9222;
const LIMITE_BYTES = 5 * 1024 * 1024;

const MOVIL = {
  extends: 'lighthouse:default',
  settings: {
    onlyCategories: ['performance'],
    formFactor: 'mobile',
    screenEmulation: { mobile: true, width: 360, height: 800, deviceScaleFactor: 2, disabled: false },
    throttlingMethod: 'simulate',
    disableStorageReset: true,
  },
};
const ESCRITORIO = {
  ...desktopConfig,
  settings: { ...desktopConfig.settings, onlyCategories: ['performance'], disableStorageReset: true },
};
export const CONFIGURACIONES = [
  ['movil', MOVIL],
  ['escritorio', ESCRITORIO],
];

/** El objetivo de la medición: el 8080 de producción si existe; si no, vite preview. */
export async function elegirObjetivo() {
  try {
    const r = await fetch('http://nginx:8080/', { signal: AbortSignal.timeout(3000) });
    if (r.ok)
      return {
        nombre: 'nginx-8080',
        base: 'http://nginx:8080',
        descripcion: 'interfaz de producción (http://nginx:8080)',
      };
  } catch {}
  return {
    nombre: 'vite-preview',
    base: 'http://localhost:4173',
    descripcion: 'vite preview (vite build; http://frontend:4173 por el puente localhost:4173)',
  };
}

function guardar(carpeta, nombre, lhr) {
  const texto = `${JSON.stringify(lhr, null, 2)}\n`;
  if (Buffer.byteLength(texto) > LIMITE_BYTES) {
    writeFileSync(join(carpeta, `${nombre}.json.gz`), gzipSync(texto));
    return `${nombre}.json.gz`;
  }
  writeFileSync(join(carpeta, `${nombre}.json`), texto);
  return `${nombre}.json`;
}

/**
 * @param {{ sello: string, iniciarSesion: (page: import('@playwright/test').Page, pantalla: string) => Promise<void>,
 *           rutas: Record<string, string>, pantallas: string[] }} o
 */
export async function medirLighthouse({ sello, iniciarSesion, rutas, pantallas }) {
  const objetivo = await elegirObjetivo();
  const carpeta = `/evidencia/rendimiento-web/${sello}-${objetivo.nombre}`;
  mkdirSync(carpeta, { recursive: true });
  const cerrarPuentes = await abrirPuentes();
  const perfil = mkdtempSync(join(tmpdir(), 'lighthouse-'));
  const contexto = await chromium.launchPersistentContext(perfil, {
    headless: true,
    baseURL: objetivo.base,
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    args: [`--remote-debugging-port=${PUERTO_DEPURACION}`],
  });
  const archivos = [];
  try {
    const page = contexto.pages()[0] ?? (await contexto.newPage());
    for (const pantalla of pantallas) {
      // Cada pantalla con su propia sesión: la de cliente y la del propietario usan la misma cookie.
      await contexto.clearCookies();
      await iniciarSesion(page, pantalla);
      const url = new URL(rutas[pantalla], objetivo.base).toString();
      for (const [nombre, config] of CONFIGURACIONES) {
        const resultado = await lighthouse(
          url,
          { port: PUERTO_DEPURACION, output: 'json', logLevel: 'error' },
          config,
        );
        if (!resultado) throw new Error(`Lighthouse no devolvió resultado para ${pantalla} (${nombre}).`);
        archivos.push(guardar(carpeta, `${pantalla}-${nombre}`, resultado.lhr));
        const score = resultado.lhr.categories.performance?.score;
        console.log(
          `Lighthouse ${pantalla} ${nombre}: ${score === null || score === undefined ? 'sin puntuación' : score}`,
        );
      }
    }
  } finally {
    await contexto.close();
    rmSync(perfil, { recursive: true, force: true });
    await cerrarPuentes();
  }
  return { carpeta, objetivo, archivos };
}
