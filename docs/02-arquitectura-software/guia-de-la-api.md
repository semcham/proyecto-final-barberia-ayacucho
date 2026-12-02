# Guía de la API: primeros pasos

Para quien nunca usó el sistema: cómo autenticarse, cómo se elige la barbería y cómo probar la API con `curl` en la demo local. La lista completa de rutas, roles, errores y ejemplos está en [api-rest.md](api-rest.md); el contrato de cada ruta, en `specs/<funcionalidad>/contracts/openapi.yaml`.

## 1. Antes de empezar

1. Levanta la demo local y carga la semilla (detalle en el [README de la aplicación](../../tecnologia/plataforma-barberias/README.md)):

   ```bash
   cd tecnologia/plataforma-barberias
   bash scripts/preparar-entorno.sh        # en PowerShell: .\scripts\preparar-entorno.ps1
   docker compose up -d
   docker compose --profile herramientas run --rm semilla
   ```

2. La API queda en **`http://localhost:3000/api/v1`** (entra por Nginx). Comprueba que responde:

   ```bash
   curl -i http://localhost:3000/api/v1/salud
   # HTTP/1.1 200 OK … {"estado":"ok"}   (el encabezado X-Instancia dice qué réplica atendió)
   ```

3. **Cuentas de prueba.** La semilla crea dos barberías inventadas, `barberia-demo-centro` y `barberia-demo-huamanga`, con su propietario, un barbero y clientes (por ejemplo `propietario.centro@ejemplo.test`, `barbero.carlos@ejemplo.test` y `cliente.centro.1@ejemplo.test`). Sus contraseñas de desarrollo están en el [README de la semilla](../../tecnologia/plataforma-barberias/semilla/README.md); en esta guía aparecen como `<contraseña>`. Solo sirven en tu equipo.
4. **Correos.** Los correos de la demo (verificación, recuperación y avisos) no salen a internet: llegan al buzón de desarrollo **Mailpit**, en <http://localhost:8025>.

En PowerShell usa `curl.exe` (no el alias `curl`) y cambia `\` al final de línea por `` ` ``.

## 2. Cómo autenticarse

| Paso      | Ruta                 | Qué pasa                                                                                                                                                          |
| --------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ingresar  | `POST /auth/login`   | Con `correo` y `contrasena` (y, para un cliente, `barberia` con el `slug`). Responde `tokenAcceso` (JWT de **15 minutos**, `expiraEn: 900`) y fija la cookie `rt` |
| Usar      | cualquier ruta       | Envía `Authorization: Bearer <tokenAcceso>`                                                                                                                       |
| Renovar   | `POST /auth/refresh` | Sin cuerpo y sin `Authorization`: solo con la cookie `rt` (vive 7 días y se **rota** en cada renovación). Responde un `tokenAcceso` nuevo                         |
| Ver quién | `GET /auth/yo`       | El usuario, su rol, su barbería y si su correo está verificado (`correoVerificado`)                                                                               |
| Salir     | `POST /auth/logout`  | Con el token: cierra la sesión, invalida el token y la cookie, y responde `204`                                                                                   |

```bash
API=http://localhost:3000/api/v1

# Ingresar (guarda la cookie rt en cookies.txt)
curl -s -c cookies.txt -X POST "$API/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"correo":"propietario.centro@ejemplo.test","contrasena":"<contraseña>"}'
# → {"tokenAcceso":"eyJ…","tipo":"Bearer","expiraEn":900,"usuario":{…,"rol":"PROPIETARIO",…}}

TOKEN='eyJ…'   # copia aquí el tokenAcceso

curl -s "$API/auth/yo" -H "Authorization: Bearer $TOKEN"

# Renovar cuando el token venza (401 NO_AUTENTICADO): usa y actualiza la cookie
curl -s -b cookies.txt -c cookies.txt -X POST "$API/auth/refresh"

# Salir
curl -s -i -b cookies.txt -X POST "$API/auth/logout" -H "Authorization: Bearer $TOKEN"
```

- La cookie `rt` es `HttpOnly`, `Secure`, `SameSite=Strict` y solo viaja a `/api/v1/auth`. Los navegadores la aceptan en `http://localhost`; si tu `curl` no la reenvía, mándala a mano con `-H "Cookie: rt=<valor del Set-Cookie>"` (lo ves con `curl -i`).
- Un `401` nunca explica el motivo (token vencido, alterado o de una sesión cerrada): renueva o vuelve a ingresar.
- Varios intentos fallidos de ingreso bloquean un tiempo y responden `429 DEMASIADOS_INTENTOS` con `Retry-After`.
- **Personal nuevo:** el barbero que crea el propietario fija su contraseña con el enlace de activación (`POST /auth/activar`) antes de ingresar.
- **Administrador de la plataforma:** tiene otro ingreso, en dos pasos (`POST /plataforma/auth/ingresar` y `POST /plataforma/auth/segundo-factor` con el código TOTP), y otro token que solo sirve en `/plataforma/*`. Se crea con `npm run plataforma:crear-admin` en `backend/`; la semilla no lo crea.

