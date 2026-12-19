// Hero rotativo de la portada (pedidos del dueño, 08/12/2026): conserva el hero actual como primera placa (mismo LCP)
// y suma la placa de delivery en los barrios y una placa por cada campaña pública que corresponda anunciar.
// Todo sale del menú publicado y de barrios-geo.json; nada comercial se escribe a mano:
//  - Delivery: nombres, polígonos y distancias en línea recta de OpenStreetMap (barrios-geo.json, 08/12/2026), sin tarifas
//    ni mínimos (decisión del dueño, 28/11/2026). Cada barrio enlaza a /delivery-y-retiro/<slug>/.
//  - Promociones: las arma el navegador (editorialHeroPromos en src/online/editorial-state.js) con la hora de Buenos Aires,
//    porque la página es estática. Sin JavaScript no se anuncia ninguna (no se puede saber la fecha).
// No usa las fotos del banner del 10 % ni la de Catering (decisión del dueño, 31/10/2026; issue #41).
// La placa suelta de «Las tablas» se quitó a pedido del dueño (08/12/2026).
import fs from 'node:fs/promises';
import {editorialEscape as esc,editorialHeroLayout} from '../../src/online/editorial-state.js';

const geo=JSON.parse(await fs.readFile(new URL('./barrios-geo.json',import.meta.url),'utf8'));
// Orden de lectura: el partido del local primero, después Ciudad de Buenos Aires.
export const HERO_BARRIOS=['vicente-lopez','florida','olivos','la-lucila','martinez','nunez','belgrano'];
// Fotos que el dueño reservó para otras secciones: nunca van en el hero.
export const HERO_PROTECTED_PHOTOS=['banner-tortas','banner-plato','catering-mesa'];
// Mismo criterio que eligió el dueño para las páginas de barrio (ADDRESS_NOTE en barrios-pages.mjs, 08/12/2026):
// botón «Pedí ahora» y, en letra chica, que el envío y el mínimo se ven al poner la dirección. Sin cifras.
export const HERO_ADDRESS_NOTE='Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.';

const points=poly=>poly.trim().split(/\s+/).map(p=>p.split(',').map(Number));
/** Centro de masa del polígono (para el rótulo y el final del recorrido). */
function centroid(pts){
 let a=0,x=0,y=0;
 for(let i=0;i<pts.length;i++){const [x0,y0]=pts[i],[x1,y1]=pts[(i+1)%pts.length],f=x0*y1-x1*y0;a+=f;x+=(x0+x1)*f;y+=(y0+y1)*f;}
 return a?[x/(3*a),y/(3*a)]:pts[0];
}
const km=n=>Number(n).toLocaleString('es-AR',{maximumFractionDigits:1});
/** Barrios publicados en el hero, con nombre, enlace, geometría y distancia máxima en línea recta. Falla si falta alguno. */
export function heroBarrios(){
 return HERO_BARRIOS.map(slug=>{
  const b=geo.barrios?.[slug];
  if(!b?.nombre||!b.poligono||!Number.isFinite(Number(b.maxKm)))throw new Error('Hero: falta el barrio '+slug+' en barrios-geo.json');
  const pts=points(b.poligono);
  return {slug,name:b.nombre,href:'delivery-y-retiro/'+slug+'/',pts,center:centroid(pts),km:Number(b.medianaKm)||0,maxKm:Number(b.maxKm)};
 });
}
const LAYERS=4; // capas apiladas debajo de los barrios: cada una es un SVG a otra altura (translateZ) y dan el volumen.
/**
 * Mapa en SVG + CSS 3D (sin librerías ni WebGL): planta inclinada, barrios con espesor, recorridos animados desde el local,
 * barrio levantado con su rótulo («hasta X km», línea recta) al pasar, tocar o enfocar, y el local con pulso.
 */
