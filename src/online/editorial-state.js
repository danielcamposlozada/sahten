import {activeCampaigns,scheduleMatches,localDateParts} from '../core/promotions.js';
import {salesPaused} from '../core/sales-availability.js';
export const editorialEscape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const editorialPromoIcon='<span class="promo-icon" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none" focusable="false"><path d="M8 7h24a2 2 0 0 1 2 2v7a4 4 0 0 0 0 8v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7a4 4 0 0 0 0-8V9a2 2 0 0 1 2-2Z" fill="currentColor"/><path d="m14.25 25.75 11.5-11.5" stroke="var(--promo-icon-detail, #FFF4D6)" stroke-width="2.8" stroke-linecap="round"/><circle cx="15.5" cy="15.5" r="2.4" fill="var(--promo-icon-detail, #FFF4D6)"/><circle cx="24.5" cy="24.5" r="2.4" fill="var(--promo-icon-detail, #FFF4D6)"/></svg></span>';
export function editorialBenefitEnabled(menu){
 const b=menu.payments?.benefit,m=menu.payments?.methods||{};
 return menu.config?.enabled!==false&&b?.enabled===true&&Number(b.percent)===10&&b.channels?.online!==false&&!!(m.efectivo||m.transferencia);
}
export function editorialCampaignMarkup(menu,now=new Date(),shopHref='pedir/'){
 if(menu.config?.enabled===false||menu.config?.showPrices===false)return '';
 const b=menu.payments?.benefit,base=b?.enabled&&b.channels?.online!==false?Number(b.percent)||0:0;
 const methods=['efectivo','transferencia'].filter(m=>menu.payments?.methods?.[m]!==false);
 if(!methods.length)return '';
 return activeCampaigns(menu.promotions,now,'online').map(c=>{
  const products=(menu.products||[]).filter(p=>c.productIds?.includes(p.id)&&!p.retired&&!p.upsellOnly&&!salesPaused(p,Number(now)));
  if(!products.length||!(Number(c.extraPercent)>0))return '';
  const total=base+Number(c.extraPercent||0),names=products.map(p=>p.name),validity=c.schedule?.until?'Hasta '+c.schedule.until:'Sin fecha final programada';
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
// Hero rotativo de la portada (08/12/2026): precio con el formato de /menu/ y promoción de las tablas.
// La página es estática: el navegador decide con la hora de Buenos Aires (motor de src/core/promotions.js) si la campaña
// está vigente o empieza dentro de su anticipo (advertising.advanceDays, como el anuncio del ticket). Texto e importes salen
// de la configuración publicada; nada se escribe a mano.
export const HERO_TABLES_CAMPAIGN='central-tables';
export function editorialPrice(menu,n){
 let shown=String(n);try{shown=Number(n).toLocaleString(menu.store?.currency?.locale||'es-AR');}catch(e){/* idioma no soportado: número simple */}
 return (menu.store?.currency?.symbol||'$')+shown;
}
export function editorialHeroPromo(menu,now=new Date()){
 if(menu.config?.enabled===false||menu.config?.showPrices===false||menu.promotions?.enabled!==true)return null;
 const c=(menu.promotions.campaigns||[]).find(x=>x?.id===HERO_TABLES_CAMPAIGN);
 if(!c||c.enabled!==true||c.kind!=='public'||(c.channels&&!c.channels.includes('online')))return null;
 const products=(menu.products||[]).filter(p=>c.productIds?.includes(p.id)&&!p.retired&&!p.upsellOnly&&!salesPaused(p,Number(now)));
 if(!products.length)return null;
 const active=activeCampaigns(menu.promotions,now,'online').some(x=>x.id===c.id);
 const days=c.advertising?.enabled!==true?0:c.advertising.advanceDays==null?4:Math.max(0,Math.min(14,Number(c.advertising.advanceDays)||0));
 let startsOn=null;
 for(let d=1;!active&&!startsOn&&d<=days;d++){const check=new Date(Number(now)+d*86400000);if(scheduleMatches(c.schedule,check))startsOn=localDateParts(check).iso;}
 if(!active&&!startsOn)return null;
 return {campaign:c,products,active,startsOn};
}
const HERO_WEEKDAYS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
export function editorialHeroDate(iso){
 const [y,m,d]=String(iso).split('-').map(Number);
 return HERO_WEEKDAYS[new Date(Date.UTC(y,m-1,d)).getUTCDay()]+' '+String(d).padStart(2,'0')+'/'+String(m).padStart(2,'0');
}
export function editorialHeroPromoMarkup(menu,now=new Date(),shopHref='pedir/'){
 const promo=editorialHeroPromo(menu,now);
 if(!promo)return '';
 const {campaign:c,products,active,startsOn}=promo;
 const message=String(c.advertising?.enabled===true&&c.advertising.message||'').trim();
 // Los porcentajes del mensaje se destacan tal como están escritos en la campaña.
 const emphasis=t=>editorialEscape(t).replace(/(?:hasta\s+)?\d+(?:[.,]\d+)?\s?%/gi,'<strong>$&</strong>');
 const kicker=active?'PROMOCIÓN VIGENTE':'SE VIENE · DESDE EL '+editorialHeroDate(startsOn).toUpperCase();
 const href=active?shopHref+'?beneficio='+encodeURIComponent(c.id)+'#pedido':shopHref+'#pedido/'+encodeURIComponent(products[0].category||'');
 return '<div class="hero-slide-copy"><p class="eyebrow hero-anim" data-hero-promo-state="'+(active?'active':'upcoming')+'">'+editorialEscape(kicker)+'</p>'
  +'<h2 class="hero-anim">'+editorialEscape(c.name)+'</h2>'
  +(message?'<p class="hero-promo-message hero-anim">'+emphasis(message)+'</p>':'')
  +'<a class="button primary hero-anim" href="'+editorialEscape(href)+'">'+(active?'Elegir tablas':'Ver las tablas')+' <span aria-hidden="true">↗</span></a></div>'
  +'<ul class="hero-promo-products" aria-label="Productos de la promoción">'+products.map((p,i)=>'<li class="hero-anim" style="--d:'+(i+3)+'">'+(p.image&&!/banner-tortas|banner-plato|catering-mesa/.test(p.image)?'<img src="'+editorialEscape(p.image)+'" width="160" height="160" loading="lazy" decoding="async" alt="">':'')+'<span>'+editorialEscape(p.name)+'</span></li>').join('')+'</ul>';
}
