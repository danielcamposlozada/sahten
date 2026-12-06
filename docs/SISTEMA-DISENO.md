# Sistema de diseño de Sahten

Resumen de lo que ya usa la app y de las reglas para lo nuevo. Los valores viven en `src/styles/app.css` (marca y base) y `src/styles/sahten-ui.css` (tokens, foco, diálogos, avisos, usuario).

## Identidad
- Verde `--primary #235328` + naranja `--accent #F28C00` por defecto (el naranja como letra es `--accent-text`; ver «Color de acento»). **Cada tienda cambia nombre, logo y paleta** en Ajustes › Negocio › Marca y apariencia; se guardan dentro de su archivo `.sahten` y al abrir otro proyecto se vuelven a leer (`custReload`).
- La marca activa se ve en: menú lateral (logo), botón de usuario de la barra superior (iniciales y color), título de la pestaña y `theme-color`.
- Estilo: suave, tipo iOS (bordes casi transparentes, sombras livianas, barra superior con desenfoque). Tipografía del sistema + DM Mono para números.

## Tokens (`sahten-ui.css`)
| Grupo | Variables |
|---|---|
| Espaciado | `--sp-1` 4 · `--sp-2` 8 · `--sp-3` 12 · `--sp-4` 16 · `--sp-5` 24 · `--sp-6` 32 |
| Radios | `--r-sm` 8 · `--r-md` 10 · `--r-lg` 14 · `--r-xl` 16 · `--r-pill` |
| Letra | `--fs-xs` 12 (mínimo) · `--fs-sm` 13 · `--fs-md` 15 · `--fs-lg` 18 |
| Táctil | `--touch` 44 px |
| Estado | `--ok`, `--danger`, `--warn`, `--focus` |

Regla: nada de colores sueltos (`#hex`) en componentes nuevos; usar variables. Ningún texto menor a 12 px.

## Color de acento: fondo, letra y letra sobre el acento (decisión del dueño, 29/11/2026)
| Variable | Para qué | Fábrica |
|---|---|---|
| `--accent` | **Solo** fondos, bordes, subrayados, rellenos, barras de progreso y botones naranjas. No se usa como color de letra. | `#F28C00` |
| `--accent-text` | Letra e íconos de acento sobre fondos claros (blanco, `--sand`, cremas, beige `#F4E9D5`) y, en modo oscuro, sobre las tarjetas oscuras: precios, totales, KPI, pestaña activa, píldoras, enlaces. | `#9C5300` en claro, `#FFA733` en oscuro |
| `--accent-text-on-primary` | Letra e íconos de acento sobre el verde de la tienda (menú lateral, barra inferior, cajón «Más», el «$» del dólar, el resumen de proyección). | `#FFA733` (en oscuro, igual que `--accent-text`) |
| `--on-accent` | Letra **sobre** un fondo de acento (botón, contador, insignia). Nunca blanco fijo. | `#1c1c1e` |

- Los valores se definen en `src/styles/sahten-workspace.css` (`:root` y `[data-theme="dark"]`). La app solo fija en línea `--accent-text-light`, `--accent-text-dark` y `--accent-text-on-primary-light` (nunca `--accent-text`), para que el modo oscuro pueda cambiarlo.
- Por paleta: `applyPaletteColors` (`src/legacy/sahten-enhancements.js`) llama a `accentTextColors(acento, primario, primarioOscuro)` de `src/ui/contrast.js` (expuesta como `window.sahtenAccentTextColors` en `src/bridge/legacy-globals.js`). La paleta de fábrica usa los valores decididos; las demás, y los colores propios, oscurecen (claro) o aclaran (oscuro y sobre el primario) el acento en pasos de 1 % hasta 4,5:1 contra todas las superficies de la paleta, con el menor cambio. `node scripts/check-contrast.mjs` lo verifica en las 8 paletas y en 288 acentos × 8 primarios; `tests/accent-text.test.js` además falla si reaparece `color: var(--accent)` como letra o letra blanca sobre el acento en las hojas tratadas (`tests/accent-color-rules.js`).
- Quedan con color propio, sin decidir: los canales externos (Rappi `#FF6B00`, Fudo `#C44A00`) y los colores de los tiers (por ejemplo T2 `#d68910`).

