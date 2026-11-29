# Conectar Sahten a Supabase (opcional, plan gratis)

Todo lo de esta guía es **opcional**. Sin Supabase, Sahten funciona igual con el archivo `.sahten`, y el menú publicado
manda los pedidos por WhatsApp ([PUBLICAR.md](PUBLICAR.md)).

Con Supabase sumás:

| Qué | Para qué |
|---|---|
| **Pedidos en tiempo real** | los pedidos del menú web entran solos a Mostrador › Delivery, con aviso |
| **Menú en vivo** | cambiás precios y tocás «Sincronizar menú»: la web se actualiza sin volver a subir archivos |
| **Proyecto en la nube** | copia sincronizada del proyecto (el `.sahten` sigue siendo lo primero), con cola si no hay internet |
| **Usuarios y roles** | dueño, administrador, encargado, cajero y solo lectura; auditoría |
| **Vista remota** | el dueño mira el negocio en tiempo real desde otro lugar (solo lectura) |

## 1. Crear el proyecto

1. Cuenta gratis en <https://supabase.com> › **New project** (elegí una región cercana, p. ej. São Paulo).
2. **SQL Editor › New query**, pegá todo [`supabase/schema.sql`](../supabase/schema.sql) y **Run**. Se puede correr más de una vez.
3. **Project Settings › API**: copiá la **Project URL** y la **anon public key**.
   **Nunca uses ni pegues la `service_role`**: da acceso total a la base. La app la detecta y la rechaza.
4. **Authentication › Providers › Email**: dejá activado. Para empezar rápido podés desactivar *Confirm email*; si no, cada persona confirma su email.

## Corregir enlaces de correo que terminan en localhost (v0.4.54)

**Síntoma:** el correo de acceso rápido o recuperación abre Chrome en `localhost` y muestra `ERR_CONNECTION_REFUSED`. Es una configuración de desarrollo de Supabase Auth; no implica que tu cuenta ni tu contraseña estén mal.

**Solución disponible dentro de Sahten 0.4.54:**
1. Abrí **Iniciar sesión › Ingresar con código por correo** o **Recuperar contraseña** y solicitá un correo **nuevo**.
2. Si el correo contiene código numérico, escribilo directamente en Sahten; no toques el enlace.
3. Si el correo solo tiene un botón/enlace, utilizá **Copiar dirección del enlace** desde el propio mensaje (clic derecho en escritorio o mantener pulsado en móvil). **No lo abras primero**, porque puede quedar consumido. Volvé a Sahten y pegalo en **Enlace original del correo**, debajo del campo Código.
4. Para recuperación, elegí y repetí la nueva contraseña; para acceso rápido, Sahten verificará el enlace e iniciará sesión.
5. No compartas el enlace con nadie: es una credencial de un solo uso. No pegues la URL de `localhost` de la pantalla de error, sino el vínculo original del correo.

**Corregir además la configuración de Supabase:** en el panel del proyecto, **Authentication › URL Configuration**, revisá **Site URL**: no debe quedar en `http://localhost:3000` ni en otro `localhost`; indicá una URL pública **que tenga un flujo de autenticación implementado**. Agregá esa URL a **Redirect URLs** y verificá la política de redirecciones. Para el flujo de la app de escritorio, el método recomendado sigue siendo **OTP dentro de Sahten**, no abrir enlaces web. Las plantillas de **Magic Link** y **Reset Password** deben incluir el código numérico `{{ .Token }}` para ofrecer este camino.

No cambies redirecciones a rutas sin un manejador de sesiones válido. La opción de pegar el enlace evita el problema incluso mientras la URL de desarrollo continúe configurada.

## Códigos de acceso y recuperación de contraseña (Sahten 0.4.52)

La app ofrece **Iniciar sesión › Ingresar con código por correo** y **Recuperar contraseña**, también en **Nube y usuarios** cuando la tienda está conectada. No se solicita nuevamente la URL de Supabase ni la clave pública en el equipo ya configurado.

**Importante: los correos deben contener el código `{{ .Token }}`.** La plantilla estándar puede mandar solo un enlace, y eso **no alcanza** para introducir el código dentro de Sahten. Configurá estas dos plantillas en el panel de Supabase del proyecto, en **Authentication › Email Templates**:

- **Magic Link / OTP:** agregá un párrafo que diga `Tu código para ingresar a Sahten: {{ .Token }}`.
- **Reset Password:** agregá un párrafo que diga `Tu código para recuperar la contraseña: {{ .Token }}`.

