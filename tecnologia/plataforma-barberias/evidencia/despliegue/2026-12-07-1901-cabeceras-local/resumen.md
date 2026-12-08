# Cabeceras de la interfaz de producción en el 8080: primera captura (009, fase 4, T078)

Guardada tal como salió. Mostró un defecto de la plantilla: el 404 de `GET /assets/app-noexiste.js` llevaba
`Cache-Control: public, max-age=31536000, immutable` (por `add_header ... always` en `location /assets/`), y un 404 no
debe guardarse un año en la caché del navegador. Se corrigió en `nginx/templates/web.conf.template` (sin `always`), con
su aserción en `backend/test/integration/escalado/web-estaticos.spec.ts`, y se volvió a capturar:
[segunda captura](../2026-12-07-1905-cabeceras-local/resumen.md).

La última línea de `cabeceras.txt` tiene un carácter mal codificado ("¿" escrito desde la consola de Windows); no
afecta a las cabeceras.