export function heroMapMarkup(barrios=heroBarrios()){
 const all=barrios.flatMap(b=>b.pts),pad=60;
 const minX=Math.min(...all.map(p=>p[0]))-pad,maxX=Math.max(...all.map(p=>p[0]))+pad;
 const minY=Math.min(...all.map(p=>p[1]))-pad,maxY=Math.max(...all.map(p=>p[1]))+pad;
 const W=maxX-minX,H=maxY-minY,pct=(v,min,size)=>(((v-min)/size)*100).toFixed(2)+'%';
 const box='viewBox="'+[minX,minY,W,H].join(' ')+'" width="'+W+'" height="'+H+'" focusable="false"';
 // Se aparecen y se recorren del más cercano al más lejano (mediana de distancia al local).
 const order=[...barrios].sort((a,b)=>a.km-b.km).map(b=>b.slug),idx=b=>order.indexOf(b.slug);
 const defs='<defs>'+barrios.map(b=>'<polygon id="hero-b-'+b.slug+'" points="'+b.pts.map(p=>p.join(',')).join(' ')+'"/>').join('')+'</defs>';
 const uses=barrios.map(b=>'<use href="#hero-b-'+b.slug+'"/>').join('');
 const layers=Array.from({length:LAYERS},(_,k)=>'<svg class="hero-map-layer" style="--z:'+k+'" '+box+'>'+(k===0?defs:'')+uses+'</svg>').join('');
 const tops=barrios.map(b=>'<a href="'+b.href+'" tabindex="-1" class="hero-barrio'+(b.slug==='vicente-lopez'?' is-home':'')+'" data-barrio="'+b.slug+'" style="--i:'+idx(b)+'"><use href="#hero-b-'+b.slug+'"/></a>').join('');
 // Recorridos: curvas desde el local (0,0) hasta el centro de cada barrio (sin el del local).
 const routes=barrios.filter(b=>b.slug!=='vicente-lopez').map(b=>{
  const [x,y]=b.center.map(v=>Math.round(v)),mx=Math.round(x/2-y*.22),my=Math.round(y/2+x*.22);
  return '<path pathLength="1" data-barrio="'+b.slug+'" style="--i:'+idx(b)+'" d="M0,0 Q'+mx+','+my+' '+x+','+y+'"/>';
 }).join('');
 const lift=barrios.map(b=>'<use href="#hero-b-'+b.slug+'" data-barrio="'+b.slug+'"/>').join('');
 const labels=barrios.map(b=>'<span class="hero-map-label'+(b.slug==='vicente-lopez'?' is-quiet':'')+'" data-barrio="'+b.slug+'" style="left:'+pct(b.center[0],minX,W)+';top:'+pct(b.center[1],minY,H)+';--i:'+idx(b)+'">'
  +'<a href="'+b.href+'" tabindex="-1"><strong>'+esc(b.name)+'</strong><small>hasta '+km(b.maxKm)+' km del local</small><em>Ver el barrio ↗</em></a></span>').join('');
 return '<div class="hero-map" aria-hidden="true"><div class="hero-map-tilt"><div class="hero-map-plane" style="aspect-ratio:'+W+'/'+H+'">'
  +layers+'<svg class="hero-map-top" style="--z:'+LAYERS+'" '+box+'>'+tops+'</svg>'
  +'<svg class="hero-map-routes" style="--z:'+(LAYERS+1)+'" '+box+'>'+routes+'</svg>'
  +'<svg class="hero-map-lift" style="--z:'+(LAYERS+5)+'" '+box+'>'+lift+'</svg>'+labels
  +'<span class="hero-map-pin" style="left:'+pct(0,minX,W)+';top:'+pct(0,minY,H)+'"><span class="hero-map-pulse"></span><span class="hero-map-flag"><strong>SAHTEN</strong><span class="hero-map-dot"></span></span></span>'
  +'</div></div></div>';
}
// Aviso en línea, antes de pintar: con JavaScript las placas se superponen desde el primer cuadro (CLS 0). Si editorial/home.js
// no carga o no termina de iniciar el carrusel (no marca is-ready), al terminar de leer la página se vuelve a la versión
// sin JavaScript: placas apiladas y sin controles muertos.
export const HERO_JS_FLAG="document.documentElement.classList.add('hero-js');document.addEventListener('DOMContentLoaded',function(){var r=document.querySelector('[data-hero-rotator]');if(r&&!r.classList.contains('is-ready'))document.documentElement.classList.remove('hero-js')})";
const slideAttrs=(id,label)=>' role="group" aria-roledescription="placa" aria-label="'+esc(label)+'" data-hero-slide="'+id+'"';
/** Placa de delivery: los barrios por nombre, cada uno enlazado a su página, «Pedí ahora» y el mapa. */
export function heroDeliverySlide(barrios=heroBarrios()){
 const n=barrios.length;
 return '<div class="hero-slide hero-delivery"'+slideAttrs('delivery','Delivery en '+n+' barrios')+'>'
  +'<div class="hero-slide-copy"><p class="eyebrow hero-anim">DELIVERY DESDE VICENTE LÓPEZ</p>'
  +'<h2 class="hero-anim">LLEGAMOS A <span class="type-accent">'+n+' barrios.</span></h2>'
  +'<ul class="hero-barrios" aria-label="Barrios con delivery">'+barrios.map((b,i)=>'<li style="--i:'+i+'"><a href="'+b.href+'" data-barrio-link="'+b.slug+'">'+esc(b.name)+'</a></li>').join('')+'</ul>'
  +'<p class="hero-actions hero-anim"><a class="button primary" href="pedir/">Pedí ahora <span aria-hidden="true">↗</span></a></p>'
  +'<p class="hero-note hero-note-small hero-anim">'+esc(HERO_ADDRESS_NOTE)+'</p></div>'
  +heroMapMarkup(barrios)+'</div>';
}
/** Indicador de una placa: el runtime (home-runtime.js) arma exactamente el mismo botón; así no hay salto al cargar. */
export const heroDotMarkup=(name,k,n,current,short=name)=>'<button type="button" class="hero-dot" aria-controls="hero-slides" aria-label="Placa '+(k+1)+' de '+n+': '+esc(name)+'"'+(current?' aria-current="true"':'')+'><span class="hero-dot-label">'+esc(short)+'</span></button>';
// Orden fijo, alineado a la izquierda: pausar, anterior, siguiente e indicadores. Las promociones, si aparecen, suman su
// indicador al final y no corren a los demás.
const chevron=d=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+d+'"/></svg>';
const controlsMarkup=names=>'<div class="hero-controls" data-hero-controls><span class="hero-progress" aria-hidden="true"><span></span></span>'
 +'<button type="button" class="hero-toggle" data-hero-toggle aria-controls="hero-slides" aria-label="Pausar la rotación de placas"><span class="hero-toggle-icon" aria-hidden="true"></span><span data-hero-toggle-label>Pausar</span></button>'
 +'<div class="hero-nav"><button type="button" class="hero-arrow" data-hero-prev aria-controls="hero-slides" aria-label="Placa anterior">'+chevron('M15 5l-7 7 7 7')+'</button>'
 +'<button type="button" class="hero-arrow" data-hero-next aria-controls="hero-slides" aria-label="Placa siguiente">'+chevron('M9 5l7 7-7 7')+'</button>'
 +'<div class="hero-dots" role="group" aria-label="Elegí una placa" data-hero-dots>'+names.map((name,k)=>heroDotMarkup(name,k,names.length,k===0)).join('')+'</div></div></div>';
/**
 * Convierte el hero de la maqueta en la primera placa del carrusel, sin tocar su contenido ni su imagen (LCP).
 * Sin JavaScript se ven la primera placa y, debajo, la de delivery como contenido normal.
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
 rotator.innerHTML='<script>'+HERO_JS_FLAG+'</script>';
 rotator.append(slides);slides.append(hero);
 if(menu.delivery?.enabled!==false)slides.insertAdjacentHTML('beforeend',heroDeliverySlide());
 // Fondo y diagramación según el orden real; el navegador los recalcula cuando suma o quita promociones.
 const list=[...slides.querySelectorAll('[data-hero-slide]')];
 editorialHeroLayout(list.map(x=>x.dataset.heroSlide)).forEach((look,i)=>{list[i].dataset.heroLayout=look.layout;if(i)list[i].dataset.surface=look.surface;});
 rotator.insertAdjacentHTML('beforeend',controlsMarkup(list.map(x=>x.getAttribute('aria-label'))));
 return rotator;
}
