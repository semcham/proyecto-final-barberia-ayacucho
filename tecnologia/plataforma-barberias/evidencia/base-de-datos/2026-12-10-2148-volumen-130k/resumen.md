# Volumen de citas: 130000 (US5, FR-026)

- Barberías `volumen-*`: 50; día ancla (Lima): 2026-12-10.
- Citas antes: 52005; pedidas: 130000; después: 130000.
- Inserción: psql como `barberias_app` dentro del contenedor `db`, una transacción por barbería (`semilla/volumen.sql`); citas e historial de estados.
- Muestra: 10915 citas en 15843 ms (1.45 ms por cita).
- Proyección: 1.6 min para las 67080 citas que faltan (límite 45 min).
- Tiempo total de la inserción: 128.2 s.

Detalle por barbería en `crudo.json`.
