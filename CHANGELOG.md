# Changelog

## Sin publicar

- App: «Nube y usuarios → Monitoreo preventivo» agrega una consulta manual y separada de Supabase y Cloudflare, exclusiva para dueño/administrador. Requiere configurar la función de servidor; no activa polling, compras ni cambios de plan.

- Borrador incremental (requiere migración revisada): revisión de operaciones condicional por versión, cursor local validado y paginación de metadatos de pedidos al reconectar/periódicamente, sin repetir descargas completas ni omitir pagos históricos.

- App: conserva sesión y datos locales ante límites 402/429, comparte pausa persistida por proyecto, evita ráfagas de renovación y permite una comprobación manual acotada. Reutiliza conciliación de ventas por versión confirmada para no descargar nuevamente la base completa al guardar; lecturas de conexión de pagos agrupadas por cuenta/negocio.

- Integración normal (borrador): une app owner/admin + contrato público de revisiones y checkout, portada y páginas SEO con una señal ligera por página, sin repetir la carta completa. Conserva precio en carrito abierto y actualiza precio publicado al quitarlo. Evita pedidos duplicados entre WhatsApp y el checkout. Configuración pública de fidelidad también emite solo contador, sin datos privados. No se aplicaron migraciones ni se publicó esta fase.

- Menú Online: control separado «Permitir pedidos por WhatsApp» para dueño y administrador; conserva checkout principal. Depende de migración de estado operativo específica, por aplicar con aprobación. Confirma lectura del servidor y no publica catálogo ni precios pendientes; ante error mantiene estado sin verificar.
- Web (borrador): WhatsApp como opción secundaria solo con autorización pública explícita. Las revisiones de catálogo, disponibilidad, servicio, promociones y checkout reemplazan la descarga periódica de la carta completa; compatibilidad con servidor antiguo por lectura escalar y respaldo, y pausa de cinco minutos ante cuota HTTP 402. Pendiente integrar migraciones y probar en staging, no publicado.

## 0.4.64

- App: reduce consultas repetidas a Supabase. El respaldo de pedidos usa metadatos livianos y descarga el ticket completo cuando cambia; Realtime conserva sonido e impresión. El equipo/auditoría se consulta al abrir Nube, con caché; estados y sincronización de proyecto cada dos minutos, autorizaciones de delivery cada minuto. Un HTTP 402 por cuota pone en pausa las llamadas por cinco minutos sin borrar datos locales ni abandonar la sesión guardada; el canal Realtime se reconecta solo y consulta pedidos faltantes al volver.

## 0.4.63

- App: los pedidos web detectados en una consulta periódica vuelven a generar el sonido de darbuka y el aviso de llegada (sin repetir el aviso si Realtime recibe después el mismo pedido). La consulta periódica también respalda un canal Realtime aparentemente activo; los eventos de una tienda cerrada no se importan.
- Ajustes → Negocio → Impresión: se puede elegir imprimir el ticket del cliente **inmediatamente al recibir** un pedido web o **al aceptar**. Conserva la opción al aceptar para configuraciones anteriores, la impresora y los demás ajustes de cada equipo. «Sin diálogo del sistema» utiliza la impresora elegida en Sahten sin depender de un diálogo de impresión anterior. No se repiten tickets al aceptar ni se imprime el historial al abrir.
- Audio: el aviso no queda bloqueado para siempre si WebView suspende la reproducción; usa un reproductor alternativo si está disponible. Nuevo botón «Probar sonido de pedido». Impresión: los anuncios opcionales no bloquean el ticket si el servidor no responde (espera máxima de 3 s); conserva las condiciones de cupones y promociones en la vista nativa.

## 0.4.62

- App (usuarios del equipo: encargado y cajero): la lista de clientes del dueño se mantiene al día en sus equipos, con las direcciones guardadas, así al elegir un cliente en el Mostrador se carga su dirección. Antes la recibían solo la primera vez, si su equipo no tenía ningún cliente: con un cliente creado en el Mostrador, los clientes nuevos o corregidos por el dueño no llegaban nunca. Ahora se unen por cliente (gana la versión más reciente) cada vez que el dueño sincroniza un cambio; los clientes del equipo se conservan y nada se borra.
- Tienda online (todas las tiendas publicadas desde la app, incluida la web de Sahten): tocar el fondo oscuro, fuera de la hoja, ahora la cierra en «Revisá tu pedido» y en «Entrega y pago», igual que la × y la tecla Escape. Antes no la cerraba y dejaba un error en la consola del navegador. El fondo no cierra nada mientras se envía el pedido, en la hoja de Mercado Pago ni en la confirmación, donde están el número de pedido y los datos para la transferencia. Ahí se cierra solo con la × o con Escape, como hasta ahora. Solo cierra si el toque o el clic empieza y termina en el fondo: apretar dentro de la hoja y soltar afuera, o apretar afuera y soltar dentro, no la cierra. En el celular, en «Entrega y pago», el fondo que queda a la vista es un borde de 8 px y el toque casi nunca cae ahí; el cambio se nota en el carrito (en el celular queda fondo a la vista arriba de la hoja) y en pantallas grandes. Al cerrar y volver a abrir, el pedido arranca en «Revisá tu pedido» y conserva el carrito, los datos cargados, la dirección validada y el cupón escrito.
- Tienda online (todas las tiendas publicadas desde la app), «Entrega y pago»: al elegir otra forma de pago (con el dedo, el mouse o las flechas del teclado) la pantalla ya no se corre. La opción elegida queda en el mismo lugar, también cuando desaparece el campo «¿Con cuánto vas a pagar?» o cuando llega la verificación de descuentos un momento después. También en iPhone cuando el cursor estaba en «¿Con cuánto vas a pagar?» y el toque no lo mueve. Si la hoja estaba al final de su recorrido y el contenido se acorta, se agrega espacio en blanco al final en lugar de mover la pantalla: hasta 121 px, y hasta 177 px mientras dura «Verificando descuentos…» si la verificación falla; se recalcula en cada cambio y no se acumula. Antes, medido en Chrome con clic real y la hoja al final, la opción se corría 121 px en celular de 390 px con delivery y hasta 177 px en tablet (768 px) y computadora (1366 px); a 320 y 360 px no se corría. Los importes, los descuentos y el envío del pedido no cambian.
- Tienda online (todas las tiendas publicadas desde la app), «Entrega y pago»: la forma de pago se elige en un solo grupo de opciones (Efectivo, Transferencia y Mercado Pago, solo las habilitadas y en ese orden), cada una con su importe y, si corresponde, el chip «10 % de descuento». Desaparece el segundo selector Efectivo | Transferencia que aparecía debajo. Se puede elegir con las flechas del teclado y el foco queda en la opción elegida. El selector ocupa siempre el mismo alto (antes cambiaba 86 px al pasar a Mercado Pago) y es más bajo en celular (390 px: de 423 a 340 px; 320 px: de 483 a 407 px). La opción no elegida tiene un borde más visible. Con un solo medio habilitado se muestra «Pagás con efectivo» en lugar de un botón, y la ayuda nombra solo los medios con descuento habilitados. Los importes, el descuento y el envío del pedido no cambian. El Mostrador de la app no cambia.

## 0.4.61

- App (Mostrador, delivery): al elegir el cliente se carga su dirección guardada. Va la principal con piso y referencia; si tiene otras, aparecen como botones debajo, junto a «Otra dirección». La dirección se busca sola: si una única sugerencia coincide en calle, altura y ciudad, queda elegida y se calcula el envío; si no, se muestran las sugerencias para elegir. Una dirección escrita a mano antes de elegir el cliente no se pisa. Cambiar de cliente, pasar a Consumidor Final o a retiro borra la dirección del cliente anterior (aunque se haya corregido a mano), con su piso y referencia; la nota del pedido se conserva. Después de elegir el cliente con el teclado, el cursor pasa a la dirección. También funciona con un cliente nuevo creado con dirección desde el Mostrador.
- App (Reportes › Mostrador), decisión del dueño del 15/12/2026: el reporte usa el día de Buenos Aires, como el bloque «Hoy» de Inicio. Antes cortaba el día en horario UTC y un pedido de las 21:00 en adelante figuraba del día siguiente; «Hoy», «Ayer», «Esta semana», los meses y los rangos a mano también se calculaban en UTC. Los pedidos cancelados ya no suman en ventas, cantidad de pedidos ni ticket promedio; el CSV los sigue listando con su estado. Con un rango de fechas, un pedido sin fecha no cuenta (en «Todo», sí). «Ventas por hora» muestra la hora de Buenos Aires (antes un pedido de las 13:00 figuraba a las 16:00). Los botones de fecha de las pestañas de Fudo también toman el día de Buenos Aires; los datos importados de planillas no cambian. Además: «Esta semana» un domingo muestra la semana del lunes anterior (antes quedaba vacía) y la torta «Métodos de pago» del Mostrador se dibuja (antes solo se veía la leyenda).
- Web (SEO): la ficha del restaurante para buscadores (datos estructurados Restaurant) de la portada y de `/menu/` declara el rango de precios «$$» (nivel medio), decisión del dueño del 15/12/2026; `/delivery-y-retiro/` es una página conservada y no lo lleva. Publicado el 15/12/2026. Va sin importes para que no quede viejo con los aumentos. La ficha de Google Maps no tiene ese campo para el negocio. En el editor del sitio, `site.seo.priceRange` se publica solo si está cargado (hasta 100 caracteres).

## 0.4.60

- App (editores estables): las secciones plegables ya no se cierran solas. Esto vale para Menú Online › «Sitio web» («Buscadores y enlaces compartidos»), «Ajustes del menú», Ajustes › Negocio › Horarios y delivery («Editar días y turnos» de «Apertura y retiro» y de «Horario de delivery») y, en «Delivery geográfico e incentivos», «Ubicación y protección operativa» y «Servicio de rutas por calles». Cada una recuerda si estaba abierta o cerrada cuando la pantalla se vuelve a dibujar, por ejemplo después de una sincronización. Antes, cada redibujo cerraba la sección y movía el formulario, y un clic podía caer en otro control, como el selector de «Cargar logo de portada» o un interruptor de delivery geográfico. Además, esas pantallas no se vuelven a dibujar mientras tenés el foco en un campo; al salir se actualiza, con un aviso. Si mientras escribís llega un horario de otro equipo, «Guardar horario» queda bloqueado con el aviso «Este horario cambió en otro equipo» y el botón «Usar horario de la web». Así no se puede guardar el horario viejo encima. Al salir del campo se muestra el de la web. En el Sitio web, si una lista (reseñas, pasos, preguntas) cambió en otro equipo mientras escribías, no se escribe ni se borra por posición hasta que salgas del campo y se muestre la versión nueva.
- App (Promociones): «Guardar en la web y todos los equipos» ya no se queda en «Validando y guardando en el servidor…» cuando el servidor guardó bien. La tarjeta muestra «Cambios publicados y sincronizados», vuelve a habilitar el botón y trae lo guardado, con un solo redibujo. Si justo había una lectura automática en curso, se espera a que termine y se vuelve a leer. Lo que escribas mientras se guarda no se pierde: la tarjeta dice «Cambios publicados. Tenés cambios nuevos sin guardar en esta campaña» y lo nuevo se guarda con el siguiente clic. El guardado y sus validaciones no cambian.
- Web (SEO): la descripción de la portada para buscadores nombra los siete barrios de reparto: «Comida árabe casera en Vicente López: shawarma, fatay y recetas sirias. Retiro en Roca 1489 o delivery a Florida, Olivos, La Lucila, Martínez, Núñez y Belgrano.». Antes nombraba cuatro. Además, los horarios de delivery de viernes y sábado son hasta las 22:45 (cargados en la app) y el orden de turnos ya está publicado.
- Web (horarios): en «Delivery y retiro» y en el resto de las páginas, los turnos de cada día se muestran en orden, el del mediodía antes que el de la noche, aunque en la app se hayan cargado al revés (antes decía «Lun: 18:00 a 22:00 y 12:00 a 15:00»). No cambia los horarios cargados. Publicado el 09/12/2026.
- Envíos (servidor, sin actualizar la app): si el servicio de recorridos no confirma la ruta por calle en 5 segundos o falla, la zona se elige por distancia en línea recta y el delivery se puede confirmar igual, en la web y en Mostrador. En el borde entre zonas puede cobrar la zona más barata. Fuera de cobertura sigue frenando. Publicado en `sahten-delivery` v24 el 07/12/2026.
- Web (SEO): la portada de sahten.online vuelve a llevar la ficha del restaurante para buscadores (datos estructurados Restaurant), la misma de `/menu/` y `/delivery-y-retiro/`: dirección, teléfono, horarios del calendario vigente y los barrios de reparto (Belgrano, Núñez, Florida, Vicente López, Olivos, Martínez y La Lucila, tomados del campo «Barrios donde reparten» del editor del sitio). Hasta ahora el armado de la portada editorial la borraba junto con los scripts de la maqueta; los cuatro videos siguen igual. También vuelven las preguntas frecuentes para buscadores (FAQPage), solo si repiten exactamente las preguntas y respuestas visibles de «Unas dudas, resueltas» (las de envío ya sin cifras); si no coinciden o alguna respuesta trae importes o mínimos, se omiten. Publicado el 09/12/2026.
- Web (SEO): siete páginas nuevas de zona de reparto, una por barrio, en `/delivery-y-retiro/vicente-lopez/`, `florida/`, `olivos/`, `la-lucila/`, `martinez/`, `nunez/` y `belgrano/`. Cada una arranca con la respuesta directa («Sí, hacemos delivery de comida árabe en…»), una foto y el botón «Pedí ahora». La foto es un plato de la carta; en Vicente López es la foto publicada del local. En Martínez y Belgrano, los barrios más lejanos, el botón dice «Validá tu dirección y pedí». Debajo del botón, un aviso chico: «Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar». Además tiene un mapa propio del barrio con el local y un círculo de referencia de 6,5 km en línea recta, distancias reales en línea recta y 3 o 4 preguntas frecuentes del barrio. Ninguna página dice que todo el barrio está cubierto: la cobertura depende del recorrido por calle. En Martínez y Belgrano, los más lejanos, la respuesta de arriba lo avisa. Títulos cortos: «Comida árabe con delivery en <Barrio> | SAHTEN». El contenido cambia según el barrio: pedido directo y retiro en Vicente López; cercanía en Florida (el local está a metros de Av. Maipú); shawarmas y combos en Olivos; un resumen breve de la historia, sin nombres, con enlace a «Nuestra historia» y platos para llevar en La Lucila; en Martínez, dos caminos lado a lado: tablas para una juntada en casa o catering para un evento, con 48 horas de anticipación; platos a base de garbanzos y verduras, con «consultá ingredientes», en Núñez; recetas sirias en Belgrano. Platos, precios, fotos, horarios y beneficios salen de la carta publicada al armar la web. No muestran tarifas ni mínimos de envío. «Delivery y retiro» suma el bloque «Barrios donde repartimos» con el mapa de conjunto y un texto prudente: la cobertura de cada dirección depende del recorrido. El sitemap lista las siete páginas. Una dirección inexistente ahora muestra una página «No encontramos esta página» con código 404, en vez de la portada. `/delivery/` y `/historia/` redirigen a las páginas reales. Publicado el 09/12/2026.
- Web (portada): el hero de sahten.online pasa a ser rotativo. La primera placa es el hero de siempre, con la misma foto de la Tabla para Celebrar y los mismos textos, ahora con una entrada animada suave. La segunda, «Llegamos a 7 barrios», trae un mapa en relieve con el local y los siete barrios (Vicente López, Florida, Olivos, La Lucila, Martínez, Núñez y Belgrano). Los recorridos salen del local hacia cada barrio uno por uno. Al pasar el mouse, tocar o enfocar un barrio, se levanta y muestra su nombre, «hasta X km del local» (en línea recta) y el enlace a su página. En la computadora el mapa se inclina un poco siguiendo el mouse. Tiene botón «Pedí ahora» y, en letra chica, «Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.»; sin tarifas ni cifras de envío. Además hay una placa por cada promoción pública que corresponda ese día (o desde su anticipo, como «Se viene») y que cumpla las mismas condiciones que la sección de promociones de la portada (efectivo o transferencia habilitados, descuento adicional mayor a cero y un porcentaje anunciado que coincida con el que se aplica), con su mensaje completo, solo productos con foto (en tarjetas grandes que se acomodan según sean una, dos o tres) y su botón a la tienda; fuera de fecha o apagada, no aparece. Dos placas seguidas nunca repiten fondo ni diagramación. El hero cambia solo cada 9 segundos y se detiene con el mouse encima, al navegar con el teclado o con «Pausar». Tiene anterior, siguiente e indicadores, y se puede deslizar en el celular. Con «reducir movimiento» no rota solo ni anima. Publicado el 09/12/2026, junto con las páginas de barrio.

