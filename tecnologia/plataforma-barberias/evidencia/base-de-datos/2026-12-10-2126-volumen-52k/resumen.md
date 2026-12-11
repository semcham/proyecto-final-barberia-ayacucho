# Volumen de citas: 52000 (US5, FR-026)

- Barberías `volumen-*`: 50; día ancla (Lima): 2026-12-10.
- Citas antes: 0; pedidas: 52000; después: 52000.
- Inserción: psql como `barberias_app` dentro del contenedor `db`, una transacción por barbería (`semilla/volumen.sql`); citas e historial de estados.
- Muestra: 10400 citas en 11339 ms (1.09 ms por cita).
- Proyección: 0.8 min para las 41600 citas que faltan (límite 45 min).
- Tiempo total de la inserción: 59.9 s.

Detalle por barbería en `crudo.json`.
