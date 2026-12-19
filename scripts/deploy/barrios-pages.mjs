// Páginas de zona de servicio por barrio, página madre, 404 y redirecciones del deploy de sahten.online.
// HTML estático sin librerías: el contenido editorial sale de barrios-data.mjs, la geografía de barrios-geo.json
// y todo lo comercial (platos, precios, fotos, horarios, beneficios, catering, historia) del menú publicado al armar.
// La cabecera y el pie comunes los pone applyEditorialShell (editorial-shell.mjs), igual que en las demás páginas.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {BARRIOS} from './barrios-data.mjs';
import {buildSeo,brandHeadTags,publicProductDescription,seoServiceHoursText} from '../../src/online/seo.js';
import {editorialBenefitEnabled} from '../../src/online/editorial-state.js';

const GEO=JSON.parse(fs.readFileSync(new URL('./barrios-geo.json',import.meta.url),'utf8'));
export const BARRIO_SLUGS=BARRIOS.map(b=>b.slug);
export const BARRIO_SITE_NAME='SAHTEN Gastronomía Árabe';
// Rutas viejas que hoy devuelven la portada con 200: se mandan a la página real con 301.
export const REDIRECTS=[['/delivery','/delivery-y-retiro/'],['/delivery/','/delivery-y-retiro/'],['/historia','/nuestra-historia/'],['/historia/','/nuestra-historia/']];

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const ld=data=>'<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
const km=n=>Number(n).toLocaleString('es-AR',{minimumFractionDigits:1,maximumFractionDigits:1})+' km';
const joinList=(items,conj='y')=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' '+conj+' '+items.at(-1);
// «Todo CABA…» en medio de una oración va en minúscula; las siglas (CABA, GBA) quedan como están.
const midSentence=s=>/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(s||'')?s[0].toLowerCase()+s.slice(1):String(s||'');
/** Teléfono legible: «+54 9 11 2393-7295» para celulares de AMBA; si no, el número tal como está cargado. */
export function phoneLabel(raw){
 const value=String(raw||'').trim(),d=value.replace(/\D/g,'');
 if(/^54911\d{8}$/.test(d))return '+54 9 11 '+d.slice(5,9)+'-'+d.slice(9);
 return /^\d+$/.test(value)?'+'+value:value;
}
const waNumber=menu=>String(menu.store?.whatsapp||'').replace(/\D/g,'');
const mapsLink=address=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address);

// ── Textos que no se pueden publicar en una página de barrio ──
// Montos de envío o mínimo: decisión del dueño del 28/11/2026. Afirmaciones de dieta o alérgenos: no están confirmadas.
export const FORBIDDEN_CLAIMS=/\bvegan[oa]s?\b|\bvegetarian[oa]s?\b|sin\s+gluten|sin\s+tacc|\bcel[ií]ac[oa]s?\b|apto\s+para\s+al[eé]rgic|libre\s+de\s+al[eé]rgenos/i;
// Nombres de la familia: no van en las páginas de barrio (pedido del dueño, 08/12/2026); la historia vive en /nuestra-historia/.
// Lista tomada de docs/SEO-GEO-AEO.md (datos personales públicos del equipo, línea «Datos personales públicos confirmados»).
export const FAMILY_NAMES=/\bMarcel(?:le)?\b|\bWakil\b|Mar[ií]a\s+T(?:eresa\b|\.)|\bKamisso\b|\bChoukri\b|Ortega\s+Levi|Campos\s+Lozada|\bDaniel\s+J\./i;
// Cobertura total: la zona la decide el recorrido por calle (src/core/delivery.js), no la línea recta.
export const COVERAGE_CLAIM=/\btodo\s+(?:el\s+barrio|vicente l[oó]pez|florida|olivos|la lucila|mart[ií]nez|n[uú][ñn]ez|belgrano)\s+(?:est[aá]|queda)\s+dentro|\b(?:los|estos)\s+(?:siete\s+)?barrios\s+(?:est[aá]n|quedan)\s+(?:cubiertos|dentro)|\brepartimos\s+en\s+(?:estos|los)\s+siete\s+barrios/i;
const COMMERCIAL=/env[ií]os?\s+gratis|env[ií]os?\s+sin\s+cargo|pedido\s+m[ií]nimo|m[ií]nimo\s+de\s+compra/i;
const AMOUNT=/\$\s?\d/;
const distanceRange=g=>g.minKm<0.1?'hasta '+km(g.maxKm):km(g.minKm)+' a '+km(g.maxKm);
// Fotos protegidas: banner del 10 % y mesa de Catering (decisión del dueño, 31/10/2026) y portadas de los videos.
export const PROTECTED_PHOTO=/catering-mesa|banner-tortas|banner-plato|editorial\/(?:celebrar|compartir|supermix|tutorial)\.jpg/;
export const ADDRESS_NOTE='Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.';
const sentences=text=>String(text||'').split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(Boolean);
/** Descripción publicada sin oraciones con importes, condiciones de envío o afirmaciones de dieta y alérgenos. */
export function safeDescription(text){
 return sentences(text).filter(s=>!AMOUNT.test(s)&&!COMMERCIAL.test(s)&&!FORBIDDEN_CLAIMS.test(s)).join(' ');
}

// ── Geografía ──
const polygon=text=>text.trim().split(/\s+/).map(p=>p.split(',').map(Number));
const POLY=Object.fromEntries(Object.entries(GEO.barrios).map(([slug,b])=>[slug,polygon(b.poligono)]));
function centroid(pts){
 let a=0,cx=0,cy=0;
 pts.forEach(([x0,y0],i)=>{const [x1,y1]=pts[(i+1)%pts.length],c=x0*y1-x1*y0;a+=c;cx+=(x0+x1)*c;cy+=(y0+y1)*c;});
 return [cx/(3*a),cy/(3*a)];
}
const segmentDistance=([px,py],[ax,ay],[bx,by])=>{const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/l)):0;return Math.hypot(px-ax-t*dx,py-ay-t*dy);};
const touches=(a,b)=>a.some(p=>b.some((q,i)=>segmentDistance(p,q,b[(i+1)%b.length])<5));
/** Barrios que comparten límite (según los polígonos de OpenStreetMap), en el orden de BARRIOS. */
export function barrioNeighbours(slug){
 return BARRIO_SLUGS.filter(other=>other!==slug&&(touches(POLY[slug],POLY[other])||touches(POLY[other],POLY[slug])));
}
const RUMBOS=['al este','al noreste','al norte','al noroeste','al oeste','al suroeste','al sur','al sureste'];
/** Rumbo del barrio visto desde el local (x = este, y = sur). */
export function barrioBearing(slug){
 const [x,y]=centroid(POLY[slug]),deg=(Math.atan2(-y,x)*180/Math.PI+360)%360;
 return RUMBOS[Math.round(deg/45)%8];
}
export function barrioGeo(slug){
 const g=GEO.barrios[slug];
 if(!g)throw new Error('Barrio sin datos geográficos: '+slug);
 return {...g,radioKm:GEO.radioActivoKm};
}

