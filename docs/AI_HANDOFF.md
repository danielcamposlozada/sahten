# Sahten — Bitácora de intervenciones de agentes de IA

> **Reglas de este archivo** (detalle en [AGENTS.md](../AGENTS.md) §6):
> - Las entradas se **agregan al principio**, justo debajo de la plantilla. La primera entrada es la última intervención.
> - **No se borra ni se reescribe** ninguna entrada anterior. Si algo de una entrada vieja resultó incorrecto, aclaralo en tu entrada nueva.
> - Separá siempre **Implementado / Probado / Publicado / Pendiente**. No declares exitosa una prueba que no ejecutaste ni un despliegue que no verificaste.
> - Contexto general del proyecto: [AI_CONTEXT.md](AI_CONTEXT.md).

## Plantilla (copiar al principio, debajo de esta línea, y completar)

```markdown
## AAAA-MM-DD — <título corto> — <Agente (herramienta)>

- **Fecha y agente:** …
- **Objetivo solicitado:** …
- **Estado inicial observado:** (rama, commit, `git status`, pendientes previos relevantes)
- **Archivos inspeccionados:** …
- **Archivos modificados / creados:** …
- **Implementación (detalle técnico):** …
- **Decisiones tomadas y motivos:** …
- **Cambios en base de datos o APIs:** (migraciones, RPC, Edge Functions; «ninguno» si corresponde)
- **Pruebas realizadas y resultados:** (comando exacto + cantidades reales; qué NO se pudo correr y por qué)
- **Problemas encontrados:** …
- **Funcionalidades pendientes:** …
- **Estado de publicación o despliegue:** (rama/commit/PR; web; Supabase; instaladores; «no publicado» si corresponde)
- **Resumen:** Implementado: … · Probado: … · Publicado: … · Pendiente: …
- **Instrucciones para continuar:** (pasos concretos, comandos, archivos, decisiones del dueño que faltan)
```

---

## 2026-11-28 — Auditoría de UX, acción 6: la carta en celular muestra el primer plato sin desplazarse — Claude (Claude Code, subagente programador)

