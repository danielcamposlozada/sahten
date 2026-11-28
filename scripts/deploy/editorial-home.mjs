import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {createHash} from 'node:crypto';
const versionHash=createHash('sha256');
for(const file of ['design.css','production.css','checkout.css','home-runtime.js','editorial-shell.css','editorial-shell.js','editorial-pages.css'])versionHash.update(await fs.readFile('media/sahten-editorial/'+file));
for(const file of ['editorial-state.js','storefront.js'])versionHash.update(await fs.readFile('src/online/'+file));
export const editorialAssetVersion=process.env.GITHUB_SHA||versionHash.digest('hex').slice(0,16);

const descriptionRegistry=JSON.parse(await fs.readFile('media/sahten-editorial/product-descriptions.json','utf8')).products;
// Metadatos de los videos (duración visible, fecha de subida) y versión por contenido para no servir copias viejas.
const videoMeta=JSON.parse(await fs.readFile('media/sahten-editorial/videos.json','utf8').catch(()=>'{}'));
const videoVersion=async id=>createHash('sha256').update(await fs.readFile('media/sahten-editorial/'+id+'.mp4')).update(await fs.readFile('media/sahten-editorial/'+id+'.jpg')).digest('hex').slice(0,12);
const clock=s=>{const n=Math.round(Number(s)||0);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Cobertura, mínimo y costo de envío dependen de la dirección (decisión del dueño, 28/11/2026): la web no publica cifras generales.
const COVERAGE_CHECK='Validá tu dirección en la tienda para consultar la cobertura disponible.';
const MINIMUM_BY_ADDRESS='El mínimo y el costo de envío dependen de tu dirección y del recorrido. La tienda calcula ambos antes de confirmar el pedido.';
export const deliveryCoverageText=COVERAGE_CHECK+' '+MINIMUM_BY_ADDRESS;
export const deliveryStoreLinkText='Ir a la tienda y validar mi dirección';
// Oraciones que hablan de importes, mínimos, envío gratis o tarifas: no se publican como dato general.
const COMMERCIAL_FIGURE=/\$\s?\d|m[ií]nimo|gratis|env[ií]o|costo|tarifa|recargo/i;
export const publishedAmount=/\$\s?\d|env[ií]o gratis desde|pedido m[ií]nimo/i;
/** Conserva del texto libre de zona solo las oraciones sin cifras comerciales (por ejemplo, la lista de barrios). */
export function deliveryZoneWithoutAmounts(text){
 return String(text||'').replace(/\s+/g,' ').trim().split(/(?<=\.)\s+/).filter(s=>s&&!COMMERCIAL_FIGURE.test(s)&&!deliveryCoverageText.includes(s)).join(' ');
}
// Párrafo de texto libre (pages.js solo emite texto y <br>): los botones o enlaces que siguen no son parte de la zona.
const plainParagraph=el=>el.tagName==='P'&&[...el.children].every(c=>c.tagName==='BR');
export function accurateEditorialMenu(source){
 const menu=structuredClone(source);
 menu.site.productDescriptions=descriptionRegistry;
 const faq=menu.site?.faq?.items||[];
 for(const item of faq){
  if(/zonas.*delivery/i.test(item.q))item.a=COVERAGE_CHECK+' La entrega depende del recorrido y del horario vigente.';
  if(/mínimo.*delivery/i.test(item.q))item.a=MINIMUM_BY_ADDRESS;
  if(/envío.*costo/i.test(item.q))item.a='La tienda muestra el importe y los beneficios de envío disponibles al validar tu dirección. El envío no participa del descuento por medio de pago.';
 }
 if(menu.site?.delivery)menu.site.delivery.extra=[deliveryZoneWithoutAmounts(menu.site.delivery.extra),deliveryCoverageText].filter(Boolean).join(' ');
 if(Array.isArray(menu.site?.hero?.highlights))menu.site.hero.highlights=menu.site.hero.highlights.filter(h=>!COMMERCIAL_FIGURE.test((h?.title||'')+' '+(h?.text||'')));
 return menu;
}
/** Descripción de /delivery-y-retiro/ sin importes ni horarios fijos (los horarios cambian; la página los muestra desde el calendario). */
export function deliveryPageDescription(menu){
 const name=menu.store?.name||'',where=menu.site?.seo?.locality?' en '+menu.site.seo.locality:'';
 return ('Horarios de apertura, retiro y delivery'+(name?' de '+name:'')+where+'. Validá tu dirección en la tienda para consultar cobertura, costo de envío y mínimo.').replace(/\s+/g,' ').trim();
}
/**
 * Corrige la página conservada /delivery-y-retiro/ en el deploy, sin regenerarla:
 * horarios desde los calendarios vigentes, zona sin cifras, descripción sin cifras.
 * Si no encuentra un nodo, lo deja como estaba y lo informa en `report`.
 */
export function accurateDeliveryPage(html,{opening='',delivery='',schema=null,description='',storeHref='../pedir/'}={}){
 const report={hours:0,hiddenHours:[],zone:'missing',barrios:false,description:0,schema:false,leftovers:[]};
 const dom=new JSDOM(html),d=dom.window.document;
 try{
  const main=d.querySelector('main');
  if(!main){report.leftovers.push('sin <main>');return {html,report};}
  for(const el of main.querySelectorAll('[data-service-hours]')){
   const kind=el.dataset.serviceHours,text=kind==='opening'?opening:kind==='delivery'?delivery:null;
   if(text===null)continue;
   el.textContent=text;report.hours++;
   const block=el.closest('[data-service-hours-block]');
   if(block)block.hidden=!text;
   if(!text)report.hiddenHours.push(kind);
  }
  const heading=[...main.querySelectorAll('h2')].find(h=>/zona de reparto/i.test(h.textContent));
  if(heading){
   const old=[];
   for(let el=heading.nextElementSibling;el&&(plainParagraph(el)||el.matches('p[data-delivery-zone],p[data-delivery-coverage]'));el=el.nextElementSibling)old.push(el);
   const zone=deliveryZoneWithoutAmounts(old.filter(p=>!p.hasAttribute('data-delivery-coverage')).map(p=>p.textContent).join(' '));
   const add=(attr,build)=>{const p=d.createElement('p');p.setAttribute(attr,'');build(p);return p;};
   const fresh=[];
   if(zone)fresh.push(add('data-delivery-zone',p=>{p.textContent=zone;}));
   fresh.push(add('data-delivery-coverage',p=>{p.textContent=deliveryCoverageText;}));
   fresh.push(add('data-delivery-coverage',p=>{
    const a=d.createElement('a');a.className='sahten-delivery-store';a.href=storeHref;a.textContent=deliveryStoreLinkText+' ';
    const arrow=d.createElement('span');arrow.setAttribute('aria-hidden','true');arrow.textContent='↗';a.append(arrow);p.append(a);
   }));
   old.forEach(p=>p.remove());heading.after(...fresh);
   report.zone='updated';report.barrios=!!zone;
  }
  if(description){
   for(const sel of ['meta[name="description"]','meta[property="og:description"]','meta[name="twitter:description"]']){
    const el=d.head.querySelector(sel);if(el){el.setAttribute('content',description);report.description++;}
   }
  }
  const tag=d.getElementById('restaurant-schema');
  if(tag&&schema?.openingHours){
   try{const data=JSON.parse(tag.textContent);delete data.openingHours;delete data.specialOpeningHoursSpecification;Object.assign(data,schema);tag.textContent=JSON.stringify(data).replace(/</g,'\\u003c');report.schema=true;}
   catch{report.leftovers.push('restaurant-schema ilegible');}
  }
  if(publishedAmount.test(main.textContent))report.leftovers.push('importe o mínimo en el cuerpo');
  for(const el of d.head.querySelectorAll('meta[content]'))if(/description/i.test(el.getAttribute('name')||el.getAttribute('property')||'')&&publishedAmount.test(el.getAttribute('content')))report.leftovers.push('importe en '+(el.getAttribute('name')||el.getAttribute('property')));
  if(report.zone==='missing')report.leftovers.push('no se encontró «Zona de reparto y envío»');
  return {html:dom.serialize(),report};
 }finally{dom.window.close();}
}
export async function buildEditorialHome(menu,{seoHead,hoursScript,openingHours='',videoDates={},now=new Date()}={}){
 const prototype=await fs.readFile('media/sahten-editorial/home-approved.html','utf8');
 const dom=new JSDOM(prototype),d=dom.window.document;
 const S=menu.site,asset='editorial/',products=menu.products||[];
 const byId=id=>products.find(p=>p.id===id&&!p.retired&&!p.upsellOnly);
 d.head.innerHTML='<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(S.seo?.title||menu.store.name)+'</title>'+seoHead+'<link rel="stylesheet" href="editorial/design.css"><link rel="stylesheet" href="editorial/production.css"><link rel="stylesheet" href="editorial/maplibre-gl.css">';
 d.body.dataset.editorial='sahten-c-3';
 d.querySelectorAll('script').forEach(x=>x.remove());
 d.querySelectorAll('a').forEach(a=>{
  const href=a.getAttribute('href')||'';
  if(href.includes('carta-combinada.html')){
   const category=new URL(href,'https://preview.invalid/').searchParams.get('categoria');
   a.href='pedir/'+(category?'#pedido/'+encodeURIComponent(category):'');
  }
  if(href.includes('tipografia/'))a.href='./';
 });
 d.querySelectorAll('.brand img,.footer-brand img').forEach(img=>{img.src=asset+'logo-verde-crema-naranja.svg';img.alt='SAHTEN Gastronomía Árabe';});
 d.querySelector('.arabic').src=asset+'caligrafia.svg';
 const heroAction=d.querySelector('.hero a.button');
 heroAction.href='#menu';heroAction.innerHTML='Explorá la carta <span aria-hidden="true">↓</span>';
 const hero=byId('tabla_celebrar')||products.find(p=>p.image&&!p.retired&&!p.upsellOnly);
 const heroImg=d.querySelector('.hero-image>img');heroImg.src=hero?.image||S.images.hero;heroImg.alt=hero?.name||'Platos de Sahten';heroImg.setAttribute('fetchpriority','high');
 const banner=d.querySelector('.combo-beneficio');banner.dataset.paymentBenefit='';
 banner.querySelector('.combo-foto').innerHTML='<div class="benefit-photos"><img src="editorial/banner-tortas.webp" alt="Dulces en una mesa de Sahten" width="810" height="1080" loading="lazy"><img src="editorial/banner-plato.webp" alt="Platos de Sahten para compartir" width="849" height="1080" loading="lazy" hidden></div><button type="button" class="photo-rotation" aria-pressed="false">Pausar fotos</button>';
 const benefit=menu.payments?.benefit;
 banner.hidden=!(benefit?.enabled&&Number(benefit.percent)===10&&benefit.channels?.online!==false&&(menu.payments.methods?.efectivo||menu.payments.methods?.transferencia));
 const menuSection=d.querySelector('#menu');
 const menuAction=menuSection.querySelector('.section-heading a');
 menuAction.href='pedir/#catalog-title';
 menuAction.innerHTML='Ver menú completo <span aria-hidden="true">↗</span>';
 menuSection.querySelector('.categories').innerHTML='<a href="pedir/">Todos</a>'+[...new Set(products.filter(p=>!p.upsellOnly&&!p.retired).map(p=>p.category).filter(Boolean))].map(c=>'<a href="pedir/#pedido/'+encodeURIComponent(c)+'">'+esc(c)+'</a>').join('');
 const picks=['shawarma_carne','hummus','fatay'].map(byId).filter(Boolean);
 menuSection.querySelector('.food-grid').innerHTML=picks.map(p=>'<a class="food-card" data-home-product="'+esc(p.id)+'" href="pedir/#pedido/'+encodeURIComponent(p.category||'')+'"><div class="food-image"><img src="'+esc(p.image)+'" width="800" height="600" loading="lazy" alt="'+esc(p.name)+'"></div><div class="food-meta"><div><small>'+esc(p.category)+'</small><h3>'+esc(p.name)+'</h3></div><span aria-hidden="true">↗</span></div></a>').join('');
 const story=d.querySelector('.story-copy');story.querySelectorAll('p:not(.eyebrow)').forEach(p=>p.remove());
 const link=story.querySelector('a');link.href='nuestra-historia/';
 for(const para of String(S.historia?.text||'').split(/\n\s*\n/)){const p=d.createElement('p');p.textContent=para;story.insertBefore(p,link);}
 const group=d.querySelector('.group img'),sitto=d.querySelector('.sitto img');group.src=S.images.historia;sitto.src=S.images.familia;
 group.alt=S.historia.imageAlt;sitto.alt=S.historia.familyAlt;
 d.querySelector('.group figcaption').textContent=S.historia.imageCaption;
 d.querySelector('.sitto figcaption').textContent=S.historia.familyCaption;
 const videos=[['celebrar','Tabla para Celebrar','tabla_celebrar'],['compartir','Tabla para Compartir',null],['supermix','Shawarma Supermix','p1779299917243'],['tutorial','Cómo comprar en Sahten',null]];
 const posters=[...d.querySelectorAll('.reel-poster'),d.querySelector('.tutorial-poster')];
 const playLabel=d.querySelector('a.play span');if(playLabel&&videoMeta.tutorial?.seconds)playLabel.textContent=clock(videoMeta.tutorial.seconds);
 const versions=Object.fromEntries(await Promise.all(videos.map(async([id])=>[id,await videoVersion(id)])));
 videos.forEach(([id,name,product],i)=>{
  const v='?v='+versions[id];
  const host=posters[i];host.innerHTML='<video controls playsinline preload="none" poster="editorial/'+id+'.jpg'+v+'" aria-label="'+esc(name)+'" width="540" height="960"><source src="editorial/'+id+'.mp4'+v+'" type="video/mp4">Tu navegador no puede reproducir el video. <a href="editorial/'+id+'.mp4'+v+'">Abrir video</a></video>';
  if(i<3){const a=host.closest('article').querySelector('.text-link');a.href='pedir/#pedido/'+encodeURIComponent(i===2?'Sandwich':'Picadas');}
  if(i===1||i===2){
   const article=host.closest('article'),details=d.createElement('details');
   details.className='extra-reel';details.open=true;
   details.innerHTML='<summary><img src="editorial/'+id+'.jpg" alt="" width="48" height="56" loading="lazy"><span><small>EN VIDEO</small><strong>'+esc(name)+'</strong></span></summary>';
   article.before(details);details.append(article);
  }
 });
 d.querySelector('.vida-mini-photo img').src=hero?.image||S.images.hero;
 d.querySelector('.vida-catering').insertAdjacentHTML('afterbegin','<img class="catering-photo" src="editorial/catering-mesa.webp" width="815" height="1080" loading="lazy" alt="Mesa de Sahten para compartir en un evento">');
 d.querySelector('.vida-catering>a').href='https://wa.me/'+String(menu.store.whatsapp).replace(/\D/g,'')+'?text='+encodeURIComponent('Hola, quiero consultar por catering');
 d.querySelector('.vida-catering>a').dataset.whatsappPlacement='catering';
 const reviews=d.querySelector('.reviews');
 const quote=reviews.querySelector('blockquote');quote.innerHTML=(S.resenas.items||[]).map(r=>'<div class="review-quote">“'+esc(r.text)+'”<cite>'+esc(r.author)+' · '+esc(r.source)+'</cite></div>').join('');
 const reviewLink=reviews.querySelector('.review-call a');reviewLink.href=S.resenas.reviewUrl;reviewLink.target='_blank';reviewLink.rel='noopener noreferrer';
 d.querySelector('.faq>div').innerHTML=S.faq.items.map(f=>'<details><summary>'+esc(f.q)+' <span aria-hidden="true">+</span></summary><p>'+esc(f.a)+'</p></details>').join('');
 const footerContact=d.querySelector('.footer-contact');
 footerContact.insertAdjacentHTML('beforeend','<details class="opening-hours"><summary>Horarios de apertura y retiro</summary><p data-service-hours="opening" style="white-space:pre-line"></p></details><a href="delivery-y-retiro/">Horarios de delivery y cobertura ↗</a>');
 d.querySelector('.credit').innerHTML=esc(S.contacto.creditText)+' <a href="https://noamdan.com/" target="_blank" rel="noopener">noamdan.com ↗</a>';
 for(const [selector,id] of [['#inicio','s-hero'],['#menu','s-menuhd'],['#historia','s-about'],['#ayuda','s-how'],['.reviews','s-reviews'],['.vida-catering','s-catering'],['#local','s-delivery'],['.faq','s-faq'],['#contacto','s-contact']]){
  const target=d.querySelector(selector);target.insertAdjacentHTML('beforebegin','<span class="anchor-alias" id="'+id+'" aria-hidden="true"></span>');
 }
 const localHours=d.createElement('details');localHours.className='local-opening';localHours.innerHTML='<summary>Horarios de apertura y retiro</summary><p data-service-hours="opening" style="white-space:pre-line"></p><p><a href="delivery-y-retiro/">Consultar delivery y condiciones vigentes ↗</a></p>';
 d.querySelector('.vida-copy').appendChild(localHours);
 d.querySelectorAll('[data-service-hours="opening"]').forEach(el=>el.textContent=openingHours);
 d.querySelectorAll('img:not(.hero-image>img)').forEach(img=>img.loading='lazy');
 const campaign=d.createElement('section');campaign.id='live-public-promos';campaign.className='public-promos';campaign.setAttribute('aria-label','Promociones vigentes');menuSection.after(campaign);
 const clientData={supabase:menu.supabase,config:menu.config,promotions:menu.promotions,payments:{methods:menu.payments?.methods,benefit:menu.payments?.benefit},products:products.map(({id,name,image,category,retired,upsellOnly,salesAvailability})=>({id,name,image,category,retired,upsellOnly,salesAvailability}))};
 const script=d.createElement('script');script.type='application/json';script.id='editorial-menu';script.textContent=JSON.stringify(clientData).replace(/</g,'\\u003c');d.body.appendChild(script);
 const enhancement=d.createElement('script');enhancement.src='editorial/home.js';enhancement.defer=true;d.body.appendChild(enhancement);
 d.body.insertAdjacentHTML('beforeend',hoursScript||'');
 for(const video of videos){
  const [id,name]=video,ld=d.createElement('script');ld.type='application/ld+json';ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'VideoObject',name,description:id==='tutorial'?'Cómo elegir productos, revisar el pedido y continuar con entrega y pago en Sahten.':'Un vistazo a '+name+' en la cocina de Sahten.',thumbnailUrl:['https://sahten.online/editorial/'+id+'.jpg'],contentUrl:'https://sahten.online/editorial/'+id+'.mp4',uploadDate:videoMeta[id]?.uploadDate||videoDates[id]||now.toISOString(),...(videoMeta[id]?.seconds?{duration:'PT'+Math.round(videoMeta[id].seconds)+'S'}:{})});d.head.appendChild(ld);
 }
 for(const el of d.querySelectorAll('link[href^="editorial/"],script[src^="editorial/"]')){
  const attr=el.tagName==='LINK'?'href':'src';el.setAttribute(attr,el.getAttribute(attr)+'?v='+encodeURIComponent(editorialAssetVersion));
 }
 const result=dom.serialize();dom.window.close();
 if(result.includes('carta-combinada.html')||result.includes('../conceptos/')||result.includes('Vista conceptual')||result.includes('noindex'))throw new Error('Prototype reference remains in production home');
 return result;
}

