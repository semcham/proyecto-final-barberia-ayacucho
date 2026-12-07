// T054 de 009 (US2-2; FR-013): un cliente `e2e-<sufijo>@ejemplo.test` se registra por el enlace de una barbería de
// la semilla, verifica su correo con el enlace que llega al buzón (Mailpit), reserva, ve la cita en "Mis citas" y la
// cancela; el horario vuelve a estar libre.
import { expect, test } from '@playwright/test';
import { leerTokenDeCuenta } from '../../semilla/lib/buzon.mjs';
import { api, BUZON, CENTRO, contrasena, sufijo, tokenDe } from '../apoyo/datos';

const SLUG = CENTRO.slugEsperado;

/** ¿Está libre la hora `inicio` con ese barbero, según la vía pública? */
async function libre(servicioId: string, barberoId: string, inicio: string): Promise<boolean> {
  const fecha = new Date(Date.parse(inicio) - 5 * 3600_000).toISOString().slice(0, 10);
  const r = await api.get(
    `/publico/${SLUG}/horarios?${new URLSearchParams({ servicio: servicioId, fecha })}`,
  );
  return (r.datos.horas as { inicio: string; barberoIds: string[] }[]).some(
    (h) => Date.parse(h.inicio) === Date.parse(inicio) && h.barberoIds.includes(barberoId),
  );
}

test('un cliente se registra, reserva, ve su cita, la cancela y el horario queda libre', async ({ page }) => {
  const s = sufijo();
  const cliente = { nombre: `Cliente E2E ${s}`, correo: `e2e-${s}@ejemplo.test`, clave: contrasena() };
  const catalogo = (await api.get(`/publico/${SLUG}`)).datos;
  const servicio = catalogo.servicios[0];
  const barbero = catalogo.barberos.find((b: { servicioIds: string[] }) =>
    b.servicioIds.includes(servicio.id),
  );

  // 1. Registro por el enlace de la barbería.
  await page.goto(`/b/${SLUG}/registro`);
  await page.getByLabel('Tu nombre').fill(cliente.nombre);
  await page.getByLabel('Correo').fill(cliente.correo);
  await page.getByLabel('Teléfono').fill(`9${String(Date.now()).slice(-8)}`);
  await page.getByLabel('Contraseña', { exact: true }).fill(cliente.clave);
  await page.getByRole('checkbox', { name: /política de tratamiento de datos/ }).check();
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page).not.toHaveURL(/\/registro$/);

  // 2. Verificación del correo con el enlace del buzón.
  const token = await leerTokenDeCuenta({ buzon: BUZON, correo: cliente.correo, esperaMaximaMs: 120_000 });
  await page.goto(`/verificar#${token}`);
  await page.getByRole('button', { name: 'Verificar mi correo' }).click();
  await expect(page.getByRole('heading', { name: 'Tu correo está verificado' })).toBeVisible();

  // 3. Reserva guiada: servicio, barbero, el primer día con horas libres y la primera hora.
  await page.goto(`/b/${SLUG}/reservar`);
  await page.getByRole('button', { name: new RegExp(servicio.nombre) }).click();
  await page.getByRole('button', { name: new RegExp(barbero.nombre) }).click();
  await expect(page.getByRole('heading', { name: '¿Qué día y a qué hora?' })).toBeVisible();
  const dias = page.getByRole('group', { name: 'Día', exact: true }).getByRole('button', { disabled: false });
  const horas = page.getByRole('group', { name: /^Horas libres de la/ }).getByRole('button');
  const sinHoras = page.getByText('No hay horas libres ese día');
  const totalDias = await dias.count();
  expect(totalDias).toBeGreaterThan(0);
  for (let i = 0; i < totalDias; i++) {
    await dias.nth(i).click();
    await expect(dias.nth(i)).toHaveAttribute('aria-pressed', 'true');
    // Espera a que termine la consulta del día: o hay horas, o el aviso de que no hay.
    await expect(horas.first().or(sinHoras)).toBeVisible();
    if ((await horas.count()) > 0) break;
  }
  expect(await horas.count(), 'ningún día de los próximos tiene horas libres').toBeGreaterThan(0);
  await horas.first().click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Confirmar cita' }).click();
  await expect(page.getByRole('heading', { name: 'Tu cita está confirmada' })).toBeVisible();

  const tokenCliente = await tokenDe(cliente.correo, cliente.clave, SLUG);
  const citas = (await api.get('/clientes/yo/citas?pagina=1&tamano=10', { token: tokenCliente })).datos
    .elementos;
  expect(citas).toHaveLength(1);
  const cita = citas[0];
  expect(await libre(servicio.id, barbero.id, cita.inicio)).toBe(false);

  // 4. La cita aparece en "Mis citas" y se cancela desde ahí.
  await page.getByRole('link', { name: 'Ver mis citas' }).click();
  await expect(page).toHaveURL(/\/mis-citas$/);
  const tarjeta = page.getByRole('article').filter({ hasText: servicio.nombre });
  await expect(tarjeta).toHaveCount(1);
  await tarjeta.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Sí, cancelar la cita' }).click();
  await expect(page.getByRole('button', { name: 'Sí, cancelar la cita' })).toHaveCount(0);

  // 5. El horario vuelve a estar libre.
  await expect.poll(() => libre(servicio.id, barbero.id, cita.inicio), { timeout: 20_000 }).toBe(true);
  const despues = (await api.get('/clientes/yo/citas?pagina=1&tamano=10', { token: tokenCliente })).datos
    .elementos;
  expect(despues[0].estado).toBe('CANCELADA');
});
