# Feature Specification: Evidencia de calidad y despliegue

**Feature Branch**: `009-evidencia-calidad`

**Created**: 2026-11-18

**Status**: Cerrada con limitaciones (2026-12-11). Fases 0 a 6 construidas y medidas en local (2026-11-19 a
2026-12-10). Fase 7: demo publicada en `https://ayacuchobarber.shop` en una EC2 con Caddy (commit `fa14d88`; 9 de 10
comprobaciones cumplen; CDN no cumplida). Despliegue continuo por extracción en marcha:
- el primer intento automático (corrida 133) falló por `backend/dist` de root;
- con la corrección (T145c), la corrida 135 (`ea7d7b0`) se publicó sola en 291 s;
- **SC-010: el tiempo cumple** (267 s y 291 s, por debajo de 15 min).

Fase 8: subdominio por barbería preparado y probado en local, **no
publicado**. Limitaciones en [contracts/evidencia.md §3](contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11);
desviaciones abajo ([Desviaciones](#desviaciones)).

**Fase 10 (US9, rendimiento móvil y rediseño visual): especificada el 2026-12-11, sin construir.** Amplía el alcance
de 009 después del cierre (desviación "2026-12-11: fase 10"). Aclarada el mismo día: el oscuro pasa a ser el tema por
defecto (se conservan el claro y "sistema"), la paleta está **aprobada**, la tipografía no cambia y en producción solo
se mide el catálogo (Clarifications, Session 2026-12-11).

**Input**: User description: "Funcionalidad 009 "Evidencia de calidad y despliegue". Debe poder cortarse por historia. Fecha de entrega: finales de noviembre. US1 (P1) pruebas de carga con k6 (imagen oficial de Docker) sobre el Compose con 2 réplicas: catálogo público, horarios libres y reserva (EQ-01, EQ-02, PR02), con umbrales y resultados guardados; registrar el cambio respecto a 006. US2 (P1) pruebas End to End con Playwright contra el Compose (4 a 5 flujos), evaluar si pueden correr en el CI, y comprobaciones de accesibilidad (axe) y rendimiento (Lighthouse) de las pantallas principales a 360 px y en escritorio, con informes guardados. US3 (P1) arranque reproducible: script que genere las claves y sales de desarrollo sin tocar un .env existente, comandos para bash y PowerShell y una semilla versionada sin datos reales. US4 (P2) frontend de producción en Compose con cabeceras de caché y medición de PR02 y PR03. US5 (P2) escalabilidad de base de datos con evidencia: EXPLAIN, pool, mayor volumen, simulacro de respaldo y restauración (PR22) y lo no construido. US6 (P2) cobertura, insignia de CI y endurecer las pruebas de tiempo frágiles sin quitar aserciones de comportamiento. US7 (P3) subdominio, CDN y CD reales si son viables; si no, documentar el porqué. Condiciones: no cambiar el comportamiento de lo construido, proveedor de IA falso, secretos fuera del repositorio, no leer el .env del responsable, no inventar resultados."

**Trazabilidad**: no agrega RF (como 006): produce **evidencia** de atributos de calidad ya especificados.
EQ-01 → PR01 (catálogo y horarios con carga) · EQ-02 → PR02 (reservas con carga) · EQ-03 → PR03 (agregar una
instancia) · EQ-22 → PR22 (respaldo y restauración) · HU11 → PR23 (aceptación de extremo a extremo) · AC06 → PR29
(accesibilidad) · AC05 → PR30 (rendimiento de la interfaz) · AC05, DA03 → ADR-005, ADR-006, ADR-030 (despliegue) ·
principio X (CI) y principio XII (ubicación del código y de la CI). Cambia la decisión R13 de 006 ("no se descarga
k6"), que se registra como ADR. **Fase 10 (US9, 2026-12-11):** AC05 → PR30 (rendimiento en celular) y AC06 → PR29
(accesibilidad y contraste del rediseño); ADR-016 (sistema de diseño con tokens), sin cambiar la decisión.

## Clarifications

### Session 2026-11-19

- Q: ¿Qué alcance tiene la publicación de US7 (FR-041)? → A: Opción C ajustada. Dominio propio ya comprado,
  `ayacuchobarber.shop` (registrador Namecheap; DNS, CDN y HTTPS en Cloudflare, plan gratuito, zona ya agregada). La
  API y/o el frontend de producción se exponen con un túnel con nombre hacia el Compose local. Solo se publican
  datos de ejemplo. Se analiza si el frontend va a Cloudflare Pages o sale por el túnel desde el Nginx de Compose.
  Se requiere una enmienda del principio XII y un ADR que revise ADR-006; los dos quedan como borrador
  ([borradores/enmienda-xii-y-adr-publicacion.md](borradores/enmienda-xii-y-adr-publicacion.md)) y no se aplican a la
  constitución todavía. El subdominio por barbería pasa a una historia aparte y cortable (US8, P3).
- Q: ¿Cómo se tratan las pruebas cuyo límite de tiempo es la meta de un requisito (FR-034)? → A: Opción A. La meta
  se mantiene y se mide como la mediana de varias repeticiones, o en una suite aparte que no bloquee la corrida
  principal. A las demás pruebas frágiles se les suben los márgenes, sin quitar ninguna aserción de comportamiento.
- Q: ¿Cómo se carga la semilla, cuándo entran los recorridos E2E al CI y cuándo se abre la enmienda? → A: La semilla
  se carga con un comando explícito e idempotente. Los recorridos E2E entran al CI solo si son estables: 5 corridas
  seguidas en local y 3 en el CI. Si no lo son, se documenta el resultado de la evaluación y se ejecutan con un
  comando manual. La enmienda del principio XII se abre ahora como borrador.

### Session 2026-12-11 (fase 10, US9)

Respuestas del responsable del 2026-12-11. Ya no queda ninguna pregunta abierta en US9.

- Q1: ¿El estilo oscuro es el único tema, o el tema por defecto? → A: El oscuro es el **tema por defecto**, y se
  conservan el claro y el modo "sistema" en el conmutador. Sin preferencia guardada, la aplicación se ve en oscuro.
  El tema claro conserva sus valores actuales (el lado claro de `tokens.css`).
- Q2: ¿Qué nombre lleva el logo? → A: **"Barberías Ayacucho"**.
- Q3: ¿Se aprueba la paleta propuesta? → A: **Aprobada** tal como está en el
  [plan](plan.md#paleta-aprobada-fase-10). Solo se ajusta si el responsable lo pide después.
- Q4: ¿Se cambia la tipografía? → A: No. Se mantienen **Fraunces e Inter**; solo cambian los colores.
- Q5: ¿Qué pantallas se miden contra `https://ayacuchobarber.shop`? → A: **Solo el catálogo público**, sin cuenta. La
  reserva, el panel y la plataforma se miden **en local**.
- Q6: ¿Se aceptan las metas de SC-012 y SC-013 y el margen? → A: **Aceptadas**, con el margen de 5 puntos para "sin
  regresión".

## User Scenarios & Testing _(mandatory)_

Los "usuarios" de esta funcionalidad son el **responsable del proyecto**, la **docente que evalúa** y **cualquier
persona que clone el repositorio**. Ninguna historia cambia lo que ven o hacen el propietario, el barbero, el cliente
ni el administrador de la plataforma: solo se mide, se prueba y se publica lo que ya existe. **Excepción desde el
2026-12-11:** US9 (fase 10) cambia el **aspecto** de la interfaz, no su comportamiento (ver la desviación
"2026-12-11: fase 10").

### User Story 1 - Pruebas de carga reproducibles con resultados guardados (Priority: P1)

El responsable ejecuta con un solo comando una prueba de carga sobre el entorno local con dos réplicas: el catálogo
público, los horarios libres y la reserva de citas. Cada escenario tiene umbrales de latencia (p95) y de tasa de
error, la ejecución dice si los cumple o no, y el resultado medido queda guardado en el repositorio con su fecha, el
equipo y la configuración usada. La herramienta corre en un contenedor y no se instala en el repositorio.

**Why this priority**: el criterio de evaluación pide pruebas de carga con k6 de forma explícita, y hoy no existe
ningún script. Es la falta más barata de cerrar y más visible en la nota.

**Independent Test**: con la demo levantada, el comando de carga produce un archivo de resultados por escenario y un
resumen que dice "cumple" o "no cumple" para cada umbral; los archivos se pueden abrir sin la herramienta instalada.

**Acceptance Scenarios**:

1. **Given** la demo con dos réplicas y datos de ejemplo, **When** se ejecuta el escenario de horarios libres
   (50 usuarios simultáneos, EQ-01), **Then** se guarda el p95, la tasa de errores 5xx y el reparto entre réplicas, y
   se compara con la meta p95 ≤ 800 ms y 0 % de 5xx.
2. **Given** la misma demo, **When** se ejecuta el escenario de reservas (20 por segundo durante 5 minutos sobre
   horarios distintos, EQ-02, PR02), **Then** se guarda el p95 y la tasa de error técnico, y se compara con la meta
   p95 ≤ 1 500 ms y error técnico < 1 %; un horario ya ocupado (409) **no** cuenta como error técnico.
3. **Given** el escenario del catálogo público, **When** se ejecuta, **Then** se guardan sus cifras con las mismas
   reglas.
4. **Given** un umbral que no se cumple, **When** termina la ejecución, **Then** el resultado se guarda igual,
   marcado "no cumple", y nadie lo reemplaza por otro número.
5. **Given** una ejecución terminada, **When** se revisa la base, **Then** las reservas creadas por la prueba se
   pueden distinguir o limpiar, y no quedan citas de prueba mezcladas con la semilla de la demo.

---

### User Story 2 - Recorridos de extremo a extremo, accesibilidad y rendimiento de la interfaz (Priority: P1)

El responsable ejecuta con un comando documentado de 4 a 5 recorridos completos en un navegador real contra la demo
local: registrar y activar una barbería; un cliente reserva y cancela una cita; el propietario ve su agenda; el
asistente responde con el proveedor de IA falso; y una barbería paga su suscripción con la pasarela simulada. Además,
un conjunto corto mide la accesibilidad y el rendimiento de las pantallas principales (catálogo público, reserva,
panel del propietario y panel de la plataforma) a 360 px y en escritorio, y guarda los informes.

**Why this priority**: los criterios de evaluación piden pruebas de extremo a extremo (hoy no hay ninguna; PR23 está
planificada) y una interfaz con evidencia; las únicas mediciones de accesibilidad y rendimiento son de 001 y no están
guardadas.

**Independent Test**: con la demo levantada, el comando de extremo a extremo informa cuántos recorridos pasaron, y la
carpeta de informes contiene un informe de accesibilidad y uno de rendimiento por pantalla y por tamaño.

**Acceptance Scenarios**:

1. **Given** la demo sin la barbería de la prueba, **When** se recorre el registro, **Then** la barbería queda creada,
   el correo de activación llega al buzón de desarrollo, y tras activarla el propietario entra a su panel.
2. **Given** una barbería con servicios y horario, **When** un cliente reserva y luego cancela, **Then** la cita
   aparece en "Mis citas" y, al cancelarla, el horario vuelve a estar libre.
3. **Given** citas del día, **When** el propietario abre su agenda, **Then** ve las citas de su barbería y ninguna de
   otra.
4. **Given** el proveedor de IA falso, **When** el cliente pregunta por los servicios, **Then** la respuesta muestra
   los servicios del catálogo, y en ningún momento se llama a un proveedor real.
5. **Given** la pasarela simulada, **When** el propietario paga su suscripción y la pasarela aprueba, **Then** la
   suscripción queda activa con el nuevo período.
6. **Given** las cuatro pantallas principales, **When** se miden a 360 px y en escritorio, **Then** se guardan los
   informes con los incumplimientos de accesibilidad encontrados y las puntuaciones de rendimiento **tal como
   salieron**, con la fecha y el equipo.
7. **Given** los recorridos, **When** se evalúa si pueden correr en el CI, **Then** entran al CI solo si pasan en
   5 corridas seguidas en local y en 3 corridas seguidas en el CI; si no, queda escrito el resultado de la
   evaluación (corridas probadas y fallas) y se ejecutan con un comando manual documentado.

---

### User Story 3 - Arranque reproducible con datos de ejemplo (Priority: P1)

Una persona que nunca vio el proyecto clona el repositorio y, siguiendo solo el README, genera las claves y sales de
desarrollo con un script, levanta la demo y encuentra dos barberías de ejemplo con servicios, barberos, clientes y
citas, con cuentas de demostración documentadas. Hay comandos equivalentes para bash y para PowerShell. El script
nunca modifica un archivo de configuración local que ya exista.

**Why this priority**: hoy un tercero debe generar claves con herramientas externas y pegarlas a mano, solo hay
comandos de PowerShell y no hay datos: la demo empieza vacía. US1 y US2 también necesitan datos conocidos.

**Independent Test**: en una copia limpia del repositorio, seguir el README de principio a fin en Linux (bash) y en
Windows (PowerShell) termina con la demo funcionando y las dos barberías visibles por su enlace público.

**Acceptance Scenarios**:

1. **Given** una copia sin archivo de configuración local, **When** se ejecuta el script, **Then** crea ese archivo a
   partir del ejemplo, con claves y sales nuevas válidas solo para desarrollo, y no imprime ningún secreto completo.
2. **Given** un archivo de configuración local que ya existe, **When** se ejecuta el script, **Then** no lo modifica,
   y solo informa qué variables le faltan (sin mostrar los valores existentes).
3. **Given** la demo levantada, **When** se carga la semilla con su comando explícito (no se carga sola al levantar
   la demo), **Then** hay dos barberías con servicios, barberos,
   clientes y citas, todos con datos inventados (nombres, correos de un dominio reservado para ejemplos y teléfonos no
   reales).
4. **Given** la semilla ya cargada, **When** se carga otra vez, **Then** no duplica nada ni falla.
5. **Given** la semilla, **When** se revisan los datos, **Then** cada barbería solo ve los suyos (el aislamiento se
   cumple también para los datos sembrados).

---

### User Story 4 - Interfaz servida como en producción y escalado medido (Priority: P2)

La demo sirve la interfaz como en producción (archivos compilados detrás de un servidor web, no el servidor de
desarrollo), con cabeceras de caché correctas para los archivos con hash y para la página principal. Con esa demo se
mide PR03 (agregar una tercera instancia del backend con tráfico, sin perder solicitudes). PR02 (reservas con carga)
se toma de la medición de US1, porque la API pasa por el mismo balanceo: el puerto 8080 solo agrega los archivos
estáticos.

**Why this priority**: el escalado del frontend hoy no tiene evidencia (la demo usa el servidor de desarrollo), y
PR02 y PR03 siguen sin medir desde 006.

**Independent Test**: con la demo, la interfaz responde con los archivos compilados y las cabeceras esperadas, y la
medición de PR03 guarda el throughput con dos y con tres instancias y las solicitudes perdidas durante el alta.

**Acceptance Scenarios**:

1. **Given** la demo de producción, **When** se pide un archivo con hash, **Then** responde con caché larga e
   inmutable; **When** se pide la página principal, **Then** responde sin caché; **When** se pide una ruta de la
   aplicación, **Then** responde con la página principal.
2. **Given** tráfico constante con dos instancias, **When** se agrega una tercera sin detener el tráfico, **Then** se
   guardan el throughput antes y después y el número de solicitudes perdidas, comparados con EQ-03 (≥ 1,6× y 0
   perdidas), aclarando que en un solo equipo las instancias comparten la CPU.
3. **Given** la demo de desarrollo, **When** se necesita la recarga en caliente, **Then** sigue disponible (la demo de
   producción se agrega, no reemplaza el modo de desarrollo).

---

### User Story 5 - Escalabilidad de la base de datos con evidencia (Priority: P2)

El responsable guarda en el repositorio la evidencia de cómo se comporta la base con más datos: los planes de
ejecución de las consultas críticas (horarios libres, agenda, reserva, reportes e indicadores), la configuración del
pool de conexiones y su cálculo con N instancias, una prueba con un volumen mayor que el actual, y un simulacro de
respaldo y restauración con su tiempo medido (PR22). Lo que no se construye (réplicas de lectura, particionado,
agrupador de conexiones externo) queda escrito como no construido, con su motivo y la condición para hacerlo.

**Why this priority**: el criterio de escalabilidad de base de datos hoy solo tiene diseño; el respaldo y la
restauración (EQ-22) nunca se probaron.

**Independent Test**: la carpeta de evidencia contiene los planes de ejecución, la prueba de volumen y el acta del
simulacro, con fecha, comandos y tiempos.

**Acceptance Scenarios**:

1. **Given** las consultas críticas, **When** se obtienen sus planes con el volumen de prueba, **Then** se guardan y
   se indica si usan los índices previstos; si alguna no los usa, se dice y no se oculta.
2. **Given** un respaldo de la base de la demo, **When** se restaura en una base vacía, **Then** las barberías, citas
   y roles quedan iguales (conteos comparados), la seguridad por barbería sigue activa, y se guardan los tiempos de
   respaldo y de restauración frente a EQ-22 (RPO ≤ 24 h, RTO ≤ 4 h).
3. **Given** el volumen mayor, **When** se miden las consultas críticas, **Then** se guardan los tiempos y se
   comparan con las metas de EQ-01 y EQ-02.

---

### User Story 6 - Calidad medible y pruebas estables (Priority: P2)

El responsable obtiene un informe de cobertura de las pruebas del backend y del frontend, el README muestra el estado
real de la integración continua, y las pruebas de tiempo que hoy fallan de forma intermitente bajo carga se vuelven
estables **sin quitar ninguna aserción de comportamiento**.

**Why this priority**: la cobertura no se mide hoy; el estado de la CI no se ve en el repositorio; y 11 pruebas de
tiempo fallan de forma intermitente en equipos cargados, lo que resta confianza a cada corrida.

**Independent Test**: el informe de cobertura queda guardado con su fecha; la insignia del README refleja la última
corrida; tres corridas completas seguidas de la suite no tienen fallas de tiempo en las 11 pruebas.

**Acceptance Scenarios**:

1. **Given** la suite, **When** se ejecuta con cobertura, **Then** se guarda el porcentaje real por backend y frontend
   (líneas y ramas), sin fijar un umbral que obligue a inventar pruebas.
2. **Given** las 11 pruebas frágiles, **When** se revisan, **Then** cada una conserva todas sus aserciones de
   comportamiento (qué responde, qué se guarda, qué no se duplica); en los límites que no son meta de un requisito
   solo suben los márgenes, y en las que comprueban la meta de un requisito (3 completas y una en parte, según la
   tabla de FR-034) la meta no cambia y se mide como mediana de repeticiones o en una suite aparte.
3. **Given** una medición de meta de requisito en la suite aparte, **When** no cumple la meta, **Then** el resultado
   se guarda como "no cumple" con la cifra real y la corrida principal no se bloquea.
4. **Given** el README, **When** se abre, **Then** muestra el estado de la última corrida de la CI de la rama
   principal.

---

### User Story 7 - Dominio propio, CDN y despliegue continuo (Priority: P3)

La demo se publica en el dominio propio `ayacuchobarber.shop` (DNS, CDN y HTTPS en Cloudflare, plan gratuito). La
interfaz de producción de US4 y la API salen juntas, en el mismo origen, por un **túnel con nombre** desde el Nginx de
Compose (research R09; Cloudflare Pages quedó como alternativa descartada). La CI **no despliega**: cuando todas las
pruebas pasan en la rama principal, guarda el artefacto compilado del frontend. Un actualizador que corre en el
equipo del responsable lo descarga y lo publica: **CD por extracción (pull-based)** (research R10). Solo se publican
datos de ejemplo.

**Why this priority**: es el criterio de dominio, DNS y CDN, y el de CD. Depende de cuentas externas y del equipo del
responsable encendido, y necesita una enmienda de la constitución (principio XII) y un ADR. Es lo más incierto.

**Independent Test**: con el Compose y el túnel levantados, el subdominio de la demo responde con HTTPS a través de la
CDN y muestra las barberías de ejemplo. Con la CI en verde en `main`, el actualizador publica la versión nueva; con
la CI en rojo o desde otra rama, no hay artefacto y no se publica nada.

**Acceptance Scenarios**:

1. **Given** el Compose y el túnel levantados, **When** se abre la demo en el dominio propio, **Then** responde con
   HTTPS por la CDN, con las cabeceras de caché de US4, y solo muestra datos de la semilla.
2. **Given** la CI en verde en `main`, **When** termina, **Then** guarda solo el artefacto estático del frontend y
   el actualizador lo publica; **Given** la CI en rojo o otra rama, **Then** no hay artefacto y no se publica nada.
3. **Given** el equipo del responsable apagado o el túnel caído, **When** se abre la demo, **Then** la API no
   responde, y eso está escrito en el README y en el documento de despliegue: la versión publicada solo funciona
   mientras el equipo está encendido.
4. **Given** el análisis o el plazo, **When** el túnel, el DNS o la publicación no son viables, **Then** se documenta
   el motivo, la evidencia de despliegue es la demo local de US4 y nada se presenta como desplegado.

---

### User Story 8 - Subdominio por barbería (Priority: P3, la primera que se recorta)

Cada barbería pública se abre también en su propio subdominio, `slug.ayacuchobarber.shop`, con un DNS comodín. La
ruta actual `/b/slug` sigue funcionando sin cambios. El subdominio **solo identifica qué página pública mostrar**: el
aislamiento entre barberías no depende del nombre del host, y la barbería de cualquier operación autenticada sigue
saliendo de la sesión.

**Why this priority**: da una dirección propia a cada barbería, pero depende de US7 (dominio, DNS y túnel) y de que
la vía elegida admita un comodín en un dominio propio. Es lo primero que se recorta.

**Independent Test**: con US7 funcionando, `slug.ayacuchobarber.shop` muestra la misma página pública que
`/b/slug`; un subdominio sin barbería muestra lo mismo que un `/b/` desconocido; y una sesión de una barbería abierta
desde el subdominio de otra no ve datos de esta última.

**Acceptance Scenarios**:

1. **Given** una barbería de ejemplo activa, **When** se abre su subdominio, **Then** se ve su página pública, igual
   que por `/b/slug`.
2. **Given** la ruta `/b/slug`, **When** se abre, **Then** funciona exactamente como antes de 009.
3. **Given** un subdominio que no corresponde a ninguna barbería activa, **When** se abre, **Then** responde igual
   que un `/b/` desconocido, sin revelar si la barbería existe en otro estado.
4. **Given** una persona con sesión en la barbería A, **When** abre el subdominio de la barbería B y hace una
   operación autenticada, **Then** la operación usa la barbería de la sesión (A), nunca la del host, y no ve datos
   privados de B.
5. **Given** el análisis de US7, **When** la vía elegida no admite el comodín en el dominio propio, **Then** queda
   escrito y US8 se recorta sin afectar a US7.

---

### User Story 9 - Rendimiento móvil y rediseño visual (Priority: P3; agregada el 2026-12-11, fase 10)

> **Ampliación del alcance** (desviación "2026-12-11: fase 10"). Es la única historia de 009 que cambia lo que ven
> las personas usuarias: cambia el aspecto, **no el comportamiento**. Ninguna regla de negocio, ruta, texto funcional
> ni permiso cambia. La única excepción, decidida por el responsable (Q1), es el tema por defecto: sin preferencia
> guardada, la aplicación pasa de seguir al sistema a verse en oscuro.

El responsable quiere mejorar la nota de Lighthouse en celular y renovar el aspecto de toda la aplicación con un
estilo **oscuro elegante**: fondo carbón o negro, acentos dorado o cobre y aspecto premium de barbería. El cambio
cubre las pantallas públicas del cliente, el panel de la barbería y el panel de la plataforma. El logo y el nombre se
renuevan: mismo nombre y estilo visual nuevo, con un diseño **original** que no copia ninguna marca ni logo existente.

**Situación medida** (una corrida por informe, en local, Lighthouse 13.6.0;
[resumen](../../tecnologia/plataforma-barberias/evidencia/rendimiento-web/2026-12-07-1917-nginx-8080/resumen.md)):

| Pantalla | Celular, `vite preview` → Nginx 8080 | Escritorio, `vite preview` → Nginx 8080 |
| --- | --- | --- |
| Catálogo | 53 → 66 | **96 → 70** (regresión sin explicar) |
| Reserva | 67 → 72 | 92 → 98 |
| Panel | 74 → 79 | 92 → 100 |
| Plataforma | 90 → 97 | 99 → 100 |

axe: 0 incumplimientos en las 8 combinaciones
([resumen](../../tecnologia/plataforma-barberias/evidencia/accesibilidad/2026-12-07-1917/resumen.md)). En producción
ya hay HTTPS, gzip y caché `immutable` en `/assets/`. **No hay línea base** de Lighthouse en producción, ni de la
categoría de accesibilidad de Lighthouse: hoy solo se mide `performance` (`e2e/calidad-web/lighthouse.mjs`).

**Why this priority**: mejora la impresión de la demo y la nota de rendimiento en celular (AC05), pero no agrega
funcionalidad. P3: se puede recortar sin afectar a las demás historias. El rendimiento (parte A) y el rediseño
(parte B) se pueden recortar por separado.

**Independent Test**:
- **Parte A:** el script de medición, repetido, da una mediana por pantalla antes y después de los cambios: las 4
  pantallas en local y solo el catálogo contra el dominio (Q5), con su evidencia versionada.
- **Parte B:** todas las pantallas usan solo los tokens de la paleta aprobada, axe sigue en 0, el contraste cumple
  WCAG AA y hay capturas de antes y después.

**Acceptance Scenarios**:

1. **Given** la demo local con la semilla, **When** se ejecuta el script de medición, **Then** guarda la mediana de 5
   corridas de Lighthouse por pantalla y configuración, con su entorno, en `evidencia/rendimiento-web/`.
2. **Given** la línea base, **When** se audita la carga inicial, **Then** quedan escritas las 5 causas que más pesan
   (paquete por ruta, imágenes, fuentes, JS que bloquea el primer pintado o número de peticiones), cada una con su
   cifra.
3. **Given** la caída del catálogo en escritorio (96 → 70), **When** se repite la medición, **Then** queda escrito si
   es real o variación de una sola corrida, con las cifras.
4. **Given** un cambio de rendimiento, **When** se aplica, **Then** las pruebas existentes siguen pasando sin
   cambios de comportamiento, y la medición posterior se guarda junto a la anterior.
5. **Given** la paleta aprobada por el responsable, **When** se aplica, **Then** el cambio se hace en los tokens y no
   pantalla por pantalla, y ningún módulo CSS escribe colores sueltos.
6. **Given** la paleta aplicada, **When** se revisan el texto, los estados y el foco, **Then** el texto cumple 4,5:1
   (3:1 si es grande), los bordes de los controles y el foco cumplen 3:1, axe da 0 y el foco se ve en todos los
   controles.
7. **Given** el logo nuevo, **When** se revisa, **Then** es un SVG propio y ligero, original, con el nombre
   "Barberías Ayacucho", y su autoría queda registrada en `frontend/public/img/README.md`.
8. **Given** el rediseño terminado, **When** se cierra la fase, **Then** hay capturas de antes y después de las
   pantallas principales, a 360 px y en escritorio, solo con datos de la semilla.
9. **Given** una visita sin preferencia de tema guardada, **When** se abre cualquier pantalla, **Then** se ve en
   oscuro desde el primer pintado; **And** el conmutador sigue ofreciendo "Según el sistema", "Claro" y "Oscuro", y
   cada opción guardada se respeta como hoy.

---

### Edge Cases

- **Límite general de solicitudes:** la carga desde un solo origen choca con el límite por IP de 006; las pruebas de
  carga lo ajustan **solo en la demo y solo durante la medición**, y el resultado dice qué límite se usó.
- **Equipo cargado:** las cifras dependen del equipo (las réplicas comparten CPU); cada resultado guarda la CPU, la
  memoria y la carga del equipo, y no se presenta como medición de producción.
- **Umbral no cumplido:** se guarda "no cumple" con la cifra real; no se repite la medición hasta que salga bien sin
  decirlo (si se repite, se guardan todas las corridas).
- **Correos en los recorridos:** el correo de activación llega al buzón de desarrollo con demora; el recorrido espera
  un tiempo acotado y, si no llega, falla con un mensaje claro.
- **Semilla y pruebas:** los recorridos y la carga no deben romper la semilla de la demo (usan sus propias barberías
  o limpian lo que crean).
- **Archivo de configuración incompleto:** si el archivo local existe pero le faltan variables nuevas, el script las
  lista y no lo toca; la demo con Compose sigue arrancando con los valores de desarrollo que ya define.
- **Restauración en una base con roles distintos:** la restauración necesita los mismos roles de base; si faltan, el
  simulacro lo dice y documenta el paso previo.
- **Variación de Lighthouse (US9):** una sola corrida no prueba una mejora ni una regresión. Se compara la mediana de
  5 corridas, en el mismo equipo y sin ninguna suite ni medición en paralelo.
- **Medir producción (US9):** solo el catálogo público, sin cuenta (Q5): **10 corridas por medición** (celular y
  escritorio, 5 cada uno), seguidas y sin carga adicional. Se mide tres veces: la línea base (T172) y después de cada
  push (T188b). La red del origen también influye, y así se dice en el resultado.
- **Publicación automática del rediseño (US9):** al hacer push a `main`, el actualizador publica el cambio en la EC2.
  Por eso la paleta se aprobó antes de construir (Q3), y la fase 10 se sube en **dos pushes completos y en verde**: el
  A con el rendimiento y el B con el rediseño entero. Nunca se sube el diseño a medias. La medición en producción de
  cada push se hace después de comprobar que `version.json` muestra el SHA nuevo.
- **Tema por defecto y preferencias guardadas (US9):** quien ya guardó "claro" u "oscuro" en su navegador lo sigue
  viendo así; el oscuro por defecto solo aplica sin preferencia guardada, o si el almacenamiento está bloqueado
  (Q1). Hoy elegir "sistema" **borra** la preferencia, así que, sin cambio, quien lo elija vería oscuro al recargar.
  Por eso "sistema" pasa a guardarse como valor propio (FR-055). Quien eligió "sistema" antes del cambio no tiene
  nada guardado y verá oscuro una vez; lo vuelve a elegir y queda guardado. Se acepta y se anota.
- **Cobertura engañosa:** el archivo de pruebas de arquitectura y los simuladores no cuentan como código cubierto ni
  descubierto; el informe dice qué se excluyó.
- **CD sin token del actualizador:** la CI no tiene ninguna credencial de despliegue. Si en el equipo falta el token
  de solo lectura del actualizador, o está vencido, el actualizador registra el error, conserva la versión publicada
  y vuelve a intentar en el siguiente sondeo, sin entrar en un bucle.
- **Datos personales en una nube:** la demo publicada usa solo los datos inventados de la semilla; nunca datos
  reales. El tráfico pasa por la CDN de un proveedor fuera del país, y eso se escribe en el análisis.
- **Equipo apagado o túnel caído (US7):** la API publicada no responde; la interfaz, si está en la CDN de páginas,
  puede cargar pero mostrar el error de conexión que ya tiene. No se intenta ocultar.
- **Registros de terceros en la demo publicada:** cualquiera puede registrar una barbería o reservar en la demo
  pública. Lo que se cree no son datos de la semilla; el análisis dice cómo se limpia o se limita (por ejemplo,
  límites de solicitudes, o reinicio de la demo con la semilla).
- **Subdominios reservados (US8):** nombres como `www`, `api` o los de servicios propios no pueden resolverse como
  una barbería; un slug que coincida con uno de ellos se sigue abriendo por `/b/slug`.
- **Host falsificado (US8):** una cabecera de host manipulada solo puede cambiar qué página pública se muestra, nunca
  la barbería de una operación autenticada.

## Requirements _(mandatory)_

### Functional Requirements

**Generales**

- **FR-001**: Ninguna historia MUST cambiar el comportamiento de lo ya construido (respuestas, permisos, reglas,
  datos). Las pruebas existentes MUST seguir en verde sin quitar aserciones de comportamiento. La única conducta
  nueva es la de US8 (abrir la página pública por subdominio), que se agrega sin cambiar `/b/slug`.
- **FR-002**: Todo lo que toque la IA MUST usar el proveedor de IA falso; ninguna prueba, medición ni demo de 009
  MUST llamar a un proveedor real.
- **FR-003**: Ningún secreto real MUST quedar en el repositorio. Los valores de desarrollo que se versionen MUST
  marcarse como solo de desarrollo. Un script MAY leer de un archivo de configuración local ya existente **solo los
  nombres** de sus variables, para informar cuáles faltan. MUST NOT leer, guardar ni mostrar sus **valores**, y
  MUST NOT escribir en él.
- **FR-004**: Ningún resultado MUST inventarse ni redondearse a favor: cada cifra (carga, rendimiento, accesibilidad,
  cobertura, tiempos de respaldo) MUST venir de una ejecución real, guardada en el repositorio con su fecha, el
  comando, la configuración y el equipo.
- **FR-005**: Cada historia MUST poder construirse y entregarse sola; si se recorta una, se registra como desviación
  en esta especificación y en la trazabilidad, y lo no construido se documenta como no construido.
- **FR-006**: Todo el código, los scripts y las configuraciones nuevas MUST quedar dentro de
  `tecnologia/plataforma-barberias/` (principio XII); en `.github/workflows/` solo lo que la constitución permita.

**US1 · Carga**

- **FR-007**: Los scripts de carga MUST versionarse en `tecnologia/plataforma-barberias/carga/` y ejecutarse con la
  imagen oficial de la herramienta en un contenedor, sin instalarla en el repositorio ni en el equipo.
- **FR-008**: MUST existir tres escenarios: catálogo público, horarios libres (EQ-01) y reserva (EQ-02, PR02), contra
  la demo con dos réplicas detrás del balanceador.
- **FR-009**: Cada escenario MUST declarar umbrales de p95 y de tasa de error tomados de EQ-01 y EQ-02, y la ejecución
  MUST indicar si se cumplen. En la reserva, un 409 por horario ocupado MUST contarse aparte y no como error técnico.
- **FR-010**: Los resultados MUST guardarse en el repositorio (resumen legible y datos de la ejecución), con el reparto
  de solicitudes entre réplicas.
- **FR-011**: El cambio respecto a la decisión R13 de 006 MUST registrarse como ADR (o revisión de uno existente), con
  el motivo: el criterio de evaluación pide k6 y la herramienta corre en un contenedor sin instalarse.
- **FR-012**: La relación con las mediciones anteriores de 006 MUST quedar explicada (qué es comparable y qué no).

**US2 · Extremo a extremo, accesibilidad y rendimiento**

- **FR-013**: MUST existir entre 4 y 5 recorridos de extremo a extremo en un navegador contra la demo: registro y
  activación de una barbería; reserva y cancelación por un cliente; agenda del propietario; asistente con el proveedor
  falso; pago de suscripción con la pasarela simulada.
- **FR-014**: Los recorridos MUST ejecutarse con un comando documentado en el README.
- **FR-015**: Los recorridos MUST entrar al CI solo si pasan en 5 corridas seguidas en local y en 3 corridas seguidas
  en el CI. Si no lo logran, MUST quedar escrito el resultado de la evaluación (corridas probadas, fallas y motivo) y
  se ejecutan con un comando manual documentado. MUST NOT agregarse al CI un paso que falle de forma intermitente.
- **FR-016**: MUST medirse la accesibilidad y el rendimiento de cuatro pantallas (catálogo público, reserva, panel del
  propietario y panel de la plataforma), a 360 px y en escritorio, y guardarse los informes completos. Los
  incumplimientos de accesibilidad encontrados MUST quedar listados con su corrección o el motivo para no corregirlos.

**US3 · Arranque reproducible**

- **FR-017**: MUST existir un script, con versión para bash y para PowerShell (o uno solo que corra en ambos), que
  genere las claves de firma de tokens y las sales y llaves de desarrollo.
- **FR-018**: Si el archivo de configuración local no existe, el script MUST crearlo desde el ejemplo con valores
  nuevos; si existe, MUST NOT modificarlo y MUST informar solo los nombres de las variables que faltan.
- **FR-019**: MUST existir una semilla versionada e idempotente con dos barberías, sus servicios, barberos, clientes
  y citas, con datos inventados (correos de un dominio reservado para ejemplos), cargada respetando el aislamiento por
  barbería y sin roles que omitan la seguridad por filas. Se carga con un **comando explícito** (no al levantar la
  demo), y cargarla de nuevo no duplica nada ni falla.
- **FR-020**: El README MUST permitir a un tercero clonar, preparar, levantar y abrir la demo con las cuentas de
  ejemplo, con comandos para bash y PowerShell.

**US4 · Frontend de producción y escalado**

- **FR-021**: La demo MUST poder servir la interfaz compilada detrás de un servidor web, con caché larga e inmutable
  para los archivos con hash, sin caché para la página principal y con la página principal para las rutas de la
  aplicación, como dice el documento de despliegue (§4.1).
- **FR-022**: El modo de desarrollo con recarga en caliente MUST seguir disponible.
- **FR-023**: MUST medirse PR03 (agregar una tercera instancia con tráfico), y guardarse el throughput con dos y tres
  instancias y las solicitudes perdidas durante el alta. PR02 (reservas con carga) MUST citarse desde la medición de
  US1 (FR-008), que usa la misma API y el mismo balanceo.

**US5 · Base de datos**

- **FR-024**: MUST guardarse los planes de ejecución de las consultas críticas (horarios libres, agenda, reserva,
  reportes e indicadores) con el volumen de prueba, indicando qué índice usa cada una.
- **FR-025**: MUST documentarse la configuración del pool de conexiones por instancia y el cálculo del total con N
  instancias frente al máximo de la base.
- **FR-026**: MUST medirse las consultas críticas con un volumen mayor que el de las pruebas actuales, y guardarse
  los tiempos.
- **FR-027**: MUST hacerse un simulacro de respaldo y restauración en una base vacía (PR22), con conteos comparados,
  la seguridad por filas verificada y los tiempos medidos frente a EQ-22, guardado como acta. **Excepción acotada,
  aprobada por el responsable (2026-11-19):** el respaldo y la restauración usan el superusuario `postgres` **solo
  dentro del contenedor `db` y solo para este simulacro**, porque con FORCE RLS un rol sin `BYPASSRLS` no puede
  respaldar toda la base. Nunca se usa en la aplicación ni en scripts de datos.
- **FR-028**: Las réplicas de lectura, el particionado y el agrupador de conexiones externo MUST documentarse como no
  construidos, con su motivo y la condición para construirlos.

**US6 · Calidad medible**

- **FR-029**: MUST generarse un informe de cobertura del backend y del frontend, guardado en el repositorio con su
  fecha, diciendo qué se excluyó.
- **FR-030**: La CI MUST poder generar la cobertura sin volverse más lenta de lo necesario ni fallar por un umbral
  arbitrario.
- **FR-031**: El README raíz MUST mostrar una insignia del estado de la CI de la rama principal.
- **FR-032**: Las 11 pruebas frágiles (`balanceador`, `confirmacion-adelanto`, `redis-caido`,
  `degradacion-asistente`, `indicadores-plataforma`, `proveedor-caido`, `conciliacion`, `cache-catalogo`,
  `cache-compartida`, `historial-pagos` y `transferencia`) MUST conservar todas sus aserciones de comportamiento.
- **FR-033**: Cada cambio en una prueba frágil MUST registrar el valor anterior, el nuevo y el motivo.
- **FR-034**: En las pruebas cuyo límite de tiempo es la **meta de un requisito**, la meta MUST NOT relajarse:
  MUST medirse como la mediana de varias repeticiones, o en una suite aparte que no bloquee la corrida principal,
  y su resultado MUST guardarse como "cumple" o "no cumple" con la cifra real. En las demás pruebas frágiles MUST
  subirse solo los márgenes de tiempo, sin quitar ninguna aserción de comportamiento. Clasificación (revisada contra
  el código el 2026-11-19; el plan la confirma prueba por prueba):

  | Prueba                   | ¿Límite = meta de un requisito? | Meta o motivo                                                                                                                                                                                                                        |
  | ------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `degradacion-asistente`  | Sí                              | 005 FR-008 y SC-003 (EQ-06, PR06): el asistente avisa "no disponible" en ≤ 3 s con el proveedor caído o lento                                                                                                                        |
  | `proveedor-caido`        | Sí                              | 003 FR-044 y SC-005 (EQ-06, PR06): con la pasarela caída o colgada, el propietario recibe el mensaje en ≤ 3 s                                                                                                                        |
  | `indicadores-plataforma` | Sí                              | 007 SC-005: los indicadores responden en ≤ 3 s con volumen                                                                                                                                                                           |
  | `redis-caido`            | En parte                        | El límite de 2 s con la caché caída es la meta de 006 SC-005 (EQ-05, p95 ≤ 2 s), así que se trata como meta. Los de 1 s y los derivados del tiempo límite de la caché (006 FR-019, "un tiempo límite corto", sin cifra) son márgenes |
  | `balanceador`            | No                              | tiempos de espera de la prueba (caída de una réplica, reparto)                                                                                                                                                                       |
  | `confirmacion-adelanto`  | No                              | esperas de la prueba (recordatorio y estados de 008)                                                                                                                                                                                 |
  | `conciliacion`           | No                              | esperas de la corrida de conciliación                                                                                                                                                                                                |
  | `cache-catalogo`         | No                              | TTL y esperas de la caché (el TTL máximo de 006 FR-012 se comprueba como aserción, no como tiempo de respuesta)                                                                                                                      |
  | `cache-compartida`       | No                              | TTL y tiempos de respuesta de la caché compartida                                                                                                                                                                                    |
  | `historial-pagos`        | No                              | esperas de la prueba                                                                                                                                                                                                                 |
  | `transferencia`          | No                              | esperas de la prueba                                                                                                                                                                                                                 |

  Si una aserción de TTL o de comportamiento depende del tiempo (por ejemplo, que una entrada no sobreviva al TTL),
  MUST conservarse; solo se amplía la espera alrededor de ella.

**US7 · Subdominio, CDN y CD**

- **FR-035**: Antes de construir, MUST documentarse el análisis de viabilidad: base de datos con seguridad por filas
  y varios roles, secretos, costos, datos personales fuera del país y plazo; con al menos dos alternativas.
- **FR-036**: La CI MUST NOT desplegar. Solo MAY guardar el artefacto estático del frontend como artefacto de la
  corrida, solo desde `main` y solo si todos los trabajos de pruebas de la misma corrida pasaron, sin acceso a una
  base de datos real o publicada, a Redis ni a secretos de la aplicación. La publicación la hace el actualizador del
  equipo del responsable (CD por extracción, pull-based). La interfaz MUST servirse con HTTPS y las cabeceras de US4.
- **FR-037**: Los secretos de la publicación (la credencial del túnel y el token de GitHub de grano fino, de solo
  lectura y limitado a este repositorio, que usa el actualizador) MUST ser los mínimos y guardarse **solo en el
  equipo del responsable**, fuera del repositorio y separados del `.env` de la aplicación. La CI no tiene ningún
  secreto de despliegue. Ningún archivo del repositorio MUST contener tokens, claves ni identificadores de cuenta, de
  zona o del túnel de Cloudflare, ni de Namecheap; los ejemplos usan marcadores.
- **FR-038**: Guardar el artefacto desde `.github/workflows/` MUST contar antes con la aclaración PATCH del principio
  XII aprobada y aplicada, y la publicación con ADR-035, que revisa ADR-006 solo para aclarar que la demo publicada
  no es el despliegue objetivo.
  Los dos están en borrador en [borradores/enmienda-xii-y-adr-publicacion.md](borradores/enmienda-xii-y-adr-publicacion.md),
  sin aplicar a la constitución hasta la revisión del responsable.
- **FR-039**: El README y el documento de despliegue MUST decir que la versión publicada solo funciona mientras el
  equipo del responsable está encendido con el Compose y el túnel levantados, que no es producción ni alta
  disponibilidad, y que producción real necesita un backend alojado y una base de datos administrada (con los roles y
  la seguridad por filas de la constitución), fuera de alcance de 009. Nada MUST presentarse como desplegado si no lo
  está.
- **FR-040**: **Criterio de corte:** si el túnel, el DNS o la publicación no son viables en el plazo, MUST
  documentarse el porqué y la evidencia de despliegue MUST ser la demo local de producción de US4.
- **FR-041**: El alcance de la publicación MUST ser el dominio propio `ayacuchobarber.shop` (registrador Namecheap;
  DNS, CDN y HTTPS en Cloudflare, plan gratuito) con un **túnel con nombre** hacia el Compose local para la API y/o la
  interfaz de producción, publicando solo los datos de ejemplo de la semilla de US3. **Decisión del análisis**
  (FR-035, research R09): la interfaz y la API salen juntas por el túnel desde el Nginx de Compose, en el mismo
  origen. Cloudflare Pages queda como alternativa descartada: exigía cambiar el frontend y CORS, y no admite un
  dominio propio comodín (por verificar), lo que condiciona US8.

**US8 · Subdominio por barbería**

- **FR-043**: La página pública de una barbería activa MUST poder abrirse también en `slug.ayacuchobarber.shop`
  (DNS comodín), mostrando lo mismo que `/b/slug`.
- **FR-044**: La ruta `/b/slug` MUST seguir funcionando sin cambios.
- **FR-045**: El nombre del host MUST usarse solo para elegir qué página pública mostrar. La barbería de cualquier
  operación autenticada MUST seguir saliendo de la sesión, y el aislamiento por barbería (seguridad por filas y
  comprobaciones de la aplicación) MUST NOT depender del host. Una prueba MUST demostrar que una sesión de la
  barbería A, usada desde el subdominio de B, no accede a datos privados de B.
- **FR-046**: Un subdominio sin barbería activa MUST responder igual que un `/b/` desconocido. Los subdominios
  reservados (por ejemplo, `www` y `api`) MUST NOT resolverse como barberías.
- **FR-047**: Si la vía elegida en US7 no admite el comodín en el dominio propio, US8 MUST recortarse y registrarse
  como desviación, sin afectar a US7.

**US9 · Rendimiento móvil y rediseño visual (fase 10, agregada el 2026-12-11)**

_Parte A: rendimiento_

- **FR-048**: Un script repetible MUST medir Lighthouse (categorías `performance` y `accessibility`) en las 4
  pantallas, en celular y en escritorio, con 5 corridas por combinación. MUST guardar cada informe, la mediana y el
  entorno en `evidencia/rendimiento-web/`: las 4 pantallas en local (Nginx en el 8080) y **solo el catálogo público**
  contra `https://ayacuchobarber.shop`, sin cuenta (Q5). La reserva, el panel y la plataforma no se miden en
  producción. **El tema de cada corrida queda fijado** y escrito en su entorno: Lighthouse se mide en **oscuro**, en
  la línea base y al cierre, para que las cifras sean comparables; axe se pasa en **los dos temas**, antes y al cierre.
  Nunca se mide mientras corre una suite.
- **FR-049**: Antes de cambiar nada, MUST guardarse la línea base con FR-048 y una auditoría de la carga inicial: el
  tamaño del JS y del CSS por ruta (comprimido y sin comprimir), las imágenes, las fuentes, los recursos que bloquean
  el primer pintado y el número de peticiones. La auditoría MUST nombrar las 5 causas que más pesan, cada una con su
  cifra.
- **FR-050**: La caída del catálogo en escritorio (96 → 70, una corrida) MUST investigarse con la mediana de FR-048 y
  registrarse como "real" o "variación", con las cifras. Si es real, MUST nombrarse la causa.
- **FR-051**: Solo MAY aplicarse cambios de bajo riesgo: división del código por ruta, carga diferida, tamaño y
  formato de imágenes, precarga de fuentes y recursos críticos, y menos peticiones. Ningún cambio MUST alterar el
  comportamiento funcional, las rutas, los textos ni las respuestas de la API. Cada cambio MUST medirse antes y
  después.
- **FR-052**: Después de los cambios, la medición de FR-048 MUST repetirse y documentarse junto a la línea base, con
  "cumple" o "no cumple" frente a las metas de SC-012 y SC-013. Un resultado que no cumple se guarda igual.

_Parte B: rediseño visual_

- **FR-053**: MUST auditarse el color y la tipografía actuales. El plan MUST proponer una paleta con valores hex para
  fondo, superficies, texto, acento, estados (éxito, aviso y error), foco y deshabilitado, cada par con su contraste
  medido, y MUST NOT aplicarse sin la aprobación del responsable. **Hecho:** auditoría y paleta en el
  [plan](plan.md#paleta-aprobada-fase-10); paleta **aprobada** el 2026-12-11 (Q3). Un ajuste posterior solo se hace si
  el responsable lo pide, y se vuelve a medir el contraste. Los tokens que la paleta no cubría (menú, cabecera, velo,
  bordes de estado, foco fuerte y otros) tienen su valor oscuro **derivado** con su contraste medido en el anexo
  ["Paleta aprobada: tokens derivados"](plan.md#paleta-aprobada-tokens-derivados-anexo-pendiente-de-revisión-del-responsable),
  con las excepciones declaradas (ilustración, marca y QR). El anexo MUST revisarlo el responsable (T183) antes de
  aplicarlo.
- **FR-054**: Los colores MUST quedar centralizados en tokens de diseño, para que el cambio se haga en un solo lugar.
  Ningún módulo CSS ni componente (`*.tsx`) MUST escribir colores sueltos; una prueba lo comprueba (T180). Las excepciones (QR en blanco fijo, SVG de marca,
  `theme-color` de `index.html` y `favicon.svg`) MUST quedar listadas.
- **FR-055**: La paleta aprobada MUST aplicarse a todas las pantallas: públicas del cliente, panel de la barbería y
  panel de la plataforma. La tipografía **no cambia**: Fraunces (títulos) e Inter (cuerpo) (Q4). Temas (Q1):
  - la paleta aprobada es el **tema oscuro**;
  - el tema claro y el modo "sistema" se conservan, y el claro mantiene sus valores actuales;
  - sin preferencia guardada, la aplicación MUST mostrarse en **oscuro** desde el primer pintado (el guion de
    `index.html` y `src/tema.ts`);
  - una preferencia guardada ("sistema", "claro" u "oscuro") MUST respetarse como hoy;
  - **"sistema" MUST guardarse como valor propio** (hoy elegirlo borra la preferencia, y sin preferencia ahora se ve
    oscuro). Una prueba MUST comprobar "elige sistema, recarga y sigue en sistema" (T184).
- **FR-056**: El logo MUST renovarse como un SVG propio y ligero, con el nombre **"Barberías Ayacucho"** (Q2), de diseño original: MUST
  NOT copiar ni imitar ninguna marca, logo ni tipografía de marca existente. El favicon MUST seguir el mismo diseño,
  y su autoría MUST registrarse en `frontend/public/img/README.md`. Una prueba MUST comprobar el nombre accesible
  "Barberías Ayacucho" en las dos variantes del logo, compacta y completa (T185b).
- **FR-057**: Todo texto MUST cumplir el contraste WCAG 2.x AA: 4,5:1, o 3:1 si es texto grande. Los bordes de los
  controles, los iconos con significado y el indicador de foco MUST cumplir 3:1 (WCAG 1.4.11). El foco MUST verse en
  todos los controles (WCAG 2.4.7): una prueba en la CI comprueba que las reglas `:focus-visible` usan el anillo de
  foco y que ningún `outline: none` queda sin reemplazo, y una comprobación manual con Playwright recorre los
  controles con Tab (T181). axe MUST seguir en 0 incumplimientos en los dos temas.
- **FR-058**: MUST guardarse capturas de antes y después de las pantallas principales, a 360 px y en escritorio,
  solo con datos de la semilla, en `evidencia/` (sin tokens, correos reales ni datos de la demo publicada).
- **FR-059**: Las pruebas existentes MUST seguir pasando. Solo MAY ajustarse una prueba que dependa de un color o del
  texto del logo, sin quitar ni debilitar ninguna aserción de comportamiento, y cada ajuste MUST anotarse con su
  motivo. La prueba del tema por defecto (`frontend/test/components/ui.spec.tsx`, que hoy espera "sistema") MUST
  cambiar su expectativa a "oscuro" por la decisión Q1, y conservar sus aserciones sobre claro, oscuro y "sistema". La cobertura MUST NOT bajar respecto a la línea base de la fase 10.

**Documentación (principio XI)**

- **FR-042**: Cada historia construida MUST actualizar en su mismo cambio los documentos que afecta: pruebas,
  escenarios de calidad, despliegue, multi-tenancy y datos, trazabilidad y README.

### Key Entities

- **Resultado de medición**: lo que produjo una ejecución real (carga, rendimiento, accesibilidad, cobertura,
  respaldo). Atributos: fecha, comando, configuración (réplicas, límites, volumen), equipo (CPU, memoria, carga),
  cifras, umbral y "cumple" o "no cumple". Nunca se edita a mano.
- **Escenario de carga**: ruta medida, usuarios o tasa, duración, umbrales y criterio de error técnico.
- **Recorrido de extremo a extremo**: pasos de un usuario en el navegador, datos que necesita y qué comprueba al
  final.
- **Semilla de demostración**: dos barberías con servicios, barberos, clientes, citas y cuentas de ejemplo
  documentadas; datos inventados, carga idempotente.
- **Acta de simulacro**: respaldo, restauración, conteos antes y después, verificación de la seguridad por filas y
  tiempos frente a EQ-22.
- **Análisis de despliegue**: opciones (túnel desde el Nginx de Compose, elegida; Cloudflare Pages, descartada), limitaciones (equipo
  encendido, comodín, datos fuera del país), costos, secretos (solo nombres, nunca valores) y decisión, con su ADR.
- **Subdominio de barbería (US8)**: el slug de una barbería activa usado como nombre de host; solo elige la página
  pública; tiene nombres reservados.
- **Medición de Lighthouse repetida (US9)**: pantalla, configuración (celular o escritorio), destino (local o
  dominio), 5 informes, la mediana por categoría y el entorno.
- **Paleta de diseño (US9)**: un token por función (fondo, superficie, texto, acento, estados, foco y deshabilitado),
  su valor hex, el contraste medido de cada par y su estado (hoy, "aprobada" para el tema oscuro).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Una persona que no conoce el proyecto levanta la demo con datos de ejemplo siguiendo solo el README, en
  bash y en PowerShell, en menos de 30 minutos (sin contar descargas), sin editar a mano ningún secreto.
- **SC-002**: Las pruebas de carga de los tres escenarios se ejecutan con un comando y dejan en el repositorio sus
  resultados y el veredicto frente a EQ-01 y EQ-02; el 100 % de las cifras citadas en `docs/` tienen su archivo de
  resultado.
- **SC-003**: Los 4 o 5 recorridos de extremo a extremo pasan en 5 corridas seguidas contra la demo local; si entran
  al CI, pasan en 3 corridas seguidas allí; si no entran, la evaluación está escrita.
- **SC-004**: Hay un informe de accesibilidad y uno de rendimiento guardados por cada una de las 4 pantallas a 360 px
  y en escritorio (16 informes), con 0 incumplimientos graves de accesibilidad sin explicar.
- **SC-005**: La interfaz de la demo de producción responde con las cabeceras de caché esperadas en el 100 % de los
  archivos con hash y en la página principal.
- **SC-006**: PR03 queda medido: throughput con dos y tres instancias y 0 solicitudes perdidas, o la cifra real si no
  se cumple.
- **SC-007**: El simulacro restaura la demo con conteos iguales y la seguridad por barbería activa, y su tiempo queda
  guardado frente a RTO ≤ 4 h.
- **SC-008**: La cobertura de backend y frontend queda publicada con su porcentaje real, y el README muestra el
  estado de la CI.
- **SC-009**: En 3 corridas completas seguidas de la suite principal, las 11 pruebas frágiles no fallan por tiempo,
  y ninguna perdió aserciones de comportamiento. Las metas de requisito de la tabla de FR-034 (≤ 3 s, ≤ 3 s, ≤ 3 s y
  p95 ≤ 2 s) siguen iguales y su medición (mediana o suite aparte) queda guardada con la cifra real.
- **SC-010**: Si US7 se construye, la demo responde con HTTPS en el dominio propio mientras el equipo está
  encendido. Un cambio en `main` queda publicado en menos de 15 minutos **contados desde el fin de la corrida verde
  de la CI** hasta que el `version.json` publicado muestra el nuevo SHA (la duración de la propia CI no cuenta). Un
  cambio con la CI en rojo o desde otra rama no se publica. Si no se construye, el motivo está documentado.
- **SC-011**: Si US8 se construye, el 100 % de las barberías de ejemplo se abren por su subdominio con la misma
  página que por `/b/slug`, y la prueba de sesión cruzada (FR-045) da 0 datos privados de otra barbería.

Las metas de US9 (SC-012 a SC-014) son **metas aceptadas por el responsable (Q6), no resultados**. Se miden con la
mediana de 5 corridas de FR-048 y no se dan por cumplidas sin su carpeta de `evidencia/`.

- **SC-012** (meta, rendimiento en local, Nginx en el 8080), mediana de Lighthouse `performance`:

  | Pantalla | Celular: meta | Escritorio: meta |
  | --- | --- | --- |
  | Catálogo | ≥ 80 | ≥ 90 |
  | Reserva | ≥ 80 | sin regresión frente a la línea base de T171 |
  | Panel | ≥ 85 | sin regresión |
  | Plataforma | sin regresión (hoy 97 en una corrida) | sin regresión |

  "Sin regresión" significa que la mediana no baja más de 5 puntos frente a la línea base (margen aceptado, Q6). La
  meta de 90 en celular de AC05 sigue igual y se informa aparte.
- **SC-013** (meta, producción): la mediana de Lighthouse `performance` del **catálogo público** contra
  `https://ayacuchobarber.shop`, en celular y en escritorio, no baja más de 5 puntos frente a su línea base de
  producción (T172), medida en tema oscuro con 10 corridas (5 por configuración) después de cada push (T188b). Solo
  se mide el catálogo (Q5); la cifra de la línea base todavía no existe y sale de T172.
- **SC-014** (meta, rediseño):
  - axe: 0 incumplimientos en las 8 combinaciones (4 pantallas × celular y escritorio), **en los dos temas**;
  - contraste WCAG AA en el 100 % de los pares de la paleta y en los estados;
  - foco visible en todos los controles;
  - la mediana de Lighthouse `accessibility`, medida en tema oscuro, no baja frente a la línea base de T171;
  - las 4 138 pruebas de la última corrida completa siguen pasando (más las nuevas), sin quitar aserciones de
    comportamiento;
  - la cobertura de líneas y ramas del backend y del frontend no baja frente a la línea base de la fase 10;
  - sin preferencia guardada, las 4 pantallas se ven en oscuro (Q1), y "sistema" sigue en "sistema" al recargar.

## Assumptions

- **Fecha:** entrega a finales de noviembre de 2026; desde el 2026-11-18 quedan unos 12 días. Orden de recorte si
  falta tiempo: primero **US8**, después US7, US5, US6 y US4; US1, US2 y US3 no se recortan.
- **Dominio y cuentas:** `ayacuchobarber.shop` ya está comprado (Namecheap) y su zona está en Cloudflare (plan
  gratuito). Las cuentas y credenciales son del responsable; ningún identificador ni secreto entra al repositorio.
- **Entorno de medición:** el equipo del responsable con Docker Compose y dos réplicas; las cifras no representan
  producción, y así se dice (como en 006).
- **Herramientas:** el responsable pidió k6 para la carga y Playwright para los recorridos (criterios de evaluación);
  la accesibilidad con axe y el rendimiento con Lighthouse. Corren en contenedores o como dependencias de desarrollo
  del frontend; ninguna se instala en el sistema.
- **Metas:** las de EQ-01, EQ-02, EQ-03 y EQ-22 siguen siendo propuestas por validar; 009 las mide, no las cambia.
- **Límite de solicitudes durante la carga:** se ajusta solo en la demo, durante la medición, como en 006.
- **Semilla:** datos inventados; correos de un dominio reservado para ejemplos; ninguna persona real. Las cuentas de
  ejemplo usan contraseñas de demostración documentadas, solo para la demo local.
- **Pago simulado:** la pasarela simulada de 003; ningún cobro real.
- **CI:** GitHub Actions; las pruebas de integración ya corren allí con contenedores; la demo completa con dos
  réplicas puede no caber o ser inestable en el CI, y eso se evalúa (FR-015).
- **Constitución:** US7 con publicación desde `.github/workflows/` necesita un cambio del principio XII y un ADR
  que revise ADR-006. Tras el plan (research R09), la interfaz sale por el túnel y la CI no publica, así que basta
  una aclaración PATCH (se propone la 1.7.2) en lugar de la enmienda MINOR. Los dos están en
  [borradores/enmienda-xii-y-adr-publicacion.md](borradores/enmienda-xii-y-adr-publicacion.md), sin aplicar. El cambio
  de R13 de 006 (k6) necesita su propio ADR. Ninguna otra historia cambia la constitución.
- **Fuera de alcance:** alta disponibilidad, monitoreo con alertas (PR21), un proveedor real de pagos, de correo, de
  WhatsApp o de IA, y datos reales de barberías.

## Desviaciones

Aquí se registra cada recorte aplicado, con la fecha y el motivo. Cada desviación también va en la fila de 009 de
`docs/trazabilidad.md`.

### 2026-12-11: fase 10, rendimiento móvil y rediseño visual (ampliación del alcance)

**Desviación registrada; el texto original de 009 no se borra.** Igual que en la fase 7, el alcance cambia después
de especificar, por decisión del responsable:

- **Especificado hasta ahora:** 009 solo medía, probaba y publicaba lo construido. Ninguna historia cambiaba lo que
  ven las personas usuarias (sección "User Scenarios & Testing").
- **Ampliación:** la nueva US9 (fase 10) mejora la nota de Lighthouse en celular con cambios de bajo riesgo (parte A)
  y renueva el aspecto de toda la aplicación con un estilo oscuro elegante y un logo propio nuevo (parte B). Cambia el
  aspecto, **no el comportamiento**: ninguna regla de negocio, ruta, permiso ni texto funcional.
- **Motivo:** en celular, Lighthouse no cumple la meta de 90 de AC05 en 3 de 4 pantallas (66, 72 y 79 contra el
  8080), y el responsable pidió una identidad visual más premium.
- **Efecto:**
  - 009 sigue **cerrada con limitaciones** en las fases 0 a 9;
  - la fase 10 queda **especificada y sin construir**;
  - requisitos FR-048 a FR-059 y metas SC-012 a SC-014 (metas, no resultados);
  - tareas T170 a T194, más T183b, T185b y T188b (agregadas tras el análisis del 2026-12-11);
  - se sube en dos pushes completos y en verde: el A (rendimiento) y el B (rediseño entero);
  - la paleta del [plan](plan.md#paleta-aprobada-fase-10) quedó **aprobada** por el responsable;
  - sin feature ni rama nuevos;
  - no cambia la constitución. ADR-016 (tokens propios y Radix) se conserva: el rediseño cambia los valores de los
    tokens, no la decisión.
- **Aclarada el mismo día** (Q1 a Q6 de "Clarifications", Session 2026-12-11):
  - el oscuro es el tema por defecto, y se conservan el claro y "sistema";
  - el logo dice "Barberías Ayacucho";
  - la paleta está aprobada y la tipografía no cambia;
  - en producción solo se mide el catálogo;
  - las metas y el margen de 5 puntos están aceptados.

### 2026-12-11: cierre (fase 9) con limitaciones

- **Logrado:** fases 1 a 6 con su evidencia en local. Demo publicada en `https://ayacuchobarber.shop` (EC2 y Caddy,
  commit `fa14d88`): HTTPS de Let's Encrypt, `version.json` con el SHA, IP real de cada visitante y límite de la vía
  pública en 120 por minuto. 9 de 10 comprobaciones cumplen.
- **No cumplido o sin medir:**
  - FR-041: CDN no cumplida (Cloudflare solo DNS).
  - SC-010:
    - **El tiempo cumple** (umbral: menos de 15 min, 900 s, desde el fin de la corrida verde hasta que `version.json`
      muestra el SHA). Datos del registro `publicaciones.jsonl` de la EC2:

      | Corrida | Commit | Resultado | Tiempo |
      | ------- | ------ | --------- | ------ |
      | 133 | `fa14d88` | falló en la etapa `desplegar` con `rsync` código 23, porque `backend/dist` lo crea root | — |
      | 134 | `67a2a8d` | publicado, tras devolver `backend/dist` a mano | 267 s |
      | 135 | `ea7d7b0` | publicado sin intervención, con la corrección T145c | 291 s |

    - **"Un cambio con la CI en rojo o desde otra rama no se publica":** lo cubren las pruebas del actualizador, pero
      no hay un caso observado en la EC2.
  - SC-011: sin medir en producción (US8 no publicada, FR-047).
  - Sin medir en AWS: 1 réplica frente a 2 y la CPU. La entrega real de correo por SMTP, sin validar.
  - Sin hacer: la prueba desde un celular con datos móviles (prevista en T194 de la fase 10).
  - La CI en verde de las fases 8 y 9, sin confirmar.
- **No ejecutado a propósito:** T144 (`reiniciar-publicacion.sh` borra los datos de la demo).
- Lista completa: [contracts/evidencia.md §3](contracts/evidencia.md#3-limitaciones-conocidas-al-cierre-2026-12-11).

### 2026-12-10: publicación en una EC2 con Caddy en lugar del túnel con CDN

**Desviación registrada; el texto original de FR-041, US7, US8 y las fases 7 y 8 no se borra.** La demo se publicó en
`ayacuchobarber.shop` con otra infraestructura que la especificada:

- **Especificado (FR-041, fases 7 y 8):** túnel de Cloudflare con DNS, CDN y HTTPS en Cloudflare, y despliegue
  continuo por extracción.
- **Real:** una EC2 de AWS con Docker Compose y Caddy (HTTPS automático, `reverse_proxy` a Nginx en el 8080); el DNS
  sigue en Cloudflare (registros A para la raíz y `www`, solo DNS), **sin CDN**, sin balanceador externo y sin
  respaldos. El flujo de despliegue continuo con un runner self-hosted está escrito, pero el runner no está instalado.
- **Efecto:** las tareas de las fases 7 y 8 que suponen el túnel (T127 a T130, T138, T140, T145, T149, T154 y T159)
  no aplican tal como están y deben replantearse antes de ejecutarse; FR-041 se cumple en el dominio y el HTTPS, no en
  la CDN. El subdominio por barbería (fase 8) quedó **preparado y probado en local** el 2026-12-11 (Nginx, pruebas de
  integración y de arquitectura, recorrido de Playwright), pero **no está publicado**: sin registro DNS comodín ni
  certificado comodín por DNS-01, Caddy acepta solo la raíz y `www` (FR-047 aplica en producción; SC-011 sin medir).
- Evidencia y limitaciones: [`docs/05-gestion/04-pruebas.md` §5](../../docs/05-gestion/04-pruebas.md#5-despliegue-de-demostración-en-aws-ec2-única-y-pruebas-contra-la-demo-publicada-2026-12-08).

**Ampliación (2026-12-10), tras el análisis de la fase 7. Decisiones del responsable:** (1) CD por extracción en la
EC2 (vía a); (2) Cloudflare sigue solo como DNS, sin proxy ni CDN; (3) la infraestructura real es una EC2 única con
Caddy, sin ALB, sin servidores separados y sin respaldos. Registrado en ADR-037, que revisa ADR-035
([07-decisiones-arquitectonicas.md](../../docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)). Cómo se
leen desde ahora los requisitos de US7 (el texto original de arriba se conserva):

- **FR-035:** el análisis de viabilidad se rehace para la vía real (EC2 con Caddy y Cloudflare solo DNS): costos de
  la EC2, datos personales fuera del país (región de AWS), secretos en la EC2 y plazo. Las alternativas del análisis
  original (túnel; Cloudflare Pages) quedan como alternativas descartadas. Lo cubre la tarea T127b.
- **FR-036 (vía a):** la CI sigue sin desplegar. El actualizador corre **en la EC2** (temporizador de systemd o cron),
  consulta a GitHub con un token de solo lectura, comprueba que la corrida de `main` esté en verde y ejecuta
  `despliegue-aws/desplegar.sh`. Se respeta el principio XII: ningún flujo de `.github/workflows/` despliega ni guarda
  credenciales. El flujo sin versionar `.github/workflows/despliegue-aws.yml` (runner self-hosted) **no** es la vía
  elegida y no entra al repositorio.
- **FR-037:** los secretos de la publicación (el token de GitHub de grano fino, de solo lectura y limitado a este
  repositorio, y las credenciales SMTP de la demo) se guardan **en la EC2**, fuera del repositorio y separados del
  `.env` de la aplicación cuando sea posible; no en el equipo del responsable. Ya no existe credencial del túnel. La
  CI sigue sin secretos de despliegue y ningún archivo del repositorio contiene tokens, claves, identificadores de
  cuenta, de instancia ni IPs públicas.
- **FR-039 (reescrito):** el README y el documento de despliegue MUST decir que la versión publicada corre en **una
  sola EC2 siempre encendida**, sin respaldos de la base de datos, sin alta disponibilidad y sin balanceador externo;
  que **no es el despliegue objetivo** de la constitución (ALB con varias instancias, ADR-006) ni producción; y que
  nada se presenta como desplegado si no lo está. Ya no depende del equipo del responsable encendido.
- **FR-041:** dominio propio, DNS en Cloudflare y HTTPS (Caddy con Let's Encrypt): **cumplidos**. **CDN: no
  cumplida**, por decisión del responsable (Cloudflare solo DNS, sin proxy). Se registra así, sin presentarla como
  hecha.
- **SC-010:** se mide contra la EC2: menos de 15 minutos desde el fin de la corrida verde de la CI hasta que el
  `version.json` servido por la EC2 muestra el nuevo SHA. Ya no se condiciona a "mientras el equipo está encendido".
  Se mide solo cuando el actualizador de la EC2 exista (T150).
- **Dependencia de la fase 8 (US8):** el subdominio comodín `*.ayacuchobarber.shop` exige un certificado comodín;
  con Caddy eso solo se obtiene por el **reto DNS-01**, lo que pide compilar Caddy con el plugin de Cloudflare y un
  token de API de Cloudflare limitado a editar la zona (guardado en la EC2). Sin eso, US8 se recorta según FR-047.

### 2026-12-08 (después del cierre reducido): la fase 5 deja de estar aplazada

**Decisión del responsable.** La fase 5 (US6: cobertura, insignia de la CI y pruebas frágiles) se construye y se
ejecuta ahora, en local, en la copia aislada `barberias-verificacion` (proveedor de IA falso), sin ninguna otra corrida
en paralelo. Las fases 6 a 8 siguen aplazadas hasta después del despliegue.

- **Construido:**
  - la cobertura sin umbral (FR-029 y FR-030): `test:cobertura` en el backend (unidad e integración, con
    `COBERTURA=1`) y en el frontend (`@vitest/coverage-v8` 3.2.7), y `evidencia/scripts/guardar-cobertura.mjs` con su
    prueba;
  - en la CI, la cobertura de las unitarias del backend y la del frontend, cada una subida como artefacto; la
    integración no lleva cobertura;
  - la insignia del flujo en los dos README (FR-031);
  - `backend/test/helpers/medir-meta.ts`, con su prueba unitaria.
- **Pruebas frágiles (FR-032 a FR-034):** antes de tocarlas, cada una se ejecutó sola 3 veces: 32 de 33 en verde, y la
  única falla fue de tiempo (`degradacion-asistente`, 3 064 ms frente a 3 000 ms).
  - Las 4 metas de un requisito (`degradacion-asistente`, `proveedor-caido`, `indicadores-plataforma` y
    `redis-caido`) pasan a `medirMeta`: mediana de 5, o p95 de 20 en `redis-caido`, con techo de 2 veces la meta.
    **Ninguna meta cambió.**
  - Márgenes: `proveedor-caido` con el circuito abierto, de `< 100` a `< 500` ms, y `conciliacion`, una espera de
    31 s para que se cierre el interruptor de la pasarela. Las otras 5 frágiles del backend y las 2 del frontend
    quedaron igual.
  - Solo bajaron los `expect(` de los 4 archivos de metas: los 11 de tiempo que reemplaza `medirMeta`, anotados uno
    por uno en `docs/05-gestion/04-pruebas.md` §2.9.
- **SC-009:** en 3 corridas completas seguidas, sin cobertura, **ninguna de las 11 falló**. Totales: 4 088, 4 090 y
  4 089 pasan, con 2, 0 y 1 fallas. Las 3 fallas fueron de tiempo, en pruebas que no están entre las 11
  (`carga-barberos`, `carga-servicios` y `registro-indicadores`), y pasan 3 de 3 solas. Las metas medidas cumplen
  ([`pruebas-fragiles/`](../../tecnologia/plataforma-barberias/evidencia/pruebas-fragiles/)); no hizo falta
  `test:metas`.
- **Cobertura (SC-008), corrida aparte que no cuenta para SC-009:**
  - backend: líneas 98.2 %, ramas 84.23 %
    ([resumen](../../tecnologia/plataforma-barberias/evidencia/cobertura/2026-12-08-1529-backend/resumen.md));
  - frontend: líneas 94.49 %, ramas 83.57 %
    ([resumen](../../tecnologia/plataforma-barberias/evidencia/cobertura/2026-12-08-1529-frontend/resumen.md)).

  El frontend se midió con `--maxWorkers=2`: con los procesos por defecto, 2 o 3 primeras pruebas de páginas cargadas
  con `React.lazy` no llegaron a tiempo en este equipo, y Vitest no escribe la cobertura si falla una prueba.
- **Pendiente del responsable:** el commit (T111), la CI en verde con los dos artefactos de cobertura y la insignia
  con la corrida de `main` tras el push (T110).

### 2026-12-07 (después del cierre reducido): la fase 4 deja de estar aplazada

**Decisión del responsable.** La fase 4 (US4: interfaz de producción servida por Nginx en el 8080, tercera instancia
y medición de PR03, y Lighthouse contra el 8080) se construye y se mide ahora, en local, en la copia aislada
`barberias-verificacion` (subred 172.29.0.0/24, proveedor de IA falso), sin ninguna suite en marcha durante las
mediciones. Las fases 5 a 8 siguen aplazadas hasta después del despliegue (la fase 5, ya no: ver arriba).

- **Construido:**
  - `nginx/templates/web.conf.template`, que escucha en el 8080. Sirve el build con caché `immutable` en `/assets/`,
    `no-cache` en el `index.html`, gzip y la vuelta al `index.html` en las rutas de la aplicación. Tiene el mismo
    bloque `/api/` que el puerto 80, con las excepciones de 6 MB.
  - En `default.conf.template`, solo la línea `include /etc/nginx/upstream-extra/*.conf;` y su comentario. Nginx
    acepta el comodín sin coincidencias, así que no hizo falta un directorio vacío en la prueba.
  - En Compose: los servicios `preparar-frontend` (perfil `produccion`) y `backend-3` (perfil `escalado`), los
    volúmenes `frontend-dist` y `frontend-node-modules-produccion`, y `${WEB_PUERTO:-8080}` en `nginx`.
    `IP_BACKEND_3` y `WEB_PUERTO` están solo en `.env.example`.
  - `carga/escalado/`, con `agregar-instancia.sh` y `.ps1`.
  - `e2e/calidad-web/objetivo.mjs`.
  - Las pruebas `web-estaticos` (13), `carga/test/escalado.test.mjs` (8) y `e2e/test/objetivo.test.mjs` (3). Todas
    fallaron primero.
- **Cabeceras del 8080**
  ([resumen](../../tecnologia/plataforma-barberias/evidencia/despliegue/2026-12-07-1905-cabeceras-local/resumen.md)):
  - La primera captura encontró que el 404 de un archivo inexistente en `/assets/` llevaba la caché `immutable`.
  - Se agregó primero la aserción a `web-estaticos` (falló) y luego se quitó `always` de la plantilla.
  - Las dos capturas quedan guardadas.
- **PR03 (EQ-03)** mide de 2 a 3 réplicas con carga constante. Hay dos corridas, guardadas las dos, y las dos **no
  cumplen** el throughput (meta 1,6×), pero sí cumplen con **0 solicitudes perdidas**:
  - A 40 por segundo:
    [1,09×](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1906-escalado-pr03/resumen.md).
  - A 80 por segundo: 47,12 → 63,51 respuestas por segundo,
    [1,35×](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1912-escalado-pr03/resumen.md).

  La segunda corrida se hizo por un motivo de método: a 40 por segundo, el "después" quedaba topado por la tasa
  enviada. No se hizo para buscar el cumplimiento, y la meta no cambió. Las réplicas comparten la CPU de un solo
  equipo. PR02 no se midió otra vez: se cita la carpeta `reserva` de la fase 2.
- **Lighthouse contra el 8080 (PR30)**
  ([resumen con la comparación](../../tecnologia/plataforma-barberias/evidencia/rendimiento-web/2026-12-07-1917-nginx-8080/resumen.md)):

  | Pantalla   | Celular, 8080 | Celular, `vite preview` | Escritorio, 8080 | Escritorio, `vite preview` |
  | ---------- | ------------- | ----------------------- | ---------------- | -------------------------- |
  | Catálogo   | 66            | 53                      | 70               | 96                         |
  | Reserva    | 72            | 67                      | 98               | 92                         |
  | Panel      | 79            | 74                      | 100              | 92                         |
  | Plataforma | 97            | 90                      | 100              | 99                         |

  - En celular sigue sin cumplir en 3 de 4 pantallas.
  - El catálogo en escritorio baja por el TBT (130 → 580 ms). Con una sola corrida no se atribuye a Nginx.
  - axe en la misma corrida: 0 incumplimientos.
- **Cambios frente a lo planificado, sin tocar el comportamiento de la aplicación:**
  - El navegador abre la interfaz en `http://localhost:8080`, por un puente TCP a `nginx:8080`, y no en
    `http://nginx:8080`. Es el mismo motivo de la fase 3: la cookie `Secure` solo se guarda en `localhost`.
  - `preparar-frontend` ejecuta `npm run build` completo (con `tsc`) con un límite de 1 GB y
    `--max-old-space-size=768`. Tardó unos 2 min.
  - El volumen `frontend-dist` se monta en `nginx` con `read_only` y `nocopy`.
- **`balanceador` sola tras el `include` (T076):**
  - La primera corrida dio 6 de 8: PR16 y la de las conexiones cortadas bajo carga fallaron por tiempo.
  - La segunda, sin cambiar nada, dio 8 de 8.
  - Ya figuraba entre las pruebas frágiles.
- **Pendiente del responsable:** el commit de la fase (T085), la CI en verde tras el push (T084) y regenerar la imagen
  del diagrama C4 de contenedores.
### 2026-12-07 (después del cierre reducido): la fase 3 deja de estar aplazada

**Decisión del responsable.** La fase 3 (US2: recorridos E2E con Playwright, accesibilidad con axe y rendimiento de la
interfaz con Lighthouse) se construye y se ejecuta ahora, en local, en la copia aislada `barberias-verificacion`
(subred 172.29.0.0/24, proveedor de IA falso). Las fases 4 a 8 siguen aplazadas hasta después del despliegue (la fase 4,
ya no: ver arriba).

- **Construido:** el paquete `e2e/` (Playwright 1.65.1, `@axe-core/playwright` 4.14.0, Lighthouse 13.6.0; 5
  recorridos, `calidad-web/`, `informe-filtrado.mjs`, `evaluacion.mjs`, `estabilidad` y `calidad-web` en bash y
  PowerShell, 16 pruebas de Node), el servicio `e2e` de Compose (imagen `mcr.microsoft.com/playwright:v1.65.1-noble`,
  perfil `e2e`, sin `env_file`), `evidencia/**/no-versionado/` en `.gitignore`, el trabajo `herramientas` ampliado y
  el trabajo `e2e` de la CI solo con `workflow_dispatch`, sin secretos.
- **Recorridos (PR23):** 5 corridas seguidas, **5 de 5 recorridos en cada una**
  ([evaluación](../../tecnologia/plataforma-barberias/evidencia/e2e/2026-12-07-1708-evaluacion.md)). Las 3 corridas
  en la CI las lanza el responsable (T067); hasta entonces los recorridos quedan como comando manual y el trabajo `e2e`
  no se agrega a los `push` (FR-015).
- **Accesibilidad (axe, PR29) y rendimiento (Lighthouse, PR30)**, 4 pantallas a 360 px y en escritorio, con `vite
  preview`, dos corridas guardadas tal como salieron. axe: la primera halló 1 incumplimiento `serious` en la reserva
  (`label-content-name-mismatch`), corregido solo en el marcado (`Reservar.tsx`, `DisenoCliente.tsx`, con su prueba de
  Vitest); la segunda, 0 incumplimientos en los 8 informes
  ([resumen](../../tecnologia/plataforma-barberias/evidencia/accesibilidad/2026-12-07-1750/resumen.md)). Lighthouse en
  celular **no cumple** la meta de 90 en 3 de 4 pantallas (2.ª corrida: catálogo 53, reserva 67, panel 74; plataforma
  90); en escritorio, 92 a 99
  ([resumen](../../tecnologia/plataforma-barberias/evidencia/rendimiento-web/2026-12-07-1750-vite-preview/resumen.md)).
  Detalle en `docs/05-gestion/04-pruebas.md` §2.9.
- **Pendiente del responsable:** las 3 corridas del trabajo `e2e` en la CI (T067), la CI en verde tras el push y el
  commit de la fase (T071).
- **Cambios frente a lo planificado, sin tocar el comportamiento de la aplicación:**
  - US2-1: el propietario que se registra recibe la sesión al instante (no hay correo de activación del propietario;
    010 solo verifica el correo del cliente). El recorrido registra la barbería, crea un barbero, activa su cuenta con
    el enlace que muestra el panel y comprueba que el propietario lo ve activo.
  - US2-5: pagar durante la prueba gratuita no deja la suscripción en ACTIVE de inmediato: la aplicación (003)
    programa el período pagado para cuando termina la prueba. El recorrido comprueba el pago aprobado, el próximo
    período con el plan elegido desde el fin de la prueba y la cobertura extendida.
  - El navegador ve la demo en `http://localhost:5173` por puentes TCP dentro del contenedor (`e2e/apoyo/puentes.mjs`),
    no en `http://frontend:5173`: Vite rechaza ese nombre de host y la cookie de renovación es `Secure`, que Chromium
    solo guarda en `localhost`.
  - El administrador de la plataforma para axe se crea con `docker compose run --rm --no-deps preparar-backend npm run
    plataforma:crear-admin -- --contrasena-desde-entorno`, no con `exec` en la réplica: la imagen de las réplicas no
    trae ese script. La URI `otpauth://` solo vive en memoria.
  - `vite preview` se construye con `vite build` solo (sin `tsc --noEmit`, que no cabe en los 512 MiB del contenedor
    `frontend`).

### 2026-12-07 (después del cierre reducido): la fase 2 deja de estar aplazada

**Decisión del responsable.** La fase 2 (US1, carga con k6) se construye y se mide ahora, en local, en la copia
aislada `barberias-verificacion`. Las fases 3 a 8 siguen aplazadas hasta después del despliegue, como dice la
desviación de abajo (la fase 3, ya no: ver arriba).

- **Construido:** `carga/` (escenarios `catalogo`, `horarios` y `reserva`, `lib/`, `medir.sh` y
  `medir.ps1`), el servicio `k6` de Compose (`grafana/k6:2.4.0`, perfil `carga`), `evidencia/scripts/registrar-entorno`,
  sus pruebas de Node y el trabajo `herramientas` de la CI ampliado. ADR-034 aplicado en
  `docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`.
- **Medido (una corrida por escenario, guardada tal como salió; ninguna se repitió):** las tres **no cumplen**.
  `catalogo` p95 2 015 ms y `horarios` p95 7 530,4 ms frente a 800 ms, con 0 respuestas 5xx (EQ-01, PR01);
  `reserva` p95 3 213,5 ms frente a 1 500 ms y error técnico 74,8 % frente a 1 % (EQ-02, PR02): 4 448 de 5 948
  respuestas fueron 429 del límite general de 300 solicitudes por minuto y por IP, que no cambia
  `PUBLICO_LIMITE_POR_MINUTO`. Resúmenes: [catalogo](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1316-catalogo/resumen.md),
  [horarios](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1320-horarios/resumen.md) y [reserva](../../tecnologia/plataforma-barberias/evidencia/carga/2026-12-07-1323-reserva/resumen.md).
- **Entorno:** el Compose local, no el despliegue: las cifras no son de producción (ADR-034, riesgos). La preparación
  de `horarios` no es la de EQ-01 (sin las 60 citas del día medido; detalle en
  `docs/05-gestion/04-pruebas.md` §2.9).
- **Pendiente:** la CI en verde tras el push y su duración (T027), y el commit de la fase (T048), del responsable.

### 2026-12-07: cierre reducido, fases 2 a 8 aplazadas hasta después del despliegue (las fases 2, 3, 4 y 5, ya no: ver arriba)

**Decisión del responsable.** La funcionalidad se cierra solo con lo construido. Las fases 2 a 8 no se construyen
ahora: se construirán o se medirán cuando la plataforma esté desplegada y lista. Medir antes, sobre el Compose local,
daría cifras de un entorno que no es el de uso.

**Construido:**

- **Fase 0 (gobierno, 2026-11-19):** aclaración PATCH 1.7.2 del principio XII y de "Restricciones", aplicada; ADR-034
  (k6 en contenedor) y ADR-035 (publicación de la demo) aprobados en sus
  [borradores](borradores/). ADR-034 se aplicó después, en la fase 2; ADR-035 sigue **sin aplicar** (fase 7).
- **Fase 1, US3 (arranque reproducible y semilla, 2026-11-19):** `preparar-entorno` en bash y PowerShell, guardián de
  `COMPOSE_PROJECT_NAME`, semilla idempotente por la API, `revisar-secretos`, `validar-compose` y el trabajo
  `herramientas` de la CI. Verificada con Docker real en una copia aislada (T025). Sin cumplir todavía: SC-001, el
  arranque cronometrado en bash y PowerShell (T026, del responsable).

**No construido** (ninguna cifra, prueba ni configuración de estas fases existe en el repositorio):

| Fase | Historia | Qué queda sin hacer                                                                                                                        | Criterio  |
| ---- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| 3    | US2      | Recorridos E2E con Playwright, accesibilidad con axe y rendimiento con Lighthouse, automatizados (**construida después**, ver arriba)      | 6, 8 y 12 |
| 4    | US4      | Interfaz de producción servida por Nginx y PR03 (agregar una instancia, medido) (**construida después**, ver arriba)                       | 8         |
| 5    | US6      | Cobertura (`jest --coverage` y Vitest), insignia de la CI y tratamiento de las pruebas frágiles (**construida después**, ver arriba)       | 12 y 6    |
| 6    | US5      | Base de datos con volumen, planes con índices, cálculo del pool y simulacro de respaldo y restauración con `pg_dump` y `pg_restore` (PR22) | 9         |
| 7    | US7      | Dominio propio con túnel de Cloudflare, CDN y despliegue continuo (ADR-035)                                                                | 10 y 12   |
| 8    | US8      | Subdominio por barbería                                                                                                                    | 10        |

**Desviación sobre el plan.** El plan declaraba US1 y US2 como **no recortables** (P1). Esta decisión también las
aplazaba: es una desviación explícita del responsable, no un recorte por líneas de corte. US1 (fase 2) se construyó
después, el mismo día, y US2 (fase 3) también (ver arriba), igual que US4 (fase 4). Tampoco se ejecutó la fase 9
completa: no hay corrida final de totales (T165) ni CI verificada tras el cierre (T168).
