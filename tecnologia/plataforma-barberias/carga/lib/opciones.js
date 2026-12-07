// T032 de 009 (US1; research R02, análisis B2): opciones comunes de los tres escenarios de k6.
// - K6_API: la API, a través del balanceador (por defecto http://nginx/api/v1, dentro de la red de Compose).
// - K6_BUZON: la API HTTP de Mailpit, para leer el enlace de verificación de los clientes de la barbería de carga.
// - K6_SLUG: opcional; si se da, los escenarios de lectura usan esa barbería en vez de crear una `carga-*`.
// - K6_HUMO=1: prueba de humo, 1 usuario virtual durante 10 s en los tres escenarios. Ningún escenario define opciones
//   de humo propias.
// - K6_CARPETA: carpeta de evidencia/carga/ donde handleSummary escribe crudo.json y resumen.md (la fija carga/medir).

const sinBarraFinal = (x) => x.replace(/\/+$/, '');

export const CONFIG = {
  api: sinBarraFinal(__ENV.K6_API || 'http://nginx/api/v1'),
  buzon: sinBarraFinal(__ENV.K6_BUZON || 'http://mailpit:8025'),
  slug: __ENV.K6_SLUG || '',
  humo: __ENV.K6_HUMO === '1',
  carpeta: __ENV.K6_CARPETA || '',
};

/** Ejecutor de humo, igual para los tres escenarios. */
const HUMO = { executor: 'constant-vus', vus: 1, duration: '10s' };

/**
 * Opciones de k6 de un escenario. Todas las solicitudes del escenario `medicion` llevan la etiqueta `fase:medicion`
 * (las de `setup()` no), y los umbrales se fijan sobre esas submétricas: la preparación nunca entra en la cifra.
 * @param {object} medicion  el ejecutor de la medición real
 * @param {Record<string, string[]>} umbrales  umbrales propios del escenario (latencia y error)
 */
export function opciones(medicion, umbrales) {
  return {
    scenarios: {
      medicion: { ...(CONFIG.humo ? HUMO : medicion), tags: { fase: 'medicion' } },
    },
    thresholds: {
      ...umbrales,
      // Sin un umbral, k6 no publica la submétrica en el summary: estos solo la hacen visible (siempre se cumplen).
      'http_reqs{fase:medicion}': ['count>=0'],
      'por_instancia{instancia:backend-1}': ['count>=0'],
      'por_instancia{instancia:backend-2}': ['count>=0'],
      'por_instancia{instancia:sin-instancia}': ['count>=0'],
    },
    summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
    setupTimeout: '10m',
    // La barbería de carga se queda en la base de la copia de verificación: así se comprueba US1-5 al terminar.
    teardownTimeout: '1m',
  };
}
