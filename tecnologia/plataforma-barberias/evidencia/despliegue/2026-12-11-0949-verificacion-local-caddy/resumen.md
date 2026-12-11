# Evidencia de la demo publicada (verificacion-local-caddy)

- Fecha: 2026-12-11T14:49:58.159Z
- Dominio: ayacuchobarber.shop (verificación local: conexión redirigida, certificado local)
- Certificado: emisor Caddy Local Authority - ECC Intermediate; nombres ayacuchobarber.shop; vence Dec 12 02:49:41 2026 GMT; válido para el sistema: no
- DNS: no consultado (--sin-dns)
- version.json: 20dfd4ea77b39789776059fe21bd4d4e9ff3f8a8

| Comprobación | Resultado |
| --- | --- |
| HTTPS en la raíz (200) | cumple |
| HTTP → HTTPS (301/308) | cumple |
| www → raíz (301/308) | cumple |
| Raíz con no-cache | cumple |
| Archivo con hash con caché inmutable | cumple |
| Archivo con hash comprimido (gzip) | cumple |
| /api/v1/salud/listo responde listo | cumple |
| /version.json con un SHA | cumple |
| Cloudflare solo DNS (sin cf-ray ni server: cloudflare) | cumple |
| CDN (cf-cache-status presente) | **no cumple** |

La CDN no está activa por decisión del responsable (Cloudflare solo DNS, ADR-037): si la última fila dice
"no cumple", es el resultado esperado y se registra así (FR-041, CDN no cumplida).