// Nombre del local junto al marcador; si no entra a la derecha, va a la izquierda.
function localLabel(unit,right){
 const size=unit*3.1,text='SAHTEN · Roca 1489',width=text.length*size*0.6,fits=unit*2.6+width<right-unit*2;
 return '<text class="mapa-local-nombre" x="'+(fits?unit*2.6:-unit*2.6).toFixed(1)+'" y="'+(unit*5.2).toFixed(1)+'" font-size="'+size.toFixed(1)+'"'+(fits?'':' text-anchor="end"')+'>'+text+'</text>';
}
/**
 * Mapa SVG propio: el barrio resaltado, los vecinos tenues, el local marcado y el anillo del radio activo.
 * Coordenadas en unidades de 10 m con el local en el origen (barrios-geo.json); el norte queda arriba.
 */
export function barrioMapSvg({focus=null,id='mapa',title,desc}={}){
 const radius=GEO.radioActivoKm*100;
 let box;
 if(focus){
  const pts=[...POLY[focus],[0,0]],xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  let [x0,y0,x1,y1]=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  const pad=Math.max(70,0.18*Math.max(x1-x0,y1-y0));
  x0-=pad;y0-=pad;x1+=pad;y1+=pad;
  const w=Math.max(x1-x0,420),h=Math.max(y1-y0,360),cx=(x0+x1)/2,cy=(y0+y1)/2;
  box=[cx-w/2,cy-h/2,w,h];
 }else box=[-radius-30,-radius-30,2*radius+60,2*radius+60];
 const [bx,by,bw,bh]=box.map(n=>Math.round(n)),unit=Math.max(bw,bh)/100;
 const inView=([x,y])=>x>bx+unit*4&&x<bx+bw-unit*4&&y>by+unit*3&&y<by+bh-unit*3;
 const path=pts=>'M'+pts.map(p=>p.join(' ')).join('L')+'Z';
 const shapes=BARRIO_SLUGS.filter(s=>s!==focus).map(s=>'<path class="mapa-vecino" d="'+path(POLY[s])+'"/>').join('')
  +(focus?'<path class="mapa-foco" d="'+path(POLY[focus])+'"/>':'');
 const labels=BARRIO_SLUGS.map(s=>{
  const [x,y]=centroid(POLY[s]),strong=!focus||s===focus;
  // Vicente López contiene el local: su nombre va corrido para no tapar el marcador.
  const [lx,ly]=s==='vicente-lopez'?[x+unit*3,y-unit*5]:[x,y];
  if(!inView([lx,ly]))return '';
  // Los nombres tenues no se superponen con el del local.
  if(!strong&&Math.abs(ly-unit*4)<unit*6&&Math.abs(lx)<unit*32)return '';
  return '<text class="'+(strong?'mapa-nombre':'mapa-nombre-vecino')+'" x="'+Math.round(lx)+'" y="'+Math.round(ly)+'" font-size="'+(unit*(strong?(focus?4.6:3.6):3)).toFixed(1)+'" text-anchor="middle">'+esc(GEO.barrios[s].nombre)+'</text>';
 }).join('');
 // Escala arriba a la izquierda: abajo suele estar el local.
 const scale=100,sx=bx+unit*5,sy=by+unit*7;
 return '<svg class="mapa-barrio" viewBox="'+[bx,by,bw,bh].join(' ')+'" role="img" aria-labelledby="'+id+'-titulo '+id+'-desc" preserveAspectRatio="xMidYMid meet">'
  +'<title id="'+id+'-titulo">'+esc(title)+'</title><desc id="'+id+'-desc">'+esc(desc)+'</desc>'
  +'<rect class="mapa-fondo" x="'+bx+'" y="'+by+'" width="'+bw+'" height="'+bh+'"/>'
  +shapes
  +'<circle class="mapa-radio" cx="0" cy="0" r="'+radius+'" stroke-width="'+(unit*0.45).toFixed(1)+'" stroke-dasharray="'+(unit*1.6).toFixed(1)+' '+(unit*1.2).toFixed(1)+'"/>'
  +labels
  +'<circle class="mapa-local" cx="0" cy="0" r="'+(unit*1.7).toFixed(1)+'" stroke-width="'+(unit*0.6).toFixed(1)+'"/>'
  +localLabel(unit,bx+bw)
  +'<g class="mapa-escala"><path d="M'+sx+' '+sy+'h'+scale+'" stroke-width="'+(unit*0.5).toFixed(1)+'"/><text x="'+(sx+scale/2)+'" y="'+(sy-unit*1.4).toFixed(1)+'" font-size="'+(unit*2.6).toFixed(1)+'" text-anchor="middle">1 km</text></g>'
  +'<text class="mapa-norte" x="'+(bx+bw-unit*5).toFixed(1)+'" y="'+(by+unit*6).toFixed(1)+'" font-size="'+(unit*3.2).toFixed(1)+'" text-anchor="middle">N ↑</text>'
  +'</svg>';
}

