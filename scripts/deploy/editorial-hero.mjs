// Hero rotativo de la portada (pedido del dueño, 08/12/2026): conserva el hero actual como primera placa (mismo LCP)
// y suma placas de delivery en los barrios, las tablas y la promoción de las tablas.
// Todo sale del menú publicado y de barrios-geo.json; nada comercial se escribe a mano:
//  - Delivery: nombres y polígonos de OpenStreetMap (barrios-geo.json, 08/12/2026), sin tarifas ni mínimos
//    (decisión del dueño, 28/11/2026). Cada barrio enlaza a /delivery-y-retiro/<slug>/.
//  - Tablas: nombre, foto y precio de `tabla_compartir` y `tabla_celebrar` del menú.
//  - Promoción: la arma el navegador con editorialHeroPromoMarkup (src/online/editorial-state.js), con la hora de
//    Buenos Aires, porque la página es estática; acá solo se deja el lugar, oculto.
// No usa las fotos del banner del 10 % ni la de Catering (decisión del dueño, 31/10/2026; issue #41).
import fs from 'node:fs/promises';
import {editorialEscape as esc,editorialPrice,HERO_TABLES_CAMPAIGN} from '../../src/online/editorial-state.js';

const geo=JSON.parse(await fs.readFile(new URL('./barrios-geo.json',import.meta.url),'utf8'));
// Orden de lectura: el partido del local primero, después Ciudad de Buenos Aires.
export const HERO_BARRIOS=['vicente-lopez','florida','olivos','la-lucila','martinez','nunez','belgrano'];
export const HERO_TABLES=['tabla_compartir','tabla_celebrar'];
// Fotos que el dueño reservó para otras secciones: nunca van en el hero.
export const HERO_PROTECTED_PHOTOS=['banner-tortas','banner-plato','catering-mesa'];
// Mismo criterio que eligió el dueño para las páginas de barrio (ADDRESS_NOTE en barrios-pages.mjs, 08/12/2026):
// botón «Pedí ahora» y, en letra chica, que el envío y el mínimo se ven al poner la dirección. Sin cifras.
export const HERO_ADDRESS_NOTE='Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.';