## Ámbar de semáforo como letra (decisión del dueño, 29/11/2026)
| Variable | Para qué | Valor |
|---|---|---|
| `--warn-text` | Letra o ícono de «atención / medio / bajo» del semáforo: margen del 30 al 45 % (`marginColor` en `src/legacy/app.js`), motivo «merma» del historial de Stock, insignia de stock «Bajo». | `--warn-text-light` `#9C5300` en claro; `--warn-text-dark` `#f0a830` en `[data-theme="dark"]` |

- Se define en `src/styles/sahten-workspace.css`. **No** es `--accent-text`: no depende de la paleta (con un acento azul sigue siendo ámbar) y `applyPaletteColors` no la toca.
- Solo para letra. El `#d68910` de fondos, bordes, barras, gráficos, informes impresos y datos (tiers, `TIER_COLORS`, paletas `pc`/`cols`, colores de categorías y motivos guardados) no cambia.
- Si el mismo literal se usa para letra y para barra o borde (stock «Bajo»: `st`; indicador del movimiento: `statusColor` con `${statusColor}22` de fondo), el JS no se toca y la letra se corrige con una regla acotada en `sahten-enhancements.css`: `.stock-alert[style*="color:#d68910"]` → `var(--warn-text)`; `#sm-stock-indicator [style*="color:#d68910"]` → `var(--warn-text-light)`, porque esa caja (`#f9f6ee`) queda crema también en oscuro.
- Contraste medido: `#9C5300` 4,71–5,75:1 sobre `#fef9e7`, `#fff8e1`, blanco, `#f1f4f1`, `#f9f6ee` y la píldora `#d6891022` sobre `#f9f6ee` (antes `#d68910`: 2,31–2,82); `#f0a830` ≥ 5,11:1 sobre las superficies oscuras con los tintes del modo oscuro. Prueba: `tests/accent-text.test.js`.
- El parche `[data-theme="dark"] [style*="color:#d68910"] { color: #f0a830 !important; }` sigue: lo usan las letras que conservan el literal (tier T2, informes, el `st` de la lista heredada de Stock).