// ── Datos del menú ──
const visibleProducts=menu=>(menu.products||[]).filter(p=>p&&!p.retired&&!p.upsellOnly);
function groupProducts(menu,spec={}){
 const products=visibleProducts(menu),out=[];
 for(const id of spec.ids||[]){const p=products.find(x=>x.id===id);if(p&&!out.includes(p))out.push(p);}
 for(const word of spec.nombre||[])for(const p of products)if(fold(p.name).includes(fold(word))&&!out.includes(p))out.push(p);
 return out.slice(0,spec.max||out.length);
}
const formatPrice=(menu,price)=>{const n=Number(price);if(!Number.isFinite(n))return '';let shown=String(n);try{shown=n.toLocaleString(menu.store?.currency?.locale||'es-AR');}catch{/* idioma no soportado */}return (menu.store?.currency?.symbol||'$')+shown;};
const productHref=(root,p)=>root+'pedir/#pedido/'+encodeURIComponent(p.category||'');
const assetHref=(root,src)=>/^(?:https:\/\/|\/)/.test(src||'')?src:root+String(src||'').replace(/^\.?\//,'');
const methodLabels={efectivo:'efectivo',transferencia:'transferencia',mercadopago:'Mercado Pago',tarjeta:'tarjeta'};
function benefitText(menu){
 if(!editorialBenefitEnabled(menu))return '';
 const b=menu.payments.benefit,m=menu.payments.methods||{};
 const methods=['efectivo','transferencia'].filter(k=>m[k]);
 return 'Sí: '+Number(b.percent)+' % de descuento pagando con '+joinList(methods,'o')+', solo sobre los productos (el envío no participa). No se suma a otros descuentos: se aplica el mayor.';
}

/** Foto principal de la página, del menú vivo (producto por id) o del sitio publicado; null si no hay. */
function heroImage(menu,barrio){
 const spec=barrio.imagenPrincipal||{};
 if(spec.producto){
  const p=visibleProducts(menu).find(x=>x.id===spec.producto);
  return p?.image&&!PROTECTED_PHOTO.test(p.image)?{src:p.image,alt:p.name,product:p}:null;
 }
 if(spec.sitio){
  const src=menu.site?.images?.[spec.sitio],alt=spec.sitio==='historia'?menu.site?.historia?.imageAlt:'';
  return src&&!PROTECTED_PHOTO.test(src)&&alt&&!FAMILY_NAMES.test(alt)?{src,alt}:null;
 }
 return null;
}
/** «Mínimo 48 horas de anticipación» → «48 h» (el número sale del dato publicado; '' si no hay número). */
export const cateringHours=text=>{const n=/(\d+)\s*(?:h\b|horas?)/i.exec(String(text||''));return n?n[1]+' h':'';};
function context(menu,barrio){
 const geo=barrioGeo(barrio.slug),groups={};
 for(const [name,spec] of Object.entries(barrio.grupos||{}))groups[name]=groupProducts(menu,spec);
 const catering=menu.site?.catering||{},info=name=>(catering.info||[]).find(i=>fold(i.label).includes(name))?.value||'';
 const methods=Object.entries(menu.payments?.methods||{}).filter(([,on])=>on).map(([k])=>methodLabels[k]).filter(Boolean);
 const wa=phoneLabel(menu.store?.whatsapp);
 return {
  barrio,geo,groups,hero:heroImage(menu,barrio),
  tokens:{
   barrio:barrio.nombre,partido:geo.partido,min:geo.minKm<0.1?'':km(geo.minKm),mediana:km(geo.medianaKm),max:km(geo.maxKm),
   radio:km(geo.radioKm),rumbo:barrioBearing(barrio.slug),direccion:menu.store?.address||'',whatsapp:wa,metodos:joinList(methods),
   beneficio:benefitText(menu),catering_zona:midSentence(info('cobertura')||info('zona')),
   // Dato confirmado por el dueño: 48 horas (docs/SEO-GEO-AEO.md §2). Si el sitio publicado trae el texto, se usa ese.
   catering_anticipacion:info('anticip')||'Mínimo 48 horas de anticipación',
   catering_horas:cateringHours(info('anticip')||'Mínimo 48 horas de anticipación'),
  },
 };
}
/** Reemplaza los marcadores; devuelve '' si alguno queda vacío (la pregunta o el párrafo no se publica). */
function fill(text,ctx,menu){
 let empty=false;
 const out=String(text||'').replace(/\{\{([a-z_]+)(?::([a-z0-9_-]+))?\}\}/g,(_,key,arg)=>{
  let value='';
  if(key==='lista')value=joinList((ctx.groups[arg]||[]).map(p=>p.name));
  else if(key==='desc'){const p=visibleProducts(menu).find(x=>x.id===arg);value=p?safeDescription(publicProductDescription(menu,p)):'';}
  else value=ctx.tokens[key]??'';
  if(!String(value).trim())empty=true;
  return value;
 });
 return empty?'':out;
}
/** Textos de arriba: si faltan los platos que nombran, se usa la versión general (no se promete lo que no hay en la carta). */
function headline(menu,barrio,ctx){
 const full={h1:barrio.h1,description:barrio.descripcion,respuesta:barrio.respuesta,concepto:barrio.concepto};
 const req=barrio.requiere;
 if(!req)return fillHeadline(full,barrio,ctx,menu);
 const ids=visibleProducts(menu).map(p=>p.id);
 const ok=(req.ids||[]).every(id=>ids.includes(id))&&(req.grupos||[]).every(g=>(ctx.groups[g]||[]).length);
 const chosen=ok?full:{h1:barrio.h1Base||barrio.h1,description:barrio.descripcionBase||barrio.descripcion,respuesta:barrio.respuestaBase||barrio.respuesta,concepto:barrio.conceptoBase||barrio.concepto,base:true};
 return fillHeadline(chosen,barrio,ctx,menu);
}
/** Los textos de arriba también pueden llevar marcadores (p. ej. {{catering_horas}}); sin dato, el armado falla. */
function fillHeadline(head,barrio,ctx,menu){
 const out={...head};
 for(const key of ['h1','description','respuesta','concepto']){
  out[key]=fill(head[key],ctx,menu);
  if(!out[key])throw new Error('Falta un dato publicado para «'+key+'» de '+barrio.slug+': '+head[key]);
 }
 return out;
}

// ── Piezas ──
const ROOT='../../';
const button=(href,text,cls='barrio-boton')=>'<a class="'+cls+'" href="'+esc(href)+'">'+esc(text)+' <span aria-hidden="true">↗</span></a>';
const hoursBlock=(menu,kind,title)=>{const text=seoServiceHoursText(menu,kind);return '<div class="barrio-horario" data-service-hours-block'+(text?'':' hidden')+'><h3>'+esc(title)+'</h3><p data-service-hours="'+kind+'" style="white-space:pre-line">'+esc(text)+'</p></div>';};
function productItem(menu,p,{variant,index}){
 const description=safeDescription(publicProductDescription(menu,p)),price=menu.config?.showPrices===false?'':formatPrice(menu,p.price);
 const img=p.image?'<img src="'+esc(assetHref(ROOT,p.image))+'" alt="'+esc(p.name)+'" width="800" height="600" loading="lazy" decoding="async">':'';
 const priceTag=price?'<span class="plato-precio" data-precio>'+esc(price)+'</span>':'';
 const number=variant==='recorrido'?'<span class="plato-numero" aria-hidden="true">'+String(index+1).padStart(2,'0')+'</span>':'';
 const showImage=variant==='grilla'||variant==='tablas'||variant==='para-llevar';
 return '<li class="plato plato--'+variant+'" data-producto="'+esc(p.id)+'"><a href="'+esc(productHref(ROOT,p))+'">'
  +(showImage?'<span class="plato-foto">'+(img||'<span class="plato-sin-foto" aria-hidden="true">'+esc(p.name.slice(0,1))+'</span>')+'</span>':'')
  +'<span class="plato-texto">'+number+'<span class="plato-nombre">'+esc(p.name)+'</span>'
  +(description&&variant!=='grilla'?'<span class="plato-desc">'+esc(description)+'</span>':'')
  +priceTag+'</span></a></li>';
}
// En las grillas con foto no se repite la foto principal de la página (el plato ya está arriba, con nombre y precio).
const PHOTO_VARIANTS=['grilla','tablas','para-llevar'];
const productList=(menu,products,variant,offset=0,heroId='')=>(products=PHOTO_VARIANTS.includes(variant)&&heroId?products.filter(p=>p.id!==heroId):products).length?'<ul class="platos platos--'+variant+'">'+products.map((p,i)=>productItem(menu,p,{variant,index:i+offset})).join('')+'</ul>':'';
const sectionTag=(name,inner,{id=name,hidden=false,cls=''}={})=>'<section class="barrio-seccion barrio-seccion--'+name+(cls?' '+cls:'')+'" id="'+id+'" data-seccion="'+name+'"'+(hidden?' hidden':'')+'>'+inner+'</section>';

function secondaryAction(menu,barrio,ctx,head={}){
 const a=barrio.accionSecundaria;if(!a)return '';
 // Con la versión general (faltan los platos que nombra), no se ofrece ir a la sección de esos platos.
 if(head.base&&!['como-llegar','whatsapp-catering','whatsapp-ingredientes','historia','mapa'].includes(a.destino))return '';
 const wa=waNumber(menu);
 const href={
  'como-llegar':menu.store?.address?mapsLink(menu.store.address):'',
  'whatsapp-catering':wa?'https://wa.me/'+wa+'?text='+encodeURIComponent('Hola, quiero consultar por catering'):'',
  'whatsapp-ingredientes':wa?'https://wa.me/'+wa+'?text='+encodeURIComponent('Hola, quiero consultar ingredientes de un plato'):'',
  historia:ROOT+'nuestra-historia/',
 }[a.destino]??('#'+a.destino);
 return href?button(href,a.texto,'barrio-boton barrio-boton--secundario'):'';
}

const SECTIONS={
 respuesta(menu,barrio,ctx,head){
  const text='<p class="barrio-concepto">'+esc(head.concepto)+'</p><h1>'+esc(head.h1)+'</h1>'
   +'<p class="barrio-respuesta">'+esc(head.respuesta)+'</p>'
   +'<div class="barrio-acciones">'+button(ROOT+'pedir/',barrio.botonPrincipal||'Pedí ahora')+secondaryAction(menu,barrio,ctx,head)+'</div>'
   +'<p class="barrio-aviso-chico">'+esc(ADDRESS_NOTE)+'</p>';
  const hero=ctx.hero;
  if(!hero)return sectionTag('respuesta',text,{id:'inicio-barrio'});
  // Imagen principal: medidas fijas y prioridad alta (es la más grande de arriba); el resto de las fotos va con lazy.
  const price=hero.product&&menu.config?.showPrices!==false?formatPrice(menu,hero.product.price):'';
  const caption=hero.product?'<figcaption><a href="'+esc(productHref(ROOT,hero.product))+'">'+esc(hero.product.name)+(price?' · <span data-precio>'+esc(price)+'</span>':'')+' ↗</a></figcaption>':'';
  return sectionTag('respuesta','<div class="barrio-portada-texto">'+text+'</div><figure class="barrio-portada"><img src="'+esc(assetHref(ROOT,hero.src))+'" alt="'+esc(hero.alt)+'" width="800" height="600" fetchpriority="high" decoding="async">'+caption+'</figure>',{id:'inicio-barrio',cls:'barrio-seccion--con-imagen'});
 },
 'pedido-directo'(menu,barrio,ctx){
  const t=barrio.textos['pedido-directo'];
  const steps=t.pasos.map(p=>fill(p,ctx,menu)).filter(Boolean);
  const benefit=ctx.tokens.beneficio;
  return sectionTag('pedido-directo','<h2>'+esc(t.titulo)+'</h2><p>'+esc(t.intro)+'</p>'
   +'<div class="barrio-opciones">'+t.opciones.map(o=>'<article class="barrio-opcion"><h3>'+esc(o.titulo)+'</h3><p>'+esc(o.texto)+'</p></article>').join('')+'</div>'
   +(steps.length?'<ol class="barrio-pasos">'+steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>':'')
   +(benefit?'<p class="barrio-beneficio" data-payment-benefit><strong>Beneficio vigente.</strong> '+esc(benefit.replace(/^Sí:\s*/,''))+'</p>':''));
 },
 retiro(menu,barrio,ctx){
  const t=barrio.textos.retiro,address=menu.store?.address||'';
  return sectionTag('retiro','<div class="barrio-retiro-texto"><h2>'+esc(t.titulo)+'</h2><p>'+esc(fill(t.texto,ctx,menu))+'</p>'
   +(address?'<p><a class="barrio-enlace" href="'+esc(mapsLink(address))+'">Cómo llegar a '+esc(address)+' ↗</a></p>':'')+'</div>'
   +hoursBlock(menu,'opening','Apertura y retiro'));
 },
 mapa(menu,barrio,ctx){
  const {geo,tokens}=ctx,t=barrio.textos.mapa||{},variant=t.variante||'normal';
  const where=geo.contieneLocal?'El local de SAHTEN (Roca 1489) está dentro de '+barrio.nombre:barrio.nombre+' aparece resaltado '+tokens.rumbo+' del local de SAHTEN (Roca 1489)';
  // El círculo es una referencia en línea recta: la zona la decide el recorrido por calle (src/core/delivery.js).
  const desc=where+', con los barrios vecinos en tono suave y un círculo punteado de referencia de '+tokens.radio+' en línea recta. '
   +(geo.contieneLocal||!tokens.min?'El punto más lejano del barrio está a '+tokens.max:barrio.nombre+' queda entre '+tokens.min+' y '+tokens.max)+' del local en línea recta.';
  const svg=barrioMapSvg({focus:barrio.slug,id:'mapa-'+barrio.slug,title:'Mapa de '+barrio.nombre+' y el local de SAHTEN',desc});
  // Sin «punto más cercano» cuando redondea a 0 km y el local no está en el barrio (Florida).
  const facts=[
   geo.contieneLocal?['0 km','el local está en el barrio']:tokens.min?[tokens.min,'punto más cercano']:null,
   [tokens.mediana,'la mitad del barrio, a menos de'],
   [tokens.max,'punto más lejano'],
  ].filter(Boolean);
  if(barrio.menosDe2KmPct)facts.push([barrio.menosDe2KmPct+' %','del barrio, a menos de 2 km']);
  return sectionTag('mapa','<h2>'+esc(t.titulo||'Dónde queda '+barrio.nombre)+'</h2>'
   +'<figure class="barrio-mapa barrio-mapa--'+variant+'">'+svg+'<figcaption>'
   +'<dl class="barrio-distancias">'+facts.map(([v,l])=>'<div><dt>'+esc(l)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'
   +'<p>Distancias en línea recta desde el local; la tienda confirma con el recorrido. El círculo punteado marca '+esc(tokens.radio)+' en línea recta, solo como referencia: la cobertura depende del recorrido por calle hasta tu dirección.</p>'
   +'</figcaption></figure>',{cls:'barrio-seccion--mapa-'+variant});
 },
 horarios(menu,barrio){
  const withPickup=barrio.secciones.includes('retiro');
  return sectionTag('horarios','<h2>Horarios</h2><div class="barrio-horarios">'+hoursBlock(menu,'delivery','Delivery a '+barrio.nombre)+(withPickup?'':hoursBlock(menu,'opening','Apertura y retiro en el local'))+'</div>');
 },
 grilla(menu,barrio,ctx){
  const t=barrio.textos.grilla;
  const blocks=t.bloques.map(b=>{const list=productList(menu,ctx.groups[b.grupo]||[],'grilla',0,ctx.hero?.product?.id);return list?'<h3>'+esc(b.titulo)+'</h3>'+list:'';}).join('');
  if(!blocks)return '';
  return sectionTag('grilla','<h2>'+esc(t.titulo)+'</h2><p class="barrio-nota">'+esc(t.intro)+'</p>'+blocks+'<p>'+button(ROOT+'pedir/','Ver la carta completa')+'</p>');
 },
 historia(menu,barrio){
  // Resumen propio y corto (sin nombres): no se copia el texto de /nuestra-historia/, solo se enlaza.
  const t=barrio.textos.historia,photo=menu.site?.images?.familia;
  return sectionTag('historia','<div class="barrio-historia-texto"><h2>'+esc(t.titulo)+'</h2>'+t.parrafos.map(p=>'<p>'+esc(p)+'</p>').join('')
   +'<p><a class="barrio-enlace" href="'+ROOT+'nuestra-historia/">'+esc(t.enlace)+' ↗</a></p></div>'
   +(photo?'<figure class="barrio-historia-foto"><img src="'+esc(assetHref(ROOT,photo))+'" alt="'+esc(t.fotoAlt)+'" loading="lazy" decoding="async"></figure>':''));
 },
 'para-llevar'(menu,barrio,ctx){
  const t=barrio.textos['para-llevar'],list=productList(menu,ctx.groups[t.grupo]||[],'para-llevar',0,ctx.hero?.product?.id);
  return list?sectionTag('para-llevar','<h2>'+esc(t.titulo)+'</h2><p>'+esc(t.intro)+'</p>'+list):'';
 },
 tablas(menu,barrio,ctx){
  const t=barrio.textos.tablas,list=productList(menu,ctx.groups[t.grupo]||[],'tablas',0,ctx.hero?.product?.id);
  return list?sectionTag('tablas','<h2>'+esc(t.titulo)+'</h2><p>'+esc(t.intro)+'</p>'+list):'';
 },
 'dos-caminos'(menu,barrio,ctx){
  // Martínez: juntada en casa (tablas, a la grilla de esta página) o evento (catering por WhatsApp), lado a lado.
  const t=barrio.textos['dos-caminos'],a=t.juntada,b=t.evento,wa=waNumber(menu);
  const hasTables=(ctx.groups[barrio.textos.tablas?.grupo]||[]).length>0;
  return sectionTag('dos-caminos','<h2 class="barrio-oculto-visual">Dos formas de reunirse</h2><div class="barrio-caminos">'
   +'<article class="barrio-camino barrio-camino--juntada"><p class="barrio-camino-pregunta">'+esc(a.pregunta)+'</p><h3>'+esc(a.titulo)+'</h3><p>'+esc(a.texto)+'</p>'
   +'<div class="barrio-acciones">'+button(hasTables?'#tablas':ROOT+'pedir/',a.boton)+'</div></article>'
   +'<article class="barrio-camino barrio-camino--evento"><p class="barrio-camino-pregunta">'+esc(b.pregunta)+'</p><h3>'+esc(b.titulo)+'</h3>'
   +'<ol class="barrio-pasos barrio-pasos--catering">'+b.pasos.map(p=>fill(p,ctx,menu)).filter(Boolean).map(p=>'<li>'+esc(p)+'</li>').join('')+'</ol>'
   +'<div class="barrio-acciones">'+(wa?button('https://wa.me/'+wa+'?text='+encodeURIComponent('Hola, quiero consultar por catering'),b.boton):'')
   +'<a class="barrio-enlace" href="'+ROOT+'catering/">'+esc(b.enlace)+' ↗</a></div></article></div>');
 },
 garbanzos(menu,barrio,ctx){
  const t=barrio.textos.garbanzos,wa=waNumber(menu);
  const blocks=t.bloques.map(b=>{const list=productList(menu,ctx.groups[b.grupo]||[],'lista');return list?'<div class="barrio-columna"><h3>'+esc(b.titulo)+'</h3>'+list+'</div>':'';}).join('');
  if(!blocks)return '';
  return sectionTag('garbanzos','<h2>'+esc(t.titulo)+'</h2><div class="barrio-columnas">'+blocks+'</div>'
   +'<p class="barrio-aviso" role="note">'+esc(t.aviso)+(wa?' <a class="barrio-enlace" href="https://wa.me/'+wa+'?text='+encodeURIComponent('Hola, quiero consultar ingredientes de un plato')+'">Consultar por WhatsApp ↗</a>':'')+'</p>');
 },
 recorrido(menu,barrio,ctx){
  const t=barrio.textos.recorrido;let offset=0;
  const blocks=t.bloques.map(b=>{const items=ctx.groups[b.grupo]||[],list=productList(menu,items,'recorrido',offset);offset+=items.length;return list?'<h3>'+esc(b.titulo)+'</h3>'+list:'';}).join('');
  if(!blocks)return '';
  return sectionTag('recorrido','<h2>'+esc(t.titulo)+'</h2><p>'+esc(t.intro)+'</p>'+blocks);
 },
 faq(menu,barrio,ctx){
  const items=barrio.faq.map(f=>({q:f.q,a:fill(f.a,ctx,menu)})).filter(f=>f.a);
  return sectionTag('faq','<h2>Preguntas frecuentes sobre '+esc(barrio.nombre)+'</h2><div class="barrio-faq">'+items.map(f=>'<div class="barrio-pregunta"><h3>'+esc(f.q)+'</h3><p>'+esc(f.a)+'</p></div>').join('')+'</div>');
 },
 resenas(menu,barrio){
  // Reseñas y fotos reales del barrio: el dueño las carga después. Sin datos, la sección existe pero no se ve.
  const reviews=(barrio.resenas||[]).filter(r=>r?.texto&&r?.autor),photos=(barrio.fotos||[]).filter(f=>f?.src&&f?.alt);
  const has=reviews.length||photos.length;
  return sectionTag('resenas',has?'<h2>Lo que dicen en '+esc(barrio.nombre)+'</h2>'
   +reviews.map(r=>'<blockquote class="barrio-resena"><p>“'+esc(r.texto)+'”</p><cite>'+esc(r.autor)+(r.fuente?' · '+esc(r.fuente):'')+'</cite></blockquote>').join('')
   +(photos.length?'<div class="barrio-fotos">'+photos.map(f=>'<img src="'+esc(assetHref(ROOT,f.src))+'" alt="'+esc(f.alt)+'" loading="lazy" decoding="async">').join('')+'</div>':''):'',{hidden:!has});
 },
 vecinos(menu,barrio){
  const links=barrioNeighbours(barrio.slug).map(slug=>{const g=GEO.barrios[slug];return '<li><a href="../'+slug+'/"><strong>'+esc(g.nombre)+'</strong><span>'+esc(distanceRange(g))+'</span></a></li>';}).join('');
  return sectionTag('vecinos','<h2>Barrios vecinos</h2><ul class="barrio-vecinos">'+links+'</ul>'
   +'<p class="barrio-acciones"><a class="barrio-enlace" href="../">Todos los barrios donde repartimos ↗</a>'+button(ROOT+'pedir/','Pedir online')+'</p>');
 },
};

/** URL canónica de la página de un barrio. */
export function barrioUrl(menu,slug){
 const canonical=buildSeo(menu).canonical,base=canonical.endsWith('/')?canonical:canonical+'/';
 return new URL('delivery-y-retiro/'+slug+'/',base).href;
}
// Títulos de hasta 60 caracteres: «comida árabe», «delivery», el barrio y SAHTEN (con la marca completa no entran todos).
export const BARRIO_TITLE_MAX=60;
export const barrioTitle=barrio=>'Comida árabe con delivery en '+barrio.nombre+' | SAHTEN';

/** HTML de /delivery-y-retiro/<slug>/ antes de la cabecera común (editorial-shell.mjs pone cabecera y pie). */
export function buildBarrioPage(menu,slug,{version=''}={}){
 const barrio=BARRIOS.find(b=>b.slug===slug);
 if(!barrio)throw new Error('Barrio desconocido: '+slug);
 const seo=buildSeo(menu);
 if(!seo.canonical)throw new Error('Las páginas de barrio necesitan la dirección pública de la web');
 const base=seo.canonical.endsWith('/')?seo.canonical:seo.canonical+'/',url=barrioUrl(menu,slug),parent=new URL('delivery-y-retiro/',base).href;
 const ctx=context(menu,barrio),head=headline(menu,barrio,ctx),title=barrioTitle(barrio),geo=ctx.geo;
 const breadcrumb={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
  {'@type':'ListItem',position:1,name:'Inicio',item:seo.canonical},
  {'@type':'ListItem',position:2,name:'Delivery y retiro',item:parent},
  {'@type':'ListItem',position:3,name:barrio.nombre,item:url}]};
 // La página habla del mismo Restaurant de la portada (mismo @id y dirección real). Nunca un negocio con dirección en el barrio.
 const webPage={'@context':'https://schema.org','@type':'WebPage','@id':url+'#pagina',url,name:title,description:head.description,inLanguage:'es-AR',
  isPartOf:{'@type':'WebSite',url:seo.canonical,name:BARRIO_SITE_NAME},
  about:{'@id':seo.canonical+'#restaurant'},
  spatialCoverage:{'@type':'Place',name:barrio.nombre,containedInPlace:{'@type':'AdministrativeArea',name:geo.partido}},
  breadcrumb:{'@id':url+'#migas'}};
 breadcrumb['@id']=url+'#migas';
 const meta=(key,content,property)=>content?'<meta '+(property?'property':'name')+'="'+key+'" content="'+esc(content)+'">':'';
 const v=version?'?v='+encodeURIComponent(version):'';
 let body=barrio.secciones.map(name=>{const build=SECTIONS[name];if(!build)throw new Error('Sección desconocida «'+name+'» en '+slug);return build(menu,barrio,ctx,head);}).join('');
 // Un botón a una sección de la misma página que no se armó (por ejemplo, sin shawarmas en la carta) no se publica.
 body=body.replace(/<a class="barrio-boton barrio-boton--secundario" href="#([a-z-]+)">[\s\S]*?<\/a>/g,(link,id)=>body.includes('id="'+id+'"')?link:'');
 if(title.length>BARRIO_TITLE_MAX)throw new Error('Título de '+slug+' con más de '+BARRIO_TITLE_MAX+' caracteres: '+title);
 return '<!DOCTYPE html>\n<html lang="es">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
  +'<title>'+esc(title)+'</title>\n'+meta('description',head.description)+'\n<link rel="canonical" href="'+esc(url)+'">\n'
  +meta('og:type','website',true)+meta('og:title',title,true)+meta('og:description',head.description,true)+meta('og:url',url,true)+meta('og:image',seo.image,true)+meta('og:locale','es_AR',true)+'\n'
  +meta('twitter:card',seo.image?'summary_large_image':'summary')+meta('twitter:title',title)+meta('twitter:description',head.description)+'\n'
  +brandHeadTags(menu)+'\n'+ld(breadcrumb)+ld(webPage)+'\n'
  +'<link rel="stylesheet" href="'+ROOT+'editorial/barrios.css'+v+'">\n</head>\n'
  +'<body data-barrio="'+esc(slug)+'">\n<header></header>\n'
  +'<main class="barrio" data-acento="'+esc(barrio.acento)+'">'
  +'<nav class="barrio-migas" aria-label="Migas de pan"><a href="'+ROOT+'">Inicio</a> <span aria-hidden="true">›</span> <a href="../">Delivery y retiro</a> <span aria-hidden="true">›</span> <span aria-current="page">'+esc(barrio.nombre)+'</span></nav>'
  +body+'</main>\n<footer></footer>\n</body>\n</html>\n';
}

/** Problemas que impiden publicar una página de barrio (el deploy falla si la lista no está vacía). */
export function barrioPageProblems(html,{address='Roca 1489'}={}){
 const dom=new JSDOM(html),d=dom.window.document,problems=[];
 try{
  const main=d.querySelector('main');
  if(!main)return ['la página no tiene <main>'];
  const copy=main.cloneNode(true);copy.querySelectorAll('[data-precio]').forEach(el=>el.remove());
  const text=copy.textContent.replace(/\s+/g,' ');
  if(AMOUNT.test(text))problems.push('hay un importe fuera del precio de un plato');
  if(COMMERCIAL.test(text))problems.push('anuncia una condición general de envío o un mínimo');
  // El <title> y las descripciones (meta, Open Graph, Twitter) se revisan igual que el cuerpo.
  const meta=[d.title,...[...d.head.querySelectorAll('meta[content]')].filter(el=>/description|title/i.test(el.getAttribute('name')||el.getAttribute('property')||'')).map(el=>el.getAttribute('content'))].join(' · ');
  if(AMOUNT.test(meta))problems.push('hay un importe en el título o la descripción');
  if(COMMERCIAL.test(meta))problems.push('el título o la descripción anuncian una condición de envío o un mínimo');
  const claim=FORBIDDEN_CLAIMS.exec(text+' '+meta);
  if(claim)problems.push('afirma «'+claim[0]+'»');
  if(COVERAGE_CLAIM.test(text+' '+meta))problems.push('afirma cobertura total del barrio (la decide el recorrido)');
  const head=[...d.head.querySelectorAll('title,meta[content],script[type="application/ld+json"]')].map(el=>el.textContent+' '+(el.getAttribute('content')||'')).join(' ');
  const name=FAMILY_NAMES.exec(text+' '+head+' '+[...main.querySelectorAll('img[alt]')].map(i=>i.alt).join(' '));
  if([...d.querySelectorAll('main img')].some(i=>PROTECTED_PHOTO.test(i.getAttribute('src')||''))||main.querySelector('video'))problems.push('usa una foto protegida o un video');
  if(name)problems.push('nombra a la familia («'+name[0]+'»); la historia va en /nuestra-historia/');
  if(!d.querySelector('link[rel="canonical"]'))problems.push('falta la URL canónica');
  const nodes=[];
  const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){nodes.push(v);Object.values(v).forEach(walk);}};
  for(const el of d.querySelectorAll('script[type="application/ld+json"]')){
   try{walk(JSON.parse(el.textContent));}catch{problems.push('JSON-LD ilegible');}
  }
  const types=nodes.map(n=>[].concat(n['@type']||[])).flat();
  if(!types.includes('BreadcrumbList'))problems.push('falta BreadcrumbList');
  if(!types.includes('WebPage'))problems.push('falta WebPage');
  for(const n of nodes){
   const t=[].concat(n['@type']||[]);
   if(n.address&&!JSON.stringify(n.address).includes(address))problems.push('hay una dirección distinta del local ('+t.join(',')+')');
   if(t.some(x=>/LocalBusiness|Restaurant|FoodEstablishment|Store/.test(x))&&!JSON.stringify(n.address||'').includes(address))problems.push('hay un negocio ('+t.join(',')+') sin la dirección real del local');
  }
  return problems;
 }finally{dom.window.close();}
}
export function assertBarrioPageClean(slug,html){
 const problems=barrioPageProblems(html);
 if(problems.length)throw new Error('La página del barrio '+slug+' no se puede publicar: '+problems.join('; '));
}

