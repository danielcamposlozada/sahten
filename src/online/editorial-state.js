import {activeCampaigns,scheduleMatches,localDateParts} from '../core/promotions.js';
import {salesPaused} from '../core/sales-availability.js';
export const editorialEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const editorialPromoIcon='<span class="promo-icon" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none" focusable="false"><path d="M8 7h24a2 2 0 0 1 2 2v7a4 4 0 0 0 0 8v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7a4 4 0 0 0 0-8V9a2 2 0 0 1 2-2Z" fill="currentColor"/><path d="m14.25 25.75 11.5-11.5" stroke="var(--promo-icon-detail, #FFF4D6)" stroke-width="2.8" stroke-linecap="round"/><circle cx="15.5" cy="15.5" r="2.4" fill="var(--promo-icon-detail, #FFF4D6)"/><circle cx="24.5" cy="24.5" r="2.4" fill="var(--promo-icon-detail, #FFF4D6)"/></svg></span>';
export function editorialBenefitEnabled(menu){
 const b=menu.payments?.benefit,m=menu.payments?.methods||{};
 return menu.config?.enabled!==false&&b?.enabled===true&&Number(b.percent)===10&&b.channels?.online!==false&&!!(m.efectivo||m.transferencia);
}
/**
 * Guardas comerciales de una campaña pública, compartidas por la sección de promociones y el hero rotativo: tienda y precios
 * visibles, efectivo o transferencia habilitados, algún producto participante disponible y puntos adicionales mayores a 0.
 * Devuelve el total que se anuncia (beneficio por medio de pago + puntos adicionales) o null si la campaña no se publica.
 */
