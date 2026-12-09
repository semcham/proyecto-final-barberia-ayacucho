// Carga de lectura con tasa fija contra producción, para comparar 1 réplica contra 2 réplicas del backend en la misma EC2.
// Solo lee el catálogo público: no crea datos. Imprime una línea de resumen al terminar.
//
//   docker run --rm -i -e K6_TASA=40 grafana/k6 run - < carga/produccion/escalado-lectura.js
//
// Variables: K6_TASA (solicitudes por segundo, por defecto 40), K6_DURACION (por defecto 90s),
// K6_MAX_VUS (por defecto 300), K6_SLUG (por defecto zero-fade), K6_API (por defecto producción).
import http from 'k6/http';
import { Counter } from 'k6/metrics';

const API = (__ENV.K6_API || 'https://ayacuchobarber.shop/api/v1').replace(/\/+$/, '');
const SLUG = __ENV.K6_SLUG || 'zero-fade';
const TASA = Number(__ENV.K6_TASA || 40);
const DURACION = __ENV.K6_DURACION || '90s';
const MAX_VUS = Number(__ENV.K6_MAX_VUS || 300);

const r200 = new Counter('r_200');
const r429 = new Counter('r_429');
const rOtros = new Counter('r_otros');

export const options = {
  discardResponseBodies: true,
  scenarios: {
    carga: {
      executor: 'constant-arrival-rate',
      rate: TASA,
      timeUnit: '1s',
      duration: DURACION,
      preAllocatedVUs: 50,
      maxVUs: MAX_VUS,
    },
  },
};

export default function () {
  const r = http.get(`${API}/publico/${SLUG}`);
  if (r.status === 200) r200.add(1);
  else if (r.status === 429) r429.add(1);
  else rOtros.add(1);
}

export function handleSummary(d) {
  const seg = d.state.testRunDurationMs / 1000;
  const n = (m) => (d.metrics[m] ? d.metrics[m].values.count || 0 : 0);
  const p95 = d.metrics.http_req_duration ? d.metrics.http_req_duration.values['p(95)'] : 0;
  const linea =
    `RESUMEN tasa_pedida=${TASA}/s duracion=${seg.toFixed(0)}s ` +
    `200=${n('r_200')} (${(n('r_200') / seg).toFixed(1)}/s) 429=${n('r_429')} otros=${n('r_otros')} ` +
    `descartadas_por_k6=${n('dropped_iterations')} p95=${p95.toFixed(0)}ms\n`;
  return { stdout: linea };
}
