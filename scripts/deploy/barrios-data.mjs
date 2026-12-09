// Páginas de zona de servicio por barrio (/delivery-y-retiro/<slug>/): contenido editorial de cada barrio.
//
// Decisión del dueño (08/12/2026): los siete barrios de una vez, cada página con su propio concepto y orden de secciones
// según la competencia de ese barrio (docs/SEO-GEO-AEO.md, «Páginas de barrio»). No es una plantilla con el nombre cambiado:
// la regla anti «páginas puerta» de Google castiga eso, y tests/barrios-pages.test.js lo controla (similitud < 0,5).
//
// Qué NO va acá (sale del menú publicado al armar el deploy, nunca escrito a mano):
//  - productos, precios, fotos y descripciones (menu.products + productDescriptions);
//  - horarios (calendarios vigentes), dirección y WhatsApp del local;
//  - beneficio por medio de pago (solo si está activo en menu.payments);
//  - historia de la familia y datos del catering (menu.site.historia / menu.site.catering).
// Tampoco van tarifas ni mínimos de envío (decisión del dueño, 28/11/2026): dependen de la dirección.
// Distancias y polígonos: scripts/deploy/barrios-geo.json (OpenStreetMap, 08/12/2026), en línea recta.
//
// Migración prevista: este archivo es JSON puro a propósito (sin funciones ni expresiones regulares) para pasarlo
// después al editor de la app (Menú Online › Sitio web › Zonas) como `site.barrios`, igual que las demás páginas.
// Hasta entonces, los cambios de texto se hacen acá y se publican con el deploy.
//
// Marcadores que resuelve scripts/deploy/barrios-pages.mjs. Si un marcador queda vacío (por ejemplo, el beneficio
// no está activo o un plato salió de la carta), la pregunta o el párrafo que lo usa no se publica:
//   {{barrio}} {{partido}} {{min}} {{mediana}} {{max}} {{radio}} {{rumbo}} {{direccion}} {{whatsapp}} {{metodos}}
//   {{beneficio}} {{catering_zona}} {{catering_anticipacion}} {{catering_horas}} {{lista:<grupo>}} {{desc:<id de producto>}}
// {{catering_horas}} sale del mismo dato publicado que {{catering_anticipacion}} («Mínimo 48 horas de anticipación» → «48 h»),
// para conservar la redacción de los pasos que aprobó el dueño sin escribir la cifra a mano.
// Grupos: `ids` (en ese orden) y/o `nombre` (el nombre del producto contiene alguna de esas palabras, sin tildes).
// `requiere`: ids (o grupos) que tienen que estar en la carta para usar `h1`, `descripcion`, `respuesta` y `concepto`; si falta
// alguno se usan `h1Base`, `descripcionBase`, `respuestaBase` y `conceptoBase` (o los mismos, si no hay versión base), que no nombran platos.
// Cobertura: la zona la decide el RECORRIDO desde el local (src/core/delivery.js), no la línea recta. Ninguna página afirma
// que «todo el barrio» está cubierto; las distancias en línea recta se rotulan como tales.
// `botonPrincipal`: «Pedí ahora» en los barrios cercanos; «Validá tu dirección y pedí» en Martínez y Belgrano, los más lejanos
// (decisión del dueño, 08/12/2026). Debajo va siempre el aviso chico de dirección, envío y mínimo, sin cifras.
// `imagenPrincipal`: foto de la sección principal, tomada del menú al armar: `producto` (id; si no existe o no tiene foto,
// la sección va sin imagen) o `sitio` (images.<clave> del sitio publicado). Nunca las fotos protegidas del banner ni de Catering.
// `resenas` y `fotos`: vacíos hasta que el dueño cargue datos reales del barrio; mientras tanto, la sección no se ve.

