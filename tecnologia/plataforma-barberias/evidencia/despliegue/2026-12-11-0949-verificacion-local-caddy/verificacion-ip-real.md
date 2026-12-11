# T148 · Verificación local de punta a punta de la publicación en la EC2 (2026-12-11)

Entorno: proyecto de Compose aislado `barberias-ec2-local` (copia en %TEMP%, subred 172.31.0.0/24, `.env` generado por
`preparar-entorno`; ni el proyecto ni el volumen del responsable se tocaron), con
`docker-compose.yml + despliegue-aws/docker-compose.aws.yml + despliegue-aws/docker-compose.semilla-mailpit.yml`
(correo a Mailpit), `IP_PROXY_CONFIABLE=172.31.0.1` (puerta del puente de esa subred) y un Caddy local
`caddy:2.10.2-alpine` con el `Caddyfile` versionado más `tls internal` y `reverse_proxy host.docker.internal:8080`
(en la EC2: `127.0.0.1:8080`). La interfaz se compiló con `preparar-frontend` y `version.json` se escribió con la
misma línea de `desplegar.sh` (SHA `20dfd4ea77b39789776059fe21bd4d4e9ff3f8a8`, el HEAD del repositorio al verificar).

## Resultado

- **Hallazgo y corrección durante la verificación:** el primer `up` falló: Nginx no arrancaba porque
  `web.ec2.conf.template` estaba montado DENTRO de la carpeta `./nginx/templates`, que se monta en solo lectura
  (`read-only file system` al crear el punto de montaje). Las pruebas de integración (T131/T132) copian los archivos
  con Testcontainers y no lo detectaban. En la EC2 habría impedido arrancar Nginx. Corregido: `docker-compose.aws.yml`
  monta las plantillas archivo por archivo, y T136b falla si un montaje queda dentro de otro o si falta una plantilla.
- Semilla en el modo publicación: primera carga 47 creadas (2 barberías, 13 cuentas con contraseñas al azar en un
  archivo fuera del repositorio); segunda carga 0 creadas (idempotente), código 0 las dos veces.
- Cabeceras, redirecciones y certificado: [resumen.md](resumen.md) (todo cumple salvo la CDN, no cumplida por
  decisión del responsable).
- IP real y Host reservados (la dirección 172.17.0.1 es la del equipo de la prueba vista por Caddy dentro de Docker):

| Comprobación | Resultado | Esperado | Veredicto |
| --- | --- | --- | --- |
| Por Caddy con X-Forwarded-For falso (203.0.113.50): IP en el registro de Nginx | 172.17.0.1 | la del visitante vista por Caddy; ni 203.0.113.50 ni 172.31.0.1 | cumple |
| Por 127.0.0.1:8080 (puerta del puente) con X-Forwarded-For 203.0.113.9 | 203.0.113.9 | 203.0.113.9 | cumple |
| Ingreso correcto desde B tras 5 fallos desde A | 200 | 200 | cumple |
| Ingreso correcto desde A tras sus 5 fallos | 429 | 429 | cumple |
| Cuenta generada (cliente) entra por Caddy | 200 | 200 | cumple |
| Host api.ayacuchobarber.shop en Nginx | 301 → https://ayacuchobarber.shop/b/barberia-demo-centro | 301 → https://ayacuchobarber.shop/b/barberia-demo-centro | cumple |
| Host admin.ayacuchobarber.shop en Nginx | 301 → https://ayacuchobarber.shop/b/barberia-demo-centro | 301 → https://ayacuchobarber.shop/b/barberia-demo-centro | cumple |
| Host api.ayacuchobarber.shop por Caddy | error (EPROTO) | sin sitio en Caddy: no se atiende (error TLS) | cumple |
| Host 127.0.0.1 en Nginx (salud de desplegar.sh) | 200 | 200 | cumple |

Lo que esta verificación **no** cubre: la EC2 real (otra red, Caddy fuera de Docker y Let's Encrypt), que comprueba el
responsable tras desplegar (T149 y la parte de producción de T146 y T150).