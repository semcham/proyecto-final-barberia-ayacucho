// T079 de 009 (US4, FR-023; research R06; EQ-03, PR03): carga constante para la medición del alta de una tercera réplica.
// Escenario `horarios` (horarios libres de días distintos) en el modo `constant-arrival-rate`: una tasa de llegadas fija
// (K6_TASA, por defecto 40 por segundo, más de lo que atienden dos réplicas en este equipo), para que el throughput
// medido sea el que el sistema da y no el que k6 pide. Lo lanza carga/escalado/agregar-instancia.(sh|ps1), que arranca
// backend-3 a mitad de la carga.
//
// Variables (las fija el script): K6_ORIGEN (ms, el origen común de las ventanas, del reloj de la máquina virtual de
// Docker), K6_TASA, K6_DURACION (por defecto 4m), K6_MAX_VUS (por defecto 150) y K6_CARPETA.
//
// Cuenta las respuestas 200 por ventana de 10 s y por réplica, y las solicitudes perdidas (error de red o 5xx) por
// ventana (resumen-escalado.mjs). handleSummary escribe crudo.json sin `setup_data`; el resumen lo escribe el script al
// terminar, con los instantes del alta (eventos.json).
import http from 'k6/http';
import exec from 'k6/execution';
import { Counter } from 'k6/metrics';
import { CONFIG, opciones } from '../lib/opciones.js';
import { fechaLocal, prepararBarberia } from '../lib/preparar.js';
import { registrar } from '../lib/metricas.js';
import { crudoSinSecretos } from '../lib/resumen.mjs';
import { umbralesDeVentanas, ventanaDe } from './resumen-escalado.mjs';

const DIAS = 28;
const ORIGEN = Number(__ENV.K6_ORIGEN || 0);
const TASA = Number(__ENV.K6_TASA || 40);
const DURACION = __ENV.K6_DURACION || '4m';
const MAX_VUS = Number(__ENV.K6_MAX_VUS || 150);

if (!ORIGEN) {
  throw new Error('Falta K6_ORIGEN: ejecuta la medición con carga/escalado/agregar-instancia.sh o .ps1.');
}

const ok = new Counter('escalado_ok');
const perdidas = new Counter('escalado_perdidas');

const base = opciones(
  {
    executor: 'constant-arrival-rate',
    rate: TASA,
    timeUnit: '1s',
    duration: DURACION,
    preAllocatedVUs: 50,
    maxVUs: MAX_VUS,
  },
  {
    // Sin meta propia aquí (la de EQ-03 se evalúa en el resumen): estos umbrales solo publican las cifras.
    'http_req_duration{fase:medicion}': ['p(95)>=0'],
    errores_5xx: ['count>=0'],
    errores_red: ['count>=0'],
  },
);

export const options = {
  ...base,
  thresholds: {
    ...base.thresholds,
    'por_instancia{instancia:backend-3}': ['count>=0'],
    ...umbralesDeVentanas(),
  },
};

export function setup() {
  return prepararBarberia();
}

export default function (datos) {
  const fecha = fechaLocal(1 + (exec.scenario.iterationInTest % DIAS));
  const r = http.get(
    `${CONFIG.api}/publico/${datos.slug}/horarios?servicio=${datos.servicioLectura}&fecha=${fecha}`,
    { responseType: 'none' },
  );
  const c = registrar(r, [200]);
  const ventana = ventanaDe(Date.now(), ORIGEN);
  if (ventana === null) return;
  if (r.status === 200) ok.add(1, { ventana, instancia: r.headers['X-Instancia'] || 'sin-instancia' });
  if (c.categoria === 'error_5xx' || c.categoria === 'error_red') perdidas.add(1, { ventana });
}

export function handleSummary(data) {
  const carpeta = CONFIG.carpeta;
  const salida = {
    stdout: `k6 terminó: ${data?.metrics?.['http_reqs{fase:medicion}']?.values?.count ?? 0} solicitudes medidas.\n`,
  };
  if (carpeta) {
    salida[`/evidencia/carga/${carpeta}/crudo.json`] = JSON.stringify(crudoSinSecretos(data), null, 2);
  }
  return salida;
}