Podés conservar los enlaces `{{ .ConfirmationURL }}` de ambas plantillas para no romper los mensajes que ya usan enlaces. **No agregues una service_role ni claves secretas a los correos o a la aplicación.**

**Correo de producción:** Supabase recomienda un proveedor SMTP propio para enviar correos a todas las cuentas del personal. Sin SMTP configurado, el servicio de prueba puede limitar destinatarios y volumen de envíos. Revisá **Project › Authentication › SMTP settings** y las restricciones de frecuencia/expiración en **Email Provider**.

Para comprobarlo, probá con una cuenta del equipo ya registrada: solicitá un código, revisá el correo, ingresalo y comprobá que se abre el mismo proyecto con el mismo rol. Después cerrá sesión, solicitá recuperación, verificá el código de recuperación y cambiá la contraseña; el restablecimiento **no debe iniciar sesión por sí mismo**. Si el correo trae únicamente un enlace, ajustá primero la plantilla como se indicó.


## Ingreso directo desde Sahten (versión 0.4.53)

**No es necesario copiar la URL de Supabase ni pegar una clave para entrar a Sahten.** En la pantalla «Bienvenido a Sahten» o en el botón de cuenta de arriba, elegí **Iniciar sesión**. Podés usar tu correo y contraseña, **Ingresar con código por correo** o **Recuperar contraseña**.

Tras validar tu cuenta, Sahten busca los proyectos a los que estás autorizado en la nube y abre tu negocio automáticamente. Si tu usuario pertenece a más de uno, podés elegirlo. Los permisos siguen controlándose en Supabase (RLS y funciones de acceso) y no se asignan roles de dueño por defecto.

Es necesario que el usuario tenga una cuenta existente y esté asociado al proyecto mediante «Nube y usuarios». Si la tienda ya estaba conectada antes, no hay que realizar ninguna migración, volver a subir el catálogo ni cambiar los precios.

Si tenés un proyecto local distinto abierto, Sahten lo preserva y pide confirmación antes de abrir el negocio desde la nube; si aún no tiene archivo guardado, primero tendrás que guardarlo. El acceso avanzado por URL y clave pública sigue disponible dentro de «Nube y usuarios», pero es opcional para el uso normal.

La URL y la publishable key de Sahten son **parámetros públicos** incluidos en la aplicación, no credenciales privadas. No se incluye ninguna clave de administración ni service_role.

## 2. Conectar el proyecto desde Sahten

**Nube y usuarios › Conexión con Supabase**: pegá la URL y la anon key, elegí el nombre de tu tienda en la web (`mi-local`),
poné tu email y una contraseña (marcá *Crear una cuenta nueva* la primera vez) y **Conectar proyecto**.

- La URL, la anon key y el id de tienda se guardan en el `.sahten` (`online.supabase`). **La contraseña no se guarda.**
- **Sincronizar menú** sube el menú actual a la tabla `menus`.
- **Subir este proyecto a la nube** crea el proyecto en la tabla `projects` y lo vincula con la tienda.

## 3. Publicar la web con la conexión cargada

Con el proyecto conectado, **Publicar menú** incluye en `menu.json` la URL, la anon key (pública) y el id de tienda.
La web lee el menú en vivo por nombre de tienda (`?store=mi-local`, o un subdominio `mi-local.tudominio.com`) y **escribe los pedidos** en `orders`.

- Si el cliente no tiene conexión, la web **se lo avisa** y le ofrece pedir por WhatsApp. Un pedido nunca se da por enviado si no llegó.
- Cada tienda es independiente: proyecto 1 → tienda 1, proyecto 2 → tienda 2.

## 4. Usuarios y roles

El dueño, en **Nube y usuarios › Equipo y permisos**, invita por email y elige el rol. La persona crea su cuenta con ese email,
conecta la app (misma URL y anon key, nombre de la tienda) y usa **Abrir proyecto de la nube**.
La invitación empieza como **Vendedor / Caja** y explica los permisos antes de crearla. La app no envía un email: el dueño debe avisarle a la persona. El rol de dueño no se puede asignar por invitación.

| Rol | Ve y hace |
|---|---|
| **Dueño** | todo, incluido gestionar usuarios |
| **Administrador** | todo menos usuarios |
| **Encargado** | Mostrador, Stock y Pedidos; **sin costos ni márgenes** |
| **Vendedor / Caja** | Mostrador: pedidos, cobros, historial y clientes; sin costos ni márgenes |
| **Solo lectura** | Reportes, Gastos y Proyección; no cambia nada |

