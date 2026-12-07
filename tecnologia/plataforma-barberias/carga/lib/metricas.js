// T034 de 009 (US1, FR-009, FR-010; research R02): métricas propias de las mediciones de k6.
// - error_tecnico (Rate): 5xx, error de red, 429 o un estado no previsto (clasificarRespuesta de resumen.mjs).
// - ocupado (Counter): 409 por horario ocupado; NO es error técnico.
// - errores_5xx, errores_429, errores_red, errores_otro (Counter): el error técnico separado por causa.
// - por_instancia (Counter con la etiqueta `instancia`): la réplica que atendió, de la cabecera X-Instancia.
import { Counter, Rate } from 'k6/metrics';
import { clasificarRespuesta } from './resumen.mjs';

export const errorTecnico = new Rate('error_tecnico');
export const ocupado = new Counter('ocupado');
export const porInstancia = new Counter('por_instancia');

const porCausa = {
  error_5xx: new Counter('errores_5xx'),
  error_429: new Counter('errores_429'),
  error_red: new Counter('errores_red'),
  error_otro: new Counter('errores_otro'),
};

/**
 * Registra una respuesta medida. Un 200 o 201 que el escenario no espera cuenta como "otro estado no previsto".
 * @param {import('k6/http').RefinedResponse<any>} respuesta
 * @param {number[]} esperados  estados correctos del escenario (por ejemplo [200] o [201])
 */
export function registrar(respuesta, esperados) {
  let c = clasificarRespuesta(respuesta.status);
  if (c.categoria === 'ok' && !esperados.includes(respuesta.status)) {
    c = { categoria: 'error_otro', errorTecnico: true };
  }
  errorTecnico.add(c.errorTecnico);
  // Se suma 0 o 1 a CADA contador en cada solicitud: k6 no publica un contador que nunca recibió una muestra, y así un
  // 0 en el resumen es una cifra medida, no un "sin dato".
  ocupado.add(c.categoria === 'ocupado' ? 1 : 0);
  for (const [categoria, contador] of Object.entries(porCausa))
    contador.add(c.categoria === categoria ? 1 : 0);
  porInstancia.add(1, { instancia: respuesta.headers['X-Instancia'] || 'sin-instancia' });
  return c;
}
