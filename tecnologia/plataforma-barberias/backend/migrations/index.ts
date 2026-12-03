import type { Migration, MigrationProvider } from 'kysely';
import * as m0001 from './0001_nucleo_identidad';
import * as m0002 from './0002_sesiones_y_activacion';
import * as m0003 from './0003_autenticacion_sin_tenant';
import * as m0004 from './0004_suscripciones';
import * as m0005 from './0005_aceptacion_terminos';
import * as m0006 from './0006_intentos_login';
import * as m0007 from './0007_bloqueo_suscripcion';
import * as m0008 from './0008_periodo_gracia_renovacion';
import * as m0009 from './0009_cuenta_cliente';
import * as m0010 from './0010_catalogo';
import * as m0011 from './0011_citas';
import * as m0012 from './0012_lectura_publica';
import * as m0013 from './0013_salud_listo';
import * as m0014 from './0014_planes_y_suscripcion';
import * as m0015 from './0015_pagos';
import * as m0016 from './0016_plataforma';
import * as m0017 from './0017_tareas';
import * as m0018 from './0018_url_de_pago';
import * as m0019 from './0019_marca_fecha_anterior';
import * as m0020 from './0020_motivo_en_auditoria';
import * as m0021 from './0021_salida_de_eventos';
import * as m0022 from './0022_canal_y_consentimiento_whatsapp';
import * as m0023 from './0023_citas_reprogramacion';
import * as m0024 from './0024_avisos';
import * as m0025 from './0025_intentos_enlaces';
import * as m0026 from './0026_purga_avisos';
import * as m0027 from './0027_historial_por_enlace';
import * as m0028 from './0028_adelanto_configuracion';
import * as m0029 from './0029_adelantos';
import * as m0030 from './0030_avisos_adelanto';
import * as m0031 from './0031_asistente';
import * as m0032 from './0032_solicitudes_datos';
import * as m0033 from './0033_auditoria_indicadores';
import * as m0034 from './0034_vistas_de_conteo';
import * as m0035 from './0035_intentos_con_hash';
import * as m0036 from './0036_acceso_verificado';
import * as m0037 from './0037_carga_lote';
import * as m0038 from './0038_qr_adelanto_5mb';

// Registro explícito de migraciones, en orden. Cada historia agrega aquí las suyas.
// (Un proveedor estático evita depender de importaciones dinámicas de archivos .ts.)
const MIGRACIONES: Record<string, Migration> = {
  '0001_nucleo_identidad': m0001,
  '0002_sesiones_y_activacion': m0002,
  '0003_autenticacion_sin_tenant': m0003,
  '0004_suscripciones': m0004,
  '0005_aceptacion_terminos': m0005,
  '0006_intentos_login': m0006,
  '0007_bloqueo_suscripcion': m0007,
  '0008_periodo_gracia_renovacion': m0008,
  '0009_cuenta_cliente': m0009,
  '0010_catalogo': m0010,
  '0011_citas': m0011,
  '0012_lectura_publica': m0012,
  '0013_salud_listo': m0013,
  '0014_planes_y_suscripcion': m0014,
  '0015_pagos': m0015,
  '0016_plataforma': m0016,
  '0017_tareas': m0017,
  '0018_url_de_pago': m0018,
  '0019_marca_fecha_anterior': m0019,
  '0020_motivo_en_auditoria': m0020,
  '0021_salida_de_eventos': m0021,
  '0022_canal_y_consentimiento_whatsapp': m0022,
  '0023_citas_reprogramacion': m0023,
  '0024_avisos': m0024,
  '0025_intentos_enlaces': m0025,
  '0026_purga_avisos': m0026,
  '0027_historial_por_enlace': m0027,
  '0028_adelanto_configuracion': m0028,
  '0029_adelantos': m0029,
  '0030_avisos_adelanto': m0030,
  '0031_asistente': m0031,
  // 007 (T008): solicitudes sobre datos personales.
  '0032_solicitudes_datos': m0032,
  // 007 (T032): auditoría de las consultas de indicadores de la plataforma.
  '0033_auditoria_indicadores': m0033,
  // 007 (T048): vistas de solo conteo de la plataforma (requiere el rol barberias_conteos de db/init).
  '0034_vistas_de_conteo': m0034,
  // 007 (T062): login_attempt guarda el origen solo como hash con sal (INTENTOS_SAL_IP).
  '0035_intentos_con_hash': m0035,
  // 010 (T037): verificación del correo, enlaces de cuenta, sus intentos, las funciones de sistema y los avisos de la
  // cuenta (constitución 1.8.0, ADR-036).
  '0036_acceso_verificado': m0036,
  // 011 (T012): cargas en lote del catálogo (idempotencia de la carga de servicios y barberos).
  '0037_carga_lote': m0037,
  // 008 (cambio del 2026-12-02): el QR del adelanto admite hasta 5 MB, como la captura.
  '0038_qr_adelanto_5mb': m0038,
};

/** Nombre de la última migración que conoce el código (GET /salud/listo, 006). */
export const ULTIMA_MIGRACION = Object.keys(MIGRACIONES).sort().at(-1) as string;

export class ProveedorDeMigraciones implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    return MIGRACIONES;
  }
}