const points=poly=>poly.trim().split(/\s+/).map(p=>p.split(',').map(Number));
/** Centro de masa del polígono (para la etiqueta del barrio). */
function centroid(pts){
 let a=0,x=0,y=0;
 for(let i=0;i<pts.length;i++){const [x0,y0]=pts[i],[x1,y1]=pts[(i+1)%pts.length],f=x0*y1-x1*y0;a+=f;x+=(x0+x1)*f;y+=(y0+y1)*f;}
 return a?[x/(3*a),y/(3*a)]:pts[0];
}
/** Barrios publicados en el hero, con nombre, enlace y geometría. Falla si falta alguno: el deploy no publica un mapa incompleto. */
export function heroBarrios(){
 return HERO_BARRIOS.map((slug,i)=>{
  const b=geo.barrios?.[slug];
  if(!b?.nombre||!b.poligono)throw new Error('Hero: falta el barrio '+slug+' en barrios-geo.json');
  const pts=points(b.poligono);
  return {slug,name:b.nombre,href:'delivery-y-retiro/'+slug+'/',pts,center:centroid(pts),order:i,km:Number(b.medianaKm)||0};
 });
}
const LAYERS=4; // capas apiladas debajo de los barrios: cada una es un SVG a otra altura (translateZ) y dan el volumen.
/** Mapa en SVG + CSS 3D (sin librerías ni WebGL): planta inclinada, barrios con espesor, el local y etiquetas de pie. */
export function heroMapMarkup(barrios=heroBarrios()){
 const all=barrios.flatMap(b=>b.pts),pad=60;
 const minX=Math.min(...all.map(p=>p[0]))-pad,maxX=Math.max(...all.map(p=>p[0]))+pad;
 const minY=Math.min(...all.map(p=>p[1]))-pad,maxY=Math.max(...all.map(p=>p[1]))+pad;
 const W=maxX-minX,H=maxY-minY,pct=(v,min,size)=>(((v-min)/size)*100).toFixed(2)+'%';
 const box='viewBox="'+[minX,minY,W,H].join(' ')+'" width="'+W+'" height="'+H+'" focusable="false"';
 // Se aparecen del más cercano al más lejano (mediana de distancia al local).
 const rise=[...barrios].sort((a,b)=>a.km-b.km).map(b=>b.slug);
 const defs='<defs>'+barrios.map(b=>'<polygon id="hero-b-'+b.slug+'" points="'+b.pts.map(p=>p.join(',')).join(' ')+'"/>').join('')+'</defs>';
 const uses=barrios.map(b=>'<use href="#hero-b-'+b.slug+'"/>').join('');
 const layers=Array.from({length:LAYERS},(_,k)=>'<svg class="hero-map-layer" style="--z:'+k+'" '+box+'>'+(k===0?defs:'')+uses+'</svg>').join('');
 const tops=barrios.map(b=>'<a href="'+b.href+'" tabindex="-1" class="hero-barrio'+(b.slug==='vicente-lopez'?' is-home':'')+'" data-barrio="'+b.slug+'" style="--i:'+rise.indexOf(b.slug)+'"><use href="#hero-b-'+b.slug+'"/></a>').join('');
 // Vicente López lleva el local (SAHTEN) en lugar de la etiqueta: el barrio va en naranja.
 const labels=barrios.filter(b=>b.slug!=='vicente-lopez').map(b=>'<span class="hero-map-label" data-barrio="'+b.slug+'" style="left:'+pct(b.center[0],minX,W)+';top:'+pct(b.center[1],minY,H)+';--i:'+rise.indexOf(b.slug)+'"><span>'+esc(b.name)+'</span></span>').join('');
 return '<div class="hero-map" aria-hidden="true"><div class="hero-map-plane" style="aspect-ratio:'+W+'/'+H+'">'
  +layers+'<svg class="hero-map-top" style="--z:'+LAYERS+'" '+box+'>'+tops+'</svg>'+labels
  +'<span class="hero-map-pin" style="left:'+pct(0,minX,W)+';top:'+pct(0,minY,H)+'"><span class="hero-map-pulse"></span><span class="hero-map-flag"><strong>SAHTEN</strong><span class="hero-map-dot"></span></span></span>'
  +'</div></div>';
}
const slideAttrs=(id,label,surface)=>' role="group" aria-roledescription="placa" aria-label="'+esc(label)+'" data-hero-slide="'+id+'" data-surface="'+surface+'"';
/** Placa de delivery: los barrios por nombre, cada uno enlazado a su página, y el mapa. */
export function heroDeliverySlide(barrios=heroBarrios()){
 const n=barrios.length;
 return '<div class="hero-slide hero-delivery"'+slideAttrs('delivery','Delivery en '+n+' barrios','green')+'>'
  +'<div class="hero-slide-copy"><p class="eyebrow hero-anim">DELIVERY DESDE VICENTE LÓPEZ</p>'
  +'<h2 class="hero-anim">LLEGAMOS A <span class="type-accent">'+n+' barrios.</span></h2>'
  +'<ul class="hero-barrios" aria-label="Barrios con delivery">'+barrios.map((b,i)=>'<li style="--i:'+i+'"><a href="'+b.href+'" data-barrio-link="'+b.slug+'">'+esc(b.name)+'</a></li>').join('')+'</ul>'
  +'<p class="hero-actions hero-anim"><a class="button primary" href="pedir/">Pedí ahora <span aria-hidden="true">↗</span></a></p>'
  +'<p class="hero-note hero-note-small hero-anim">'+esc(HERO_ADDRESS_NOTE)+'</p></div>'
  +heroMapMarkup(barrios)+'</div>';
}
/** Placa de las tablas: nombre, foto y precio del menú publicado. Sin tablas disponibles, no hay placa. */
export function heroTablesSlide(menu){
 const products=menu.products||[];
 const tables=HERO_TABLES.map(id=>products.find(p=>p.id===id&&!p.retired&&!p.upsellOnly)).filter(Boolean);
 if(!tables.length)return '';
 const showPrices=menu.config?.showPrices!==false;
 const card=(p,i)=>'<li class="hero-anim" style="--d:'+(i+3)+'"><a class="hero-table" data-home-product="'+esc(p.id)+'" href="pedir/#pedido/'+encodeURIComponent(p.category||'')+'">'
  +(p.image&&!HERO_PROTECTED_PHOTOS.some(x=>String(p.image).includes(x))?'<span class="hero-table-photo"><img src="'+esc(p.image)+'" width="800" height="600" loading="lazy" decoding="async" fetchpriority="low" alt="'+esc(p.name)+'"></span>':'')
  +'<div class="hero-table-meta"><h3>'+esc(p.name)+'</h3>'+(showPrices&&Number.isFinite(Number(p.price))?'<span class="hero-table-price" data-hero-price="'+esc(p.id)+'">'+esc(editorialPrice(menu,p.price))+'</span>':'')+'<span class="hero-table-go">Pedir <span aria-hidden="true">↗</span></span></div></a></li>';
 return '<div class="hero-slide hero-tables"'+slideAttrs('tablas','Las tablas','beige')+'>'
  +'<div class="hero-slide-copy"><p class="eyebrow hero-anim">PARA COMPARTIR</p><h2 class="hero-anim">LAS <span class="type-accent">tablas.</span></h2>'
  +'<p class="hero-note hero-anim">Para picar entre todos. Pedilas online, con retiro en el local o delivery.</p></div>'
  +'<ul class="hero-table-list">'+tables.map(card).join('')+'</ul></div>';
}
/** Lugar de la promoción de las tablas: solo si la campaña está publicada y habilitada. El navegador decide si se ve. */
export function heroPromoSlot(menu){
 const c=(menu.promotions?.campaigns||[]).find(x=>x?.id===HERO_TABLES_CAMPAIGN);
 if(menu.promotions?.enabled!==true||c?.enabled!==true)return '';
 return '<div class="hero-slide hero-promo"'+slideAttrs('promo','Promoción de las tablas','green')+' data-hero-promo hidden></div>';
}
/** Indicador de una placa: el runtime (home-runtime.js) arma exactamente el mismo botón; así no hay salto al cargar. */
export const heroDotMarkup=(name,k,n,current)=>'<button type="button" class="hero-dot" aria-controls="hero-slides" aria-label="Placa '+(k+1)+' de '+n+': '+esc(name)+'"'+(current?' aria-current="true"':'')+'><span class="hero-dot-label">'+esc(name)+'</span></button>';
// Orden fijo, alineado a la izquierda: pausar, anterior, siguiente e indicadores. La promoción, si aparece, suma su
// indicador al final y no corre a los demás.
const controlsMarkup=names=>'<div class="hero-controls" data-hero-controls><span class="hero-progress" aria-hidden="true"><span></span></span>'
 +'<button type="button" class="hero-toggle" data-hero-toggle aria-controls="hero-slides" aria-label="Pausar la rotación de placas"><span class="hero-toggle-icon" aria-hidden="true"></span><span data-hero-toggle-label>Pausar</span></button>'
 +'<div class="hero-nav"><button type="button" class="hero-arrow" data-hero-prev aria-controls="hero-slides" aria-label="Placa anterior"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg></button>'
 +'<button type="button" class="hero-arrow" data-hero-next aria-controls="hero-slides" aria-label="Placa siguiente"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg></button>'
 +'<div class="hero-dots" role="group" aria-label="Elegí una placa" data-hero-dots>'+names.map((name,k)=>heroDotMarkup(name,k,names.length,k===0)).join('')+'</div></div></div>';