/** Bloque «Barrios donde repartimos» de la página madre /delivery-y-retiro/ (se reemplaza en cada deploy). */
export function barriosIndexMarkup(){
 const svg=barrioMapSvg({id:'mapa-barrios',title:'Mapa de los siete barrios donde reparte SAHTEN',
  desc:'Los siete barrios alrededor del local de SAHTEN en Roca 1489, Vicente López: '+joinList(BARRIOS.map(b=>b.nombre))+'. El círculo punteado marca '+km(GEO.radioActivoKm)+' en línea recta, como referencia: la cobertura depende del recorrido por calle.'});
 const items=BARRIOS.map(b=>{const g=GEO.barrios[b.slug];return '<li><a href="'+b.slug+'/"><strong>'+esc(b.nombre)+'</strong><span>'+esc(/Ciudad Autónoma/.test(g.partido)?'CABA':'Partido de '+g.partido)+' · '+esc(g.contieneLocal?'acá está el local':distanceRange(g))+'</span><em>'+esc(b.concepto)+'</em></a></li>';}).join('');
 return '<section class="barrios-madre" id="barrios" data-barrios-madre><h2>Barrios donde repartimos</h2>'
  +'<p>Hacemos delivery en estos barrios alrededor del local; la cobertura de cada dirección depende del recorrido. Cada página muestra la distancia en línea recta y lo propio del barrio; la tienda confirma la cobertura, el costo de envío y el mínimo con tu dirección.</p>'
  +'<div class="barrios-madre-grilla"><figure class="barrio-mapa barrio-mapa--conjunto">'+svg+'</figure><ul class="barrios-madre-lista">'+items+'</ul></div></section>';
}
/** El bloque «Barrios donde repartimos» pasa los mismos controles que las páginas de barrio (cobertura, cifras, dieta, nombres). */
export function barriosIndexProblems(section){
 const text=section.textContent.replace(/\s+/g,' '),problems=[];
 if(COVERAGE_CLAIM.test(text))problems.push('afirma cobertura total (la decide el recorrido)');
 if(AMOUNT.test(text)||COMMERCIAL.test(text))problems.push('anuncia importes o condiciones de envío');
 if(FORBIDDEN_CLAIMS.test(text))problems.push('afirma dieta o alérgenos');
 if(FAMILY_NAMES.test(text))problems.push('nombra a la familia');
 return problems;
}
function assertBarriosIndexClean(section){
 const problems=barriosIndexProblems(section);
 if(problems.length)throw new Error('El bloque de barrios de /delivery-y-retiro/ no se puede publicar: '+problems.join('; '));
}
/**
 * Suma a la página conservada /delivery-y-retiro/ el bloque de barrios y su hoja de estilos, después de
 * accurateDeliveryPage. Reemplaza el bloque de un deploy anterior: no se duplica.
 */