export function editorialCampaignOffer(menu,c,now=new Date()){
 if(!c||menu.config?.enabled===false||menu.config?.showPrices===false)return null;
 const b=menu.payments?.benefit,base=b?.enabled&&b.channels?.online!==false?Number(b.percent)||0:0;
 const methods=['efectivo','transferencia'].filter(m=>menu.payments?.methods?.[m]!==false);
 if(!methods.length)return null;
 const products=(menu.products||[]).filter(p=>c.productIds?.includes(p.id)&&!p.retired&&!p.upsellOnly&&!salesPaused(p,Number(now)));
 if(!products.length||!(Number(c.extraPercent)>0))return null;
 return {base,methods,products,total:base+Number(c.extraPercent||0)};
}
export function editorialCampaignMarkup(menu,now=new Date(),shopHref='pedir/'){
 return activeCampaigns(menu.promotions,now,'online').map(c=>{
  const offer=editorialCampaignOffer(menu,c,now);
  if(!offer)return '';
  const {methods,products}=offer;
  const total=offer.total,names=products.map(p=>p.name),validity=c.schedule?.until?'Hasta '+c.schedule.until:'Sin fecha final programada';
  return '<article class="public-promo" data-public-promotion="'+editorialEscape(c.id)+'"><div class="offer-head">'+editorialPromoIcon+'<div class="offer-names"><p class="combo-kicker">PROMOCIÓN VIGENTE</p><h2>'+editorialEscape(c.name)+'</h2></div></div>'
   +'<div class="offer-amounts"><p><strong>Hasta '+total+'% total</strong> con '+methods.join(' o ')+'. Incluye el beneficio por medio de pago.</p></div>'
   +'<details class="offer-details"><summary>Condiciones y platos participantes</summary><div class="offer-full-terms"><p class="promo-conditions">'+(c.maxUnits?'Hasta '+editorialEscape(c.maxUnits)+' unidad'+(Number(c.maxUnits)===1?'':'es')+' participante'+(Number(c.maxUnits)===1?'':'s')+' por pedido. ':'')+editorialEscape(validity)+'. Envío excluido. No acumulable con otras promociones.</p><ul>'+names.map(n=>'<li>'+editorialEscape(n)+'</li>').join('')+'</ul></div></details><a class="combo-cta" href="'+editorialEscape(shopHref)+'?beneficio='+encodeURIComponent(c.id)+'#pedido">Elegir estos platos ↗</a></article>';
 }).join('');
}
export function loyaltyMenuProducts(menu){
 return (menu.products||[]).filter(product=>!product.retired&&!product.upsellOnly&&!salesPaused(product));
}
export function editorialLoyaltyMarkup(menu,programs=[],shopHref='pedir/'){
 if(menu.config?.enabled===false||menu.config?.showPrices===false||menu.promotions?.enabled!==true)return '';
 const money=n=>'$'+Number(n).toLocaleString('es-AR',{maximumFractionDigits:2});
 const available=loyaltyMenuProducts(menu);
 return programs.map(p=>{
  const products=available.filter(product=>p.productIds?.includes(product.id));
  if(!products.length)return '';
  const allMenu=available.length>0&&available.every(product=>p.productIds?.includes(product.id));
  const coverage=allMenu?'todo el menú disponible':'productos participantes';
  const total=Number(p.totalPercent??Number(p.extraPercent)+Number(p.paymentPercent||0));
  if(!Number.isFinite(total)||total<=0)return '';
  return '<article class="public-promo" data-public-promotion="'+editorialEscape(p.id)+'"><div class="offer-head">'+editorialPromoIcon+'<div class="offer-names"><p class="combo-kicker">'+(p.id==='first_online'?'TU PRIMER PEDIDO WEB':'VOLVÉ A ELEGIRNOS')+'</p><h2>'+editorialEscape(p.name)+'</h2></div></div><div class="offer-amounts">'
   +'<p><strong>Hasta '+total+'% total</strong> con efectivo o transferencia, en '+coverage+'.</p>'
   +(p.mercadopago?.enabled===true?'<p><strong>'+Number(p.mercadopago.totalPercent)+'% pagando con Mercado Pago</strong>'+ (Number(p.mercadopago.minEligibleSubtotal)>0?' desde '+money(p.mercadopago.minEligibleSubtotal)+' en '+coverage:' en '+coverage)+(p.mercadopago.maxExtraAmount==null?', sin tope de descuento.':', tope '+money(p.mercadopago.maxExtraAmount)+'.')+' Envío aparte.</p>':'')
   +'</div><details class="offer-details"><summary>'+(allMenu?'Condiciones del beneficio':'Condiciones y platos participantes')+'</summary><div class="offer-full-terms"><p class="promo-conditions">'+(Number(p.minEligibleSubtotal)>0?'Desde '+money(p.minEligibleSubtotal)+' en '+coverage+'.':allMenu?'En todo el menú disponible.':'Productos participantes.')+'</p><p>'+ (Number(p.minEligibleSubtotal)>0?'Mínimo en '+coverage+': '+money(p.minEligibleSubtotal)+'. ':'')+(p.maxExtraAmount!=null?'Tope del descuento adicional '+money(p.maxExtraAmount)+'. ':'')+'Incluye el beneficio por pago. Envío excluido. Un uso por teléfono. No acumulable con otras promociones. '+(p.endsOn?'Programa hasta '+editorialEscape(p.endsOn)+'. ':'Programa sin fecha final programada. ')+'Cada cupón vence '+Number(p.validDays)+' días después de su emisión.</p>'
   +'<p>'+(p.id==='first_online'?'Ingresá tu teléfono en la tienda para consultar el beneficio.':'El beneficio se emite después de confirmar y cobrar tu primera compra web. Usá el mismo teléfono para encontrarlo en tu próximo pedido.')+'</p>'
   +(allMenu?'':'<ul>'+products.map(product=>'<li>'+editorialEscape(product.name)+'</li>').join('')+'</ul>')+'</div></details><a class="combo-cta" href="'+editorialEscape(shopHref)+(allMenu?'':'?beneficio='+encodeURIComponent(p.id))+'#pedido">'+(allMenu?'Ver la carta ↗':'Ver productos del beneficio ↗')+'</a></article>';
 }).join('');
}
// Hero rotativo de la portada (08/12/2026). La página es estática: el navegador decide, con la hora de Buenos Aires y el
// motor de src/core/promotions.js, qué campañas públicas se anuncian. Una placa por campaña: vigente según su calendario
// o, si el anuncio está habilitado, dentro de su anticipo (advertising.advanceDays, igual que el ticket) como «Se viene».
// Fuera de fecha o apagada, la placa no existe. Texto, productos y fotos salen de la configuración y del menú.
const HERO_PROTECTED=/banner-tortas|banner-plato|catering-mesa/;
function heroUpcoming(c,now){
 const days=c.advertising.advanceDays==null?4:Math.max(0,Math.min(14,Number(c.advertising.advanceDays)||0));
 for(let d=1;d<=days;d++){const check=new Date(Number(now)+d*86400000);if(scheduleMatches(c.schedule,check))return localDateParts(check).iso;}
 return null;
}
/** Porcentajes escritos en el mensaje de la campaña («Hasta N%» → [N]). */
const heroPercents=t=>(String(t||'').match(/\d+(?:[.,]\d+)?(?=\s?%)/g)||[]).map(x=>Number(x.replace(',','.')));
export function editorialHeroPromos(menu,now=new Date()){
 if(menu.promotions?.enabled!==true)return [];
 const active=new Set(activeCampaigns(menu.promotions,now,'online').map(c=>c.id));
 return (menu.promotions.campaigns||[]).filter(c=>c&&c.enabled===true&&c.kind==='public'&&c.advertising?.enabled===true&&(!c.channels||c.channels.includes('online'))).map(c=>{
  // Las mismas guardas que la sección de promociones: si ella no la muestra, el hero tampoco.
  const offer=editorialCampaignOffer(menu,c,now);
  if(!offer)return null;
  // Si el mensaje anuncia un porcentaje distinto del total que hoy se aplica (por ejemplo, un total que suma el beneficio
  // por medio de pago cuando ese beneficio está apagado), el mensaje quedó desactualizado: la placa no se publica.
  const said=heroPercents(c.advertising.message);
  if(said.length&&Math.max(...said)!==offer.total)return null;
  // En el orden de la campaña.
  const ids=Array.isArray(c.productIds)?c.productIds:[];
  const products=[...offer.products].sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));
  const on=active.has(c.id),startsOn=on?null:heroUpcoming(c,now);
  return on||startsOn?{campaign:c,products,active:on,startsOn,total:offer.total}:null;
 }).filter(Boolean).sort((a,b)=>Number(b.active)-Number(a.active)||String(a.startsOn||'').localeCompare(String(b.startsOn||''))||(Number(b.campaign.priority)||0)-(Number(a.campaign.priority)||0)||String(a.campaign.id).localeCompare(String(b.campaign.id)));
}
const HERO_WEEKDAYS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
export function editorialHeroDate(iso){
 const [y,m,d]=String(iso).split('-').map(Number);
 return HERO_WEEKDAYS[new Date(Date.UTC(y,m-1,d)).getUTCDay()]+' '+String(d).padStart(2,'0')+'/'+String(m).padStart(2,'0');
}
/** Nombre corto del indicador: la parte del nombre de la campaña antes de « · ». */
export const editorialHeroShortName=name=>String(name||'').split(/\s+·\s+/)[0].trim()||String(name||'');
export function editorialHeroPromoSlide({campaign:c,products,active,startsOn},shopHref='pedir/'){
 // El mensaje va completo y textual: las condiciones de una promo no se recortan. Solo se resaltan los porcentajes.
 const message=String(c.advertising?.message||'').trim();
 const emphasis=t=>editorialEscape(t).replace(/(?:hasta\s+)?\d+(?:[.,]\d+)?\s?%/gi,'<strong>$&</strong>');
 const kicker=active?'PROMOCIÓN VIGENTE':'SE VIENE · DESDE EL '+editorialHeroDate(startsOn).toUpperCase();
 const href=active?shopHref+'?beneficio='+encodeURIComponent(c.id)+'#pedido':shopHref+'#pedido/'+encodeURIComponent(products[0].category||'');
 // Regla del dueño (08/12/2026): en el hero solo van productos con foto en el menú; «y N más» cuenta los demás.
 const shown=products.filter(p=>p.image&&!HERO_PROTECTED.test(p.image)).slice(0,3);
 const rest=products.length-shown.length;
 return '<div class="hero-slide-copy"><p class="eyebrow hero-anim" data-hero-promo-state="'+(active?'active':'upcoming')+'">'+editorialEscape(kicker)+'</p>'
  +'<h2 class="hero-anim">'+editorialEscape(c.name)+'</h2>'
  +(message?'<p class="hero-promo-message hero-anim">'+emphasis(message)+'</p>':'')
  +'<p class="hero-actions hero-anim"><a class="button primary" href="'+editorialEscape(href)+'">'+(active?'Elegir productos':'Ver productos')+' <span aria-hidden="true">↗</span></a></p></div>'
  // Fotos grandes según cuántas haya (data-count 1, 2 o 3): tarjetas 4:3 con medidas fijas por proporción (sin CLS).
  +(shown.length?'<ul class="hero-promo-products" data-count="'+shown.length+'" aria-label="Productos de la promoción">'+shown.map((p,i)=>'<li class="hero-anim" style="--d:'+(i+3)+'">'
   +'<img src="'+editorialEscape(p.image)+'" width="800" height="600" loading="lazy" decoding="async" alt=""><span>'+editorialEscape(p.name)+'</span></li>').join('')
   +(rest>0?'<li class="hero-promo-more hero-anim">y '+rest+' más</li>':'')+'</ul>'
   // Ningún producto con foto: el ícono de promoción de la marca y cuántos productos participan, sin nombres sueltos.
   :'<div class="hero-promo-products hero-promo-badge hero-anim">'+editorialPromoIcon+'<p>'+(products.length===1?'1 producto participa':products.length+' productos participan')+'</p></div>');
}
/**
 * Fondo y diagramación de cada placa visible, en el orden real del carrusel (incluido el paso de la última a la primera):
 * dos placas seguidas nunca comparten fondo ni diagramación. Fondos: naranja, verde y crema de marca, y el verde oscuro
 * (#183d23) aprobado por el dueño para la portada el 08/12/2026.
 * La primera es el hero de siempre (naranja, imagen a la derecha). Delivery va en verde. Las promos toman el primer tono
 * y la primera diagramación que no repitan la placa anterior ni, si es la última, la primera.
 */
export const HERO_SURFACES=['cream','deep','orange','green'];
export const HERO_LAYOUTS=['right','left','stack'];
export function editorialHeroLayout(kinds){
 const fixed={inicio:{surface:['orange'],layout:['right']},delivery:{surface:['green'],layout:['left','right']}};
 const out=[];
 kinds.forEach((kind,i)=>{
  const opts=fixed[kind]||{surface:HERO_SURFACES,layout:HERO_LAYOUTS};
  const prev=out[i-1],first=i===kinds.length-1&&i>0?out[0]:null;
  // Verde y verde oscuro cuentan como el mismo fondo: tampoco van seguidos.
  const same=(a,b,key)=>key==='surface'?(a==='deep'?'green':a)===(b==='deep'?'green':b):a===b;
  const ok=(v,key)=>(!prev||!same(prev[key],v,key))&&(!first||!same(first[key],v,key));
  out.push({surface:opts.surface.find(v=>ok(v,'surface'))||opts.surface[0],layout:opts.layout.find(v=>ok(v,'layout'))||opts.layout[0]});
 });
 return out;
}
