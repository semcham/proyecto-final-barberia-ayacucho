// T035 de 009 (US1-4; contracts/evidencia.md §1): handleSummary de los escenarios. Escribe SIEMPRE, se cumplan o no
// los umbrales, en /evidencia/carga/<carpeta>/:
// - crudo.json: el summary de k6 tal como sale, sin `setup_data` (los tokens de los clientes de carga);
// - resumen.md: la tabla con la meta, la cifra y "cumple" o "no cumple" (carga/lib/resumen.mjs).
// La carpeta la fija carga/medir (K6_CARPETA, la misma donde registrar-entorno dejó entorno.json); si se corre k6 a
// mano, se usa <AAAA-MM-DD-HHMM>-<escenario> en UTC.
import { CONFIG } from './opciones.js';
import { crudoSinSecretos, generarResumen } from './resumen.mjs';

function carpetaPorDefecto(escenario) {
  const d = new Date().toISOString(); // AAAA-MM-DDTHH:MM...
  return `${d.slice(0, 10)}-${d.slice(11, 13)}${d.slice(14, 16)}-${escenario}`;
}

/** @param {'catalogo' | 'horarios' | 'reserva' | 'volumen'} escenario */
export function crearHandleSummary(escenario) {
  return function handleSummary(data) {
    const carpeta = CONFIG.carpeta || carpetaPorDefecto(escenario);
    const resumen = generarResumen(escenario, data, { carpeta, humo: CONFIG.humo });
    return {
      stdout: `${resumen}\n`,
      [`/evidencia/carga/${carpeta}/crudo.json`]: JSON.stringify(crudoSinSecretos(data), null, 2),
      [`/evidencia/carga/${carpeta}/resumen.md`]: resumen,
    };
  };
}