export function addBarriosToDeliveryPage(html,{version=''}={}){
 const dom=new JSDOM(html),d=dom.window.document;
 try{
  const main=d.querySelector('main');
  if(!main)throw new Error('La página /delivery-y-retiro/ no tiene <main>');
  main.querySelectorAll('[data-barrios-madre]').forEach(el=>el.remove());
  d.head.querySelectorAll('link[href*="editorial/barrios.css"]').forEach(el=>el.remove());
  const block=d.createElement('div');block.innerHTML=barriosIndexMarkup();
  const section=block.firstElementChild;
  const where=[...main.querySelectorAll('h2')].find(h=>/d[oó]nde estamos/i.test(h.textContent));
  if(where)where.before(section);
  else{const cta=[...main.querySelectorAll(':scope > p')].find(p=>p.querySelector('a[href*="pedir"]'));if(cta)cta.before(section);else main.append(section);}
  d.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="../editorial/barrios.css'+(version?'?v='+encodeURIComponent(version):'')+'">');
  assertBarriosIndexClean(section);
  return dom.serialize();
 }finally{dom.window.close();}
}

/** 404 real: Cloudflare Pages la sirve con estado 404 en cualquier ruta que no exista (antes devolvía la portada con 200). */
// `root`: '/' en producción (la 404 se sirve en cualquier ruta); './' solo para la vista previa con rutas relativas.
export function buildNotFoundPage(menu,{version='',root='/'}={}){
 const v=version?'?v='+encodeURIComponent(version):'';
 const links=[['','Inicio'],['pedir/','Pedir online'],['menu/','Carta'],['delivery-y-retiro/','Delivery y retiro'],['catering/','Catering'],['nuestra-historia/','Nuestra historia']].map(([href,text])=>[root+href,text]);
 return '<!DOCTYPE html>\n<html lang="es">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n'
  +'<title>Página no encontrada | '+BARRIO_SITE_NAME+'</title>\n<meta name="robots" content="noindex">\n'+brandHeadTags(menu)+'\n'
  +'<link rel="stylesheet" href="'+root+'editorial/barrios.css'+v+'">\n</head>\n<body class="barrio-404-body">\n<header></header>\n'
  +'<main class="barrio barrio-404" data-acento="crema"><section class="barrio-seccion barrio-seccion--respuesta" data-seccion="respuesta">'
  +'<p class="barrio-concepto">Error 404</p><h1>No encontramos esta página</h1>'
  +'<p class="barrio-respuesta">Puede que la dirección esté mal escrita o que la página ya no exista.</p>'
  +'<ul class="barrio-404-enlaces">'+links.map(([href,text])=>'<li><a href="'+href+'">'+esc(text)+'</a></li>').join('')+'</ul></section></main>\n<footer></footer>\n</body>\n</html>\n';
}