El identificador interno de Vendedor / Caja sigue siendo `cajero`, para conservar las membresías, invitaciones y políticas existentes. Este cambio no requiere una migración de Supabase.

**Cómo se hace cumplir.** No es solo ocultar pantallas:

- Los datos completos del proyecto (con costos) **no se pueden leer con `SELECT`**: solo con funciones del servidor que verifican el rol
  (`get_project_data`: dueño, administrador y lectura). El encargado y el cajero reciben `get_project_public`: precios ya calculados, sin costos,
  sin comisiones ni recargos.
- Guardar el proyecto completo (`save_project`) es solo de dueño y administrador, con **control de versión**: si alguien guardó antes, avisa en lugar de pisar.
- Encargado y cajero escriben pedidos y stock en `project_ops` (el cajero, solo pedidos), sin chocar con los cambios del dueño.
- La invitación no usa claves de servicio: es una fila en `project_invites`; al iniciar sesión con ese email se convierte en membresía.
- Todo se registra en `audit_log` (altas, invitaciones, accesos, cambios de rol, guardados). Lo ven el dueño y el administrador.

> Los pedidos web llegan con la anon key, así que cualquiera con la dirección de tu menú puede crear pedidos (pendientes, de tu tienda, de tamaño limitado).
> No pueden leer nada. Si recibís spam, activá CAPTCHA en **Authentication › Attack Protection** o filtrá los pedidos en la app.

## 5. Sincronización y conflictos

- **Local primero**: el `.sahten` siempre se guarda en tu equipo. Cada guardado programa una sincronización 5 s después.
- Si no hay internet queda **pendiente** y se reintenta solo (30 s, 1 min, 2 min, 5 min) y apenas vuelve la conexión.
- Si cambió **solo un lado**, se sube o se baja solo. Si cambiaron **los dos**, la app **avisa** y elegís: *quedarme con la mía* o *usar la de la nube*.
- **Lo que nunca se pierde, elijas lo que elijas:** pedidos, clientes y el **costo guardado de cada pedido** (`costs.saleCosts`, el que usa la ganancia del mes). Se juntan los de los dos lados en toda sincronización (subir, bajar, la conciliación automática y las dos opciones del aviso) y en «Abrir proyecto de la nube» cuando el proyecto abierto es el mismo. El resto del proyecto (catálogo, precios, gastos, stock, metas, promociones) es el del lado elegido. Ver más abajo.

### Costos por pedido al reunir equipos desfasados (desde la versión siguiente a 0.4.56)

Regla de fusión (`mergeSaleCosts` en `src/online/order-preservation.js`), por id de pedido:

1. Unión: queda toda entrada que exista en cualquiera de los dos lados. Las de pedidos que ya no existen también se conservan (hoy ningún punto del código las depura).
2. Si los dos lados tienen entrada para el mismo pedido, gana la **válida** (ítems completos y numéricos, la misma condición que usa la ganancia local) sobre la inválida o incompleta.
3. Entre dos válidas: `at-sale` (capturada al vender) > `published-quote` (recreada con un precio publicado, o pedido online) > cualquier otra (`from-quote`, importadas).
4. A igualdad, la de `capturedAt` **más antiguo**: el costo histórico no se reescribe, igual que `captureSaleCosts`, que nunca pisa una entrada existente.
5. Si aún empatan, una regla fija sobre el contenido. Da el mismo resultado sin importar qué equipo sincronice primero (simétrica) y repetirla no cambia nada (idempotente).

Encargado y cajero no reciben ni suben costos: su equipo los mantiene vacíos (`applyPublicToFile`) y solo escriben pedidos y clientes en `project_ops`, así que no pueden borrar costos de la nube ni de otro equipo. Sus ventas llegan al dueño **sin** costo registrado al vender: al guardar, la app del dueño intenta recrearlo con el precio publicado (`published-quote`) y, si no puede, el pedido queda «sin costo auditado».

**Qué hacer cuando un equipo estuvo semanas sin sincronizar:** instalar en ese equipo la versión con este arreglo **antes** de que vuelva a conectarse. Dejarlo sincronizar. Si aparece el aviso de conflicto, cualquiera de las dos opciones conserva pedidos, clientes y costos; la diferencia es de quién se toma el resto (catálogo, precios, gastos, stock). Después, comprobar en Inicio, en los dos equipos, que la ganancia del mes es la misma y que no hay pedidos «sin costo auditado» que antes no estaban.
- Las fotos viajan como archivos de Storage; el proyecto guarda sus direcciones. Al abrirlo en otro equipo se descargan dentro del `.sahten`, que conserva la copia local. Ver la configuración de fotos más abajo.