## 3. Cómo se elige la barbería (el tenant)

- **La barbería sale siempre del token** (`tid`). Ninguna ruta con sesión acepta la barbería del cliente: el encabezado `X-Tenant-Id` o un campo `tenantId`, `tenant_id` o `barberiaId` en la consulta o el cuerpo responden `400 VALIDACION` (y con sesión, el intento queda auditado).
- El **`slug`** (el enlace público, como `barberia-demo-centro`) solo se usa para lo que pasa antes de tener la barbería en el token: el catálogo público (`GET /publico/{slug}`), el registro del cliente, su ingreso (`barberia` en el login) y el cambio de barbería del cliente (`POST /auth/barberia`, que emite otro token).
- Un recurso de otra barbería responde `404`, igual que si no existiera.

## 4. Recorrido de ejemplo: registrarse, verificar el correo, ver horarios y reservar

Usa un correo nuevo del dominio `ejemplo.test` (no es un dominio real). Los valores entre `<…>` los copias de la respuesta anterior.

**1. Ver el catálogo público** (sin sesión) y anotar el `id` de un servicio y de un barbero:

```bash
curl -s "$API/publico/barberia-demo-centro"
# → {"barberia":{…},"horario":{"tramos":[…]},"servicios":[{"id":"<servicioId>","nombre":"Corte clásico",…}],"barberos":[{"id":"<barberoId>",…}]}
```

**2. Registrarse como cliente** de esa barbería. `versionPoliticaDatos` es la versión vigente de la política (`PRIVACY_POLICY_VERSION`; en `.env.example`, `2026-11`). Responde `201` con la sesión (como el login), con `correoVerificado: false`, y envía el correo de verificación:

```bash
curl -s -c cookies.txt -X POST "$API/clientes/registro" \
  -H 'Content-Type: application/json' \
  -d '{"barberia":"barberia-demo-centro","nombre":"Prueba Ejemplo","correo":"prueba.guia@ejemplo.test",
       "telefono":"+51 900 000 099","contrasena":"<contraseña de 10 o más>",
       "aceptaPoliticaDatos":true,"versionPoliticaDatos":"2026-11"}'

TOKEN='<tokenAcceso>'
```

**3. Verificar el correo.** Abre Mailpit (<http://localhost:8025>), busca el correo para `prueba.guia@ejemplo.test` y copia lo que va después de `#` en el enlace `…/verificar#<token>`. Envíalo en el cuerpo, sin sesión:

```bash
curl -s -X POST "$API/cuenta/verificacion" \
  -H 'Content-Type: application/json' -d '{"token":"<token del correo>"}'
# → {"barberia":"barberia-demo-centro"}
```

Un enlace usado, vencido o desconocido responde siempre `410 ENLACE_NO_VALIDO`; pide otro con `POST /cuenta/verificacion/reenvio` (con tu token). Sin verificar, reservar responde `403 CORREO_NO_VERIFICADO`.

**4. Ver los horarios libres** de un día de atención futuro (la barbería del centro atiende de lunes a sábado; `fecha` es la fecha local `YYYY-MM-DD`):

```bash
curl -s "$API/horarios?servicio=<servicioId>&fecha=2026-12-01" -H "Authorization: Bearer $TOKEN"
# → {"fecha":"2026-12-01","zonaHoraria":"America/Lima",…,"horas":[{"inicio":"2026-12-01T09:00:00-05:00","barberoIds":[…]}]}
```

**5. Reservar** una de esas horas con un barbero de su lista. La `Idempotency-Key` es un UUID nuevo por reserva (`uuidgen` en bash, `[guid]::NewGuid()` en PowerShell); si repites la misma petición con la misma clave, recibes la misma cita (`200`) en vez de una segunda:

```bash
curl -s -i -X POST "$API/citas" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 7c9e6679-7425-40de-944b-e07fc1f90ae7' \
  -d '{"servicioId":"<servicioId>","barberoId":"<barberoId>","inicio":"2026-12-01T09:00:00-05:00"}'
# → 201 Created {"id":"…","estado":"CONFIRMADA",…}   (PENDIENTE con "adelanto" si la barbería lo pide)
```

Si la hora ya se tomó, `409 HORARIO_NO_DISPONIBLE`: vuelve al paso 4. Tus citas están en `GET /clientes/yo/citas`.

## 5. Errores

Toda respuesta de error tiene la misma forma: `{ "codigo": "…", "mensaje": "…", "detalles": [] }`. El `mensaje` está pensado para mostrarse a la persona; el `codigo` es el que debe leer un programa. La tabla completa de códigos está en [api-rest.md §5](api-rest.md#5-catálogo-de-códigos-de-error).
