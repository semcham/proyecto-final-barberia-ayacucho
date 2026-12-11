import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// T155 de 009 (US8, fase 8; FR-045; research R11, análisis M3): el backend NUNCA lee el host de la solicitud. El
// subdominio por barbería (<slug>.ayacuchobarber.shop) solo lo resuelve Nginx con una redirección a /b/<slug>; la
// barbería de toda operación autenticada sale del token y el aislamiento, de RLS. Si algún día el backend leyera el
// host, el aislamiento podría depender de él: esta prueba lo impide.
//
// Los patrones se acotan al objeto de la solicitud. NO se busca `.host` a secas: hay usos legítimos de configuración
// (el host de SMTP en canal-correo-smtp.ts y configuracion.ts) y la carpeta src/host/.

const SRC = join(__dirname, '..', '..', 'src');

export const PATRONES_HOST_DE_SOLICITUD: readonly RegExp[] = [
  /\b(req|request|solicitud)\.(hostname|host)\b/,
  /\bheaders\.host\b/,
  /\bheaders\[['"]host['"]\]/i,
  /['"]x-forwarded-host['"]/i,
  /\.get\(['"]host['"]\)/i,
];

/** Líneas de `texto` que leen el host de la solicitud, con su número. */
export function lecturasDelHost(texto: string): { linea: number; texto: string }[] {
  return texto
    .split(/\r?\n/)
    .map((contenido, i) => ({ linea: i + 1, texto: contenido.trim() }))
    .filter(({ texto: l }) => PATRONES_HOST_DE_SOLICITUD.some((p) => p.test(l)));
}

function archivosTs(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) return archivosTs(ruta);
    return nombre.endsWith('.ts') ? [ruta] : [];
  });
}

describe('sin-host: el backend no lee el host de la solicitud (009 FR-045)', () => {
  describe('casos de control de los patrones', () => {
    it.each([
      [
        'el host de SMTP (canal-correo-smtp.ts)',
        'createTransport({ host: config.smtp.host, port: config.smtp.puerto })',
      ],
      ['la configuración del SMTP (configuracion.ts)', "host: leer('SMTP_HOST', 'mailpit'),"],
      ['una importación de src/host/', "import { Publica } from '../../host/solicitud';"],
      ['la URL pública configurada', 'const base = new URL(config.urlPublica).host;'],
    ])('%s no da falso positivo', (_caso, texto) => {
      expect(lecturasDelHost(texto)).toEqual([]);
    });

    it.each([
      ['req.hostname', 'const slug = req.hostname.split(".")[0];'],
      ['request.host', 'if (request.host === dominio) return;'],
      ['solicitud.hostname', 'const h = solicitud.hostname;'],
      ['headers.host', 'const h = req.headers.host;'],
      ["headers['host']", "const h = solicitud.headers['host'];"],
      ['x-forwarded-host', "const h = req.header('x-forwarded-host');"],
      [".get('host')", "const h = req.get('host');"],
    ])('%s sí falla', (_caso, texto) => {
      expect(lecturasDelHost(texto)).toHaveLength(1);
    });
  });

  it('ningún archivo de backend/src lee el host de la solicitud', () => {
    const archivos = archivosTs(SRC);
    expect(archivos.length).toBeGreaterThan(100);
    const hallazgos = archivos.flatMap((ruta) =>
      lecturasDelHost(readFileSync(ruta, 'utf8')).map(
        ({ linea, texto }) => `${relative(SRC, ruta)}:${linea}: ${texto}`,
      ),
    );
    expect(hallazgos).toEqual([]);
  });
});
