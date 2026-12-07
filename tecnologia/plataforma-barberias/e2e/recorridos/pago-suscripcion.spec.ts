// T057 de 009 (US2-5; FR-013): el propietario de una barbería `e2e-<sufijo>` paga su plan en la pasarela simulada,
// el simulador aprueba, y la suscripción queda pagada con el período nuevo (durante la prueba, empieza al terminar
// la prueba: ver abajo).
import { expect, test } from '@playwright/test';
import { api, contrasena, ingresarAlPanel, sufijo, VERSION } from '../apoyo/datos';

test('el propietario paga con la pasarela simulada y la suscripción queda pagada con el período nuevo', async ({
  page,
}) => {
  const s = sufijo();
  const propietario = {
    nombre: 'Propietario E2E',
    correo: `propietario.e2e-${s}@ejemplo.test`,
    contrasena: contrasena(),
  };
  const registro = await api.post('/barberias', {
    nombreBarberia: `e2e-${s}`,
    propietario,
    aceptaciones: { terminosVersion: VERSION.terminos, politicaDatosVersion: VERSION.politica },
  });
  const token = registro.datos.sesion.tokenAcceso as string;
  const antes = (await api.get('/suscripcion', { token })).datos;
  expect(antes.estado).toBe('TRIAL');
  const planes: { id: string; nombre: string; mediosDisponibles: string[] }[] = (
    await api.get('/planes', { token })
  ).datos;
  const plan = planes.find((p) => p.mediosDisponibles.includes('YAPE'));
  expect(plan, 'ningún plan se paga con Yape (pasarela simulada)').toBeDefined();

  await ingresarAlPanel(page, propietario.correo, propietario.contrasena);
  await page.goto('/app/suscripcion');
  await page.getByRole('radio', { name: new RegExp(`^${plan!.nombre} ·`) }).check();
  await page.getByRole('button', { name: 'Pagar con Yape' }).click();

  // Checkout de la pasarela simulada (http://127.0.0.1:3100, por el puente local): aprobar.
  await expect(page).toHaveURL(/127\.0\.0\.1:3100\/checkout\//);
  await page.getByRole('button', { name: 'Aprobar' }).click();

  // De vuelta en la plataforma: el pago se confirma y la suscripción queda pagada con el período nuevo. Durante la
  // prueba gratuita, la aplicación (003) no corta la prueba: el período pagado empieza cuando ella termina, y la
  // pantalla lo muestra como "Próximo período pagado". La suscripción sigue vigente (en prueba) hasta entonces.
  await expect(page).toHaveURL(/\/app\/suscripcion\?pago=/);
  await expect(page.getByText(/Pago aprobado/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Tu período va del .+ al .+\./)).toBeVisible();
  await expect(page.getByText('Próximo período pagado')).toBeVisible();

  const despues = (await api.get('/suscripcion', { token })).datos;
  expect(['TRIAL', 'ACTIVE']).toContain(despues.estado);
  const periodo =
    despues.estado === 'TRIAL' ? despues.proximoPeriodo : { plan: despues.plan, iniciaEn: null };
  expect(periodo?.plan?.id).toBe(plan!.id);
  if (despues.estado === 'TRIAL') expect(Date.parse(periodo.iniciaEn)).toBe(Date.parse(antes.finPrueba));
  // La cobertura llega ahora hasta el fin del período pagado, al menos 28 días después de donde llegaba.
  expect(Date.parse(despues.finCobertura)).toBeGreaterThanOrEqual(
    Date.parse(antes.finCobertura) + 28 * 86_400_000,
  );
});
