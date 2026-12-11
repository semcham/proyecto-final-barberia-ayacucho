# Contrato: evidencia guardada y criterios de evaluación

## 1. Reglas (FR-004)

- Cada cifra citada en `docs/` o en el README enlaza su carpeta en `tecnologia/plataforma-barberias/evidencia/`
  (SC-002).
- `resumen.md` se genera a partir de `crudo.*`. Una cifra que no esté en `crudo.*` no puede aparecer.
- "No cumple" se guarda y se cita tal cual. Si una medición se repite, se citan todas las corridas.
- Nunca se guardan secretos, cookies, tokens, el contenido del `.env`, las contraseñas de la demo publicada, ni
  identificadores de cuenta, de zona o del túnel.
- **De Playwright solo se versiona el informe JSON filtrado** (título, archivo, estado, duración y error con tokens y
  correos enmascarados). Las trazas, las capturas, los videos y el informe HTML van a `evidencia/**/no-versionado/`,
  que ignora el `.gitignore`.
- **Planes sin parámetros:** `auto_explain` corre con `log_parameter_max_length=0`, y `extraer-planes` guarda solo el
  texto de la consulta con `$1`, `$2`…
- **Antes de cada commit** se ejecuta `node evidencia/scripts/revisar-secretos.mjs` (JWT, `otpauth://`, `Bearer`,
  `set-cookie`, `-----BEGIN`, tokens de GitHub, credenciales del túnel). También corre en el trabajo `herramientas` de
  la CI.
- `entorno.json` toma el SHA de `EVIDENCIA_GIT_SHA` en la copia de verificación, que no tiene `.git`.
- Los JSON de Lighthouse de más de 5 MB se guardan comprimidos con gzip (`.json.gz`).

## 2. Criterios de evaluación → evidencia en el repositorio