## Componentes base
- **Botón** `.btn` (+ `.btn-primary`, `.btn-accent`). Acción principal por pantalla: una sola.
- **Chip / filtro** `.mo-chip`; **interruptor** `.mo-sw`; **tarjeta** `.card`.
- **Diálogo** `sahtenDialog / sahtenConfirm / sahtenAlert` (`src/ui/dialog.js`): foco atrapado, Esc, `aria-modal`, devuelve el foco. **No usar `confirm()` ni `prompt()`**; `alert()` ya muestra este aviso.
- **Aviso breve** `sahtenToast(msg)`: se anuncia a lectores de pantalla. Va abajo al centro (`.st-host`, `src/styles/sahten-ui.css`): en la computadora a 20 px del borde; en ≤768 px a `var(--bottom-nav-height) + 20px` (la variable de la barra inferior, que ya incluye `env(safe-area-inset-bottom)`), así nunca tapa la barra; en Mostrador con el pedido en panel (`[data-order-layout="overlay"]`, que `src/ui/workspace.js` pone cuando `.main` mide hasta 900 px, también entre 769 y 900 px, donde la barra vale 0) además por encima de «Ver pedido» (`+ 12px + 52px + 20px`, los números de `.most-cart-open`; `tests/toast-position.test.js` falla si cambian), salvo en las pestañas sin «Ver pedido» (`#panel-mostrador[data-most-tab]` distinto de `pedido`: Pedidos, Historial, Clientes), donde vuelve a la altura general con una regla aparte con `:has()` (si el navegador no la entiende, el aviso queda más alto, nunca encima del botón). Con el pedido en columna no cambia. Con la ventana de ≤900 px (`matchMedia`, en cualquier sección), o en Mostrador con el pedido en panel (`data-order-layout="overlay"` y `data-current-panel="mostrador"`, a cualquier ancho; fuera de Mostrador `overlay` no cuenta), se ven como mucho **2 avisos**: se retiran antes, con el mismo desvanecido, los más viejos que **no** sean `.error`, y nunca el recién llegado (`src/ui/dialog.js`). Un aviso de error no se retira antes de tiempo: si los visibles son errores, se ven todos hasta que venzan. La duración y el retorno no cambian. `_posToast` (las confirmaciones verdes de Mostrador y de toda la app) **usa `sahtenToast`** con la clase `.pos` (verde de la tienda, tilde, 2,8 s): misma pila, posición y anuncio. No poner márgenes ni posiciones propias a un aviso, ni otra regla de `.st-host` con `bottom` (la prueba de cascada falla si aparece una, en esta hoja o en otra).
- **Aviso de estado de una tabla** (`.local-cost-notice`, Productos › Rentabilidad por producto): una sola línea arriba de la tabla, con texto en `--ink`, el acento en el borde izquierdo y el borde del botón (`--warn`), sin texto naranja, y un botón de 44 px que filtra o deshace («Ver cuáles» / «Ver todos»). Cada fila afectada lleva una marca chica (`.local-cost-mark`, punto `--warn` con `role="img"` y `aria-label`) en vez de repetir el texto. No se muestra con 0 casos.
- **Usuario / tienda** `.um-*` (`src/online/userMenu.js`).
- **Bloque «Hoy» de Inicio** (decisión del dueño, 29/11/2026): `#dash-today` en `index.html`, antes de `#dash-kpis`; `<section>` con nombre por `aria-labelledby` («Hoy») y `<dl class="kpi-grid dash-today-grid">` con `.kpi` / `dt.kpi-label` / `dd.kpi-value` (las clases de KPI de siempre). 4 columnas en la computadora y 2 × 2 en ≤768 px (`src/ui/today-summary.css`). Cálculo en `src/core/today-summary.js`; dibujo en `src/ui/today-summary.js`, que se engancha a `renderDashboard`, a `onDataChanged` y a `_saveOrders` (instrumentado en `src/main.js`), así se actualiza con cada alta, cambio de estado o cobro.
- **Ayuda en línea** (decisión del dueño, 28/11/2026): ninguna guía se abre flotando sobre el contenido. La guía por sección (`#sg-tip`, `src/legacy/sahten-setup.js`) es una franja que se inserta como primer hijo del panel visible (sin `position: fixed`), con «Cerrar» (×, 44 px, `aria-label`) además de «Entendido» y «No mostrar más guías»; el estado sigue en `sahten-guide` con el mismo formato (`{seccion:1, _off:1}`). No se muestra en Mostrador. **Compacta en el celular** (≤768 px, decisión del dueño del 28/11/2026): una línea (`.sg-head`: título «Guía: <sección>» —el prefijo es `.sg-pre`— con puntos suspensivos si no entra, botón `.sg-more` «Ver»/«Menos» con `aria-label` «Ver la guía de <sección>» / «Ver menos de la guía de <sección>», `aria-expanded` y `aria-controls="sg-tip-txt sg-tip-act"`, y la × absoluta), 54 px de alto cerrada; la clase `.sg-open` despliega texto y botones. No dice «Más» para no confundirse con el «Más» de la barra inferior (decisión del dueño del 28/11/2026). En la computadora `.sg-more` y `.sg-pre` no se muestran y la franja es la de siempre (título sin prefijo). Mientras la sección sea la misma, la franja es **un solo nodo** (`tipEl`): `recalcAll`, `showPanel` de la misma sección y los redibujados del panel (observador de `childList`) reponen ese nodo, con su estado desplegado y el foco que tenía. Con el asistente (`#sw-ov`) o el recorrido (`#st-tour`) abiertos no se inserta (un observador de `<body>`, solo `childList` y nunca `subtree`, la quita al abrirse y la vuelve a poner al cerrarse). «Volver a mostrar las guías» (Ajustes › Esta app › Ayuda y tour, `SAHTEN.projectUi.resetGuides`) llama a `sahtenGuideReset` (borra `sahten-guide`: secciones vistas y `_off`) y confirma con `sahtenToast` («Las guías vuelven a aparecer en cada sección»); en el celular queda por encima de la barra inferior como cualquier aviso (regla general de `.st-host`, sin margen propio). En la sección donde se toca no aparece la guía en ese momento (el botón no se mueve y conserva el foco): aparece la próxima vez que se entra (decisión del dueño del 28/11/2026, «Que no se corra»). El recorrido guiado (`src/ui/tour.js`) solo se inicia a pedido: Ajustes › Esta app › Ayuda y tour, o «Ver el recorrido» en la guía de Inicio mientras no se haya terminado. El tutorial «?» de la barra superior se abre solo al tocarlo.
- **Navegación**: cada acceso declara `data-panel="seccion"`; un solo listener (`src/ui/nav.js`) y URL `#/seccion`. Menú lateral y cajón del celular («Más») tienen las mismas secciones. La barra inferior del celular (hasta 768 px) muestra cinco accesos: Mostrador, Pedidos, Stock, Reportes y Más (decisión del dueño, 28/11/2026). «Pedidos» no es una sección ni una ruta: es la pestaña Pedidos de Mostrador (`data-panel="mostrador"` + `data-most-nav="pedidos"`, que llama a `mostradorNavTo`); `syncBottomNav` marca «Pedidos» con esa pestaña activa y «Mostrador» con las demás. Inicio queda en «Más». Los roles ocultan los accesos con `src/online/roleView.js`, igual que en el lateral.

