// T037 de 009 (US1, EQ-01, PR01; research R02): horarios libres de días distintos, 50 usuarios virtuales durante 2
// minutos. Cada iteración consulta otro día (de mañana a 28 días adelante) del servicio de 30 minutos. Umbrales:
// p95 < 800 ms y ninguna respuesta 5xx.
//
//   carga/medir.sh horarios   (o: docker compose --profile carga run --rm k6 run /carga/escenarios/horarios.js)
import http from 'k6/http';
import exec from 'k6/execution';
import { CONFIG, opciones } from '../lib/opciones.js';
import { fechaLocal, prepararBarberia } from '../lib/preparar.js';
import { registrar } from '../lib/metricas.js';
import { crearHandleSummary } from '../lib/salida.js';

const DIAS = 28;

export const options = opciones(
  { executor: 'constant-vus', vus: 50, duration: '2m' },
  {
    'http_req_duration{fase:medicion}': ['p(95)<800'],
    errores_5xx: ['count<1'],
  },
);

export function setup() {
  return prepararBarberia();
}

export default function (datos) {
  const fecha = fechaLocal(1 + (exec.scenario.iterationInTest % DIAS));
  const r = http.get(
    `${CONFIG.api}/publico/${datos.slug}/horarios?servicio=${datos.servicioLectura}&fecha=${fecha}`,
    {
      responseType: 'none',
    },
  );
  registrar(r, [200]);
}

export const handleSummary = crearHandleSummary('horarios');
