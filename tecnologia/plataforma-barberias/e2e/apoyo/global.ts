// Preparación global de Playwright: abre los puentes locales (apoyo/puentes.mjs) durante toda la corrida.
import { abrirPuentes } from './puentes.mjs';

export default async function prepararGlobal() {
  const cerrar = await abrirPuentes();
  return cerrar;
}
