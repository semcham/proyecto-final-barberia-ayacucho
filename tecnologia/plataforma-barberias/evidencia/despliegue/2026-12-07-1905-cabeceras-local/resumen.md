# Cabeceras de la interfaz de producción en el 8080 (009, fase 4, T078)

- Copia de verificación `barberias-verificacion` (subred 172.29.0.0/24), con el build de `preparar-frontend`
  (`npm ci` y `npm run build`) servido por Nginx en su puerto 8080, publicado como `http://localhost:8080`.
- Comando: `curl -sI` (y `curl -s` para comparar el cuerpo de `/app/agenda` con el de `/`). Salida completa en
  [`cabeceras.txt`](cabeceras.txt), sin cookies (ninguna respuesta las trajo).
- Segunda captura: la [primera](../2026-12-07-1901-cabeceras-local/cabeceras.txt) mostró que el 404 de un archivo de
  `/assets/` que no existe llevaba `Cache-Control: public, max-age=31536000, immutable` (por `add_header ... always`).
  Se agregó esa aserción a la prueba `web-estaticos` (falló), se quitó `always` en `web.conf.template` (pasó) y se
  volvió a capturar.

| Solicitud | Estado | `Cache-Control` | Otras |
| --- | --- | --- | --- |
| `GET /` | 200 | `no-cache` | `text/html; charset=utf-8` |
| `GET /index.html` | 200 | `no-cache` | el mismo `ETag` que `/` |
| `GET /app/agenda` | 200 | `no-cache` | el mismo cuerpo que `/` (el `index.html`) |
| `GET /assets/index-<hash>.js` | 200 | `public, max-age=31536000, immutable` | sin `Accept-Encoding`: sin comprimir |
| `GET /assets/index-<hash>.js` con `Accept-Encoding: gzip` | 200 | `public, max-age=31536000, immutable` | `Content-Encoding: gzip`, `Vary: Accept-Encoding` |
| `GET /assets/index-<hash>.css` con `Accept-Encoding: gzip` | 200 | `public, max-age=31536000, immutable` | `Content-Encoding: gzip` |
| `GET /assets/app-noexiste.js` | 404 | (ninguno) | no devuelve la página principal |
| `GET /favicon.svg` | 200 | `public, max-age=3600` | `image/svg+xml` |
| `GET /robots.txt` | 200 | `public, max-age=3600` | `text/plain` |
| `GET /api/v1/salud/listo` | 200 | (el de la API) | `X-Instancia: backend-1`: pasa al `upstream api` |

`Server: nginx`, sin versión (`server_tokens off`), en todas.
