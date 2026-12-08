import { barberiaParaReservar, fechaEnDias, horaLima, nuevaClave } from '../../helpers/reservas';
import { sesionCliente } from '../../helpers/sesiones';
import { medirMeta } from '../../helpers/medir-meta';
import {
  barberiaEnPrueba,
  type EntornoDePagos,
  filaDePago,
  iniciarEntornoDePagos,
  pagarConYape,
} from '../../helpers/pagos';
import { cerrarPools, poolDe } from '../../helpers/test-db';

// T037 · PR06: la pasarela caída o colgada (FR-044, EQ-06, SC-005; research R13). El propietario recibe
// "el pago en línea no está disponible" con la alternativa de transferencia en 3 s o menos, el pago intentado
// queda ANULADO, tras 5 fallos en 60 s el interruptor responde al instante, y el resto de la plataforma
// (reservas y vía pública) sigue funcionando.
//
// 009 (US6, T096; FR-034): los 3 s son la meta de 003 FR-044 y SC-005. No cambia: se comprueba con `medirMeta`, la
// mediana de 5 repeticiones ≤ 3 s y cada repetición ≤ 6 s (el techo). Cada repetición usa un entorno nuevo
// (pasarela simulada y aplicación), para que el interruptor no se abra entre repeticiones y la meta mida siempre la
// llamada a la pasarela. La cota inferior de 1 900 ms (corta en el tiempo límite) y la anulación del pago se
// comprueban en cada repetición.

const META_MS = 3000;
const PRUEBA = 'proveedor-caido';
// El tiempo límite real (2 s): es lo que se mide.
const ENTORNO = { PAGOS_TIEMPO_LIMITE_MS: '2000' };
// 5 repeticiones, cada una con un entorno nuevo (y la colgada espera 2 s cada vez): 60 s no alcanzan.
const TIEMPO_POR_PRUEBA_MS = 180_000;

describe('PR06 · Proveedor de pagos caído', () => {
  let entorno: EntornoDePagos;

  async function intentarPagar(en: EntornoDePagos = entorno): Promise<{
    estado: number;
    cuerpo: Record<string, unknown>;
    ms: number;
    pagoId?: string;
  }> {
    const b = await barberiaEnPrueba();
    const inicio = Date.now();
    const respuesta = await pagarConYape(en.prueba, b.token);
    const ms = Date.now() - inicio;
    const { rows } = await poolDe('seed').query('SELECT id FROM payment WHERE subscription_id = $1', [
      b.suscripcionId,
    ]);
    return { estado: respuesta.status, cuerpo: respuesta.body, ms, pagoId: rows[0]?.id };
  }

  /** Cada repetición, en un entorno nuevo con la pasarela en `modo`, que se cierra al terminar. */
  function medirLaMeta(
    caso: string,
    modo: 'caido' | 'colgado',
    repeticion: (intento: Awaited<ReturnType<typeof intentarPagar>>) => Promise<void>,
  ) {
    return medirMeta(
      async () => {
        const nuevo = await iniciarEntornoDePagos({ entorno: ENTORNO });
        try {
          await nuevo.simulador.cambiarModo({ modo });
          const intento = await intentarPagar(nuevo);
          await repeticion(intento);
          return intento.ms;
        } finally {
          await nuevo.cerrar();
        }
      },
      { prueba: PRUEBA, caso, meta: META_MS },
    );
  }

  beforeAll(async () => {
    entorno = await iniciarEntornoDePagos({ entorno: ENTORNO });
  });

  afterAll(async () => {
    await entorno.cerrar();
    await cerrarPools();
  });

  it(
    'caído: 503 PAGO_EN_LINEA_NO_DISPONIBLE en 3 s o menos, con la alternativa de transferencia, y el pago ANULADO',
    async () => {
      await medirLaMeta('pasarela caída', 'caido', async (intento) => {
        expect(intento.estado).toBe(503);
        expect(intento.cuerpo).toEqual({
          codigo: 'PAGO_EN_LINEA_NO_DISPONIBLE',
          mensaje: expect.stringContaining('transferencia'),
          detalles: [{ alternativa: 'TRANSFERENCIA' }],
        });
        expect((await filaDePago(intento.pagoId as string)).status).toBe('ANULADO');
      });
    },
    TIEMPO_POR_PRUEBA_MS,
  );

  it(
    'colgado: corta en el tiempo límite de 2 s, con el mismo resultado',
    async () => {
      await medirLaMeta('pasarela colgada', 'colgado', async (intento) => {
        expect(intento.estado).toBe(503);
        expect(intento.ms).toBeGreaterThanOrEqual(1900);
        expect((await filaDePago(intento.pagoId as string)).status).toBe('ANULADO');
      });
    },
    TIEMPO_POR_PRUEBA_MS,
  );

  // 009 (US6, T096; FR-033): margen, no meta. Antes < 100 ms; ahora < 500 ms. Motivo: con el circuito abierto la
  // respuesta tardó 121 ms en la verificación de la fase 5 (sola) y 112 a 449 ms en corridas completas anteriores
  // (004, 005 y 008), por la carga del equipo. 500 ms sigue siendo 4 veces menos que el tiempo límite de 2 s de la
  // pasarela, y lo que prueba el comportamiento no cambia: la solicitud no llega al proveedor.
  it('tras 5 fallos en 60 s el interruptor se abre: la respuesta llega en menos de 500 ms', async () => {
    await entorno.simulador.cambiarModo({ modo: 'caido' });
    // 009 (T096): las dos pruebas de la meta usan sus propios entornos, así que aquí se completan los 5 fallos
    // (antes eran 3, porque las dos anteriores fallaban en este mismo entorno).
    for (let i = 0; i < 5; i += 1) expect((await intentarPagar()).estado).toBe(503);
    await entorno.simulador.cambiarModo({ modo: 'normal' });
    const solicitudesAntes = entorno.simulador.solicitudes().length;
    const intento = await intentarPagar();
    expect(intento.estado).toBe(503);
    expect(intento.ms).toBeLessThan(500);
    // Mientras el circuito está abierto, la solicitud ni siquiera llega al proveedor.
    expect(entorno.simulador.solicitudes()).toHaveLength(solicitudesAntes);
  });

  it('durante la caída, una reserva y la vía pública siguen respondiendo', async () => {
    await entorno.simulador.cambiarModo({ modo: 'caido' });
    const e = await barberiaParaReservar();
    await entorno.prueba.agente.get(`/api/v1/publico/${e.barberia.slug}`).expect(200);
    const { token } = await sesionCliente(e.barberia.tenantId);
    await entorno.prueba.agente
      .post('/api/v1/citas')
      .set({ Authorization: `Bearer ${token}`, 'Idempotency-Key': nuevaClave() })
      .send({ servicioId: e.servicioId, barberoId: e.barberoId, inicio: horaLima(fechaEnDias(3), '10:00') })
      .expect(201);
    await entorno.simulador.cambiarModo({ modo: 'normal' });
  });
});
