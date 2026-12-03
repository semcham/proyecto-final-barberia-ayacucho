import { type Kysely, sql } from 'kysely';

// Funcionalidad 008 (cambio del 2026-12-02): el QR de Yape o Plin que sube el propietario admite hasta 5 MB, como la
// captura del pago (antes, 1 MB). Solo cambia el tope del QR en la restricción booking_deposit_file_tipo de la
// migración 0028; los tipos permitidos, la captura, los permisos y las políticas RLS no cambian.
//
// Reversión: vuelve a 1 MB. Si ya hay un QR de más de 1 MB guardado, PostgreSQL rechaza la restricción y la reversión
// falla sin cambiar nada (la transacción de la migración se deshace): hay que decidir antes qué hacer con esos QR.

const UN_MB = 1048576;
const CINCO_MB = 5242880;

function restriccionDeTipo(maximoQr: number): string {
  return `
    ALTER TABLE booking_deposit_file DROP CONSTRAINT booking_deposit_file_tipo;
    ALTER TABLE booking_deposit_file ADD CONSTRAINT booking_deposit_file_tipo CHECK (
      (kind = 'QR' AND content_type IN ('image/jpeg', 'image/png') AND size_bytes BETWEEN 1 AND ${maximoQr})
      OR (kind = 'CAPTURA' AND content_type IN ('image/jpeg', 'image/png', 'application/pdf')
          AND size_bytes BETWEEN 1 AND ${CINCO_MB})
    );
  `;
}

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql.raw(restriccionDeTipo(CINCO_MB)).execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql.raw(restriccionDeTipo(UN_MB)).execute(db);
}