## Espacio adaptable (0.4.9)
- `src/ui/workspace.js` y `src/styles/sahten-workspace.css` gestionan el lateral amplio (260 px), compacto (72 px) y cajón móvil (hasta 768 px). El botón permite plegarlo; la preferencia `sahten-navigation` pertenece al equipo y no se sincroniza como dato del negocio. Cada ícono conserva su nombre accesible y ayuda emergente.
- Mostrador decide entre dos columnas y pedido superpuesto según el ancho real disponible en `.main` (900 px). El contenido ocupa la altura útil; catálogo, historial y cuerpo del pedido se desplazan dentro. Total y cobro conservan su espacio. `data-current-panel` identifica la pantalla en el root; reservar `data-panel` para controles de navegación.
- En tamaños estrechos, «Ver pedido» abre explícitamente el panel. Escape y el botón de cierre devuelven el foco; el fondo queda inactivo mientras está abierto. Los cambios de tamaño conservan los renglones.
- La ventana nativa calcula su tamaño inicial con el área útil y escala del monitor. El mínimo habitual es 640 × 480, limitado al espacio disponible.
- La plantilla web reserva «Pedido» en el encabezado y agrupa las secciones en un menú desplegable. El diálogo de pedido usa cuerpo desplazable, pie de envío visible, etiquetas, foco cíclico y altura de `visualViewport` para el teclado móvil.
- `src/ui/contrast.js` elige texto claro u oscuro sobre los colores de marca para las acciones principales. `node scripts/check-contrast.mjs` comprueba 288 combinaciones con contraste mínimo 4,5:1. Esto no certifica todos los componentes heredados.

Validación: 385 pruebas automáticas, compilación web y comprobación Rust en macOS. En navegador se completaron Retiro y Delivery ficticios, y un pedido de 20 renglones a 360 × 640; cobro visible también a 1024 × 600 en claro y oscuro. La escala y el teclado nativos de Windows requieren comprobación en ese sistema.

## Accesibilidad (mínimos)
- Foco visible siempre (`:focus-visible`), `aria-current="page"` en la sección activa, `aria-label` en botones solo-ícono, enlace «Saltar al contenido».
- Zonas táctiles de 44 px en pantallas táctiles; `prefers-reduced-motion` respetado.
- Errores junto al campo (`role="alert"`), no solo arriba ni en un `alert()`.

## Pendiente de migrar
- ~500 colores `#hex` directos en los CSS y estilos inline en JS que deberían pasar a variables/clases.
- Íconos emoji (estados, ⭐, ▲▼) → SVG.
- `confirm()` restantes en módulos viejos → `await sahtenConfirm()`.