export const BARRIOS = [
  {
    slug: 'vicente-lopez',
    botonPrincipal: 'Pedí ahora',
    imagenPrincipal: { sitio: 'historia' },
    nombre: 'Vicente López',
    concepto: 'Pedido directo y retiro',
    acento: 'verde',
    h1: 'Comida árabe en Vicente López: pedí directo o retirá en el local',
    descripcion: 'Pedí comida árabe siria directo a SAHTEN en Vicente López: retiro en el local de Roca 1489 o delivery a tu casa. Validá tu dirección en la tienda.',
    respuesta: 'Sí, hacemos delivery de comida árabe en Vicente López, y como el local está en el barrio, también podés pasar a retirar tu pedido.',
    accionSecundaria: { texto: 'Cómo llegar al local', destino: 'como-llegar' },
    secciones: ['respuesta', 'pedido-directo', 'retiro', 'mapa', 'horarios', 'faq', 'resenas', 'vecinos'],
    textos: {
      'pedido-directo': {
        titulo: 'Pedí directo en nuestra tienda',
        intro: 'La tienda online es nuestra: el pedido llega directo a la cocina de Roca 1489.',
        opciones: [
          { titulo: 'Retiro en el local', texto: 'Elegí «Retiro en local» al armar el pedido y pasá a buscarlo dentro del horario de apertura y retiro.' },
          { titulo: 'Delivery en Vicente López', texto: 'Cargá tu dirección: la tienda confirma la cobertura y te muestra el costo de envío y el mínimo antes de pagar.' },
        ],
        pasos: ['Elegí tus platos en la carta online.', 'Elegí retiro en el local o delivery con tu dirección.', 'Elegí cómo pagar ({{metodos}}) y confirmá.'],
      },
      retiro: { titulo: 'Retirá en el local', texto: 'Estamos en {{direccion}}. Mientras armás el pedido te avisamos si el retiro está disponible en ese horario.' },
    },
    faq: [
      { q: '¿Hacen delivery en Vicente López?', a: 'Sí: el local está en el barrio y su punto más lejano queda a {{max}} en línea recta. La tienda confirma la cobertura con tu dirección y el recorrido.' },
      { q: '¿Puedo retirar el pedido en el local?', a: 'Sí. Al armar el pedido elegí «Retiro en local» y pasá por {{direccion}} dentro del horario de apertura y retiro.' },
      { q: '¿Hay algún beneficio si pago en efectivo o transferencia?', a: '{{beneficio}}' },
      { q: '¿Cómo puedo pagar un pedido online?', a: 'En la tienda online podés pagar con {{metodos}}. Elegís el medio al confirmar el pedido.' },
    ],
    resenas: [],
    fotos: [],
  },
  {
    slug: 'florida',
    botonPrincipal: 'Pedí ahora',
    imagenPrincipal: { producto: 'shawarma_carne' },
    nombre: 'Florida',
    concepto: 'El barrio más cerca',
    acento: 'crema',
    h1: 'Comida árabe con delivery en Florida, el barrio vecino del local',
    descripcion: 'SAHTEN reparte comida árabe en Florida desde Gral. Julio A. Roca 1489, a metros de Av. Maipú. Mirá en el mapa tu distancia y validá tu dirección.',
    // «A metros de Av. Maipú»: dato confirmado por el dueño el 08/12/2026. Solo se usa en Florida.
    respuesta: 'Sí, hacemos delivery de comida árabe en Florida. Estamos en Gral. Julio A. Roca 1489, a metros de Av. Maipú, muy cerca del barrio: también podés pasar a retirar.',
    accionSecundaria: { texto: 'Ver el mapa', destino: 'mapa' },
    // Dato de la investigación del 08/12/2026 (misma grilla de puntos que barrios-geo.json).
    menosDe2KmPct: 88,
    secciones: ['respuesta', 'mapa', 'retiro', 'horarios', 'faq', 'vecinos', 'resenas'],
    textos: {
      mapa: { titulo: 'Qué tan cerca estás', variante: 'grande' },
      retiro: { titulo: 'Si estás cerca, pasá a buscarlo', texto: 'El local queda en {{direccion}}. Elegí «Retiro en local» en la tienda y pasá dentro del horario de apertura y retiro.' },
    },
    faq: [
      { q: '¿A qué distancia está Florida del local?', a: 'El punto más lejano de Florida está a {{max}} en línea recta y la mitad del barrio, a menos de {{mediana}}.' },
      { q: '¿Florida es parte de Vicente López?', a: 'Sí: Florida es una localidad del partido de {{partido}}, el mismo partido donde está el local.' },
      { q: '¿Por qué la tienda me pide la dirección exacta?', a: 'Porque el costo de envío y el mínimo se calculan con el recorrido real hasta tu casa, no con la distancia en línea recta del mapa.' },
      { q: '¿Puedo pedir online y pasar a buscarlo?', a: 'Sí. Elegí «Retiro en local» en la tienda y pasá por {{direccion}} cuando el pedido esté listo, dentro del horario de retiro.' },
    ],
    resenas: [],
    fotos: [],
  },
  {
    slug: 'olivos',
    botonPrincipal: 'Pedí ahora',
    imagenPrincipal: { producto: 'p1779299917243' },
    nombre: 'Olivos',
    concepto: 'Shawarma y combos',
    acento: 'naranja',
    h1: 'Shawarma y comida árabe con delivery en Olivos',
    descripcion: 'Shawarmas, combos y comida árabe siria con delivery en Olivos desde Vicente López. Mirá la carta con fotos y precios, y validá tu dirección.',
    h1Base: 'Comida árabe con delivery en Olivos',
    descripcionBase: 'Comida árabe siria con delivery en Olivos desde nuestro local de Vicente López. Mirá la carta y validá tu dirección en la tienda online.',
    requiere: { grupos: ['shawarmas'] },
    respuesta: 'Sí, hacemos delivery de comida árabe en Olivos: los shawarmas, los combos y el resto de la carta salen de nuestro local de Vicente López.',
    respuestaBase: 'Sí, hacemos delivery de comida árabe en Olivos desde nuestro local de Vicente López.',
    conceptoBase: 'Delivery en Olivos',
    accionSecundaria: { texto: 'Ver shawarmas y combos', destino: 'grilla' },
    grupos: {
      shawarmas: { nombre: ['shawarma'], max: 8 },
      combos: { nombre: ['promo', 'combo'], max: 6 },
    },
    secciones: ['respuesta', 'grilla', 'mapa', 'horarios', 'faq', 'resenas', 'vecinos'],
    textos: {
      grilla: {
        titulo: 'Shawarmas y combos de la carta',
        intro: 'Precios de la carta online al publicar esta página. La tienda muestra siempre el precio vigente.',
        bloques: [{ titulo: 'Shawarmas', grupo: 'shawarmas' }, { titulo: 'Combos y promos', grupo: 'combos' }],
      },
      mapa: { titulo: 'De Vicente López a Olivos', variante: 'lateral' },
    },
    faq: [
      { q: '¿Qué shawarmas puedo pedir en Olivos?', a: 'Los que están hoy en la carta: {{lista:shawarmas}}. Todos se piden desde la tienda online.' },
      { q: '¿Tienen combos o promos?', a: 'Sí, en la carta hay {{lista:combos}}. Las promociones vigentes aparecen en la tienda al armar el pedido.' },
      { q: '¿Desde dónde sale el delivery a Olivos?', a: 'Desde nuestro local de {{direccion}}. El punto más cercano de Olivos está a {{min}} en línea recta y el más lejano a {{max}}.' },
    ],
    resenas: [],
    fotos: [],
  },
  {
    slug: 'la-lucila',
    botonPrincipal: 'Pedí ahora',
    imagenPrincipal: { producto: 'fatay' },
    nombre: 'La Lucila',
    concepto: 'Casera y para llevar',
    acento: 'papel',
    h1: 'Comida árabe casera para llevar en La Lucila',
    descripcion: 'Recetas familiares sirias para llevar en La Lucila: delivery desde Vicente López o retiro en Roca 1489. Conocé la historia y validá tu dirección.',
    respuesta: 'Sí, hacemos delivery de comida árabe en La Lucila. Cocinamos las recetas de nuestra familia en Vicente López y te las llevamos, o las retirás en el local.',
    accionSecundaria: { texto: 'Leé nuestra historia', destino: 'historia' },
    grupos: {
      'para-llevar': { ids: ['fatay', 'p1779467294622', 'kibbe_peq', 'pan_arabe', 'torta_de_chocolate'], max: 5 },
    },
    secciones: ['respuesta', 'historia', 'para-llevar', 'retiro', 'mapa', 'faq', 'vecinos', 'resenas'],
    textos: {
      // Resumen propio, sin nombres de la familia (pedido del dueño, 08/12/2026); la historia completa está en /nuestra-historia/.
      historia: {
        titulo: 'Recetas de familia',
        parrafos: [
          'Sahten nació en familia, con las ganas de compartir recetas sirias heredadas.',
          'Hoy las seguimos preparando en nuestra cocina de Vicente López, para que lleguen a tu mesa.',
        ],
        enlace: 'Leé nuestra historia',
        fotoAlt: 'Foto de familia de Sahten',
      },
      'para-llevar': { titulo: 'Para llevar a casa', intro: 'Algunos platos de la carta, con la descripción que publicamos en la tienda.', grupo: 'para-llevar' },
      retiro: { titulo: 'Encargá y pasá a buscarlo', texto: 'Armá el pedido online, elegí «Retiro en local» y pasá por {{direccion}} dentro del horario de apertura y retiro.' },
    },
    faq: [
      { q: '¿De quién son las recetas?', a: 'De nuestra familia: son recetas sirias heredadas que hoy preparamos en la cocina de Vicente López. La historia completa está en «Nuestra historia».' },
      { q: '¿Llegan hasta La Lucila?', a: 'Sí. La Lucila queda entre {{min}} y {{max}} del local en línea recta. La tienda confirma la cobertura con tu dirección y el recorrido.' },
      { q: '¿Qué platos se llevan bien para comer en casa?', a: 'En la carta hay, por ejemplo, {{lista:para-llevar}}. Los ves con su descripción en la tienda.' },
    ],
    resenas: [],
    fotos: [],
  },
  {
    slug: 'martinez',
    botonPrincipal: 'Validá tu dirección y pedí',
    imagenPrincipal: { producto: 'tabla_celebrar' },
    nombre: 'Martínez',
    concepto: 'Para reunir',
    acento: 'verde-naranja',
    h1: 'Comida árabe en Martínez: tablas para compartir y catering para eventos',
    descripcion: 'Comida árabe en Martínez: tablas para compartir y catering para eventos con {{catering_horas}} de anticipación. La cobertura depende del recorrido: validá tu dirección.',
    h1Base: 'Comida árabe en Martínez: delivery y catering para eventos',
    descripcionBase: 'Catering de comida árabe en Martínez con {{catering_horas}} de anticipación. Delivery según el recorrido desde el local: validá tu dirección en la tienda.',
    requiere: { grupos: ['tablas'] },
    respuesta: 'Sí, hacemos delivery de comida árabe en Martínez. La cobertura depende del recorrido desde el local: validá tu dirección para confirmar que llegamos a la tuya.',
    grupos: {
      tablas: { ids: ['tabla_celebrar', 'tabla_compartir', 'p1779997050112', 'p1779997171373', 'arabe_clasico'], nombre: ['tabla'], max: 6 },
    },
    secciones: ['respuesta', 'dos-caminos', 'tablas', 'mapa', 'horarios', 'faq', 'resenas', 'vecinos'],
    textos: {
      // «Dos caminos» (elegido por el dueño el 08/12/2026): juntada en casa o evento, lado a lado.
      'dos-caminos': {
        juntada: { pregunta: '¿Una juntada en casa?', titulo: 'Tablas y combos para compartir', texto: 'Pedilas en la tienda: delivery o retiro en Roca 1489.', boton: 'Ver tablas' },
        evento: {
          pregunta: '¿Un evento?', titulo: 'Catering con mesa árabe',
          pasos: [
            'Escribinos por WhatsApp: fecha, cantidad de personas y dirección.',
            'Hacelo con {{catering_horas}} de anticipación.',
            'Te respondemos por WhatsApp para armar la mesa.',
          ],
          boton: 'Consultar por WhatsApp', enlace: 'Más sobre el catering',
        },
      },
      tablas: { titulo: 'Tablas y combos para compartir', intro: 'Precios de la carta online al publicar esta página. La tienda muestra siempre el precio vigente.', grupo: 'tablas' },
    },
    faq: [
      { q: '¿Hacen catering en Martínez?', a: 'Sí. El catering cubre {{catering_zona}}; Martínez está en el partido de {{partido}}, en Zona Norte. Consultanos por WhatsApp.' },
      { q: '¿Con cuánta anticipación hay que pedir el catering?', a: '{{catering_anticipacion}}. Para un pedido del día, usá la tienda online.' },
      { q: '¿Qué tablas hay para compartir?', a: 'En la carta hay {{lista:tablas}}. Las ves con foto y precio en la tienda.' },
      { q: '¿Llega el delivery a mi casa en Martínez?', a: 'Depende del recorrido desde el local, no de la distancia en línea recta: Martínez queda entre {{min}} y {{max}} en línea recta, y por calle el camino es más largo. Validá tu dirección en la tienda para confirmar que llegamos a la tuya.' },
    ],
    resenas: [],
    fotos: [],
  },
  {
    slug: 'nunez',
    botonPrincipal: 'Pedí ahora',
    imagenPrincipal: { producto: 'falafel' },
    nombre: 'Núñez',
    concepto: 'Garbanzos y verduras',
    acento: 'crema-verde',
    h1: 'Falafel, hummus y comida árabe con delivery en Núñez',
    descripcion: 'Falafel, hummus, baba ganoush y otros platos árabes a base de garbanzos y verduras, con delivery en Núñez. Consultá ingredientes y validá tu dirección.',
    h1Base: 'Comida árabe con delivery en Núñez',
    descripcionBase: 'Platos árabes a base de garbanzos y verduras con delivery en Núñez desde Vicente López. Consultá ingredientes y validá tu dirección en la tienda.',
    requiere: { ids: ['falafel', 'hummus', 'baba_ganoush'] },
    respuesta: 'Sí, hacemos delivery de comida árabe en Núñez, con platos a base de garbanzos y verduras de nuestra carta.',
    respuestaBase: 'Sí, hacemos delivery de comida árabe en Núñez desde nuestro local de Vicente López.',
    conceptoBase: 'Delivery en Núñez',
    accionSecundaria: { texto: 'Consultá ingredientes', destino: 'whatsapp-ingredientes' },
    grupos: {
      garbanzos: { ids: ['falafel', 'sandwich_falafel', 'falafel_mix', 'hummus'], max: 4 },
      verduras: { ids: ['baba_ganoush', 'tabule_grd', 'benjameli_grd', 'muhammara'], max: 4 },
    },
    secciones: ['respuesta', 'garbanzos', 'mapa', 'horarios', 'faq', 'vecinos', 'resenas'],
    textos: {
      garbanzos: {
        titulo: 'A base de garbanzos y verduras',
        bloques: [{ titulo: 'Con garbanzos', grupo: 'garbanzos' }, { titulo: 'Con verduras', grupo: 'verduras' }],
        aviso: 'Consultá ingredientes: cada plato muestra su descripción en la tienda. Si tenés una alergia o una restricción alimentaria, escribinos por WhatsApp antes de pedir.',
      },
    },
    faq: [
      { q: '¿Qué platos a base de garbanzos tienen?', a: 'En la carta: {{lista:garbanzos}}.' },
      { q: '¿Y a base de verduras?', a: 'En la carta: {{lista:verduras}}.' },
      { q: '¿Cómo consulto los ingredientes de un plato?', a: 'Cada plato tiene su descripción en la tienda. Si tenés una alergia o una restricción alimentaria, consultá ingredientes por WhatsApp al {{whatsapp}} antes de pedir.' },
      { q: '¿Hacen delivery en Núñez?', a: 'Sí. Núñez queda entre {{min}} y {{max}} del local en línea recta; la tienda confirma la cobertura con tu dirección y el recorrido.' },
    ],
    resenas: [],
    fotos: [],
  },
  {
    slug: 'belgrano',
    botonPrincipal: 'Validá tu dirección y pedí',
    imagenPrincipal: { producto: 'yabra' },
    nombre: 'Belgrano',
    concepto: 'Más allá del shawarma',
    acento: 'profundo',
    h1: 'Comida árabe siria en Belgrano: más allá del shawarma',
    descripcion: 'Yabra, muhammara, baklava y otras recetas sirias de nuestra carta, con delivery en Belgrano. La cobertura depende del recorrido: validá tu dirección.',
    h1Base: 'Comida árabe siria con delivery en Belgrano',
    descripcionBase: 'Recetas sirias de nuestra carta con delivery en Belgrano. La cobertura depende del recorrido desde el local: validá tu dirección.',
    requiere: { ids: ['yabra', 'muhammara', 'baklava'] },
    respuesta: 'Sí, hacemos delivery de comida árabe en Belgrano. La cobertura depende del recorrido desde el local: validá tu dirección para confirmar que llegamos a la tuya.',
    accionSecundaria: { texto: 'Hacer el recorrido', destino: 'recorrido' },
    grupos: {
      entradas: { ids: ['yabra', 'muhammara', 'kibbe_peq', 'benjameli_grd'], max: 4 },
      postres: { ids: ['mamul_nuez', 'mamul_datil', 'baklava'], max: 3 },
    },
    secciones: ['respuesta', 'recorrido', 'mapa', 'horarios', 'faq', 'resenas', 'vecinos'],
    textos: {
      recorrido: {
        titulo: 'Un recorrido por la carta siria',
        intro: 'Platos de la carta con la descripción que publicamos en la tienda.',
        bloques: [{ titulo: 'Para empezar', grupo: 'entradas' }, { titulo: 'Para cerrar', grupo: 'postres' }],
      },
    },
    faq: [
      { q: '¿Qué es la yabra?', a: '{{desc:yabra}}' },
      { q: '¿Qué es la muhammara?', a: '{{desc:muhammara}}' },
      { q: '¿Qué postres árabes tienen?', a: 'En la carta: {{lista:postres}}.' },
      { q: '¿Desde dónde llega el delivery a Belgrano?', a: 'Desde nuestro local de {{direccion}}. Belgrano queda entre {{min}} y {{max}} en línea recta, pero la cobertura depende del recorrido por calle: la tienda lo calcula con tu dirección.' },
    ],
    resenas: [],
    fotos: [],
  },
];
