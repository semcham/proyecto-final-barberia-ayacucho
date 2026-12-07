// T055 de 009 (US2-3; FR-013): con la cuenta local de la barbería A (semilla), el propietario ve sus citas del día, y
// una cita conocida de la barbería B (semilla) del mismo día no aparece.
import { expect, test } from '@playwright/test';
import { api, CENTRO, fechaLocal, HUAMANGA, ingresarAlPanel, tokenDe } from '../apoyo/datos';

interface CitaAgenda {
  cliente: { nombre: string };
  estado: string;
}

async function agenda(token: string, fecha: string): Promise<CitaAgenda[]> {
  return (await api.get(`/agenda?fecha=${fecha}`, { token })).datos.citas;
}

test('el propietario ve las citas del día de su barbería y ninguna de la otra', async ({ page }) => {
  const tokenA = await tokenDe(CENTRO.propietario.correo, CENTRO.propietario.contrasena);
  const tokenB = await tokenDe(HUAMANGA.propietario.correo, HUAMANGA.propietario.contrasena);

  // Un día con citas en las dos barberías, y un cliente de B que no es cliente de A.
  let elegido: { fecha: string; deA: string; deB: string } | null = null;
  for (let d = 0; d <= 14 && !elegido; d++) {
    const fecha = fechaLocal(d);
    const citasA = await agenda(tokenA, fecha);
    const nombresA = new Set(citasA.map((c) => c.cliente.nombre));
    const deB = (await agenda(tokenB, fecha)).find((c) => !nombresA.has(c.cliente.nombre));
    if (citasA.length > 0 && deB) elegido = { fecha, deA: citasA[0].cliente.nombre, deB: deB.cliente.nombre };
  }
  expect(elegido, 'la semilla no tiene un día con citas en las dos barberías: cárgala antes').not.toBeNull();
  const { fecha, deA, deB } = elegido!;

  await ingresarAlPanel(page, CENTRO.propietario.correo, CENTRO.propietario.contrasena);
  await page.goto('/app/agenda');
  await page.getByLabel('Fecha').fill(fecha);
  const citas = page.getByRole('region', { name: 'Citas del día' });
  await expect(citas.getByText(deA).first()).toBeVisible();
  await expect(citas.getByText(deB)).toHaveCount(0);
});
