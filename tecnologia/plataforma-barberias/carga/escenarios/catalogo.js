// T036 de 009 (US1, EQ-01, PR01; research R02): catálogo público por slug, 50 usuarios virtuales durante 2 minutos.
// Umbrales: p95 < 800 ms y ninguna respuesta 5xx. Solo cuentan las solicitudes del escenario (fase:medicion).
//
//   carga/medir.sh catalogo   (o: docker compose --profile carga run --rm k6 run /carga/escenarios/catalogo.js)
import http from 'k6/http';
import { CONFIG, opciones } from '../lib/opciones.js';
import { prepararBarberia } from '../lib/preparar.js';
import { registrar } from '../lib/metricas.js';
import { crearHandleSummary } from '../lib/salida.js';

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
  const r = http.get(`${CONFIG.api}/publico/${datos.slug}`, { responseType: 'none' });
  registrar(r, [200]);
}

export const handleSummary = crearHandleSummary('catalogo');