## 0.4.59

- Tienda y app: si el buscador de direcciones del Gobierno (Georef) no responde, las sugerencias salen solas de OpenStreetMap, solo dentro de la zona del local y con altura, con su crédito. Antes aparecía «Failed to fetch» en la app o «No pudimos consultar el buscador de direcciones» en la tienda y el cliente tenía que usar «Buscar de otra forma». Mientras Georef sigue caído no se lo vuelve a esperar en cada búsqueda durante 5 minutos.

## 0.4.58

- App, Mostrador en pantallas medianas (por ejemplo una tablet de 769 a 900 px de ancho, o una ventana angosta en la computadora, donde el pedido se abre con «Ver pedido»): los avisos breves aparecen por encima de «Ver pedido» y ya no tapan ese botón ni «Cobrar» con el pedido abierto, igual que en el celular. En las pestañas Pedidos, Historial y Clientes, que no tienen «Ver pedido», el aviso queda a la altura de siempre (antes, en el celular, subía 64 px de más). Con el pedido en columna, en la computadora, no cambia nada.
- App: los avisos de confirmación («Cliente … creado y asignado», «Stock descontado», «Orden … creada», «Proyecto guardado», «Respaldo restaurado», etc.) se ordenan con los demás avisos: en el celular ya no tapan la barra inferior ni «Ver pedido», varios seguidos se apilan en lugar de encimarse y se anuncian a lectores de pantalla. Conservan su texto, su duración (2,8 s) y su aspecto verde con tilde; toman el color de texto que la app calcula por contraste con el color de la tienda (antes siempre blanco) y su ancho máximo pasa a 440 px, como los demás avisos. En la computadora aparecen 10 px más abajo que antes (a 20 px del borde, en el mismo lugar que los demás avisos) y, si llegan varios, se apilan en lugar de encimarse.
- App: se ven como mucho dos avisos a la vez con la ventana de hasta 900 px de ancho (en cualquier sección), y en Mostrador cuando el pedido se abre con «Ver pedido» (a cualquier ancho de ventana); si llega un tercero, el más viejo que no sea de error se retira antes. Un aviso de error nunca se retira antes de tiempo: si son todos de error, se ven todos. Así la pila no tapa «Cobrar» ni los botones del pedido. Con la ventana de más de 900 px fuera de Mostrador, o en Mostrador con el pedido en columna, la pila no cambia.
- App, colores (decisión del dueño del 29/11/2026): el texto y los íconos naranjas sobre fondos claros pasan a un ámbar oscuro (#9C5300) que se lee bien: precios y total del pedido en Mostrador, montos de Inicio, pestañas activas de Reportes y Ajustes, píldoras, insignias, enlaces y avisos de costo. En modo oscuro, y sobre el verde del menú lateral, la barra inferior y el cajón «Más» (por ejemplo el «$» del dólar), el naranja de texto es un poco más claro (#FFA733). Los botones y etiquetas naranjas que tenían letra blanca («Entendido», «Empezar», «Aceptar», «Siguiente» del recorrido, contadores de Stock, filtros de fecha de Reportes, categorías, «Guardar» en modo oscuro) pasan a letra oscura, como los demás botones naranjas. El naranja de la marca no cambia en fondos, bordes, botones, barras ni logos. Con otra paleta o colores propios, el color del texto se calcula a partir del naranja (o el acento) de esa tienda para llegar a 4,5:1. Los colores de canales externos (Rappi, Fudo) y de los tiers no cambian todavía.
- App, colores (decisión del dueño del 29/11/2026): el amarillo de «atención» también se oscurece al mismo ámbar (#9C5300) para que se lea en modo claro: el porcentaje de margen medio (del 30 al 45 %) en Productos (vistas Tabla avanzada y Grilla), en la ficha del producto por canal, en Proyección y en Ventas; el motivo «merma» en el historial de movimientos de Stock, y la etiqueta «Bajo» al registrar un movimiento de un artículo con stock bajo (que ahora se lee también en modo oscuro, donde esa caja queda clara). En modo oscuro el resto se ve igual que antes. Sigue siendo ámbar con cualquier paleta. No cambian los umbrales del margen ni el cálculo de stock, ni las barras, bordes y fondos de esos estados, ni los colores de tiers, gráficos e informes impresos.
- App, Inicio (decisión del dueño del 29/11/2026): arriba de las demás cifras (debajo de la guía de la sección, si está abierta) hay un bloque «Hoy» con cuatro cifras del día: Ventas de hoy, Pedidos de hoy, Pedidos pendientes y Ticket promedio. Se actualiza solo cuando entra un pedido, cambia de estado o se cobra. «Hoy» es el día de Buenos Aires (un pedido de las 22:30 cuenta para ese día). Ventas, pedidos y ticket promedio cuentan todos los pedidos del día con su total, menos los cancelados (Reportes › Mostrador sí los suma, así que puede diferir); «Pedidos pendientes» es lo mismo que el tablero de Pedidos: pendientes, en preparación, listos y en camino, de cualquier día. Sin pedidos en el día se ve en cero, el ticket promedio con «—» y la línea «Todavía no hay pedidos hoy.». Cuenta los pedidos que tiene este equipo. En el celular se ve en 2 × 2; en la computadora, en una fila.
- App, Productos › Rentabilidad por producto: los costos sin verificar se avisan una sola vez, arriba de la tabla («6 productos con costos por revisar: sus márgenes son orientativos.»; con uno, «1 producto con costos por revisar…»), en vez de repetir «Costos por revisar» en rojo debajo de cada producto. Cada producto afectado conserva un punto chico junto al nombre, que los lectores de pantalla leen como «Costos por revisar». Si en la tabla hay productos verificados y sin verificar, el botón «Ver cuáles» deja solo los que hay que revisar (el encabezado pasa a decir, por ejemplo, «2 de 6 productos») y «Ver todos» vuelve a mostrar la tabla completa (funciona con teclado y el foco queda en el botón; al salir de Productos y volver, la tabla se ve completa). Cuando todos están verificados, el aviso no aparece (antes decía «0 producto(s) tienen costos todavía no verificados»). En Rentabilidad › Productos la tabla tiene el mismo punto por producto, sin repetir el aviso. No cambia ningún cálculo, y los usuarios sin acceso a costos siguen sin ver nada de esto.
- App, Tienda online: la tarjeta de estado muestra una etiqueta «Borrador» o «Publicado» delante del texto de siempre. «Borrador» cuando falta completar algo, cuando todavía no se generó nunca la web o cuando hay cambios desde la última carpeta generada; «Publicado» cuando la última carpeta generada coincide con el menú. La etiqueta se distingue también por la forma (borde punteado o borde lleno con tilde), no solo por el color. «Publicado» sigue significando que la carpeta se generó en este equipo: la app no sabe si se subió al hosting.
- App, Tienda online: hay un solo botón destacado en la tarjeta según el estado, y va primero: «Cargar número» cuando falta el WhatsApp, «Exportar archivos de la web» cuando es borrador y «Ver vista previa» cuando está publicado. Los demás botones siguen estando, con el mismo nombre y la misma función («Exportar archivos de la web» sigue funcionando aunque el menú esté al día). Cuando falta completar, el aviso con su botón aparece antes que la fila de botones.
- App, Tienda online: la fecha de la última publicación ya no termina con doble punto («10:30 a. m..»).
- App, pedidos de la tienda: «Guardar tiempo», «Guardar y abrir WhatsApp», «Cancelar pedido» y «Confirmar cobro» ya no fallan con «El pedido o el proyecto cambió» cuando la sincronización automática llega con la ventana abierta y el pedido sigue igual. Si cambió algo que va en el mensaje (productos, total, entrega), se muestra el texto actualizado antes de abrir WhatsApp. «Confirmar cobro» no llama a la tienda si el importe cambió mientras se confirmaba, y si la tienda ya confirmó el pago lo anota enseguida aunque haya llegado una sincronización (antes podía tardar hasta el siguiente refresco y sin aviso). Si cambió el teléfono del pedido y no lo editaste, se muestra el nuevo antes de guardar. En la app de escritorio, si el pedido cambió mientras se abría WhatsApp, se avisa en vez de no guardar nada. Si el pedido desapareció, ya no está activo o cambió el proyecto, sigue frenando como antes.

## 0.4.57

- App, nube: al sincronizar dos equipos que cargaron ventas por separado ya no se pierde el costo guardado de cada pedido, que es el que usa la ganancia del mes. Antes los pedidos se juntaban, pero los costos quedaban los de un solo lado: los pedidos del otro equipo pasaban a «sin costo auditado» y la ganancia daba de menos en todos los equipos. Por ejemplo, en un caso de prueba con datos inventados (no son cifras del negocio), con 5 ventas de Mostrador sin subir en la computadora del local y 3 pedidos online en la nube, la ganancia quedaba en $28.770,00 o en $35.301,75 (según quién sincronizara primero y qué se eligiera), en lugar de $64.071,75. Ahora se conservan los costos de los dos lados, también con «Quedarme con la mía» y con «Usar la de la nube». Si los dos equipos tienen un costo para el mismo pedido, queda el registrado al vender antes que el recreado con el precio publicado y, entre dos iguales, el más antiguo. Ningún costo se borra. Atención: ante un aviso de conflicto, el resto del proyecto (stock y movimientos, precios, gastos, promociones, metas y cotizaciones de precios) se sigue tomando de un solo lado según el botón elegido; conviene exportar una copia en cada equipo antes de reconectar.
- App, nube: «Abrir proyecto de la nube» sobre el mismo proyecto que ya está abierto en el equipo conserva los pedidos, los clientes y los costos que solo tiene ese equipo, igual que al sincronizar (antes los reemplazaba sin avisar por los de la nube). Si el proyecto abierto es otro negocio, se abre la copia de la nube como antes.

## 0.4.56

- App, en el celular: los avisos breves («Guardado», errores, «Las guías vuelven a aparecer en cada sección», etc.) aparecen por encima de la barra inferior, a 20 px, y ya no la tapan (antes tapaban 48 px de alto de la barra). Si llegan varios seguidos, se apilan hacia arriba sin taparla. En Mostrador aparecen por encima de «Ver pedido», así que tampoco tapan ese botón ni «Cobrar» con el pedido abierto. En la computadora siguen donde estaban.
- App, en el celular: la guía de cada sección se muestra compacta, en una sola línea de unos 54 px que dice «Guía: <sección>» (por ejemplo «Guía: Dashboard»), con «Ver» y «Cerrar» (×); «Ver» despliega el texto y los botones de siempre, y «Menos» los vuelve a plegar. Dice «Ver» y no «Más» para no confundirse con el «Más» de la barra inferior. Lo desplegado se mantiene aunque la sección se actualice (por ejemplo al cambiar de pestaña en Reportes o en Tienda online). En la computadora la guía se ve completa, como antes.
- App: nuevo botón «Volver a mostrar las guías» en Ajustes › Esta app › Ayuda y tour, junto a «Ver el tour». Vuelve a mostrar la guía en cada sección, aunque se hubiera cerrado o se hubiera elegido «No mostrar más guías», y lo confirma con el aviso «Las guías vuelven a aparecer en cada sección», que se anuncia a lectores de pantalla y en el celular aparece por encima de la barra inferior. La pantalla no se mueve al tocarlo: la guía de Ajustes aparece la próxima vez que se entra a Ajustes, como en las demás secciones.
- App: en el asistente de configuración inicial, «Atrás» y «Omitir» vuelven a funcionar (antes no hacían nada). Además, la guía de Inicio ya no queda detrás del asistente ni del recorrido guiado: aparece al cerrarlos.
- App: las guías dejan de flotar encima de la pantalla. La guía de cada sección («Entendido» / «No mostrar más guías») aparece como una franja arriba del contenido, con un botón «Cerrar» (×) de 44 px; ya no tapa la barra inferior, «Ver pedido» ni los productos, y una vez cerrada no vuelve (se respeta lo que cada equipo ya había cerrado). En Mostrador no se muestra, para que el primer producto quede a la vista. El recorrido guiado ya no se abre solo al explorar el ejemplo: se inicia desde Ajustes › Esta app › Ayuda y tour («Ver el tour») o con «Ver el recorrido» en la guía de Inicio, que aparece mientras no se haya terminado el recorrido.
- App: Mostrador deja de presentarse como versión de prueba. Se quitaron el aviso «ALPHA · Mostrador está en modo de prueba» (en el celular ocupaba unos 130–160 px y empujaba los productos fuera de la pantalla) y la insignia «Alpha» del menú lateral. En el celular, las pestañas Nuevo pedido, Pedidos, Historial y Clientes se leen completas, con letra de 14 px: Historial y Clientes ya no muestran su contador (se lee «Historial» y «Clientes»; en la computadora siguen igual) y Pedidos conserva el suyo, que avisa los pedidos activos y los pendientes. Las cuatro entran en una fila desde 390 px con cualquier contador de Pedidos, y a 360 px mientras ese contador tenga hasta dos cifras; cuando no entran (320 px, o 360 px con un contador de Pedidos de tres cifras o más) la fila se desliza, la pestaña activa queda siempre a la vista y una sombra en el borde indica que hay más, también en modo oscuro.
- App, en el celular: la barra inferior pasa a ser Mostrador, Pedidos, Stock, Reportes y Más. «Pedidos» abre Mostrador directamente en su pestaña Pedidos y queda marcado mientras esa pestaña está abierta; en las demás pestañas se marca «Mostrador», y tocar «Mostrador» desde Pedidos vuelve a Nuevo pedido. Inicio (Dashboard) sigue en «Más». Cada rol ve solo lo que ya tenía permitido: caja ve Mostrador y Pedidos; encargado, además Stock; solo lectura, Reportes. El menú lateral de escritorio no cambia.
- Web de Sahten, portada, sección de videos: la tercera tarjeta («Shawarma Supermix») vuelve a ser naranja con texto oscuro, como en el diseño aprobado. Se veía verde con el título y el enlace casi ilegibles (verde oscuro sobre verde).
- Tienda online (todas las tiendas publicadas desde la app, incluida la web de Sahten), en celular (hasta 760 px de ancho): la carta se compacta para que el primer plato se vea sin desplazarse. El título es más chico, la etiqueta «Buscar en la carta» queda solo para lectores de pantalla (el buscador, la lupa y «Buscá un producto…» siguen a la vista), las categorías van en una sola fila deslizable con el borde derecho desvanecido y la categoría elegida o enfocada siempre queda a la vista, y el aviso del descuento por medio de pago ocupa una línea con el botón «Condiciones», que despliega el mismo texto de siempre («Con efectivo o transferencia. El envío se calcula aparte. No acumulable con otros descuentos.»). El contador de productos se anuncia a lectores de pantalla y ya no ocupa lugar a la vista. En escritorio no cambia nada. No cambian precios, descuentos, cupones, pagos ni delivery.
- Web de Sahten, «Delivery y retiro»: ya no muestra un pedido mínimo ni un «envío gratis desde» generales, porque dependen de la zona. Bajo «Zona de reparto y envío» se conserva la lista de barrios y se explica que la cobertura, el mínimo y el costo de envío dependen de la dirección y se calculan en la tienda antes de confirmar el pedido. Si al publicar quedara un importe o se perdiera la lista de barrios, la publicación se frena. Los horarios de apertura y de delivery salen de los calendarios al publicar, así que la página y su pie muestran el mismo horario desde el primer momento, incluso sin JavaScript. La descripción para buscadores ya no lleva importes. Tampoco aparecen esas cifras en el texto de respaldo de la tienda.
- Tienda online (todas las tiendas publicadas desde la app con promociones activas): en «Entrega y pago», el cupón arranca plegado en una sola fila «¿Tenés un cupón de Sahten?» y se abre al tocarla. Una vez abierto queda abierto durante ese pedido, y no se puede plegar mientras haya un código escrito, un cupón aplicado, un mensaje del cupón o una verificación en curso; el pedido siguiente vuelve a empezar plegado. Si el cupón bloquea el envío, el texto junto al botón lo explica: «Esperá: estamos verificando tu cupón.», «Aplicá el cupón o borralo para enviar el pedido.» o, con un medio de pago que no admite cupones, «Este medio de pago no admite cupones. Elegí otro medio de pago para usarlo o borrarlo.». Los avisos de productos no disponibles, delivery pausado y horario siguen teniendo prioridad.
- Tienda online (todas las tiendas publicadas desde la app que tengan calendario de horarios): al comienzo de la carta se ve el estado del local y una línea de delivery cuando difiere, cierra antes o está pausado («Delivery hasta las 22:00», «Delivery cerrado · abre hoy a las 18:00», «Delivery cerrado por hoy», «Delivery pausado por el local»). Sin un calendario publicado y válido no se muestra estado. En el checkout, los avisos fuera de horario usan el mismo formato («Vuelve hoy a las 18:00») y, si el retiro y el delivery están cerrados, nombran a los dos y cuándo vuelve cada uno.
- Web de Sahten: el encabezado de la portada, la tienda y las páginas informativas muestra si el local está abierto («Abierto ahora · hasta las 23:00», «Cerrado · abrimos mañana a las 12:00») y se actualiza solo.
- Web de Sahten: **cambia el modelo de consentimiento de Google Analytics.** Antes solo se medía si el visitante aceptaba; ahora, si no eligió nada, se mide desde que entra, y la barra inferior pasa a ser un aviso de cookies con uno de tres textos, elegido al azar y fijo para cada visitante: «Usamos cookies para ver qué te gusta más y mejorar la web. Son solo estadísticas de visitas, sin publicidad. Usamos Google Analytics.» (botón «¡Dale!»), «Nos ayudás a mejorar: vemos qué platos y páginas se visitan más. Solo estadísticas, sin publicidad. Usamos Google Analytics.» (botón «¡Claro!») o «Un par de cookies (de las del navegador) nos cuentan qué páginas se visitan más. Solo estadísticas, sin publicidad. Usamos Google Analytics.» (botón «¡Dale!»). En los tres, el otro botón es «Prefiero que no»; ambos miden 44 px de alto. Por debajo de 360 px de ancho el mensaje baja a 13 px y la barra tiene menos relleno. «Prefiero que no» corta la medición en esa página, borra las cookies `_ga` y `_ga_*` y no vuelve a cargar Analytics en las visitas siguientes; las otras pestañas abiertas de la web dejan de medir al enterarse del cambio, y una página que vuelve con «atrás» relee la elección. Quien ya había rechazado con el aviso anterior sigue sin ser medido y no se le vuelve a preguntar. No se mide por defecto si el navegador envía la señal Global Privacy Control o si no permite guardar la elección (almacenamiento bloqueado); en ese último caso, el botón principal mide solo hasta salir de la página. Para comparar los textos, GA4 recibe `cookie_notice_view` la primera vez que el aviso se muestra a un visitante medido y `cookie_notice_ok` cuando elige el botón principal por primera vez, con el parámetro `notice_variant`; «Prefiero que no», la señal Global Privacy Control y el almacenamiento bloqueado no envían esos eventos. Las señales de publicidad siguen siempre desactivadas. El botón del pie se llama ahora «Preferencias de cookies»; al reabrir el aviso, el botón de la elección guardada queda marcado y una línea dice si se mide o no.
- Web de Sahten: el aviso de Google Analytics pasa a ser una barra fija en el borde inferior, con botones de al menos 44 px de alto. Ya no empuja el contenido debajo de la cabecera y, mientras está visible, la barra del carrito y el botón de WhatsApp suben para no quedar tapados. El foco del teclado tampoco queda escondido detrás del aviso, y «Preferencias de analítica» del pie también mide 44 px de alto.
- Web de Sahten: medición opcional de visitas, clics de WhatsApp, inicio de checkout y pedidos recibidos con GA4.
- Web de Sahten: la bolsa muestra el mismo contador en la portada y en la tienda al agregar o quitar productos. «Ver menú completo» abre el menú de pedidos desde la portada.
- Navegación web de Sahten: «Ver menú» lleva a los platos que se pueden pedir, «Mi pedido» abre el carrito y la carta de consulta se enlaza desde el pie. Historia, Videos, Catering y Encontranos abren sus secciones en el inicio. En celular, el menú de compra, el carrito y las secciones caben en una sola fila.
- Web de Sahten: navegación y pie comunes, acceso más rápido a los platos y resumen de pago plegable en celular. El beneficio automático indica cuando cubre toda la carta y conserva el detalle cuando la cobertura es parcial.
- Tienda: primera y segunda compra muestran «todo el menú disponible» cuando el beneficio alcanza a toda la carta. Las revisiones de costos son privadas y específicas de cada programa.
- Tienda: tarjetas de beneficios con condiciones desplegables e ícono de cupón, filtro visible y botón para volver a toda la carta; carrito lateral más amplio en escritorio.
- Checkout: las consultas de beneficios y cotizaciones permiten reintentar si no responden y se aclara cuándo hace falta validar la dirección para calcular un descuento.
- Tienda: los beneficios elegibles de primera y segunda compra se consultan con el teléfono y se aplican automáticamente; los errores y el reintento se muestran sin impedir continuar la compra.
- Checkout: se distingue mejor el beneficio automático del campo para ingresar un cupón manual.
- Fidelización: la emisión y validación consideran solamente pedidos online cobrados y comprueban que el pedido de origen de la segunda compra corresponde al mismo teléfono.

## 0.4.55

- **Delivery gratis + promociones:** el umbral de cada zona se evalúa sobre el subtotal bruto de productos, antes de descuentos por efectivo/transferencia, campañas, cupones u otras rebajas. No se pierde un beneficio de envío ganado por añadir un descuento.
- **Zona 2, caso real:** Shawarma de Carne $18.600 + Promo Fatay (3U) $16.850 = $35.450. Con 10 % en efectivo (−$3.545) y campaña Fatay (−$842,50), el envío es $0 y el total **$31.062,50**. Antes se sumaban $3.000 de envío incorrectamente.
- Se corrige el mismo cálculo en Mostrador, checkout web, servidor seguro y revalidación de la tarifa; los registros separan el descuento por pago del promocional sin alterar las condiciones configuradas.
- Pruebas automáticas de la combinación real y de rechazo de importes incorrectos.

## 0.4.54

- Login y recuperación por correo: si el mensaje contiene un enlace que redirige a `localhost`, ahora se puede **copiar el enlace original del correo y pegarlo en Sahten**, sin abrir el navegador. La app verifica el token directamente con el servicio de autenticación.
- Admite tanto enlaces de acceso rápido como de recuperación, incluidos los que usan `token_hash`. Rechaza enlaces ajenos al proyecto y tipos incorrectos antes de enviar cualquier solicitud, y no guarda ni registra enlaces con tokens.
- La recuperación mantiene su sesión aislada: el enlace no abre la tienda ni otorga permisos antes de definir una nueva contraseña.
- Las redirecciones y plantillas de correos de Supabase se documentan por separado, pues se administran desde el panel de Authentication. El pegado de enlaces no requiere cambiar dicha configuración.

## 0.4.53

- Inicio de sesión directo: en bienvenida y barra superior, Sahten pide correo y contraseña o un código temporal, sin exigir URL ni clave pública de Supabase al usuario.
- Descubrimiento seguro del negocio: consulta las membresías auténticas de la cuenta, permite seleccionar el negocio si hay más de uno y abre desde la nube únicamente el proyecto autorizado, respetando el rol.
- Conserva la identidad local del archivo y el UUID del proyecto remoto por separado, y preserva los archivos y respaldos locales antes de cambiar de negocio.
- Nube y usuarios: acceso por correo como acción principal; configuración manual de Supabase relegada a «Configuración avanzada».

## 0.4.52

- Acceso: «Ingresar con código por correo» para cuentas ya existentes, sin guardar contraseñas ni habilitar altas automáticas. Código temporal verificado por Supabase, sesión persistida solo después de la validación correcta.
- Recuperación de contraseña: pedir un código por correo, verificarlo y configurar una contraseña nueva desde la aplicación. La recuperación usa una sesión temporal aislada que no abre el proyecto ni guarda el token. Accesos disponibles en el menú de usuario y en Nube y usuarios.
- Requisito de entrega de correos: documentadas las plantillas Magic Link/OTP y Reset Password con `{{ .Token }}` y el SMTP de producción para que el usuario reciba códigos numéricos.

## 0.4.51

- Delivery y checkout (mostrador + online): los umbrales de envío gratis y pedido mínimo se calculan antes del descuento de efectivo/transferencia, sin quitar otros descuentos promocionales de productos. Zona 2, subtotal $35.450: 10 % ($3.545) y envío gratis conservado → total $31.905. Cotizaciones, autorizaciones, ticket y barra de progreso comparten la misma base verificable; pruebas de caja, servidor y total.

- Mostrador con delivery: la caja consulta la cotización vigente del servidor antes de confirmar, muestra diferencias de productos, promociones, efectivo y envío para aceptación explícita y registra los importes y el vuelto de la validación definitiva. Si la consulta falla, cambia el pedido o falta efectivo, conserva el carrito sin crear ni duplicar órdenes.

## 0.4.50

- Efectivo/transferencia: selector grande de dos posiciones, accesible con teclado y con estado visible, separado de los botones de acción.
- Cupones propios de Sahten con condiciones distintas al pagar con Mercado Pago; descuento antes del cobro, reserva del intento, canje tras acreditación verificada y liberación de reservas vencidas solo después de comprobar el estado del proveedor. No cambia credenciales ni ejecuta pagos o reembolsos reales.

- Mercado Pago: comisión estimada editable, marcada como provisional y conservada en las cotizaciones nuevas; comparación de capacidad de descuento por medio de pago, sin registrar gastos contables ficticios.

- En preparación: reglas comerciales de promociones visibles y editables, generales y por producto; meta propia de campaña, capacidad de descuento y enlaces a precio/costos. Las cotizaciones conservan la regla histórica aplicada.
- Programas de primera y segunda compra reconocidos por teléfono sin código; segunda compra emitida al confirmar y cobrar, confirmación de cobro manual sin duplicar ventas, cupones de un uso y revocación del beneficio pendiente por cancelación/reembolso de la compra original. Incluye cupones manuales vinculados al teléfono.
- Separación de vigencia del programa (puede ser permanente) y de cada cupón; propuestas automáticas de productos que cumplen las reglas, conservación de formularios ante errores y lectura de programas publicados en el tablero.
- Checkout: fotos también en el resumen, desglose del beneficio por pago y descuento extra, precios promocionales consultados al servidor, verificación del total antes de confirmar y cupones con controles accesibles.
- Ticket: beneficio de segunda compra antes del QR de reseñas, código compacto y condiciones completas; no se imprimen cupones invalidados. Pendiente prueba física con IT01.


- En preparación: fotos en el carrito y complementos, recomendaciones también en el panel de escritorio, campo de cupón con estilos y pasos de compra conectados.
- Promociones conserva los desplegables y el foco al actualizar sus datos en vivo. La cotización web consulta los costos del canal online; Mostrador conserva sus propios costos.


- Web: versiones de recursos de diseño para que una publicación nueva reemplace el CSS/JavaScript guardado por el navegador, sin pedir borrar la caché.


- Web de Sahten: restaura las descripciones revisadas en la carta, búsqueda y página indexable del menú; conserva los textos al consultar el catálogo vivo, con prioridad de futuras descripciones del negocio. El banner mantiene la rotación de fotos sin un botón superpuesto.


- **Web editorial de Sahten:** integración de la propuesta C con tipografía 3 y mapa aprobado. Home y carta comparten navegación y marca; banner visible del 10% condicionado al beneficio real, fotos aprobadas, videos reproducibles y FAQs completas. Conserva el motor de compra, precios y promociones. Publicación web independiente; no cambia los instaladores 0.4.49 ya publicados.

## 0.4.49

- **Publicación web sin cifras históricas fijas:** el paquete conserva exactamente productos, precios, imágenes y estados comerciales vigentes. El flujo antiguo sin promociones pasa a manual; no desactiva campañas para actualizar el checkout.

- **Alta de complementos desde la app:** consulta de precios/costos del servidor, publicación pausada, activación separada, revisiones con autor/fecha y protección frente a cambios desde otro equipo o un catálogo antiguo.
- **Costos adicionales pendientes:** opción expresa para diferirlos y registrar supuestos provisionales de $0 adicionales. No se declaran comprobados. Las ventas y los reportes promocionales/mensuales conservan esa condición sin reescribir el histórico.
- **Tienda:** consulta y aceptación explícita de una unidad con oferta, recotización y revisión del total al vencer o cambiar el pedido. Primer recorrido: retiro online y efectivo/transferencia; Falafel sigue pendiente por decisión del dueño.

- **Complementos: primer recorrido de servidor preparado.** Ofertas firmadas de cinco minutos para retiro online con efectivo/transferencia, recotización al aceptar, una unidad adicional, costos privados obligatorios y control de reintentos. Integrado en `sahten-delivery` v19 con firma privada de servidor. No habilita beneficios sin revisión económica y publicación; el cliente web y la app preparados siguen pendientes de publicación.

- **Promociones: evidencia clara.** Se diferencian aprobación, rechazo, pendiente, no aplicable y falta de comprobación; la planificación local deja de parecer una activación comercial. Verificar consulta todas las propuestas con concurrencia limitada, sin publicar beneficios.
- **Edición protegida.** Las consultas automáticas no sustituyen campos sin guardar ni actualizan la revisión base mientras se edita; respuestas antiguas de verificación no reemplazan una más reciente.
- **Tickets.** La campaña utilizada queda en el desglose del comprobante; el anuncio puede mostrar otra campaña, conservando rotación y frecuencia de 90 días.
- **Diagnóstico Supabase.** Se prepara la retirada del cron sin configuración y un diagnóstico manual sin datos operativos ni claves administrativas en logs. Pendiente integrar y ejecutar en GitHub.

## 0.4.48

- **Ticket de cliente: doble función correcta.** El descuento aplicado se mantiene como importe real en el desglose de la venta y puede anunciarse esa misma campaña al pie para que el cliente vuelva a comprar; eso no concede un segundo descuento en la operación.
- **Frecuencia anti-repetición:** una misma campaña no vuelve a anunciarse a un cliente identificable durante 90 días desde su último ticket promocional. Si no se lo puede identificar, la rotación evita repetir los últimos tres anuncios disponibles en el historial del local. Si no hay opciones nuevas, se omite el bloque publicitario sin afectar el descuento cobrado.
- **Canales publicitarios precisos.** En tickets se pueden rotar promociones publicadas de web, mostrador o ambos, y el anuncio indica claramente el canal válido para la próxima compra.
- **Campañas recurrentes y permanentes.** Haber usado la oferta ya no la excluye ni la difiere artificialmente a una próxima edición si sigue aplicable. Si todavía no se encuentra en sus días de aplicación, se muestra la próxima fecha elegible.
- **Reglas de seguridad.** Se conserva un único anuncio en ticket, cupón C exclusivamente emitido por backend, cuatro formatos A/B/C/D y comanda de cocina sin publicidad. No se modifican importes cobrados ni promociones publicadas.

## 0.4.47

- **Edición de campañas publicadas, directamente en vivo:** nombre, calendario, días/horarios, vigencia, canales, productos elegibles, porcentaje incremental, tope de unidades, prioridad, anuncios y formato A/B/D, con guardado directo en Supabase. El servidor valida permisos, revisiones y costos/márgenes cuando corresponde.
- **Contexto completo en todas las campañas:** duración, días, límites, medios de pago, productos, % total y diferencia entre habilitación y aplicación.
- **Ticket de cliente:** los dos controles publicitarios se explican y se sincronizan desde la nube; campaña A/B/D sólo con segundo control activo y cupones C sólo si el backend emitió uno.
- **Impresión clara:** los anuncios térmicos informan días y horario, límite y ausencia de fecha de fin cuando corresponde.
- **Seguridad:** no se tocan pedidos confirmados ni precios de catálogo y no se crean códigos promocionales ficticios.

## 0.4.46

- **Promociones en vivo:** las seis campañas publicadas se muestran desde Supabase aun cuando el archivo local tenga menos. Estados, calendario, nombres y switches verifican directamente el servidor y se reflejan en otras aplicaciones y la tienda online, sin importar archivos de catálogo.
- **Borradores separados:** no se confunden ofertas activas con propuestas pendientes. Las propuestas no publicadas siguen accesibles en un panel plegable para revisión y publicación segura.
- **Calendario:** las promociones permanentes sin fechas se reconocen como activas, no como programadas o sin validar.
- **Tickets 58/80 mm:** publicidad aproximadamente 40% más compacta, condiciones claras, límite de unidad, medios de pago y fecha final real o ausencia de vencimiento programado, sin repetir descuentos aplicados. Se conservan los cuatro formatos aprobados A/B/C/D.
- **Publicación:** lectura de condiciones comerciales publicadas y controles en vivo; ningún archivo debe subirse manualmente ni se crean cupones ficticios.

## 0.4.45

- **Pedidos protegidos:** sincronización automática cada 30 segundos para proyectos conectados; antes de aplicar datos de la nube se guarda un respaldo y se conservan todos los pedidos locales y remotos por ID. Ya no se interpretan las ausencias en una copia parcial como borrados.
- **Conflictos:** conciliación automática cuando únicamente cambian ventas/clientes y la estructura comercial coincide; los cambios simultáneos de precios, fotos y catálogo siguen requiriendo revisión para evitar pérdidas de datos.
- **Historial completo:** reconexión con paginación de pedidos y recuperación de entregados, retirados y cancelados sin reimprimirlos ni alertar como pedidos nuevos. Persisten los estados pendientes de envío.
- **Backups:** 48 copias horarias y 14 copias diarias locales, con respaldo obligatorio previo a aplicar una descarga de nube.
- **Publicidad en ticket:** los formatos A (general), B (descuento) y D (especial) se seleccionan según el calendario publicado; el formato C sigue reservado a cupones realmente emitidos. Pastilla compacta de invitación a sahten.online encima de Google Reviews y fuera de la comanda de cocina.
- **QA:** pruebas de conciliación de pedidos, respaldos y cuatro formatos de ticket.

## 0.4.44

- **Campañas públicas en ticket de cliente:** las promociones semanales y los fines de semana centrales participan en la rotación aunque existan descuentos permanentes.
- **Ediciones futuras:** si el cliente ya usó una campaña recurrente, se anuncia sólo una edición posterior claramente fechada, nunca el mismo beneficio como premio personal.
- **Comanda de cocina:** mantiene la exclusión de precios, QR y anuncios. Pruebas de impresión, rotación y reglas de campaña.

## 0.4.43

- **Ticket de cliente predeterminado:** al cobrar en mostrador y al aceptar un pedido online se imprime el ticket del cliente una sola vez si la opción de impresión automática está habilitada; la comanda de cocina queda disponible únicamente desde el botón de la tarjeta.
- **Campañas realmente publicadas en tickets:** la aplicación consulta la lista de publicidad publicada y habilitada en el servidor; alterna un único anuncio de compra futura, excluye promociones ya utilizadas en el pedido y no inventa cupones.
- **Corrección del flujo de impresión:** se elimina la selección accidental de publicidad dentro de la carga de fotografías y se respeta el calendario comercial; se amplían las pruebas de aceptación.
- **Web y base de datos:** las campañas de checkout y las ubicaciones de publicidad se gestionan en producción mediante sus despliegues y migraciones independientes. Actualizar la app no modifica por sí solo el sitio ni activa borradores sin verificar.

## 0.4.42

- **Verificación de promociones con datos reales:** nuevo RPC autenticado solo lectura para complementos con descuento, mejoras y cupones: comprueba precio y producto publicado, disparadores, límite total de descuentos, costo base y margen estimado. Muestra margen y presupuesto máximo disponible antes de gastos extra, sin ofrecer falsa aprobación comercial.
- **Centro de Promociones:** botón «Verificar con datos reales del servidor» por propuesta y «Verificar todos los borradores» en vista general; muestra hora, checks pendientes y tabla de rentabilidad, invalida resultados al editar o cambiar de tienda.
- **Cupones:** selección de productos elegibles para verificar su rentabilidad por SKU. No se emiten ni canjean códigos ni se habilitan descuentos hasta completar el checkout transaccional.
- **Seguridad:** el RPC valida owner/admin, no entrega costos a usuarios anónimos, nunca modifica el menú ni aplica promociones. El botón de publicación de descuento sigue bloqueado mientras falten aprobaciones.

## 0.4.41

- **Gestión integral de borradores:** los programas de cupones ahora se pueden crear, editar, duplicar y eliminar sin emitir códigos ni modificar pedidos. Se validan descuento de hasta 10 puntos adicionales, compra mínima, tope, vigencia y canal; al guardar quedan desactivados.
- **Checks de publicación:** complementos con descuento, mejoras de producto y cupones muestran requisitos pendientes y ubicaciones previstas, diferenciando la planificación local de un beneficio disponible para clientes.
- **Editar desde la vista general:** abre exactamente el borrador seleccionado, tanto en complementos como en mejoras, recomendaciones y cupones.
- **Campañas locales:** duplicación segura; eliminación únicamente de borradores no publicados después de consultar el estado del servidor. No elimina campañas comerciales publicadas ni modifica el checkout.
- **Seguridad comercial:** no se desbloquean ofertas con costos incrementales sin aprobar, descuentos escalonados superiores al límite, canje de cupones sin integrar ni descuentos de Mercado Pago.

## 0.4.40

- **Publicación de campañas desde borradores:** se habilita «Publicar campaña (pausada)» para campañas válidas en Tienda online. El servidor exige permisos dueño/admin, valida catálogo, costos reales, 40% de margen, descuentos dentro de 20% total y fecha/canal, e incorpora la campaña sin tocar precios, fotos ni pedidos.
- **Activación separada:** publicar no aplica descuentos ni enciende switches. Solo después de la confirmación del servidor puede activarse o pausarse por campaña; se conserva el estado ante sincronizaciones completas del menú.
- **Primer alcance controlado:** borradores de Mostrador, complementos con descuento, cupones y Mercado Pago siguen bloqueados hasta sus validaciones específicas. El motor de pedidos rechaza las nuevas campañas si faltan costos verificados.

## 0.4.39

- **Publicar sugerencias directamente:** botón «Publicar en web» en la tarjeta de un borrador sin descuento y con ubicación carrito. Pide confirmación, valida el producto y las condiciones contra el catálogo publicado, escribe en el servidor con revisión y confirma el resultado antes de mostrar «Publicada».
- **Estados reales:** una sugerencia ya publicada se identifica como activa o pausada en web en lugar de seguir apareciendo como borrador.
- **Controles de seguridad:** nunca publica por este botón descuentos, cupones ni mejoras que requieran validaciones de checkout. El precio de los productos, el 10% habitual y Mercado Pago no cambian.

## 0.4.38

- **Estados comerciales sin confusión**: diferencia campañas activas, programadas por calendario, pausadas y propuestas no publicadas. El switch de un borrador se identifica como planificación, no como descuento vigente.
- **Recomendaciones web editables**: administrar complementos y bebidas a precio completo con alta, edición, duplicación, eliminación y switch individual, sin tocar precios ni descuentos.
- **Vista previa y condiciones de aparición**: elegir el producto sugerido, productos disparadores, exclusiones, prioridad y ubicación (primer paso del carrito), con simulación contextual.
- **Publicación segura de sugerencias**: guardado directo en Supabase con permisos dueño/admin, validación de productos publicados y resolución de conflictos. Conserva reglas pausadas para reactivarlas.
- **Borradores de descuentos y mejoras**: permite crear, editar, duplicar y eliminar propuestas locales mostrando el motivo del bloqueo. Los descuentos no aprobados y el canje de cupones no se activan al cambiar un flag local.

## 0.4.37

- **Tickets separados para cocina y cliente**: la comanda imprime preparación y entrega sin importes, promociones ni QR; el ticket del cliente conserva los totales y el QR de reseñas.
- **Cuatro estilos publicitarios para tickets**: formatos A (campaña general), B (descuento), C (cupón previamente emitido) y D (promoción especial), compactos y monocromáticos. La impresión no genera códigos nuevos ni vuelve a anunciar campañas ya aplicadas en ese pedido.
- **Tarjetas de pedidos**: comanda con impresora en cabecera, botón «Ticket cliente» visible y «Copiar ruta» como única acción de ruta en delivery.
- **Editor de promociones**: switches para propuestas de complementos, recomendaciones, mejoras y cupones, diferenciando planificación local de campañas publicadas; texto aclarado para publicidad en tickets.
- **Seguridad de cupones**: registro privado preparado en servidor; el canje real en web y mostrador aún no está habilitado. No se anuncian cupones sin códigos válidos del servidor.

## 0.4.36

- **Centro de Promociones más simple**: plantillas de campañas semanales, lunes y miércoles, fines de semana centrales y fechas particulares, días como botones, rangos horarios, comprobación de campos y vista previa de planificación.
- **Switches en vivo**: visibles en grilla, editor y control online; estado siempre confirmado con revisión del servidor y sincronización periódica de 10 segundos. No permiten activación comercial si el checkout promocional no está publicado y validado.
- **Checkout web**: refresco de estados comerciales preparado por separado en PR #70; no se publica ni se habilita en esta versión hasta completar la validación de importes del servidor.

## 0.4.35

- **Centro de Promociones completo en borrador**: incorpora pestañas de complementos con descuento, sugerencias sin rebaja y mejoras; los programas de cupones muestran condiciones del proyecto en lugar de valores fijos. Nada se publica ni se habilita desde estas vistas.
- **Vista general de promociones en grilla**: filtros Todas/Activas/No activas, estados verificados contra la web, tarjetas de campañas, complementos y cupones; calendario independiente. Las ofertas no se anuncian activas por el solo hecho de estar configuradas.
- **Recuperación selectiva desde Supabase**: copia solo la sección de promociones al proyecto `.sahten` local, con permisos de dueño/admin, detección de cambios durante la descarga, respaldo previo y confirmación de guardado. No reemplaza ventas, stock, costos o productos y deja los conflictos generales para resolución explícita.

## 0.4.34

- **Rentabilidad como sección independiente**: Resumen, Metas e historial, Productos y Mercadería, con acceso desde Dashboard.
- **Metas de ganancia local por mes**: objetivos independientes, edición de períodos anteriores y registro de cambios.
- **Ventas locales reales**: progreso calculado con snapshots históricos de Mostrador y sahten.online, sin sumar marketplaces.
- **Rentabilidad por producto**: ganancia unitaria, margen porcentual y ganancia acumulada del mes, con avisos por costos no verificados.
- **Tiers locales por fórmula**: conserva precios y costos, protege los tiers generales de las plataformas.


## 0.4.33

- **Delivery al guardar**: mínimos de compra, tarifas, beneficios y cobertura se envían a la tienda conectada desde «Guardar y aplicar en la web», sin publicar el catálogo ni subir archivos. Los horarios mantienen sus dos calendarios independientes. Incluye confirmación, cola sin conexión, reintento y aviso ante cambios desde otro equipo.
- **Checkout con condiciones vigentes**: una web abierta recibe los cambios de delivery y vuelve a validar el recorrido, conservando carrito, precios y datos escritos. Mostrador también consulta las condiciones actuales; los pedidos confirmados conservan su registro histórico. Una publicación desde una copia vieja no revierte las reglas guardadas en vivo. Requiere una actualización inicial de app, servidor y plantilla.

- **Horario confirmado de Sahten**: delivery hasta las 22:00 de lunes a sábado; apertura/retiro mantiene su calendario independiente.

## 0.4.32

- **Horarios y delivery**: apertura/retiro y entregas tienen calendarios independientes, con turnos y fechas especiales. Guardar aplica únicamente ese horario en la tienda conectada, sin publicar precios ni subir archivos; incluye confirmación, reintento y protección ante ediciones simultáneas.
- **Retiro disponible durante la apertura** aunque el delivery esté cerrado. Mostrador avisa fuera del horario del local y permite cobrar. Web y servidor verifican cada servicio por separado; los pagos ya iniciados y las ventas anteriores conservan su curso.
- **Horarios en vivo en toda la web**: portada, tienda y páginas informativas reciben cambios en hasta 10 segundos o al volver a la pestaña, conservando carrito, precios y datos. La copia estática para buscadores se actualiza al exportar.

Los campos de historia y movimiento, publicados en la web el 29/10, también se incorporan al editor de la app:

- **Historia con dos fotos**: foto horizontal y segunda imagen vertical opcional, descripciones accesibles y pies editables. Se incluyen en la portada y en la página de historia, sin recortar personas; las imágenes se optimizan al exportar.
- **Movimiento de la web**: reemplaza la cinta continua por texto fijo; feedback breve de botones, carrito y desplegables, con tiempos más cortos en celular y alternativa sin movimiento.

## 0.4.31

- **Impresión directa opcional** en Ajustes → Negocio → Impresión: elegir la impresora instalada en este equipo y activar «Sin diálogo del sistema» por separado para Mostrador (al confirmar desde Cobrar) y pedidos nuevos de la web (retiro/delivery). Mantiene papel, calibración, logo, QR, dirección y vuelto; la impresión manual conserva su diálogo.
- **Cola de comandas**: conserva el control de duplicados, no imprime el historial al conectar ni repite cambios de estado. Un fallo conserva el pedido, avisa y requiere comprobar la impresora antes de reimprimir; no cambia el estado del pago ni reintenta automáticamente. Integración nativa Windows/WebView2 y Mac/AppKit; falta la prueba física del perfil IT01 en el equipo de caja antes de dar por validado el hardware.

## 0.4.30

- **Zonas de delivery en vivo**: habilitar/pausar cada zona y pedir/quitar autorización se envía automáticamente, con permisos de dueño/admin, cola persistente y estado confirmado/pendiente. No publica tarifas ni el catálogo completo. La web abierta recibe cambios y conserva el precio del carrito; una publicación vieja no revierte estas decisiones. Requiere desplegar la migración y actualizar app/plantilla una sola vez.
- **Ayuda de publicación**: Tienda online y Pagos explican qué cambios son en vivo y cuáles requieren Publicar catálogo en la tienda. Auditoría de controles documentada en docs/CONTROLES-EN-VIVO.md.

- **Catálogos más claros**: Ingredientes y Envases comparten con Mercadería las vistas de lista/tarjetas, búsqueda por nombre/proveedor, etiquetas de campos y costo de referencia destacado. Acciones agrupadas en tres puntos, con teclado, cierre por Escape y alternativa para navegadores sin popover.
- **Stock legible**: listas y tarjetas con existencias, mínimo, estado con texto y color, valoración al costo y acciones compactas. Los movimientos de ingredientes por unidad o volumen abren la unidad base correcta; Mercadería comparte su única existencia con el producto de reventa.
- **Tabla avanzada de Productos**: conserva columnas y colores de canales; producto/selección y acciones fijos al desplazar, encabezado fijo, espacios consistentes, región accesible por teclado y flechas para recorrer las columnas sin perder la referencia del producto.

- **Mercadería**: catálogo separado para productos terminados de proveedores, con buscador, lista/tarjetas, proveedor, presentación, unidades por paquete y costo unitario calculado con el mismo motor de Ingredientes.
- **Reventa sin receta**: crear un producto de venta desde Mercadería y ajustar unidades por venta, categoría, foto, envases opcionales y precio por canal. Comienza pausado y oculto en la tienda, con las mismas decisiones de activación del resto de productos.
- **Costo y stock compartidos**: agregar mercadería a recetas y combos; el artículo es una sola fuente de costos y existencias para ventas individuales, packs y combos. Incluye ingresos/retiros, movimientos, plantilla de inventario y cálculo de precios, proyecciones y costos históricos de nuevas ventas. Las anteriores conservan su registro original.
- **Trasladar desde Ingredientes**: acción con confirmación para artículos cargados en unidades, conservando ID, referencias, costo y stock. Guardado en el proyecto y respaldo/nube completa; sin exponer proveedores ni costos en la web o en vistas públicas.

## 0.4.29

- **Carta visual y búsqueda**: productos en dos columnas en celular y tres en escritorio, buscador por nombre, descripción y categoría sin exigir tildes, filtros con estado visible y fotografías con espacio reservado. El aviso del beneficio usa la configuración real del negocio.
- **Pedido editable al costado** en escritorio: sumar, restar y quitar sin salir de la carta, subtotal y acceso a entrega/pago. En tablet/celular se conserva el acceso fijo y la revisión del pedido antes de completar datos.
- **Checkout adaptable en dos pasos**: entrega, datos y pago agrupados; en escritorio, resumen y confirmación en una columna propia. Piso/departamento/referencia y notas plegables, importes con envío pendiente claramente identificado, vuelto y selección de pago conservados al editar. No cambia tarifas, descuentos, cobros ni validación del servidor.

## 0.4.28

- **Delivery con apertura propia** en Ajustes › Negocio › Delivery. Pausar/reactivar envía solamente el estado a la tienda conectada, con cola por negocio, reintento y confirmación visible. Conserva horarios, zonas, tarifas, retiro, pedidos y pagos iniciados. La web abierta consulta cambios cada 10 segundos y al recuperar foco; el servidor rechaza nuevos envíos incluso desde páginas antiguas.
- **Ajustes separados**: Delivery concentra apertura, ubicación, horarios, cobertura, tarifas, incentivos y rutas. Pagos de la tienda reúne medios, Mercado Pago, beneficio por pago y datos bancarios.
- **Productos con las cuatro vistas acordadas**: Lista esencial como inicio, Lista con editor lateral, Tarjetas y Comparador de canales. Acceso directo al editor histórico de precios, estados automático/fijado, favoritos, selección en lote, fotografías, detalles plegables y colores de todos los canales. Tabla avanzada y grilla anterior conservadas; análisis de costos plegable.
- **Publicación coordinada**: app, plantilla web y validación del servidor; conserva el estado operativo actual de delivery y los datos del negocio.

## 0.4.27

- **Pausas importadas, protección adicional del servidor**: el ingreso de pedidos antiguo también consulta una pausa del catálogo publicado cuando todavía no existe su registro privado. Aplicada con autorización específica; no requiere otro instalador.

- **Recetas, Productos y Tienda online**: nombres y funciones separados. Habilitar una receta para venta requiere confirmación y la deja pausada y fuera de la tienda; las internas no aparecen en las pantallas de venta.
- **Pausa compartida de ventas**: por hoy, hasta una fecha/hora o sin vencimiento; gris y «No disponible» en Mostrador y web, con protección del carrito y del servidor. Conserva precios, costos, stock e historial.
- **Interruptores de la tienda automáticos**: mostrar/ocultar envía solo el estado y recupera el último precio publicado. Cola persistente, reintento, separación por negocio y protección frente a respuestas antiguas. Los precios y el catálogo completo siguen con publicación explícita.
- **Nube con acciones claras**: «Actualizar proyecto entre equipos», «Publicar catálogo en la tienda» y «Exportar archivos de la web», con ayuda sobre su alcance y reemplazo de datos. La publicación automática por fotos ya no se dispara al abrir el proyecto o iniciar sesión.

## 0.4.26

- **Confirmación al cliente desde Pedidos**: botón para preparar WhatsApp en retiro y delivery, tanto web como Mostrador. Vista previa, teléfono editable para esa orden y tiempo estimado con opciones rápidas. Abre el chat con el texto listo; el envío se confirma en WhatsApp y no acredita un pago.
- **Tiempo estimado en Mostrador**: campo opcional al crear el pedido; editable después desde su tarjeta. Se conservan la estimación, su hora y los ajustes dentro del proyecto.
- **Aviso acústico exclusivo de pedidos web nuevos**: retiro y delivery; pedidos de Mostrador, avisos del sistema y carga de pedidos existentes quedan sin sonido. Se conserva la darbuka y las palmas.
- **Cancelar desde la tarjeta**: acceso directo con motivo opcional y devolución de stock solo si se elige. Conserva el historial y los pagos; no realiza reembolsos. Los estados sin sincronizar quedan pendientes con reintento, sin que una respuesta anterior reactive el pedido.
- **Buscador de clientes en Mostrador**: sugerencias locales por nombre, teléfono o correo, selección con teclado y alta rápida con datos precargados. Reemplaza el desplegable y evita asignaciones accidentales al dejar una búsqueda sin seleccionar.
- **Disponibilidad de delivery a la vista**: la tarjeta de horario/cobertura/envío se ubica debajo del selector de modalidad, antes de los datos personales en la web y antes de la dirección en Mostrador.

## 0.4.25

- **Direcciones automáticas y más rápidas**: web y Mostrador vuelven a sugerir al escribir calle y altura, sin pulsar un botón. Espera de 350 ms, cancelación de consultas anteriores, resultados cercanos al local y caché temporal en memoria. Usa Georef para sugerencias argentinas y muestra «Buscar de otra forma» solo si falla la consulta o no hay resultados; elegir la sugerencia sigue siendo necesario para validar recorrido y envío.

- **Búsqueda de direcciones recuperada**: si el servidor no obtiene una dirección precisa, web y Mostrador usan la búsqueda directa de OpenStreetMap ya disponible, manteniendo la validación de rutas en el servidor. Descarta resultados generales de ciudad del proveedor de ubicaciones; los errores del buscador ya no se etiquetan siempre como «sin conexión». Conserva límites, horarios, tarifas y autorizaciones.

- **Tutorial de administración de la tienda**: guía visual y escrita en `docs/`, con los recorridos para cambiar precios/envíos, sincronizar el catálogo y subir la carpeta completa a Cloudflare. Distingue la copia del proyecto del menú publicado y explica la verificación de horarios/beneficios. Es documentación independiente; no agrega una pantalla a los instaladores 0.4.24 ya publicados.

## 0.4.24

- **Pedido editable antes de pagar**: la tienda separa «Pedido» y «Entrega y pago». Desde el carrito se pueden sumar/restar unidades o quitar un producto completo, sin volver al catálogo. El segundo paso permite regresar y conserva datos, dirección, notas y efectivo; recalcula el total, el descuento y el envío tras cada edición. Un carrito vacío no permite continuar ni enviar.

## 0.4.23

- **Proveedor de rutas actualizado**: usa el dominio vigente `api.heigit.org/openrouteservice/v2`, reemplazando el dominio que ORS retira en noviembre de 2026. Conserva el mismo perfil y las validaciones de recorrido, sin activar zonas ni beneficios.

- **Impresión en un solo lugar**: Ajustes → Negocio → Impresión reúne perfil de impresora, papel, calibración, logo, QR y vista previa. Impresión automática opcional y local por equipo para pedidos de Mostrador y pedidos web nuevos; cola sin duplicados ni impresión del historial al conectar. Puede requerir confirmar el diálogo del sistema.
- **Ticket compacto de delivery**: dirección, piso, departamento, referencia y notas completas; tipografía de 11–11,5 px en 48/58 mm para admitir más caracteres por línea, número de orden de 14 px, total de 13 px y QR de 30 mm. Menos espacios y separadores; se elimina el estado de la comanda del papel, manteniéndolo en Pedidos. Papel de mayor ancho conserva texto de 14 px.
- **Efectivo y vuelto**: campo opcional «Con cuánto paga» en web y Mostrador, validación de importe suficiente y vuelto calculado sobre el total final, con descuento y envío. Se guarda con la orden y aparece en detalle, ticket, WhatsApp y CSV; no aumenta los ingresos ni acredita un pago automáticamente.
- **Datos de entrega completos**: piso y departamento separados de referencias y notas, conservados entre web, caja, servidor y archivo del proyecto. Cambiar dirección invalida ruta y autorización anteriores.
- **Servidor de envíos**: migración privada y funciones desplegadas con autorización del dueño, política delivery v2 desactivada. Se fijan los search_path de las funciones nuevas; conectar y validar el proveedor sigue siendo un paso separado.

## 0.4.22

- **Publicar menú en escritorio**: crea las subcarpetas de tienda, páginas informativas y marca antes de escribir sus archivos. Corrige la exportación incompleta que fallaba con «undefined».

- **Ruta para el repartidor**: las tarjetas de delivery aceptado ofrecen icono de mapa, copiar ruta, abrir Google Maps y compartir. Destino ya cargado, GPS del repartidor como origen, sin clave de Google ni envío automático de mensajes. Disponible desde En preparación, Listo para enviar y En camino; fallback para equipos sin compartir/portapapeles y pedidos anteriores con dirección.

- **Delivery geográfico preparado**: zonas 1–5 y excepcional exclusivas del proyecto Sahten, con tarifas, mínimos y beneficios precargados. Editor de anillos y polígonos con huecos, vértices, previsualización, reversión, pausas y validación de superposiciones. Activación y promociones inicialmente apagadas.
- **Una sola cuenta para web y Mostrador**: ruta comprobada por calles, piso tarifario efectivo y autorización administrativa entre 8 y 8,5 km. Backend para todos los medios; el 10 % de pago sigue aplicándose solo a productos. Tarjeta de progreso compartida con fondo verde claro, ahorro y próximo beneficio.
- **Delivery con horario**: horario argentino confirmado de Sahten, turnos y fechas especiales editables; web, POS y servidor bloquean nuevas entregas fuera de horario. Retiro y pedidos ya aceptados conservan su flujo.
- **Históricos de envío**: tarifa base/cobrada, ahorro comercial, revisión, zonas, ruta y autorización en pedidos, comprobantes y reportes. Migración y funciones preparadas, sin despliegue automático; ver `docs/DELIVERY-GEOGRAFICO.md`.

## 0.4.21

- **Medios de pago visibles**: en la tienda, dos opciones grandes del mismo tamaño para efectivo/transferencia y Mercado Pago con su símbolo oficial, sin desplegable. En Mostrador, una opción compacta por medio real, incluidos QR y medios personalizados, sin botones duplicados. El total se actualiza al elegir y conserva los datos de contacto y entrega.
- **Beneficio configurable por negocio**: descuento por efectivo o transferencia sobre productos, con alcance independiente para web y Mostrador. Aplica el mayor descuento de la orden, sin acumular; no reduce el envío. Desactivado por defecto para otros negocios.
- **Descuentos trazables**: cada orden nueva conserva porcentaje, base, importe y revisión de la promoción. Mostrador importa el descuento web, el ticket y WhatsApp lo detallan, y Reportes identifica operaciones y monto concedido; no reclasifica ventas anteriores ni duplica el descuento como gasto. Corrige el total de descuentos del reporte que leía un campo anterior.

## 0.4.20

- **Instaladores corregidos**: restaura la versión original de una dependencia de Rust y alinea el registro de la app. Incluye el pie de la tienda de 0.4.19, cuyos instaladores no llegaron a publicarse. La validación de versiones ahora comprueba también Cargo.lock y package-lock.json.

## 0.4.19

- **Pie de la tienda restaurado**: la página de pedidos conserva contacto, horarios, enlaces y crédito configurados. También funciona en la vista de pedido de la portada, sin duplicar el pie; la barra del carrito no tapa el crédito y el acceso flotante de WhatsApp se oculta al llegar al pie. Filtrar categorías conserva la dirección de la tienda y los enlaces del pie en subcarpetas.

## 0.4.18

- **Navegación dentro de la tienda**: `/pedir/` conserva logo, secciones del sitio, Menú activo y botón «Mi pedido» con cantidad. Enlaces compatibles con subcarpetas y menú desplegable en pantallas chicas. El carrito conserva cantidades al visitar otras secciones durante la sesión, sin guardar datos personales ni precios anteriores.
- **Editor de precio más claro**: precio final destacado, costos secundarios y candados con estado explícito. La vista previa actualiza el campo automático al modificar costos y mantiene precio/resto visibles durante la edición; explica qué cambia al fijar un precio.

- **Precio y costos bloqueados por producto/canal**: editor con importe, slider y bloqueo independiente del precio final, costo variable por unidad, gasto fijo asignado por unidad y porcentaje de comisión estimada. Etiqueta interna «Precio fijado», sin mostrarla a clientes. Historial con vigencia desde el guardado; los precios fijados reemplazan recargos y descuentos automáticos de ese producto/canal.
- **Costos históricos privados**: las nuevas órdenes de la caja conservan su desglose. Versiones de precio publicadas permiten recuperar costos de pedidos recibidos desde la web u otra caja después de un cambio. Los costos permanecen en el proyecto privado; órdenes y catálogo solo llevan una referencia. Reportes y exportación distinguen órdenes sin historial; la proyección pondera los costos por canal y descuenta el GF mensual una sola vez.
- **Perfil IT01 y calibración**: 48 mm con calibración horizontal del 88 % (contenido de 35,2 mm), sin reducir texto ni QR. Perfil manual, papel térmico 48/58/80 y papel normal A4/Carta. Preferencias locales por equipo; escala del controlador 100 %. Pendiente prueba física de IT01.
- **Escala de interfaz por equipo**: 80–125 %, accesos a 85/90/100 %, persistente y con zoom nativo de escritorio. Independiente del proyecto, la web y el formato del ticket.
- **Importar clientes CSV/Excel**: vista previa, asignación de columnas, hoja de direcciones por ID externo, múltiples direcciones y una principal por cliente. Los teléfonos compartidos conservan personas distintas; se omiten duplicados claros y filas inválidas sin reemplazar clientes previos. Se conservan compras anteriores como referencia, sin crear ventas. El checkout con identificación de clientes queda para una próxima etapa.

## 0.4.17

- **Nuevo aviso de pedidos**: grabación acústica de darbuka con palmas de 3 segundos, elegida por el dueño. Reemplaza el sonido sintetizado; está incluida en la app, funciona sin internet y las notificaciones simultáneas no superponen ni cortan el ritmo.

## 0.4.16

- **Guardado fiable de Mostrador**: altas, ediciones y eliminaciones de clientes y medios de pago activan el guardado del proyecto aunque no haya otro cambio pendiente. También cubre pedidos y el resto de los datos internos; la carga de un archivo no dispara escrituras. La instalación de una actualización se detiene si el proyecto no pudo guardarse o se canceló su guardado.
- **Más altura para el pedido**: el carrito comienza junto al aviso de prueba y aprovecha toda la altura; las pestañas ocupan el ancho del catálogo. El aviso se puede ocultar con una X y vuelve al entrar a Mostrador. Los niveles de precio ya no aparecen como categorías de platos.
- **Pedidos de mostrador y web en una cola**: «Pedidos» reúne ambas procedencias en Retiro en local / Mostrador y Delivery. Los pedidos locales también se completan como retirados o entregados y siguen disponibles en Historial.
- **Tarjetas compactas con detalle desplegable**: muestran cliente, origen, tiempo, total y estado; productos, dirección, contacto, indicaciones, pago e impresión se despliegan a pedido. Bordes, etiquetas y botones distinguen estados sin teñir la tarjeta completa. Elegir un medio de pago no equivale a un cobro acreditado.

- **Comandas sin recortes en tiqueteras**: selección local de papel de 48, 58 u 80 mm; ancho útil explícito de 40, 48 o 72 mm. Los tickets estrechos separan nombre e importe en líneas y conservan el QR dentro del ancho. El documento de impresión usa el papel seleccionado, sin depender de ventanas emergentes ni de detección automática del controlador.

- **Pie del sitio personalizable**: texto y enlace del crédito por negocio; el pie auxiliar vacío ya no agrega una franja de 36 px debajo del sitio.

- **Color del símbolo de portada**: campo independiente para definir el color del logo monocromo del hero. Sahten usa `#FAF8F5`, solicitado por el dueño.

- **Logo de navegación y portada separados**: la barra muestra el logo de la tienda y la portada permite cargar un símbolo independiente. Sahten usa el logo completo en navegación y solo la caligrafía árabe completa en el hero, del color del texto.

- **Tienda independiente**: opción en Sitio web para generar `/pedir/`, enlazable desde cualquier web propia. La portada dirige a la tienda y el catálogo conserva el mismo carrito, retiro, delivery y conexión de pedidos. La actualización del catálogo no reemplaza el diseño publicado.
- **Logo de la tienda**: cargar, previsualizar, cambiar o quitar SVG, PNG, JPG o WebP desde Sitio web. Viaja con el proyecto y la publicación; opción para usar el color del texto. No cambia la identidad de la aplicación.
- **Logo árabe completo**: el encabezado del kit de Sahten conserva los cinco signos separados del SVG entregado por el dueño.
- **WhatsApp**: símbolo vectorial de la marca en los accesos de la portada, navegación y botón flotante. Texto de productos y controles de compra más legibles.

## 0.4.15

- **Invitaciones con permisos claros**: el dueño ve campos separados de correo y rol, la explicación de los permisos elegidos y una guía de todos los roles. La invitación empieza como Vendedor / Caja, conserva los errores y evita envíos duplicados.
- **Vendedor / Caja**: nombre visible del rol de mostrador; conserva los permisos y las cuentas existentes. Dueño, Administrador, Encargado y Solo lectura mantienen sus alcances.
- **Logo completo en la app**: restaura los cinco signos del vector original en el menú lateral, la personalización y los documentos impresos.

- **SEO en subcarpetas**: los enlaces a la carta y al sitemap conservan la ruta del negocio aunque la dirección pública se cargue sin barra final.
- **Más páginas para buscadores y asistentes de IA**: «Publicar menú» genera además `/menu/` (carta completa con precios y datos estructurados Menu), `/delivery-y-retiro/`, `/catering/` y `/nuestra-historia/`, cada una con su dirección propia, migas de pan y Open Graph; el sitemap las incluye con fecha. Solo salen con la dirección pública cargada.
- **Datos estructurados más completos**: Restaurant con tipos de cocina, barrios de reparto (`areaServed`), perfiles (`sameAs`), enlace a la carta y logo; preguntas frecuentes como FAQPage idénticas a las visibles. La portada enlaza a las páginas nuevas.
- **Kit de imágenes de marca**: favicon, ícono para iPhone, manifiesto, íconos Android/maskable e imagen para compartir el link (1200×630, con medidas y texto alternativo). Se activa con *Kit de imágenes de marca* en SEO. La portada muestra la caligrafía árabe sola como logo. Incluye en `docs/brand/` los avatares y portadas para Google, Instagram y Facebook.
- **Editor del sitio**: nuevos campos de barrios de reparto, otros perfiles públicos y kit de marca.
- **Documentación para agentes**: `AGENTS.md`, `docs/SEO-GEO-AEO.md`, `docs/PROMPT-AGENTES.md`.

## 0.4.14

- **Tablero de pedidos online**: dos columnas fijas para Retiro y Delivery, con número, cliente, cantidad de productos, horario y progreso.
- **Acciones rápidas**: avanzar a preparación, listo, enviado, retirado y entregado sin abandonar el tablero.
- **Completados recientes**: sección plegable durante 30 minutos; el historial conserva todos los pedidos.
- **Sincronización de estados**: flujos diferenciados para retiro y delivery; migración de Supabase requerida y aplicada para la instalación actual.
- **Adaptabilidad**: pantalla estrecha con selector Retiro/Delivery y mejoras de estilos compatibles con el tema existente.

## 0.4.13

- **Sincronización visible**: muestra la etapa de datos, fotos y guardado, con barra y contador real de fotos, fin o error. Cubre sincronizar proyecto, abrir desde nube y publicar menú.
- **Buscadores y enlaces compartidos**: configuración por negocio para título, descripción, dirección pública y datos del restaurante; publicación con contenido HTML legible sin JavaScript, datos estructurados, Open Graph, robots y sitemap. La carta aparece sin esperar a Mercado Pago.

- **Actualizaciones al iniciar**: comprueba en cada apertura y ofrece Actualizar o Más tarde. Si no hay conexión o novedades no interrumpe.
- **Fotos web más livianas**: genera una copia WebP al sincronizar el menú (JPEG como alternativa), sin reemplazar las fotos originales del proyecto. Limita productos a 800 px y portada/historia a 1600 px, sin ampliar fotos pequeñas; conserva la copia más liviana.
- **Publicación de fotos**: conserva referencias válidas de la misma tienda y bloquea referencias incompletas o de otras tiendas antes de reemplazar el menú.

## 0.4.12

- **Ticket completo de reseñas**: el pie incluye el logo de Google en blanco y negro junto al texto y el QR del negocio. El logo está incluido en la app y se imprime sin conexión.
- Conserva las mejoras de Mostrador, Pedidos online y papel de 48/58 mm de 0.4.11. Activá el pie de reseñas en Ajustes → Negocio → Personalización y usá Previsualizar comanda para comprobarlo antes de imprimir.

## 0.4.11

- **Pedidos online**: reemplaza Delivery, incluye retiro y envío con filtros Todos / Retiro / Delivery y contadores compartidos. Los pedidos creados en mostrador siguen en el historial.
- **Reseñas en el ticket**: opción por negocio con texto editable y QR de Google generado sin internet. Se configura junto al logo para impresión.

- **Mostrador en lista o grilla**: ambas vistas comparten búsqueda por nombre o categoría y conservan el pedido y los filtros. La elección se recuerda en cada equipo.
- **Lectura más clara**: buscador con etiqueta y borde destacado, contador de resultados, nombres y precios más grandes; en lista los nombres largos se muestran completos.
- **Comandas sin pop-ups**: la impresión prepara un documento aislado dentro de la app, espera al logo y abre el diálogo del sistema sin ventanas emergentes.
- **Papel de 48 y 58 mm**: texto negro y mayor tamaño; en 48 mm los importes de los productos pasan a su propia línea para dejar espacio a los nombres. Elegí el papel correspondiente en el controlador de la impresora.

## 0.4.10

- Checkout Pro de Mercado Pago con cuenta independiente por negocio, configurada desde Tienda online y delivery. Claves cifradas en el servidor y permisos de dueño o administrador.
- La web recalcula el total y el envío antes de crear el pago. Confirma la acreditación con Mercado Pago y crea un solo pedido cuando se cobra el total.
- Pagos de prueba separados de las ventas reales. Seguimiento de rechazos, pagos incompletos, reembolsos, disputas y cobros excedentes.
- Los pedidos de la app reciben actualizaciones del estado de pago, con respaldo por consulta periódica.

## 0.4.9

- **Menú retráctil**: se puede plegar y desplegar; recuerda la elección en cada equipo y se compacta en ventanas pequeñas. En el teléfono, el botón abre todas las secciones con teclado y foco controlado.
- **Mostrador en pantallas pequeñas**: el pedido desplaza productos y datos juntos; total y cobro conservan su espacio. En ventanas estrechas se abre desde «Ver pedido», sin cerrarse automáticamente.
- **Ventana de escritorio**: adapta su tamaño inicial al área útil y a la escala del monitor, y permite reducir la ventana hasta 640 × 480 cuando hay espacio.
- **Web adaptable**: el encabezado conserva el acceso al pedido y agrupa las secciones en un menú desplegable. El formulario tiene etiquetas, cierre y foco accesibles; el envío conserva su espacio también con teclado móvil.
- **Marca y contraste**: los botones eligen texto claro u oscuro según los colores configurados por cada negocio.

## 0.4.8

- **Fotos en la nube**: Sincronizar menú sube las fotos de productos, categorías, portada e historia a Supabase Storage. El menú usa direcciones versionadas para mostrar las fotos nuevas sin volver a subir la carpeta.
- **Publicación automática opcional**: en Nube y usuarios se puede activar «Actualizar fotos automáticamente en la web». Guarda primero el archivo local y publica el menú completo; informa pendientes y errores, reintenta al volver internet y permite reintentar manualmente.
- **Fotos entre equipos**: el proyecto en la nube guarda referencias y al abrirlo se descargan las fotos dentro del .sahten, para conservarlas sin internet. Las fotos cambiadas o quitadas también cuentan como cambios del proyecto.
- **Configuración necesaria**: ejecutar supabase/photos.sql después del esquema existente y volver a publicar la web una vez. El bucket es público y solo el dueño o administrador de la tienda puede subir fotos.

## 0.4.7

- **La vista previa muestra lo que tenés en la app.** Con la nube conectada, la vista previa (y «Abrir en el navegador») bajaba el menú ya publicado y lo ponía encima: por eso lo que importabas o escribías en «Sitio web» no se veía. Ahora la vista previa usa solo lo local y no puede enviar pedidos de verdad.
- **Fotos más fáciles**: ahora hay una sola forma de cargarlas, en todos lados. Tocá la miniatura (o arrastrá una imagen encima) en **Menú Online**, **Menú**, **Costo Receta** y en la **Receta**, y la foto se actualiza en todas las pantallas. La × quita la foto.
- **Menú Online**: cada producto tiene los botones «Receta» (abre la receta para editar nombre, categoría, ingredientes y foto) y «Precio» (salta al Menú con ese producto buscado).
- **Fotos de categoría**: cada categoría de Menú Online tiene su foto. Se usa en las tarjetas de «Pedir online» de la web; si no tiene, se usa la foto de uno de sus productos. Hay que volver a publicar la carpeta para que se suban.
- **Sitio web**: las fotos de portada e historia usan el mismo selector (con arrastrar y soltar).

## 0.4.6

- **Vista remota en vivo**: ahora hay un aviso fijo arriba con «Salir de la vista remota», que vuelve a la lista de proyectos (antes no había forma de salir).
- **Aviso de actualización**: ventana más ancha, con las novedades con formato y barra de desplazamiento (antes se veía el texto sin formato).
- **Notas de la Release**: un renglón por cambio (título y primera frase) con enlace al detalle en el CHANGELOG.
- **Menú publicado (web)**: la barra de categorías quedaba despegada del borde superior; ahora queda pegada justo debajo de la barra del sitio, que además se mantiene fija al bajar.
- **Web del menú: «Pedir online» en su propia vista**: el inicio ya no trae toda la carta; muestra una tarjeta por categoría (con su cantidad de productos) y un botón «Pedir online». La carta completa con categorías y carrito se abre aparte (`#pedido`, o `#pedido/Categoría` para ir directo a una), y «Atrás» vuelve al inicio. Sin el sitio activado, la página sigue siendo la carta de siempre.
- **Editor del sitio web**: con el sitio apagado (el estado inicial) la vista previa mostraba solo el menú y lo que se escribía no se veía. Ahora la vista previa del editor siempre muestra el sitio, con un aviso de que mientras esté apagado se publica solo el menú.

## 0.4.5

- **Menú Online**: «Ver vista previa» abre la página publicada dentro de la app (celular / escritorio). Antes «Vista previa en pestaña» no hacía nada en la app de escritorio (faltaba un permiso y el error se perdía). «Abrir en el navegador» sigue disponible y ahora avisa si falla.
- **Cada tienda con su marca**: al abrir otro proyecto se vuelven a leer su nombre, logo y colores (antes se quedaba la marca del primero). La pestaña, el color del navegador y el nombre de la tienda en Supabase siguen la marca.
- **Usuario en la barra superior**: muestra la tienda activa (nombre y color) y la cuenta. La tienda se configura una sola vez (se puede pegar un código de conexión) y después solo se pide email y contraseña; «Cerrar sesión» conserva la conexión; «Olvidé mi contraseña».
- **Navegación**: menú lateral, barra inferior y cajón del celular salen de las mismas secciones (el cajón ahora incluye Mostrador, Menú Online, Reportes y Nube y usuarios). Enlaces reales con teclado y lector de pantalla, sección activa marcada, y URL por sección (`#/menuonline`) con botón Atrás.
- **Barra superior de escritorio**: Guardar y un menú «Archivo» (Abrir, Exportar a CSV, Recalcular precios).
- **Accesibilidad**: foco visible, zonas táctiles de 44 px, texto mínimo de 12 px, «Saltar al contenido», respeto de «reducir movimiento».
- **Avisos y confirmaciones propios** (no bloquean y se ven igual en escritorio, web y celular); una acción que falla ya no queda muda.
- **Protección del menú publicado**: «Sincronizar menú» siempre pide doble confirmación (cuántos productos se publican y cuántos hay publicados ahora; después «¿Seguro?», avisando si el menú nuevo tiene menos productos). Un proyecto sin productos nunca se publica (evita pisar el menú desde una PC con un proyecto vacío).
- **«Abrir proyecto de la nube…»**: la lista de proyectos se armaba y se borraba al instante, así que nunca aparecía nada. Ahora se ve la lista y «Abrir» carga el proyecto elegido.
- **Releases de GitHub**: las notas de cada versión salen de este archivo.
- Documentación: `docs/AUDITORIA-UX.md` y `docs/SISTEMA-DISENO.md`.

## 0.4.4

- **Corrección al eliminar proyectos**: al elegir «Borrar el archivo…», el cuadro para escribir el nombre quedaba detrás del anterior y la pantalla se oscurecía sin poder continuar.
- **Actualizaciones en las notificaciones 🔔**: al abrir la app de escritorio, si hay una versión nueva queda un aviso con el botón «Actualizar ahora» (ya no interrumpe con un cuadro). Los avisos de la app no dependen del proyecto abierto.
- **Ajustes reorganizado** en tres grupos: **Negocio** (marca y apariencia, canales, niveles de ganancia, tienda online y delivery), **Proyecto** (archivo y proyectos, respaldos e importación, zona peligrosa) y **Esta app** (versión y actualizaciones, ayuda y tour).

## 0.4.3

- **Sitio web por módulos** (Menú Online › Sitio web): portada, favoritos, menú, cómo funciona, historia, cinta de texto, reseñas, catering, delivery, preguntas frecuentes y contacto. Cada sección se enciende, se mueve y se edita, con vista previa real al lado y fotos para portada e historia. Página publicada rediseñada. Descripción corta por producto.
- **Proyectos**: la app entra directo al último proyecto; pantalla de proyectos tipo perfiles; bienvenida más simple; eliminar proyectos (quitar de la lista o borrar el archivo).

## 0.4.2

- **Menú Online rediseñado** en una sola pantalla: estado de publicación (sin publicar / al día / cambios sin publicar / falta completar), lista agrupada por categoría con interruptores, arrastrar para ordenar, fotos, avisos por producto (precio $0, sin categoría, sin foto), filtros y búsqueda, ajustes plegables y **vista previa del celular en vivo**.
- Corrección: la columna Precio del Menú Online mostraba $0 en todos los productos; ahora muestra el precio que se publica. «Productos visibles» ahora cuenta lo que realmente sale (respeta las categorías ocultas).
- Mostrador: cobra el precio con el descuento del canal, igual que el panel Menú.
- Demo: el canal WhatsApp no tiene recargo (mismo precio que Mostrador) y el menú ya trae título y WhatsApp de ejemplo.

## 0.4.1

- **Sin datos reales en el repositorio**: el negocio de ejemplo, los archivos de prueba, el baseline, la carpeta `reference/` y los valores por defecto (dirección, coordenadas, teléfono) ahora son ficticios. Se quitaron las referencias antiguas v2.

- Cambio de numeración: la versión pasa a ser **0.4.1** (reemplaza a 4.0.x) y se muestra en la app («Beta v0.4.1») desde una única fuente: `APP_VERSION`. Cambia a mano en cada versión (package.json, tauri.conf.json, Cargo.toml, schema.js; un test verifica que coincidan).
- Proyecto de ejemplo nuevo: **pizzería ficticia** con 6 productos, ingredientes, envases, stock, gastos fijos, canales y proyección (`scripts/pizzeria-data.mjs`, `npm run demo`).
- **Tour guiado**: se abre solo en el ejemplo y se puede repetir en Ajustes › Archivo y respaldo › «Tour guiado», también con tus propios datos.

- Abrir un `.json` de versiones anteriores lo convierte en proyecto y **pide enseguida dónde guardarlo** (ya no queda «sin guardar»).
- Ajustes › Archivo y respaldo: «Dónde está guardado» (ruta, mostrar en carpeta, cambiar ubicación), «Carpeta de proyectos» (escritorio) e «Importar datos» (como proyecto nuevo, o reemplazando los del proyecto abierto con respaldo previo).
- El indicador «Sin guardar» ahora se puede tocar para guardar.

## 4.0.0 — Fase D: instaladores de escritorio (Tauri) y web/PWA

- **Sin CDN**: Chart.js, Leaflet, SheetJS y las fuentes DM Sans / DM Mono van empaquetadas (Leaflet y SheetJS se cargan al primer uso). El build no pide nada a servidores externos.
  El mapa (OpenStreetMap) y la búsqueda de direcciones (Nominatim) siguen necesitando internet: la app avisa y se puede cargar el envío a mano.
- **Tauri** (`src-tauri/`): ventana nativa, plugins `fs`, `dialog`, `store`, `updater`, `process`, `opener`. Abrir/guardar `.sahten` con los diálogos del sistema, guardado atómico
  (temporal + renombrado), respaldos **junto al proyecto** (`.<nombre>.backup-…sahten`), configuración de la app en el store de Tauri, descargas (CSV, ZIP) con «Guardar como»,
  enlaces y WhatsApp en el navegador del sistema, vista previa y carpeta del menú publicado.
- **Asociación de archivos** `.sahten` (doble clic abre el proyecto; una sola ventana).
- **Actualizaciones automáticas** con el updater de Tauri + GitHub Releases (firmadas con clave propia). Botón «Buscar actualizaciones» en Ajustes › Archivo y respaldo.
- **CI**: `ci.yml` (tests + builds) y `release.yml` (`tauri-apps/tauri-action`: macOS universal `.dmg` + Windows `.msi`/`.exe`, borrador de Release con `latest.json`). Firma de Apple opcional.
- **PWA**: manifiesto, íconos y service worker (la web abre sin internet), mismo código.
- [docs/INSTALACION.md](docs/INSTALACION.md): avisos de Gatekeeper y SmartScreen y cómo abrirla igual, firma opcional (USD 99/año), publicar versiones.
- Menú publicado: los mensajes de WhatsApp ya **no llevan emojis** (`wa.me` los convertía en «�» al redirigir; verificado con un redirect real). Con el menú en vivo, solo se muestran
  las fotos que existen en la carpeta publicada; si una foto no carga, se muestra la inicial del producto.
- Íconos de la app regenerados (logo más grande, legible en 32 px), `.ico` con 6 tamaños, `.icns`, PNG y PWA (maskable).
- QA final: checklist automatizado ([docs/QA.md](docs/QA.md)) y modo oscuro verificado en todos los paneles.
- Tests: 272.

## 4.0.0-alpha.3 — Fase C: online opcional por proyecto (costo $0)

- **Publicar menú** (sin backend): carpeta `index.html` + `menu.json` + imágenes optimizadas (hasta 800 px, JPEG), lista para Cloudflare Pages,
  GitHub Pages o Netlify ([docs/PUBLICAR.md](docs/PUBLICAR.md)). El pedido sale por `wa.me/<número>` con detalle, total, envío por zona y datos del cliente.
  `menu.json` no lleva costos, márgenes ni datos de clientes. La web nueva reemplaza a `Sahten Menu v2.html` (queda en `reference/`).
- **Delivery por zonas compartido** (`src/core/delivery.js`): el Mostrador, el menú publicado y la web usan la misma cuenta (círculo/polígono, envío gratis por monto, mínimo de pedido).
- **Supabase opcional** (`supabase/schema.sql`, [docs/SUPABASE.md](docs/SUPABASE.md)): tablas `stores`, `menus`, `orders` (C.2) y `projects`, `project_ops`, `project_members`,
  `project_invites`, `audit_log` (C.3), con RLS. Probado contra Postgres real (PGlite): visitante anónimo solo lee el menú y crea pedidos;
  los costos solo se leen con funciones que verifican el rol.
- **App**: conectar proyecto (URL, anon key, slug, cuenta), sincronizar menú, pedidos entrantes por Realtime en Mostrador › Delivery con notificación
  (con respaldo por consulta periódica) y el estado del pedido vuelve a la nube. Si la web no tiene conexión, se lo avisa al cliente.
- **Sincronización**: local primero (el `.sahten` siempre se guarda), cola offline con reintentos, conflictos por versión con aviso (mía / de la nube).
- **Roles**: dueño, administrador, encargado (sin costos), cajero, solo lectura. Pantalla «Nube y usuarios»: invitaciones por email, cambio de rol,
  auditoría y vista remota de solo lectura para el dueño.
- **Build sin online**: `SAHTEN_ONLINE=false npm run build` deshabilita la UI de conexión («No disponible en esta versión»). El formato `.sahten` es el mismo.
- **Keep-alive**: GitHub Action diaria para que Supabase gratis no se pause; alternativa Cloudflare D1 + Workers documentada.
- Arreglo: al abrir un proyecto, el menú online y los reportes volvían sin sus valores de fábrica.
- Tests: 236.

## 4.0.0-alpha.2 — Fase B: un archivo por proyecto (`.sahten`)

- **Formato `.sahten`** (JSON, esquema 2): `project`, `settings`, `catalog`, `costs`, `channels`, `stock`, `sales`, `projections`, `online`, `images`, `ui`.
  Ver [docs/FORMATO-SAHTEN.md](docs/FORMATO-SAHTEN.md).
- **`migrate(data)`**: abre `.sahten` de cualquier esquema, el JSON de `collectState()` de v2/v3 y los `Proyeccion_*.json`.
- **Mismo formato con o sin online**: lo que esta versión no conoce (p. ej. `online.supabase`) se conserva al guardar.
- **Sin `localStorage` para datos del negocio**: pedidos, clientes, menú online, tienda, reportes, notificaciones, imágenes (antes IndexedDB) y
  personalización viven en el proyecto. Se reemplazó el selector de «proyectos» (espacios de trabajo) por Abrir / Recientes / Nuevo / Duplicar / Exportar copia.
- **Guardado automático** con espera de 2 s, solo si cambió el contenido, y escritura atómica; indicador «Guardando… / Guardado hace X s / Error».
  File System Access API en Chrome/Edge; descarga e importación manual en el resto.
- **Respaldos**: diario (`.<nombre>.backup-AAAA-MM-DD.sahten`), previo a estrategia/importación (`.pre-estrategia.sahten`) y previo a restaurar.
  Reemplazan el respaldo de estrategia en `localStorage`. Ajustes › Archivo y respaldo: restaurar respaldo de ayer y deshacer la última estrategia, con resumen de diferencias.
- Arranque sin proyecto: pantalla de bienvenida (abrir, nuevo, ejemplo, recientes). «Nuevo» dispara el asistente de configuración.
- **Corrección de v3 — los combos no sobrevivían a guardar/cargar.** Las filas «Pizza Muzzarella x4» / «Pizza Napolitana 1/2» perdían su cantidad: el costo daba 0 en la
  primera carga y otro valor en la segunda (los productos «Tabla para…» cambiaban de precio). Ahora la fracción se convierte a cantidad al migrar.
- **Proyecto de ejemplo consistente** (`npm run demo`): se parte del demo de v3, se aplican las recetas del Excel y se repite guardar → cargar hasta
  un punto fijo. Las recetas del Excel ya no se aplican «solas» en la primera edición (movían 18 precios del demo).
- Tests: 140+ (formato, migraciones, sesión, respaldos, restauración idéntica byte a byte, app real con el proyecto como archivo).

## 4.0.0-alpha.1 — Fase A: base técnica (sin cambios de comportamiento)

- Vite + `src/`: el HTML/CSS de v3 se conservan; la lógica sale de a poco de `src/legacy/`.
- `src/core/` (cálculo puro): `costs`, `gf` (incluye control mensual), `pricing`, `projection`, `menuEngineering`, `stock`.
- **`computeProjection()` única.** La pantalla de Proyección, el snapshot, el CSV y el PDF ya no repiten la cuenta.
  Antes de calcular normaliza la distribución de canales, así el snapshot y el CSV no dependen de haber abierto la pantalla.
- **Estado único del proyecto.** Las globales de v3 son accesores sobre `state`. Comisión global y dólar viven en el estado
  (antes se leían de inputs del DOM).
- **Registro de módulos con eventos** (`onPanelShow`, `afterRender`, `beforeRender`, `around`, `onDataChanged`) en lugar de los
  wrappers en cadena sobre `showPanel`, `renderDashboard`, `renderProyeccion`, `renderMostrador`, `renderRecipeBody`,
  `renderStock`, `renderProductos`, `renderCostReceta`, `mkChart` y `mostSetTab`.
- i18n mínimo (`t()`, es-AR) para los textos del núcleo.
- Tests con Vitest (95): baseline de precios idéntico a v3 en 6 escenarios, GF mensual, costos, combos, precios, proyección,
  stock, asistente de estrategia y eventos.

- Propuesta: sincronización de escritorios por señal Realtime de versión, sin replicar JSON de proyecto y con fallback periódico.
