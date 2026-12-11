# Volumen de citas: 260000 (US5, FR-026)

- Barberías `volumen-*`: 50; día ancla (Lima): 2026-12-10.
- Citas antes: 130003; pedidas: 260000; después: 260000.
- Inserción: psql como `barberias_app` dentro del contenedor `db`, una transacción por barbería (`semilla/volumen.sql`); citas e historial de estados.
- Muestra: 10397 citas en 10914 ms (1.05 ms por cita).
- Proyección: 2.1 min para las 119600 citas que faltan (límite 45 min).
- Tiempo total de la inserción: 173.2 s.

Detalle por barbería en `crudo.json`.