/** Páginas conservadas del deploy fijado: solo /delivery-y-retiro/ se corrige; catering y nuestra-historia pasan sin cambios. */
export function correctedPreservedPage(page,html,options){
 if(page!=='delivery-y-retiro')return {html,report:null};
 // Una página con marcado inesperado no frena el paquete: queda como estaba y el reporte lo muestra.
 try{return accurateDeliveryPage(html,options);}
 catch(err){return {html,report:{hours:0,hiddenHours:[],zone:'missing',barrios:false,description:0,schema:false,leftovers:['error al corregir: '+(err?.message||err)]}};}
}

/** Solo las páginas reconstruidas o corregidas en el deploy cambian su fecha; las demás conservan su historial. */
export function editorialSitemap(xml, canonical, changedAt = new Date()) {
 const base=canonical.endsWith('/')?canonical:canonical+'/';
 const changed=new Set([canonical,new URL('menu/',base).href,new URL('delivery-y-retiro/',base).href]);
 return xml.replace(/<url>[\s\S]*?<\/url>/g,block=>{
  const loc=/<loc>([^<]+)<\/loc>/.exec(block)?.[1];
  if(!changed.has(loc))return block;
  return block.replace(/<lastmod>[^<]*<\/lastmod>/g,'').replace('</url>','<lastmod>'+changedAt.toISOString()+'</lastmod></url>');
 });
}