/**
 * Convierte el hero de la maqueta en la primera placa del carrusel, sin tocar su contenido ni su imagen (LCP).
 * Sin JavaScript se ven la primera placa y, debajo, delivery y tablas como contenido normal.
 */
export function buildHeroRotator(d,menu){
 const hero=d.querySelector('section.hero#inicio');
 if(!hero)throw new Error('Hero: falta la sección #inicio de la maqueta');
 const rotator=d.createElement('section');
 rotator.id='inicio';rotator.className='hero-rotator';rotator.dataset.heroRotator='';
 rotator.setAttribute('aria-roledescription','carrusel');rotator.setAttribute('aria-label','Destacados de Sahten');
 hero.removeAttribute('id');hero.before(rotator);
 hero.classList.add('is-active');
 hero.setAttribute('role','group');hero.setAttribute('aria-roledescription','placa');hero.setAttribute('aria-label','Una mesa, muchas historias');hero.dataset.heroSlide='inicio';
 const slides=d.createElement('div');slides.className='hero-slides';slides.id='hero-slides';slides.setAttribute('aria-live','off');
 // Antes de pintar: con JavaScript las placas se superponen (sin salto de diseño); sin JavaScript quedan apiladas.
 rotator.innerHTML='<script>document.documentElement.classList.add(\'hero-js\')</script>';
 rotator.append(slides);slides.append(hero);
 slides.insertAdjacentHTML('beforeend',(menu.delivery?.enabled===false?'':heroDeliverySlide())+heroTablesSlide(menu)+heroPromoSlot(menu));
 rotator.insertAdjacentHTML('beforeend',controlsMarkup([...slides.querySelectorAll('[data-hero-slide]:not([hidden])')].map(x=>x.getAttribute('aria-label'))));
 return rotator;
}