export function redirectsFile(){
 return '# Rutas viejas que devolvían la portada con 200 (auditoría SEO del 08/12/2026)\n'+REDIRECTS.map(([from,to])=>from+' '+to+' 301').join('\n')+'\n';
}

/** Huella del contenido de una página de barrio, sin la versión de los recursos (?v=…), para fechar el sitemap. */
export function barrioContentHash(html){
 return createHash('sha256').update(String(html).replace(/\?v=[^"'\s>]*/g,'')).digest('hex').slice(0,16);
}
/**
 * Suma (o actualiza) las páginas de barrio en el sitemap conservado. `hashes` = {slug: barrioContentHash(html)}:
 * si la huella guardada en el sitemap anterior (comentario sahten-hash) es la misma, se conserva su lastmod;
 * si cambió el contenido, o no había huella, la fecha es la de este armado.
 */
export function sitemapWithBarrios(xml,canonical,changedAt=new Date(),hashes={}){
 const base=canonical.endsWith('/')?canonical:canonical+'/';
 const urls=BARRIO_SLUGS.map(slug=>[slug,new URL('delivery-y-retiro/'+slug+'/',base).href]);
 const previous=new Map();
 let out=xml.replace(/<url>[\s\S]*?<\/url>/g,block=>{
  const loc=/<loc>([^<]+)<\/loc>/.exec(block)?.[1],hit=urls.find(([,u])=>u===loc);
  if(!hit)return block;
  previous.set(loc,{lastmod:/<lastmod>([^<]+)<\/lastmod>/.exec(block)?.[1],hash:/<!--sahten-hash:([0-9a-f]+)-->/.exec(block)?.[1]});
  return '';
 });
 const blocks=urls.map(([slug,u])=>{
  const before=previous.get(u),hash=hashes[slug]||'';
  const lastmod=hash&&before?.hash===hash&&before.lastmod?before.lastmod:changedAt.toISOString();
  return '<url><loc>'+esc(u)+'</loc><lastmod>'+lastmod+'</lastmod>'+(hash?'<!--sahten-hash:'+hash+'-->':'')+'</url>';
 }).join('');
 if(!out.includes('</urlset>'))throw new Error('sitemap.xml sin </urlset>');
 return out.replace('</urlset>',blocks+'</urlset>');
}
