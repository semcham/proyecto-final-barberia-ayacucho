// 009 (US2; research R05): dentro del contenedor `e2e`, el navegador ve la demo como en el equipo de quien la levanta:
// http://localhost:5173 (frontend), http://localhost:4173 (vite preview), http://127.0.0.1:3100 (pasarela simulada) y
// http://localhost:8080 (la interfaz de producción en Nginx, fase 4).
// Son puentes TCP a los servicios de la red de Compose. Hacen falta porque:
// - la cookie de renovación es `Secure`: Chromium solo la guarda en https o en localhost, y sin ella la sesión se
//   pierde al recargar la página;
// - el backend arma los enlaces (activación, verificación, retorno del pago) con URL_PUBLICA=http://localhost:5173, y
//   la pasarela simulada devuelve su checkout en http://127.0.0.1:3100;
// - Vite solo atiende los nombres de host permitidos (localhost y direcciones IP).
// No cambian nada de la aplicación: solo llevan los bytes.
import { createConnection, createServer } from 'node:net';

export const PUENTES = [
  { puerto: 5173, destino: process.env.E2E_FRONTEND ?? 'frontend', puertoDestino: 5173 },
  { puerto: 4173, destino: process.env.E2E_FRONTEND ?? 'frontend', puertoDestino: 4173 },
  { puerto: 3100, destino: process.env.E2E_PASARELA ?? 'pasarela-simulada', puertoDestino: 3100 },
  // 009 (US4): la interfaz de producción, que Nginx sirve en el 8080 (calidad-web/objetivo.mjs).
  { puerto: 8080, destino: 'nginx', puertoDestino: 8080 },
];

function puente({ puerto, destino, puertoDestino }, direccion) {
  return new Promise((resolver) => {
    const servidor = createServer((entrada) => {
      const salida = createConnection({ host: destino, port: puertoDestino });
      entrada.pipe(salida).pipe(entrada);
      const cerrar = () => {
        entrada.destroy();
        salida.destroy();
      };
      entrada.on('error', cerrar);
      salida.on('error', cerrar);
    });
    // Si la dirección no existe en el contenedor (::1 sin IPv6) o el puerto ya está tomado, se sigue sin ese puente.
    servidor.once('error', () => resolver(null));
    servidor.listen(puerto, direccion, () => resolver(servidor));
  });
}

/** Abre los puentes en 127.0.0.1 y ::1. Devuelve una función que los cierra. */
export async function abrirPuentes(puentes = PUENTES) {
  const servidores = [];
  for (const p of puentes) {
    for (const direccion of ['127.0.0.1', '::1']) {
      const s = await puente(p, direccion);
      if (s) servidores.push(s);
    }
  }
  return async () => {
    await Promise.all(servidores.map((s) => new Promise((r) => s.close(() => r()))));
  };
}
