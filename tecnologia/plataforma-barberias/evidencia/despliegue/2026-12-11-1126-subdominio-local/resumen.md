# Subdominio por barbería: verificación local (009, fase 8, US8)

**Fecha:** 2026-12-11. **Alcance:** solo local. **No es una prueba de producción:** en `ayacuchobarber.shop` no hay
registro DNS comodín ni certificado comodín, y Caddy acepta solo la raíz y `www`. Ningún subdominio de barbería está
publicado.

## Entorno

- Copia aislada del repositorio (proyecto de Compose `barberias-ec2-local`, no el de desarrollo), con
  `docker-compose.yml` + `despliegue-aws/docker-compose.aws.yml` (el override de Nginx de la EC2, con el server del
  subdominio) y la semilla de demostración ya cargada.
- Sin DNS ni certificado: el Host se elige en la solicitud (pruebas de integración) o Chromium resuelve
  `*.ayacuchobarber.shop` hacia `127.0.0.1` con `--host-resolver-rules` (recorrido). Ninguna solicitud salió hacia el
  dominio real.

## Resultados

| Comprobación                                                                                       | Resultado                                 |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `test:arch` con `sin-host.spec.ts` (T155): `backend/src` no lee el host de la solicitud            | En verde: 4 suites, 64 pruebas            |
| `nginx-publicacion.spec.ts` (T132 y T156), con la sesión cruzada y los casos del Host               | En verde: 36 pruebas (16 de la fase 7)    |
| Recorrido `subdominio` (T157), Chromium en la imagen de Playwright 1.65.1                          | En verde: 2 de 2                          |
| `curl` a `127.0.0.1:8080` con `Host: barberia-demo-centro.ayacuchobarber.shop`                     | 302 a `/b/barberia-demo-centro`           |
| `node --test despliegue-aws/test/` (copia del server sin desvíos, `Caddyfile.comodin.example`)     | En verde                                  |

Lo que demuestran las pruebas de integración (con dos barberías creadas para la prueba):

- Con el token del propietario de A desde el subdominio de B, la agenda, los clientes y los reportes responden
  exactamente lo mismo que desde la raíz, y nunca un identificador ni un nombre de B (FR-045).
- Desde el subdominio de B y sin token, la ruta privada responde 401.
- `GET /` en `<slug>.<dominio>` responde 302 **relativo** a `/b/<slug>`; un slug inexistente también (FR-046).
- Los reservados (`www`, `api`, `admin`, `app`, `plataforma`, `demo`) responden 301 a la raíz, nunca a `/b/`.
- Mayúsculas y puerto en el Host no rompen nada; una etiqueta de 63 caracteres coincide y una de 64 no; un dominio con
  un punto reemplazado (`ayacuchobarberXshop`), un guion inicial, dos guiones seguidos o un nivel de más no coinciden.
- `/b/<slug>` en la raíz responde igual que antes (FR-044).

## Lo que falta para publicarlo (del responsable)

1. Registro DNS comodín `*` en Cloudflare, solo DNS, hacia la EC2 (T154).
2. Caddy con el plugin de Cloudflare y un token de API limitado a la zona, guardado solo en la EC2; certificado
   comodín por DNS-01 (`despliegue-aws/Caddyfile.comodin.example`).
3. Comprobar con `curl -sI` contra el dominio real y guardar la evidencia (T161).

SC-011 queda **sin medir en producción**.