- **Fecha y agente:** 28/11/2026, Claude (subagente `programador` de una sesión de Claude Code; el director integra y abre el PR).
- **Objetivo solicitado:** hallazgo W2 de la auditoría: a 390×844 el primer producto de `/pedir/` tiene que verse en la primera pantalla, compactando (no rediseñando) la pantalla de la carta. Decisión del dueño del 28/11/2026: se puede cambiar la pantalla de la carta; la lógica de pedidos, pagos, descuentos, delivery y sincronización no se toca.
- **Estado inicial observado:** worktree propio `/home/claude/wt/ux-06`, rama `ux/06-carta-celular` desde `origin/main` `7aee7a2` (incluye acciones 1, 2 y 3). Árbol limpio. No se tocaron otros worktrees ni el PR #122.
- **Archivos inspeccionados:** `src/online/web/index.html` (carta, `benefitNotice`, `renderPublicBenefits`, `render`, `route`, clics de categorías), `src/online/web/carta.css`, `media/sahten-editorial/checkout.css`, `editorial-shell.css`, `checkout-runtime.js`, `scripts/deploy/editorial-shell.mjs` (mueve `#catalog-benefit` después de `#cats` en `/pedir/`), `scripts/deploy/editorial-home.mjs`, `src/online/editorial-state.js`, `docs/SEO-GEO-AEO.md` (fotos de la tienda 180/155 px decididas por el dueño), `docs/brand/sahten/README.md`.
- **Archivos modificados / creados:** `src/online/web/index.html` (+30/−1), `src/online/web/carta.css` (+25), `media/sahten-editorial/checkout.css` (+9), `tests/storefront-mobile-catalog.test.js` (nuevo, 4 tests), `CHANGELOG.md` («Sin publicar»), esta entrada.
- **Implementación (detalle técnico):** todo el CSS nuevo vive dentro de `@media(max-width:760px)`, salvo `.catalog-benefit-more{display:none}` (el botón no existe en escritorio). En celular: título 28 px y márgenes más cortos; la etiqueta «Buscar en la carta» pasa a ser solo para lectores de pantalla (sigue asociada al campo); buscador de 44 px; categorías en una fila deslizable (ya era así en la plantilla) con borde derecho desvanecido (`mask-image`), relleno para que el foco no se recorte y un espaciador final; el aviso del beneficio queda en una línea con el botón «Condiciones» (`aria-expanded`, `aria-controls`) que despliega el mismo texto legal; contador a 13 px. JS: `benefitNotice()` envuelve las condiciones en `<span id="catalog-benefit-terms">` y agrega el botón (mismo texto, mismo `data-benefit-percent`); `applyBenefitTermsState()` conserva el estado abierto cuando `renderPublicBenefits()` redibuja; `revealActiveCat()` (llamada en `render()` justo después de dibujar `#cats`) desplaza la fila para que la categoría elegida se vea al cargar y al cambiar, sin mover la página y sin pisar el desplazamiento manual; un `focusin` saca de la zona desvanecida la categoría enfocada con el teclado.
- **Decisiones tomadas y motivos:** no se tocaron las fotos (155 px en celular, decisión del dueño), ni el encabezado común (acción 1), ni el aviso de Analytics (acción 2), ni la sección genérica «Elegí tu beneficio» (se superpone con el PR #122). Escritorio (≥ 761 px) sin cambios: medido igual en 14 anchos.
- **Cambios en base de datos o APIs:** ninguno.
- **Pruebas realizadas y resultados:** `npx vitest run tests/storefront-mobile-catalog.test.js` 4/4 (control positivo: contra `origin/main` fallan 3 de 4; el cuarto es una guarda). Tests del área (`web-nav`, `online-app`, `catalog-availability-ui`, `storefront*` ×9, `service-hours-indicator`, `seo`, `editorial-web`, `online-menu`): 15 archivos, 189/189. Suite completa: 153/154 archivos, 1136/1138 tests; fallan los 2 de `pricing-import-app.test.js` por el stub de `xlsx` (conocido). `npm run check:versions` → 0.4.55. `npm run build` y `SAHTEN_ONLINE=false npm run build` correctos. md5 idénticos a `origin/main` de `refreshSend`, `send`, `applyCoupon`, `serviceAvailable`, `couponSection`, `cartBenefit`, `total`, `shippingForMethod`, `sheet` (incluye `canSend`), `renderServiceStatus` y las 4 llamadas `sahtenAnalytics`; `src/core`, `src/payments`, `src/delivery`, `analytics.*`, `scripts/`, `.github/` y `package.json` sin cambios. Medición local con backend simulado y catálogo de prueba (ver informe del PR): a 390×844 sin aviso la primera tarjeta pasa de Y 526 a 402 y el primer «Agregar» de 920 a 796 (visible); con el catálogo de ejemplo del repo, de 473/803 a 353/684. Sin desborde horizontal en ningún ancho; todas las categorías alcanzables; cero pedidos no-GET a hosts reales.
- **Problemas encontrados:** la meta «primer Agregar en Y ≤ 640 con el catálogo de ejemplo» no se alcanza (684) sin tocar la tarjeta (foto de 155 px decidida por el dueño, descripción completa). A 320×568 el aviso de Analytics tapa el primer plato. No se pudo comparar con producción (el entorno no accede a sahten.online): localmente las categorías ya estaban en una fila a 390 px, mientras que la auditoría vio dos filas.
- **Funcionalidades pendientes:** decisiones del dueño (ver instrucciones); verificación en dispositivos reales; revisión independiente.
- **Estado de publicación o despliegue:** commit local en `ux/06-carta-celular`; sin push ni PR. Atención: el diff toca `src/online/web/**` y `media/sahten-editorial/**`, rutas de `sahten-promo-checkout.yml`: integrar a `main` dispara el deploy (requiere reconciliar el `sourceDeploymentId` como en #145).
- **Resumen:** Implementado: compactación de la carta en celular · Probado: tests del área, suite, builds, medición local en 14 anchos con y sin aviso y con y sin línea de delivery, Tab · Publicado: nada · Pendiente: OK del dueño, revisor, PR, dispositivos reales.
- **Instrucciones para continuar:** revisar con `git -C /home/claude/wt/ux-06 diff origin/main`. Medición: `/tmp/ux-06/scripts/buildall.sh <raiz> <sufijo>` y `python3 -I /tmp/ux-06/scripts/measure.py <sufijo>` (catálogo y campaña de prueba, no son datos del negocio). El dueño debe confirmar: (1) etiqueta del buscador solo para lectores de pantalla; (2) «Condiciones» como texto del botón; (3) si quiere acercarse a la meta de 640 px, elegir entre acortar la descripción a 2 líneas en celular, bajar la foto (contradice los 155 px) o sacar la línea de estado del encabezado común.

---

## 2026-11-28 — Auditoría de UX, fase 0: acciones 1, 2 y 3 en una sola publicación — Claude (Claude Code, director con subagentes)

- **Fecha y agente:** 28/11/2026, Claude (sesión principal de Claude Code como director; programación y revisión por subagentes `programador` y `revisor`).
- **Objetivo solicitado:** aplicar las acciones 1 (estado del local en encabezado y carta), 2 (aviso de Analytics como barra inferior) y 3 (cupón plegado y motivo del envío bloqueado) de la auditoría de UX. El dueño autorizó el 28/11/2026 integrar y publicar los PR #141, #142 y #143.
- **Estado inicial observado:** `main` en `4cb503f`; PR #141, #142 y #143 en borrador con CI en verde; #143 apilado sobre #142.
- **Archivos modificados / creados:** `media/sahten-editorial/analytics.{css,js}`, `media/sahten-editorial/editorial-shell.css`, `scripts/deploy/editorial-shell.mjs`, `scripts/deploy/sahten-safe-promo-checkout.mjs` (un argumento), `src/core/service-hours.js`, `src/online/serviceHoursPage.js`, `src/online/web/index.html`, `src/online/web/carta.css`, `docs/HORARIOS-Y-DELIVERY.md`, `CHANGELOG.md`, y tests nuevos `tests/service-hours-indicator.test.js`, `tests/storefront-coupon-disclosure.test.js` más ampliación de `tests/sahten-analytics.test.js`.
- **Implementación (detalle técnico):** ver las descripciones de los PR #141, #142 y #143. Esta rama (`ux/publicar-fase0-a`) los une en un solo merge porque `sahten-promo-checkout.yml` solo permite UN deploy por cada `sourceDeploymentId` fijado: integrar los tres PR por separado haría fallar el segundo y el tercer deploy («se requiere reconciliar»).
- **Decisiones del dueño (28/11/2026):** checkout por etapas (pantalla sí, lógica no); delivery de lunes a jueves 18:00–22:00 (igual todos los días); delivery de viernes y sábado: el dueño lo cambia en la app a 22:45 (la web mostraba 22:00 ese día); el envío gratis depende de la zona; página de delivery SIN cifras (acción 4, en curso en `ux/04-delivery-sin-cifras`); medios de pago online: solo efectivo, transferencia y Mercado Pago; Analytics pasa a medir desde el ingreso con aviso de cookies de tres variantes (en curso en `ux/02b-aviso-cookies`).
- **Cambios en base de datos o APIs:** ninguno. La consulta REST del script de horarios no cambió.
- **Pruebas realizadas y resultados:** cada acción pasó por revisión independiente (acción 1: rechazada una vez por el encabezado entre 901 y 1180 px, aprobada en la segunda; acciones 2 y 3: aprobadas con observaciones, corregidas). En esta rama combinada: 9 archivos del área, 127/127 tests; `check:versions` 0.4.55. La suite completa y el armado del paquete corren en el CI del PR (en el entorno del agente `npm ci` falla por `xlsx`).
- **Problemas encontrados:** (previos, sin tocar) el refresco de horarios falla en silencio en webs publicadas desde la app por nombres minificados de los helpers de SEO; `src/delivery/incentive.js:5` conserva «Volvemos el …» con formato viejo; al editar el teléfono y tocar enseguida el cupón se pierde lo tecleado; `applyCoupon()` y `couponMethodAllowed()` mantienen listas separadas de medios que admiten cupón.
- **Funcionalidades pendientes:** verificar en producción que cada página informativa tenga un solo script de horarios; reconciliar el deploy de origen (nuevo `PINNED_URL` / `sourceDeploymentId`) antes de cualquier publicación posterior; acción 4, aviso de cookies y fase 1.
- **Estado de publicación o despliegue:** ver el PR de `ux/publicar-fase0-a`. Integrarlo a `main` dispara el deploy automático a Cloudflare Pages.
- **Resumen:** Implementado: acciones 1, 2 y 3 · Probado: tests del área, revisión independiente, medición local a varios anchos con backend simulado · Publicado: según el estado del PR · Pendiente: verificación en producción, reconciliar el deploy fijado, dispositivos reales.
- **Instrucciones para continuar:** después de publicar, abrir un PR de reconciliación del deploy de origen (como #139) antes de integrar otra rama que toque las rutas de `sahten-promo-checkout.yml`. Las ramas `ux/04-delivery-sin-cifras` y `ux/02b-aviso-cookies` deben rebasarse o fusionarse con `main` después de esa reconciliación.

---

## 2026-11-28 — Equipo de agentes para la auditoría de UX y decisiones del dueño — Claude (subagente de una sesión de Claude Code)

- **Fecha y agente:** 28/11/2026, Claude (subagente de una sesión de Claude Code sobre claude.ai, sesión remota sin acceso a la computadora del dueño). Trabajo delegado por el director (sesión principal).
- **Objetivo solicitado:** dejar versionado en el repo el equipo de agentes con el que se aplica la auditoría de UX (director + programador/opus, lector-medidor/sonnet, buscador/haiku, revisor/opus), apoyado en el protocolo de la rama sin integrar `docs/protocolo-agentes-ia`, en un solo PR en borrador. Solo documentación y definiciones de agentes.
- **Estado inicial observado:** clon superficial en `main` (`4cb503f`, #139), árbol limpio. `docs/protocolo-agentes-ia` en `554006f` (un commit sobre `7048311`); `main` tenía 4 commits más desde esa base. Ningún otro trabajo local.
- **Archivos inspeccionados:** `AGENTS.md`, `docs/AI_CONTEXT.md`, `docs/AI_HANDOFF.md` (de la rama del protocolo), `on:` de los 10 workflows en `.github/workflows/`, `.gitignore`, `docs/DELIVERY-GEOGRAFICO.md` (L61, L170–171), ubicación de `begin_checkout`/`order_received` (`media/sahten-editorial/analytics.js`, `tests/sahten-analytics.test.js`).
- **Archivos modificados / creados:** rama `ux/00-equipo-agentes` = protocolo de `docs/protocolo-agentes-ia` + merge de `main` (sin conflictos) + `AGENTS.md` (nueva sección «Equipo de agentes» después del §7; secciones existentes intactas), esta entrada, y `.claude/agents/{programador,lector-medidor,buscador,revisor}.md` (agregados con `git add -f` porque `.claude/` está en `.gitignore`; no se tocó `.gitignore`).
- **Implementación (detalle técnico):** subagentes de proyecto con frontmatter `name`, `description`, `tools`, `model` (formato verificado en la documentación oficial de subagentes de Claude Code el 28/11/2026). Buscador: solo `Read, Grep, Glob`. Lector-medidor y revisor: `Read, Grep, Glob, Bash` con `disallowedTools: Edit, Write, NotebookEdit` (Bash les hace falta para medir y correr tests; la restricción de no escribir con Bash está en sus instrucciones, no es técnica).
- **Decisiones del dueño registradas (28/11/2026):** (solo acá; llevarlas a otros documentos es tarea de acciones posteriores)
  1. **Checkout por etapas:** se puede cambiar la pantalla para mostrar el horario (acción 1), plegar el cupón y explicar el botón Enviar deshabilitado (acción 3) y la carta en celular (acción 6). El selector único de pago (acción 7) se prepara **solo en local** hasta que el dueño vea el antes y después. La lógica de pedidos, pagos, descuentos, delivery, mapa y sincronización **no se toca**.
  2. **Delivery:** viernes y sábado hasta las **22:45** (valor nuevo; los documentos decían 22:00 o 23:00). Mínimo de compra de zona 1 y zona 2: **$15.000** cada una. `docs/DELIVERY-GEOGRAFICO.md` (L61 y L170–171) sigue con los valores viejos: pendiente de corregir en la acción 4. La configuración en vivo la cambia el dueño desde la app.
  3. El **PR #122** (`ux/beneficios-carrito`) queda como está; la acción 6 sale desde `main`.
  4. **Medición con GA4 (acción 18):** ya está en `main` (#136, #137); solo resta verificar la configuración en GA4.
- **Otras decisiones tomadas y motivos:** no se agregó entrada a `CHANGELOG.md` (no es un cambio visible para el usuario; el protocolo §6.3 solo la exige en ese caso). No se tocó `docs/AI_CONTEXT.md` (el equipo de agentes no cambia arquitectura ni reglas del producto).
- **Cambios en base de datos o APIs:** ninguno.
- **Pruebas realizadas y resultados:** `npm run check:versions` → «Versiones en orden: 0.4.55». No se corrió la suite (no hay cambios de código). Se revisaron los `on:` de los workflows: con el push de esta rama no corre ninguno; al abrir el PR solo corre `ci.yml` (el diff contra `main` no toca rutas de `sahten-promo-checkout.yml` ni de `native-printing.yml`, y el job de deploy exige `refs/heads/main`).
- **Ajustes posteriores en este mismo PR (28/11/2026, con OK del dueño):** `.gitignore` pasa de `.claude/` a `.claude/*` con la excepción `!.claude/agents/`, así los agentes nuevos se versionan sin `git add -f`; y los cuatro subagentes ya no esperan el OK del director tras su resumen de cinco líneas: lo ponen al principio del informe y siguen.
- **Problemas encontrados:** `.claude/` está ignorado por git (ver arriba). `docs/DELIVERY-GEOGRAFICO.md` desactualizado respecto de la decisión 2.
- **Funcionalidades pendientes:** no hay línea base del checkout de `/pedir/` (la demo no lo genera). Dos tests de `tests/pricing-import-app.test.js` no se pudieron validar sin la librería `xlsx` real.
- **Estado de publicación o despliegue:** rama `ux/00-equipo-agentes`, PR en borrador contra `main`. **No integrar sin autorización del dueño.** Nada publicado; sin cambios en Supabase, Cloudflare ni GA4.
- **Resumen:** Implementado: sección «Equipo de agentes» y cuatro subagentes en `.claude/agents/`, más el protocolo de `docs/protocolo-agentes-ia` · Probado: `check:versions`; revisión de disparadores de workflows · Publicado: nada · Pendiente: OK del dueño y merge; corregir `DELIVERY-GEOGRAFICO.md` (acción 4); línea base del checkout de `/pedir/`; validar los dos tests de `pricing-import-app` con `xlsx`; verificar la configuración en GA4 (acción 18).
- **Instrucciones para continuar:** leé `AGENTS.md` (incluida «Equipo de agentes») y esta entrada. Cada acción de la auditoría sale desde `main` en su rama `ux/<n>-<tema>` y sigue el ciclo de esa sección. Las acciones que tocan `src/online/web/index.html` van de a una. Si esta rama todavía no está integrada, no la pises: basate en ella o esperá el OK del dueño.

## 2026-11-12 — Implantación del protocolo de colaboración entre agentes de IA — Claude (Claude Code, modelo Claude Sonnet 5.5)

- **Fecha y agente:** 12/11/2026, Claude (Claude Code sobre claude.ai, sesión remota sin acceso a la computadora del dueño).
- **Objetivo solicitado:** auditar el repositorio completo y dejar un sistema permanente de colaboración y transferencia de contexto entre agentes (Claude y OpenAI Codex): `AGENTS.md`, `docs/AI_CONTEXT.md`, `docs/AI_HANDOFF.md` y una sección en el README. Sin reestructurar la app, sin cambiar comportamiento funcional y sin publicar en producción.
- **Estado inicial observado:**
  - Clon superficial (`--depth 1`) de `danielcamposlozada/sahten`, rama `main` en `7048311` («fix(v0.4.55): respetar envío gratis antes de descuentos de pago y promociones»), árbol limpio. Solo existía `origin/main`; no hay otras ramas remotas visibles en el clon (la rama `assets/fotos-sahten-2026-10-31` que cita `AGENTS.md` no estaba disponible en el clon).
  - Ya existían `AGENTS.md` (reglas de web/SEO/marca y la decisión del 31/10/2026) y `CLAUDE.md` (solo `@AGENTS.md`). No existían `docs/AI_CONTEXT.md` ni `docs/AI_HANDOFF.md`. El README tenía 846 bytes sin protocolo para agentes.
  - Versión 0.4.55 coherente en `package.json`, `tauri.conf.json`, `Cargo.toml`, `schema.js` y locks (`npm run check:versions` en la copia de prueba: «Versiones en orden: 0.4.55»).
- **Archivos inspeccionados:** `package.json`, `README.md`, `CHANGELOG.md` (primeras ~90 líneas), `AGENTS.md`, `CLAUDE.md`, `vite.config.js`, `docs/ARQUITECTURA.md`, `docs/PROMPT-AGENTES.md`, `docs/QA.md`, encabezados de `docs/SUPABASE.md`, `PUBLICAR.md`, `GUIA-PROMOCIONES-Y-CUPONES.md`, `CONTROLES-EN-VIVO.md`, `MERCADO-PAGO.md`, `INSTALACION.md`, `SEO-GEO-AEO.md` (secciones 5–7 y final), `docs/sahten/INTEGRACION-COMPLEMENTOS.md` (inicio), `.github/workflows/{ci,deploy-sahten-checkout,sahten-promo-checkout,release-on-version,supabase-keepalive}.yml`, `supabase/functions/*/index.ts`, nombres de tablas y funciones SQL de `supabase/schema.sql`, `payments.sql`, `photos.sql` y las 32 migraciones, cabeceras y exports de `src/delivery/{service,repository}.js`, `src/payments/{service,repository}.js`, `src/promotions/{server,upsell-checkout}.js`, `src/core/{promotions,payment-benefit,coupon-terms,promotion-policy,order-confirmation}.js`, `src/online/{order-workflow,roles}.js`, `src-tauri/tauri.conf.json`, funciones de `src-tauri/src/printing.rs`, `scripts/check-versions.mjs`, inicio de `scripts/deploy/sahten-safe-promo-checkout.mjs`, listado de `tests/` (150 archivos). **No se leyeron completos** los módulos grandes (`src/legacy/*`, `src/online/storefront.js`, la lógica SQL de las migraciones, ni `docs/SEO-GEO-AEO.md` entero); lo afirmado sobre ellos en `AI_CONTEXT.md` se basa en nombres, cabeceras, pruebas existentes y documentación, y está marcado como tal.
- **Archivos modificados / creados:**
  - Modificado: `AGENTS.md` (se agregaron las secciones 1–7 del protocolo; **se conservaron intactas** las reglas previas: «Antes de empezar», «Reglas», «Comandos», «Cambios y versiones» y la decisión del dueño del 31/10/2026).
  - Creados: `docs/AI_CONTEXT.md`, `docs/AI_HANDOFF.md`.
  - Modificado: `README.md` (nueva sección «Protocolo obligatorio para agentes de IA»; el resto del contenido se conservó).
  - No se tocó código fuente, tests, workflows, `package.json`, `CHANGELOG.md`, migraciones ni nada bajo `supabase/`.
- **Implementación (detalle técnico):** solo documentación. `AGENTS.md` define: orden de lectura, verificación del estado, protección del trabajo, restricciones de producción (incluye advertencia de qué rutas disparan workflows al hacer push a `main`), reglas de pruebas, obligación de documentar y coordinación Claude/Codex. `AI_CONTEXT.md` describe producto, arquitectura (app/web/backend), directorios, tecnologías, Supabase (esquemas, RPC, funciones), flujos, reglas comerciales, decisiones, problemas conocidos y una tabla de estado con tres niveles de certeza (Código / Doc / No verificado).
- **Decisiones tomadas y motivos:**
  - Se **extendió** el `AGENTS.md` existente en lugar de reemplazarlo, para conservar las instrucciones válidas (pedido del dueño).
  - `CLAUDE.md` se dejó como está (`@AGENTS.md`): Claude y Codex leen el mismo archivo y no hay reglas duplicadas.
  - No se tocó `CHANGELOG.md`: el cambio no es visible para el usuario **y** modificar ese archivo en `main` es uno de los disparadores de `release-on-version.yml`.
  - No se corrigió `docs/ARQUITECTURA.md` ni se reorganizó `docs/SEO-GEO-AEO.md` (están desactualizados, ver problemas): queda fuera del alcance pedido («no reestructures»); se documentó como pendiente.
  - Se separaron en el contexto «verificado en código» y «afirmado solo en documentación» porque el pedido exige no suponer que algo está implementado por estar mencionado.
- **Cambios en base de datos o APIs:** ninguno. No se consultó ni se escribió en Supabase, Cloudflare, Mercado Pago ni GitHub (más allá de clonar el repositorio).
- **Pruebas realizadas y resultados:**
  - `npm ci` en el clon **falló**: HTTP 403 al descargar `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (el entorno bloquea ese host). No se modificó `package.json` en el repositorio.
  - Para tener una referencia, se hizo una **copia temporal fuera del repo** (`/tmp`, vía `git archive`), quitando `xlsx` de su `package.json` y sin lockfile, y se corrió `npx vitest run`: **129 archivos pasaron y 21 fallaron; 922 pruebas pasaron, 1 falló, 159 omitidas** (150 archivos en total). Verifiqué la causa en dos de los fallos representativos (`nav`, `payment-benefit`): «Rollup failed to resolve import "xlsx" from src/libs.js»; la falla de `release-config` y `pricing-import-app` tiene la misma causa. **No verifiqué una por una** las otras 18 suites fallidas; por el patrón (las que construyen la app completa con `app-harness`) se atribuyen a `xlsx`, pero eso es una inferencia hasta correrlas con la dependencia instalada.
  - `node scripts/check-versions.mjs` en la copia: correcto (0.4.55).
  - No se ejecutaron `npm run build`, `check:legacy` ni pruebas de Supabase real, Mercado Pago, impresora o instaladores.
  - Revisión de los cambios reales con `git status`/`git diff` antes del commit: solo los cuatro archivos listados arriba.
- **Problemas encontrados (de documentación y entorno):**
  1. `docs/ARQUITECTURA.md` está desactualizado («95 tests», «Fase A»; omite `delivery/`, `payments/`, `promotions/`, `supabase/functions`, `media/`, `scripts/deploy/`).
  2. `docs/SEO-GEO-AEO.md` (829 líneas) mezcla guía de SEO, reglas, y bitácora de despliegues; su última entrada detallada es de 0.4.50 (5/11/2026), pero el código está en 0.4.55 y hay migraciones posteriores. Hay entradas de estado de producción que no se pudieron comprobar.
  3. `CHANGELOG.md`: la sección «Sin publicar» está debajo de `0.4.55` y contiene trabajo web posterior a 0.4.50; no está documentado si se publicó ni en qué versión.
  4. No hay registro de qué migraciones están aplicadas en producción ni de la versión activa de cada Edge Function (las cifras `sahten-delivery` v20 / `sahten-payments` v13 son del 5/11/2026).
  5. `AGENTS.md` cita el issue #41 y la rama `assets/fotos-sahten-2026-10-31`: no se pudieron leer (el clon solo tiene `main`; `gh issue view` falló con HTTP 403 para GraphQL desde este entorno). Cualquier agente que toque Home/banners/Catering/mapa debe leerlos antes.
  6. Evidencia citada fuera del repo (`../entregables/web-editorial-2026-11-04/`) no verificable.
  7. Colores de marca: el README de marca da naranja `#EF8E23`; otras notas del dueño citan `#F28C00`. Resolver con el dueño.
  8. `README.md` no tenía descripción del proyecto ni protocolo para agentes; `docs/PROMPT-AGENTES.md` cubre solo SEO/marca.
  9. `xlsx` desde `cdn.sheetjs.com` rompe `npm ci` en entornos restringidos (afecta a cualquier agente en un sandbox).
- **Funcionalidades pendientes:** ninguna de producto (esta tarea fue de documentación). Pendientes de documentación: ver «Instrucciones para continuar».
- **Estado de publicación o despliegue:** **Nada publicado.** Los cambios están en la rama `docs/protocolo-agentes-ia`. No se hizo merge a `main`, ni deploy, ni release, ni cambios en Supabase/Cloudflare. Los archivos modificados no coinciden con las rutas que disparan los workflows de despliegue (`sahten-promo-checkout.yml`, `release-on-version.yml`), por lo que integrarlos a `main` no debería publicar nada; igualmente revisá el `on:` de los workflows en el momento del merge.
- **Resumen:**
  - **Implementado:** `AGENTS.md` ampliado, `docs/AI_CONTEXT.md`, `docs/AI_HANDOFF.md`, sección en `README.md`.
  - **Probado:** solo la coherencia de versiones y una corrida de la suite en una copia temporal sin `xlsx` (129/150 archivos OK; 21 fallan por la dependencia ausente). No se probó la documentación contra una ejecución completa de la suite.
  - **Publicado:** nada.
  - **Pendiente:** merge de la rama por parte del dueño; verificación de los puntos «No verificado» de `AI_CONTEXT.md`; corrección de los problemas de documentación 1–8; correr la suite completa donde `xlsx` esté disponible.
- **Instrucciones para continuar:**
  1. Leé `AGENTS.md`, `docs/AI_CONTEXT.md` y esta entrada. Hacé `git fetch --all` y confirmá si la rama `docs/protocolo-agentes-ia` fue integrada; si no, no la pises.
  2. En una máquina con acceso a `cdn.sheetjs.com`: `npm ci && npx vitest run && npm run check:versions && npm run build` y anotá los números reales. Si las 21 suites ahora pasan, actualizá §10 punto 1 de `AI_CONTEXT.md`.
  3. Pedile al dueño (o verificá con acceso autorizado) el estado de producción: migraciones aplicadas, versiones de las Edge Functions, qué parte de «Sin publicar» del CHANGELOG está online y si la 0.4.55 tiene instaladores/web publicados. Registrá la respuesta en `AI_CONTEXT.md` §11 reemplazando los ⛔.
  4. Leé el issue #41 y la rama `assets/fotos-sahten-2026-10-31` antes de tocar Home/banners/Catering/mapa.
  5. Tareas de documentación sugeridas (cada una en su rama y con su entrada de handoff): actualizar `docs/ARQUITECTURA.md`; separar de `SEO-GEO-AEO.md` el registro histórico de despliegues; ordenar la sección «Sin publicar» del CHANGELOG (solo con acuerdo del dueño y recordando el disparador de `release-on-version.yml`); unificar el color naranja de marca.
  6. Desde ahora, **toda** intervención de cualquier agente agrega su entrada al principio de este archivo.
