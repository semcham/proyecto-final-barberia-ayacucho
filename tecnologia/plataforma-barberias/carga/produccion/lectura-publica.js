// Prueba k6 de solo lectura contra producción: catálogo público de una barbería.
// No crea datos (no usa prepararBarberia ni reserva). Carga baja a propósito:
// 4 usuarios virtuales con pausa de 1 s ≈ 240 solicitudes/min, por debajo del
// límite de 300 solicitudes por minuto por IP.
//
//   docker run --rm -i grafana/k6 run - < carga/produccion/lectura-publica.js
//   docker run --rm -i -e K6_SLUG=otra-barberia grafana/k6 run - < carga/produccion/lectura-publica.js
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 4,
  duration: '60s',
  thresholds: {
    http_req_duration: ['p(95)<800'],
    http_req_failed: ['rate<0.01'],
  },
};

const API = (__ENV.K6_API || 'https://ayacuchobarber.shop/api/v1').replace(/\/+$/, '');
const SLUG = __ENV.K6_SLUG || 'zero-fade';

export default function () {
  const r = http.get(`${API}/publico/${SLUG}`);
  check(r, { 'status 200': (x) => x.status === 200 });
  sleep(1);
}
