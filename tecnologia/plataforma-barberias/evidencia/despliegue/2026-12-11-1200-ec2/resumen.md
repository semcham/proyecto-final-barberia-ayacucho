# Evidencia de la demo publicada (ec2)

- Fecha: 2026-12-11T17:00:58.939Z
- Dominio: ayacuchobarber.shop
- Certificado: emisor Let's Encrypt; nombres ayacuchobarber.shop; vence Mar  8 19:27:03 2027 GMT; válido para el sistema: sí
- DNS: 1 registro(s) A en la raíz y 1 en www (las direcciones no se guardan)
- version.json: fa14d8833ac45616a6334ad7d91beffbb9dde230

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