Estado al cierre, 2026-12-11 (ver [Desviaciones](../spec.md#desviaciones) y §3): construidas las fases 1 a 7, y la
fase 8 preparada y probada en local sin publicar. La publicación usa una EC2 con Caddy (ADR-037) en lugar del túnel
con CDN previsto: por eso la columna "Evidencia prevista" todavía nombra `publicacion/cloudflared/config.yml` y
`publicacion.conf.template`, que no existen; sus equivalentes reales están en `despliegue-aws/`. Las limitaciones que
quedan están en §3.

| Criterio                                        | Estado                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Evidencia prevista                                                                                                                                                                                                                                                                                                                                    | Historia           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| **6. Pruebas End to End**                       | **Construido y ejecutado en local** (fase 3, 2026-12-07): 5 recorridos con Playwright, **5 de 5 en 5 corridas seguidas** ([evaluación](../../../tecnologia/plataforma-barberias/evidencia/e2e/2026-12-07-1708-evaluacion.md)); comando en el README. Trabajo `e2e` de la CI solo con `workflow_dispatch`; sus 3 corridas, pendientes del responsable (T067), y hasta entonces los recorridos son un comando manual                                                                                                                                                                                                                       | `e2e/recorridos/` (5 recorridos), `evidencia/e2e/` (5 corridas locales, 3 en el CI y `evaluacion.md`), el trabajo `e2e` del CI y el comando en el README                                                                                                                                                                                              | US2                |
| **8. Escalabilidad del frontend y backend**     | **Construido salvo la CDN** (fases 2, 3 y 4, 2026-12-07). PR02 medido con k6 en la fase 2, **no cumple** ([reserva](../../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1323-reserva/resumen.md)). Lighthouse con `vite preview` (fase 3, 2026-12-07): en celular **no cumple** la meta de 90 en 3 de 4 pantallas (catálogo 53, reserva 67, panel 74; plataforma 90), en escritorio 92 a 99 ([resumen](../../../tecnologia/plataforma-barberias/evidencia/rendimiento-web/2026-12-07-1750-vite-preview/resumen.md)). Fase 4: Nginx sirve el build en el 8080 con caché `immutable` en `/assets/` y `no-cache` en el `index.html` ([cabeceras](../../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-07-1905-cabeceras-local/resumen.md); `web-estaticos` en `test:int`); PR03 de 2 a 3 réplicas **no cumple** el throughput y sí las 0 perdidas: 1,09× a 40 por segundo ([resumen](../../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1906-escalado-pr03/resumen.md)) y 1,35× a 80 por segundo, 47,12 → 63,51 respuestas por segundo ([resumen](../../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1912-escalado-pr03/resumen.md)), con las réplicas en la CPU de un solo equipo; Lighthouse contra el 8080, en celular 66, 72, 79 y 97 (**no cumple** en 3 de 4) y en escritorio 70, 98, 100 y 100 ([resumen con la comparación](../../../tecnologia/plataforma-barberias/evidencia/rendimiento-web/2026-12-07-1917-nginx-8080/resumen.md)). En la EC2 (2026-12-11), caché `immutable` y gzip servidos a través de Caddy ([evidencia](../../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md)). **CDN no cumplida** (FR-041): Cloudflare solo DNS por decisión del responsable (ADR-037), sin `cf-cache-status`. **Sin medir en AWS:** 1 réplica frente a 2 y el uso de CPU; todas las cifras de carga y escalado son del equipo local. Lo medido antes de 009 por 006 (horarios con 1 y 2 réplicas, caída de una réplica) está en el [quickstart de 006](../../006-escalado-cache-balanceo/quickstart.md) §6 y no es evidencia de este criterio                                                                                                       | `nginx/templates/web.conf.template` (caché inmutable y SPA), `evidencia/carga/*-escalado-pr03/` (throughput con 2 y 3 instancias y solicitudes perdidas), `evidencia/carga/*-reserva/` (PR02, la misma medición de US1), `evidencia/rendimiento-web/` (Lighthouse con `vite preview` y contra el 8080) y `cf-cache-status` en `evidencia/despliegue/` | US4, US1, US2, US7 |
| **9. Escalabilidad de base de datos**           | **Construido y medido en local** (fase 6, 2026-12-10): planes de las 5 consultas críticas con 52 000, 130 000 y 260 000 citas, extrapolación a 1 000 000 marcada como estimación, pool y simulacro PR22 (**cumple**: restauración en 77,4 s, RLS conservada) ([volumen](../../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2223-volumen-extrapolacion/resumen.md), [pool](../../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2226-pool/resumen.md), [acta PR22](../../../tecnologia/plataforma-barberias/evidencia/base-de-datos/2026-12-10-2235-simulacro-pr22/acta.md)). **En la EC2 no hay respaldos automatizados** (§3)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `evidencia/base-de-datos/` (planes con índices y sin parámetros, cálculo del pool con 2 y 3 instancias, volúmenes de 52 000, 130 000 y 260 000 citas con la extrapolación marcada como estimación, acta del simulacro PR22 con tiempos frente al RPO y al RTO) y el texto de lo no construido en despliegue §8                                        | US5                |
| **10. Dominio, subdominio, DNS y CDN**          | **Dominio, DNS y HTTPS: cumplido en la EC2** (2026-12-11, commit `fa14d88`): `https://ayacuchobarber.shop` con certificado de Let's Encrypt, HTTP → HTTPS, `www` → raíz, `version.json` con el SHA, IP real de cada visitante en Nginx; **9 de 10 comprobaciones cumplen** ([evidencia](../../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md)). **CDN no cumplida** (Cloudflare solo DNS, ADR-037). **Subdominio por barbería: preparado y probado en local, no publicado** (falta el DNS comodín y el certificado DNS-01; [evidencia local](../../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1126-subdominio-local/resumen.md)). ADR-035 revisado por ADR-037                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `publicacion/cloudflared/config.yml`, `nginx/templates/publicacion.conf.template`, `evidencia/despliegue/` (DNS, certificado y cabeceras con `cf-cache-status`), ADR-035 y, con US8, los subdominios por barbería con la prueba de sesión cruzada                                                                                                     | US7, US8           |
| **12. CI/CD**                                   | **Construido en parte.** Construido por 009: el trabajo `herramientas` (pruebas de Node, también las de `carga/` desde la fase 2 y las de `e2e/` desde la fase 3, Prettier, ESLint, `revisar-secretos`, `validar-compose`, y `npm ci`, `npm audit` y `tsc` del paquete `e2e`) y el trabajo `e2e`, solo con `workflow_dispatch` y sin secretos (fase 3), en el [flujo de CI](../../../.github/workflows/plataforma-barberias.yml). La auditoría de dependencias ya existía antes de 009 (`npm audit` en `backend`; `audit-ci` en `frontend`, de 004). **Fase 5 (2026-12-08):** cobertura sin umbral en los trabajos `backend` (unitarias con `--coverage`; la integración sin cobertura) y `frontend` (`test:cobertura`), cada una con su `coverage-summary.json` como artefacto (`cobertura-backend` y `cobertura-frontend`); la insignia del flujo en los dos README; cobertura medida en una corrida aparte, que no cuenta para SC-009: backend, líneas 98.2 % y ramas 84.23 % ([resumen](../../../tecnologia/plataforma-barberias/evidencia/cobertura/2026-12-08-1529-backend/resumen.md)); frontend, líneas 94.49 % y ramas 83.57 % ([resumen](../../../tecnologia/plataforma-barberias/evidencia/cobertura/2026-12-08-1529-frontend/resumen.md)). La CI en verde con los artefactos y la insignia tras el push, pendientes del responsable (T110). **Fase 7:** trabajo `artefacto-frontend` y despliegue continuo por extracción **funcionando en la EC2** (registro `publicaciones.jsonl`, 2026-12-11): corrida 133 (`fa14d88`) **fallida** en la etapa `desplegar` (`rsync` código 23: `backend/dist` creado como root); corrida 134 (`67a2a8d`) publicada en 267 s tras devolver `backend/dist` a mano; corrida 135 (`ea7d7b0`, con la corrección T145c `e8276b7`) publicada en 291 s **sin intervención**, `version.json` sirve `ea7d7b0`. **SC-010: el tiempo cumple** (umbral < 15 min, 900 s); que una corrida roja no se publica está cubierto por las pruebas del actualizador, no observado en la EC2. Las corridas 134 y 135 eran verdes (el actualizador solo toma corridas verdes de `push` en `main`), así que la CI de la fase 8 pasó en verde | El flujo de CI (cobertura, `herramientas` con pruebas, Prettier, ESLint, auditoría y revisión de secretos, `e2e` y `artefacto-frontend`), la insignia en el README, `publicacion/actualizador/` y `evidencia/despliegue/publicaciones.jsonl` (tiempo de la CI verde a la publicación)                                                                 | US6, US7           |
| **13. Pruebas de carga con k6**                 | **Construido y medido** (fase 2, 2026-12-07), ADR-034 aplicado. Las tres mediciones **no cumplen**: [catalogo](../../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1316-catalogo/resumen.md) p95 2 015 ms y [horarios](../../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1320-horarios/resumen.md) p95 7 530,4 ms (meta 800 ms; 0 respuestas 5xx), [reserva](../../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1323-reserva/resumen.md) p95 3 213,5 ms (meta 1 500 ms) y error técnico 74,8 % (meta 1 %, casi todo 429). CI pendiente del push del responsable | `carga/escenarios/` (3 escenarios con umbrales), `evidencia/carga/` (resultados medidos, "cumple" o "no cumple") y ADR-034                                                                                                                                                                                                                            | US1                |
| **14. Código fuente y base de datos en GitHub** | **Construido** (fase 1, 2026-11-19): [migraciones](../../../tecnologia/plataforma-barberias/backend/migrations/) 0001–0038, [semilla](../../../tecnologia/plataforma-barberias/semilla/README.md) versionada e idempotente y [`scripts/preparar-entorno.*`](../../../tecnologia/plataforma-barberias/scripts/). **Pendiente:** el arranque cronometrado desde el README en bash y PowerShell (SC-001, T026)                                                                                                                                                                                                        | Migraciones, `semilla/`, `scripts/preparar-entorno.*` y el README probado en bash y PowerShell (SC-001)                                                                                                                                                                                                                                               | US3                |

Si una historia se recorta o se aplaza, su fila dice "no construido" con el motivo, en esta tabla y en
`docs/trazabilidad.md`.

**Fase 10 (US9, agregada el 2026-12-11): especificada y aclarada, sin construir.** Afecta al criterio 8 (Lighthouse en celular)
y a la accesibilidad de los criterios 6 y 12. Hasta que se construya, la tabla de arriba no cambia. Su evidencia
prevista es `evidencia/rendimiento-web/*-fase10-linea-base/`, `*-dominio-linea-base/` y `*-auditoria/`, la medición
posterior, `evidencia/interfaz-rediseno/` (antes y después) y la prueba de tokens y contraste. Sus metas (SC-012 a
SC-014) están aceptadas por el responsable (Q6), pero son metas, no resultados. Se sube en dos pushes completos y en
verde (rendimiento y rediseño entero), con una medición del catálogo en el dominio después de cada uno (T188b).

## 3. Limitaciones conocidas al cierre (2026-12-11)

Lo que la demo publicada **no** tiene o **no** demostró. Ninguna de estas limitaciones está oculta en otro documento.

**Infraestructura**

- **Una sola EC2, sin balanceador externo y sin alta disponibilidad.** Nginx reparte entre dos réplicas del backend
  dentro de la misma máquina: si la EC2 cae, la demo cae. El ALB de ADR-006 está planificado, no construido.
- **Sin respaldos automatizados.** No hay `pg_dump` programado ni instantáneas. El simulacro de respaldo y
  restauración (PR22) se hizo solo en local. Cada despliegue aplica migraciones sin vuelta atrás automática.
- **Sin CDN.** Cloudflare se usa solo como DNS (ADR-037); FR-041 queda "CDN no cumplida".
- **Sin subdominios publicados.** El subdominio por barbería está preparado y probado en local; en producción falta
  el DNS comodín y el certificado DNS-01. `/b/slug` es la única dirección de una barbería.

**Servicios externos**

- **Pagos simulados.** La pasarela es el simulador de 003; no hay cobros reales.
- **WhatsApp simulado.**
- **Correo por SMTP sin validar.** El SMTP real (Gmail) está configurado en la EC2, pero la entrega real de correos no
  se ha comprobado.
- **Asistente de IA con el proveedor falso** en las pruebas y en Docker Compose.

**Despliegue continuo**

Funciona en la EC2. Estas son las corridas del registro `publicaciones.jsonl` del 2026-12-11; la que falló se
conserva como evidencia:

| Corrida | Commit | Resultado | Desde el fin de la CI |
| ------- | ------ | --------- | --------------------- |
| 133 | `fa14d88` | **fallido**, etapa `desplegar`: `rsync` código 23, porque `preparar-backend` (root) crea `backend/dist` y `rsync --delete` (como `ubuntu`) no puede borrarlo | — |
| 134 | `67a2a8d` | publicado, pero tras devolver `backend/dist` al usuario a mano | 267 s |
| 135 | `ea7d7b0` | publicado **sin intervención**, con la corrección T145c (`e8276b7`) | 291 s |

- **SC-010: el tiempo cumple.** Las dos mediciones están por debajo del umbral de 15 min (900 s).
- **Limitaciones de la medición:**
  - son 2 mediciones;
  - no se observó en la EC2 una corrida roja ni una de otra rama (lo cubren las pruebas del actualizador);
  - el extracto del registro está en
    [`evidencia/despliegue/2026-12-11-cd/`](../../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-cd/resumen.md),
    con los enlaces a las corridas de la CI.

**Sin medir o sin confirmar**

- 1 réplica frente a 2 y el uso de CPU **en AWS**: todas las cifras de carga y escalado (k6, PR03) son del equipo
  local.
- La prueba desde un celular con datos móviles. Queda prevista en T194 de la fase 10 (revisión en un celular real tras
  el push B).
- (Confirmado después: la CI del cierre, `ea7d7b0`, está en verde con 5 trabajos correctos y `e2e` omitido, y la de
  la fase 8, corrida 134, también.)

**No ejecutado a propósito**

- `reiniciar-publicacion.sh` (T144): borra los datos de la demo publicada.

**Lo que sí está comprobado en producción (2026-12-11, commit `fa14d88`)**

- HTTPS con Let's Encrypt en `https://ayacuchobarber.shop`.
- `version.json` con ese SHA.
- La IP real de cada visitante en Nginx (ya no `172.28.0.1`): comprobación manual del 2026-12-11, sin archivo de
  evidencia.
- `PUBLICO_LIMITE_POR_MINUTO=120` activo en los dos backends: comprobación manual del 2026-12-11, sin archivo de
  evidencia.
- 9 de 10 comprobaciones de la
  [evidencia](../../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-11-1200-ec2/resumen.md) cumplen;
  la que no cumple es la CDN.
- Después, el despliegue automático publicó `ea7d7b0` sin intervención (corrida 135, 291 s).