## 6. Que Supabase no se pause (plan gratis)

Supabase **pausa** los proyectos gratis tras 7 días sin actividad. El workflow
[`.github/workflows/supabase-keepalive.yml`](../.github/workflows/supabase-keepalive.yml) hace una consulta de solo lectura por día:

1. Subí este repositorio a GitHub.
2. **Settings › Secrets and variables › Actions** › creá `SUPABASE_URL` y `SUPABASE_ANON_KEY` (solo la anon key).
3. **Actions › Supabase keep-alive › Run workflow** para probarlo. Corre solo todos los días.

GitHub desactiva los workflows programados si el repositorio queda 60 días sin actividad: entrá a Actions y reactivalo, o hacé un commit.
Si se pausa igual, **Restore project** desde el panel de Supabase recupera todo.

## Alternativa: Cloudflare D1 + Workers

Si preferís no usar Supabase: Cloudflare ofrece gratis **D1** (SQLite) y **Workers**. Un Worker puede exponer `POST /orders`, `GET /menu/:slug` y
`GET /orders?since=` sobre D1; no se pausa por inactividad. La diferencia: D1 no trae **tiempo real** ni **autenticación** listos, así que habría que
agregar consulta periódica (o Durable Objects / WebSockets) y un login propio, y la app ya trae el cliente pensado para Supabase. Es viable, pero es más trabajo.

## Fotos en la nube (desde 0.4.8)

1. En SQL Editor ejecutá `supabase/photos.sql` después de `supabase/schema.sql`. Es idempotente y se puede aplicar a la instalación existente.
2. Instalá la app actualizada y **volvé a publicar la carpeta de la web una vez**. La web anterior descartaba fotos nuevas que no existían en su carpeta.
3. En **Nube y usuarios**, tocá **Sincronizar menú**: primero sube las fotos y luego publica los datos con sus direcciones.
4. Opcionalmente activá **Actualizar fotos automáticamente en la web**. Al cargar o quitar una foto se guarda el archivo local (si tiene ubicación) y se publica el menú completo, incluidos precios y textos. Se mantiene la protección que impide vaciar o reducir mucho el menú publicado.

Las fotos de productos, categorías, portada e historia se suben al bucket público `sahten-photos`. El proyecto sincronizado puede incluir también fotos de productos ocultos: **no uses este bucket para documentos ni imágenes privadas**. Solo dueño y administrador de la tienda pueden escribir en su carpeta; encargado, cajero, lectura y visitantes no pueden hacerlo. Nunca se necesita la clave de servicio en la app.

Las fotos mantienen la compresión de la app (productos/categorías hasta 800 px, portada/historia hasta 1600 px). Se admiten JPEG, PNG y WebP hasta 5 MB por archivo. Cada contenido tiene una dirección distinta para que el navegador no siga mostrando la foto anterior. Fotos idénticas se reutilizan dentro de la misma tienda.

Si falla una subida, el menú publicado no se reemplaza con referencias incompletas. La foto local sigue guardada. El estado aparece en Nube y usuarios; los errores de red se reintentan y el botón **Reintentar fotos** permite hacerlo manualmente. Al volver a abrir un proyecto con la opción activada se intenta publicar otra vez. Los errores de permisos o configuración requieren corregirlos antes de reintentar.

Al abrir o sincronizar el proyecto desde otro equipo se descargan las imágenes y se verifica su contenido. Si falla una descarga no se aplica el proyecto incompleto. Los proyectos antiguos sin referencias de fotos conservan las imágenes locales.

Si una instalación anterior guarda el proyecto sin el protocolo de fotos, Supabase conserva las referencias existentes y actualiza los demás datos. Esto evita que una app antigua deje sin fotos al resto de los equipos. Para descargar y administrar las fotos, todas las instalaciones deben usar la versión actualizada. La eliminación explícita de fotos desde una app compatible sigue funcionando. Si ya aplicaste una versión anterior de `photos.sql`, volvé a ejecutarlo para instalar esta protección.

Quitar una foto elimina la referencia del menú/proyecto en la próxima sincronización. Las versiones anteriores del archivo en Storage se conservan para no romper respaldos ni menús estáticos anteriores; consumen cuota y su limpieza es manual una vez que ya no se usan.
