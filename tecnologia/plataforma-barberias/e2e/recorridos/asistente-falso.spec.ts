// T056 de 009 (US2-4; FR-002, FR-013): un cliente pregunta por los servicios y la respuesta lista los del catálogo.
// Primero se comprueba que la réplica usa el proveedor FALSO: el lanzador (e2e/estabilidad o el comando del README)
// lee `printenv IA_PROVEEDOR` en backend-1 con `docker compose exec` y lo pasa como E2E_IA_PROVEEDOR (desde dentro del
// contenedor no se puede consultar Docker). Sin esa comprobación, el recorrido falla y no pregunta nada.
import { expect, test } from '@playwright/test';
import { api, CENTRO, crearClienteVerificado, ingresarComoCliente } from '../apoyo/datos';

test('el asistente con el proveedor falso responde con los servicios del catálogo', async ({ page }) => {
  expect(process.env.E2E_IA_PROVEEDOR, 'IA_PROVEEDOR de la réplica (printenv en backend-1)').toBe('falso');

  const slug = CENTRO.slugEsperado;
  const servicios: string[] = (await api.get(`/publico/${slug}`)).datos.servicios.map(
    (s: { nombre: string }) => s.nombre,
  );
  expect(servicios.length).toBeGreaterThan(0);
  const cliente = await crearClienteVerificado(slug);

  await ingresarComoCliente(page, slug, cliente.correo, cliente.contrasena);
  await page.goto('/asistente');
  await page.getByLabel('Tu pregunta').fill('¿Qué servicios ofrecen?');
  await page.getByRole('button', { name: 'Preguntar' }).click();

  const conversacion = page.getByRole('log', { name: 'Conversación' });
  await expect(conversacion).toHaveAttribute('aria-busy', 'false');
  for (const nombre of servicios) await expect(conversacion.getByText(nombre).first()).toBeVisible();
});
