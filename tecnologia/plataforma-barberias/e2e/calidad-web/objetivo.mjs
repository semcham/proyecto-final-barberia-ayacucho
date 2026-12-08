// T081 de 009 (US4; análisis M6): el objetivo de axe y Lighthouse. Sin dependencias (lo prueba node --test en el equipo).
//
// - La interfaz de producción (Nginx en el 8080, fase 4) si responde. El navegador la abre como http://localhost:8080,
//   por un puente TCP a nginx:8080 (apoyo/puentes.mjs): Chromium solo guarda la cookie de renovación `Secure` en https o
//   en localhost, y sin ella las pantallas con sesión se medirían como la página de inicio de sesión. Los bytes son los
//   mismos que sirve nginx:8080.
// - Si no, `vite preview` (http://localhost:4173 por el puente local; lo levanta calidad-web.sh/.ps1 en el contenedor
//   frontend). Nunca el servidor de desarrollo.

/** @param {(url: string, init?: object) => Promise<{ ok: boolean }>} [pedir] */
export async function elegirObjetivo(pedir = fetch) {
  try {
    const r = await pedir('http://nginx:8080/', { signal: AbortSignal.timeout(3000) });
    if (r.ok)
      return {
        nombre: 'nginx-8080',
        base: 'http://localhost:8080',
        descripcion: 'interfaz de producción (http://nginx:8080, por el puente localhost:8080)',
      };
  } catch {}
  return {
    nombre: 'vite-preview',
    base: 'http://localhost:4173',
    descripcion: 'vite preview (vite build; http://frontend:4173 por el puente localhost:4173)',
  };
}
