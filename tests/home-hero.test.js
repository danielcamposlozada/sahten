// Hero rotativo de la portada (pedido del dueño, 08/12/2026). El hero de siempre sigue siendo la primera placa (mismo LCP);
// se suman delivery en los 7 barrios (mapa SVG + CSS, sin tarifas ni mínimos) y una placa por cada campaña pública que el
// navegador muestra solo cuando corresponde por calendario y anticipo (hora de Buenos Aires). Sin placa suelta de tablas.
import {describe,it,expect} from 'vitest';
import {JSDOM} from 'jsdom';
import fs from 'node:fs';
import {accurateEditorialMenu,buildEditorialHome,publishedAmount} from '../scripts/deploy/editorial-home.mjs';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';
import {HERO_JS_FLAG} from '../scripts/deploy/editorial-hero.mjs';
import {editorialHeroPromos,editorialHeroPromoSlide,editorialHeroLayout,editorialCampaignMarkup} from '../src/online/editorial-state.js';
import {localDateParts,scheduleMatches,activeCampaigns} from '../src/core/promotions.js';
import {salesPaused} from '../src/core/sales-availability.js';
import {heroFixtureMenu,HERO_FIXTURE_CAMPAIGN,HERO_FIXTURE_WEEKLY,HERO_FIXTURE_NOT_IN_CATALOG} from './home-hero-fixture.js';

const SLUGS=['vicente-lopez','florida','olivos','la-lucila','martinez','nunez','belgrano'];
const NAMES=['Vicente López','Florida','Olivos','La Lucila','Martínez','Núñez','Belgrano'];
const PROTECTED=/banner-tortas|banner-plato|catering-mesa/;
// Hora de Buenos Aires (UTC-3, sin horario de verano). Diciembre de 2026: viernes 4 (1.º), 11 (2.º) y 18 (3.º); martes 8; jueves 3 y 10.
const ba=s=>new Date(s+'-03:00');
const menuFor=(change=m=>m)=>{const m=heroFixtureMenu();change(m);return accurateEditorialMenu(m);};
async function home(menu=menuFor()){
 const html=await buildEditorialHome(menu,{seoHead:'',openingHours:'Lun: 12:00 a 15:30',now:new Date('2026-12-08T12:00:00Z')});
 const footer=html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
 return applyEditorialShell(html,{page:'home',homeFooter:footer,version:'t',cartStorageKey:'k'});
}
const docOf=html=>new JSDOM(html).window.document;
const proto=docOf(fs.readFileSync('media/sahten-editorial/home-approved.html','utf8'));

describe('hero rotativo: primera placa',()=>{
 it('es el hero de siempre: misma imagen (LCP, prioridad alta, sin lazy), mismos textos, mismo botón, y es la placa activa',async()=>{
  const menu=menuFor(),d=docOf(await home(menu));
  const heroes=d.querySelectorAll('.hero');
  expect(heroes).toHaveLength(1);
  const hero=heroes[0],old=proto.querySelector('section.hero');
  expect(hero.closest('#inicio')?.classList.contains('hero-rotator')).toBe(true);
  expect(d.querySelector('.hero-slides').firstElementChild).toBe(hero);
  expect(hero.classList.contains('is-active')).toBe(true);
  expect(hero.dataset.surface).toBe('orange');
  for(const sel of ['h1','.eyebrow','.hero-bottom>p','.image-note'])expect(hero.querySelector(sel).innerHTML).toBe(old.querySelector(sel).innerHTML);
  expect(hero.querySelector('.arabic').getAttribute('alt')).toBe('صَحْتَيْن');
  const img=hero.querySelector('.hero-image>img'),table=menu.products.find(p=>p.id==='tabla_celebrar');
  expect(img.getAttribute('src')).toBe(table.image);
  expect(img.getAttribute('alt')).toBe(table.name);
  expect(img.getAttribute('fetchpriority')).toBe('high');
  expect(img.hasAttribute('loading')).toBe(false);
  expect(img.getAttribute('src')).not.toMatch(/editorial\/(celebrar|compartir|supermix|tutorial)\.jpg/);
  expect(hero.querySelector('a.button').getAttribute('href')).toBe('#menu');
  expect(hero.querySelector('a.button').textContent).toContain('Explorá la carta');
 });
 it('hay un solo hero, un solo h1 y un solo #inicio; el alias #s-hero sigue antes del carrusel',async()=>{
  const d=docOf(await home());
  expect(d.querySelectorAll('h1')).toHaveLength(1);
  expect(d.querySelectorAll('#inicio')).toHaveLength(1);
  expect(d.querySelectorAll('[data-hero-rotator]')).toHaveLength(1);
  expect(d.getElementById('s-hero').nextElementSibling).toBe(d.getElementById('inicio'));
 });
});

describe('hero rotativo: la foto de la primera placa',()=>{
 it('es la foto del producto tabla_celebrar del menú, nunca una portada de video del repositorio',async()=>{
  const photo='https://dtnbokdrxojdcvguuidk.supabase.co/storage/v1/object/public/fotos/tabla-celebrar-prueba.jpg';
  const d=docOf(await home(menuFor(m=>{m.products.find(p=>p.id==='tabla_celebrar').image=photo;})));
  expect(d.querySelector('.hero .hero-image>img').getAttribute('src')).toBe(photo);
  const posters=fs.readdirSync('media/sahten-editorial').filter(f=>/\.jpg$/.test(f));
  expect(posters).toEqual(expect.arrayContaining(['celebrar.jpg','compartir.jpg','supermix.jpg','tutorial.jpg']));
  const hero=d.getElementById('inicio').outerHTML;
  for(const f of posters)expect(hero).not.toContain('editorial/'+f);
 });
});

describe('hero rotativo: carrusel accesible',()=>{
 it('región de carrusel etiquetada, placas como grupos, pausar/anterior/siguiente e indicadores desde el armado',async()=>{
  const d=docOf(await home()),root=d.getElementById('inicio');
  expect(root.tagName).toBe('SECTION');
  expect(root.getAttribute('aria-roledescription')).toBe('carrusel');
  expect(root.getAttribute('aria-label')).toBeTruthy();
  const slides=[...root.querySelectorAll('[data-hero-slide]')];
  expect(slides.map(s=>s.dataset.heroSlide)).toEqual(['inicio','delivery']);
  for(const s of slides){expect(s.getAttribute('role')).toBe('group');expect(s.getAttribute('aria-roledescription')).toBe('placa');expect(s.getAttribute('aria-label')).toBeTruthy();}
  expect(root.querySelector('[data-hero-toggle]').textContent).toContain('Pausar');
  expect(root.querySelector('[data-hero-prev]').getAttribute('aria-label')).toBe('Placa anterior');
  expect(root.querySelector('[data-hero-next]').getAttribute('aria-label')).toBe('Placa siguiente');
  // Las promociones no se ven sin el reloj del navegador: el armado deja dos indicadores.
  const dots=[...root.querySelectorAll('[data-hero-dots] .hero-dot')];
  expect(dots.map(b=>b.getAttribute('aria-label'))).toEqual(['Placa 1 de 2: Una mesa, muchas historias','Placa 2 de 2: Delivery en 7 barrios']);
  expect(dots[0].getAttribute('aria-current')).toBe('true');
 });
 it('sin JavaScript: el aviso «hero-js» es lo único que activa la superposición y no hay placas de promoción',async()=>{
  const d=docOf(await home()),root=d.getElementById('inicio');
  const inline=root.querySelector('script:not([src])');
  expect(inline.textContent).toBe(HERO_JS_FLAG);
  expect(inline.textContent.startsWith("document.documentElement.classList.add('hero-js')")).toBe(true);
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  expect(css).toContain('.hero-controls{display:none}');
  expect(css).toMatch(/\.hero-js \.hero-slide\{position:absolute;inset:0/);
  expect(root.querySelector('[data-hero-slide^="promo"]')).toBeNull();
 });
 it('con «reducir movimiento» el CSS apaga animaciones y la barra de tiempo (sin barra no hay avance automático)',()=>{
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  expect(css).toContain('@media(prefers-reduced-motion:reduce){.hero-rotator *,.hero-rotator *::before{animation:none!important;transition:none!important}.hero-progress{display:none}.hero-map-tilt{transform:none!important}}');
  // El hero de siempre solo se mueve con transform (sin opacidad): no demora el LCP.
  const entrance=css.match(/@keyframes hero-up\{[^}]*\}[^}]*\}/)[0];
  expect(entrance).not.toContain('opacity');
 });
});

describe('hero rotativo: delivery en los 7 barrios',()=>{
 it('los 7 barrios por nombre, cada uno enlazado a /delivery-y-retiro/<slug>/, el mapa con el local y el botón «Pedí ahora»',async()=>{
  const d=docOf(await home()),slide=d.querySelector('[data-hero-slide="delivery"]');
  const links=[...slide.querySelectorAll('.hero-barrios a')];
  expect(links.map(a=>a.textContent)).toEqual(NAMES);
  expect(links.map(a=>a.getAttribute('href'))).toEqual(SLUGS.map(s=>'delivery-y-retiro/'+s+'/'));
  // El mapa repite los enlaces para el mouse y el dedo, fuera del orden de tabulación (la lista es la versión accesible).
  const map=slide.querySelector('.hero-map');
  expect(map.getAttribute('aria-hidden')).toBe('true');
  const areas=[...map.querySelectorAll('a.hero-barrio')];
  expect(areas.map(a=>a.getAttribute('href')).sort()).toEqual(SLUGS.map(s=>'delivery-y-retiro/'+s+'/').sort());
  expect(areas.every(a=>a.getAttribute('tabindex')==='-1')).toBe(true);
  expect(map.querySelector('.hero-map-pin').textContent).toBe('SAHTEN');
  expect(map.querySelector('.is-home').dataset.barrio).toBe('vicente-lopez');
  expect(slide.querySelectorAll('.hero-map-layer').length).toBeGreaterThan(1);
  // Recorridos animados del local a cada barrio, barrio levantado y rótulos con la distancia máxima en línea recta.
  const geo=JSON.parse(fs.readFileSync('scripts/deploy/barrios-geo.json','utf8')).barrios;
  expect([...map.querySelectorAll('.hero-map-routes path')].map(p=>p.dataset.barrio).sort()).toEqual(SLUGS.filter(s=>s!=='vicente-lopez').sort());
  expect(map.querySelectorAll('.hero-map-lift use')).toHaveLength(7);
  for(const slug of SLUGS){
   const label=map.querySelector('.hero-map-label[data-barrio="'+slug+'"]');
   expect(label.querySelector('a').getAttribute('href')).toBe('delivery-y-retiro/'+slug+'/');
   expect(label.querySelector('a').getAttribute('tabindex')).toBe('-1');
   expect(label.querySelector('small').textContent).toBe('hasta '+geo[slug].maxKm.toLocaleString('es-AR',{maximumFractionDigits:1})+' km del local');
  }
  // Criterio del dueño (08/12/2026), igual que las páginas de barrio: botón «Pedí ahora» y aviso en letra chica.
  const cta=slide.querySelector('.hero-actions a.button');
  expect(cta.textContent.trim()).toBe('Pedí ahora ↗');
  expect(cta.getAttribute('href')).toBe('pedir/');
  expect(slide.querySelector('.hero-note-small').textContent).toBe('Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.');
  expect(slide.textContent).not.toContain('Validá tu dirección');
  expect(slide.querySelector('h2').textContent).toBe('LLEGAMOS A 7 barrios.');
  // Sin librerías ni WebGL.
  expect(slide.querySelector('canvas,script')).toBeNull();
 });
 it('ningún importe, mínimo, tarifa ni envío gratis en las placas de delivery y promoción',async()=>{
  const d=docOf(await home());
  const text=d.querySelector('[data-hero-slide="delivery"]').textContent;
  expect(text).not.toMatch(publishedAmount);
  // «el mínimo» se nombra (sin cifra) en el aviso chico; lo que no puede haber es un importe o una condición general.
  expect(text).not.toMatch(/\$|tarifa|env[ií]os?\s+(gratis|sin cargo)|costo/i);
  // Las únicas cifras son las distancias en línea recta de los rótulos (y el 7 del título).
  expect(text.replace(/hasta \d+(,\d)? km del local/g,'').replace('LLEGAMOS A 7','')).not.toMatch(/\d/);
  for(const p of editorialHeroPromos(menuFor(),ba('2026-12-08T15:00:00'))){
   const promo=editorialHeroPromoSlide(p);
   expect(promo).not.toMatch(publishedAmount);
   expect(promo).not.toMatch(/m[ií]nimo|tarifa|env[ií]os?\s+gratis/i);
  }
 });
 it('control positivo del chequeo de importes: la misma expresión detecta una tarifa escrita en la placa',async()=>{
  const d=docOf(await home()),slide=d.querySelector('[data-hero-slide="delivery"]');
  slide.querySelector('.hero-note-small').textContent='Envío $1.500 · pedido mínimo $15.000';
  expect(slide.textContent).toMatch(publishedAmount);
 });
 it('si el delivery está apagado en el menú, no hay placa de delivery',async()=>{
  const d=docOf(await home(menuFor(m=>{m.delivery.enabled=false;})));
  expect(d.querySelector('[data-hero-slide="delivery"]')).toBeNull();
  expect(d.querySelectorAll('[data-hero-dots] .hero-dot')).toHaveLength(1);
 });
});

describe('hero rotativo: sin placa suelta de tablas',()=>{
 it('no hay placa «Las tablas» (pedido del dueño): las tablas solo aparecen dentro de su promoción',async()=>{
  const d=docOf(await home()),root=d.getElementById('inicio');
  expect(root.querySelector('[data-hero-slide="tablas"],.hero-tables,.hero-table')).toBeNull();
  expect(root.textContent).not.toContain('LAS tablas');
 });
});

describe('hero rotativo: fotos reservadas',()=>{
 it('las fotos del banner del 10 % y la de Catering no aparecen en el hero (siguen en sus secciones)',async()=>{
  const d=docOf(await home());
  expect(d.getElementById('inicio').outerHTML).not.toMatch(PROTECTED);
  expect(d.querySelector('.benefit-photos').innerHTML).toMatch(/banner-tortas/);
  expect(d.querySelector('.catering-photo').getAttribute('src')).toMatch(/catering-mesa/);
 });
 it('aunque un producto de una promoción traiga una de esas fotos, el hero no la usa',async()=>{
  const menu=menuFor(m=>{m.products.find(p=>p.id==='tabla_celebrar').image='editorial/banner-plato.webp';m.products.find(p=>p.id==='tabla_compartir').image='editorial/catering-mesa.webp';});
  const html=editorialHeroPromos(menu,ba('2026-12-11T20:00:00')).map(p=>editorialHeroPromoSlide(p)).join('');
  // Una foto reservada cuenta como «sin foto»: esos productos no se muestran.
  expect(html).not.toContain('Tabla para Celebrar');expect(html).not.toContain('Tabla para Compartir');
  expect(html).toContain('2 productos participan');
  expect(html).not.toMatch(PROTECTED);
 });
});

describe('hero rotativo: una placa por campaña pública, según calendario y anticipo',()=>{
 const ids=(when,change)=>editorialHeroPromos(menuFor(change),ba(when)).map(p=>p.campaign.id+(p.active?'':'@'+p.startsOn));
 it('«Lunes a miércoles» un martes sí (vigente); central-tables el 2.º viernes sí (vigente)',()=>{
  expect(ids('2026-12-08T15:00:00')).toEqual(['weekly-meals','central-tables@2026-12-11']);
  expect(ids('2026-12-11T20:00:00')).toEqual(['central-tables','weekly-meals@2026-12-14']);
  expect(ids('2026-12-19T13:00:00')).toContain('central-tables'); // 3.er sábado
 });
 it('central-tables el 1.er viernes no: el 2.º viernes está a 7 días y el anticipo es de 4',()=>{
  expect(ids('2026-12-04T20:00:00')).not.toContain('central-tables');
  expect(ids('2026-12-04T20:00:00').some(x=>x.startsWith('central-tables'))).toBe(false);
  expect(ids('2026-12-25T20:00:00').some(x=>x.startsWith('central-tables'))).toBe(false); // 4.º viernes
 });
 it('«Lunes a miércoles» un jueves no está vigente; con anticipo de 4 días se anuncia «desde el lunes», con 3 o menos no aparece',()=>{
  expect(ids('2026-12-10T15:00:00')).not.toContain('weekly-meals');
  expect(ids('2026-12-10T15:00:00')).toContain('weekly-meals@2026-12-14');
  const short=m=>{m.promotions.campaigns[1].advertising.advanceDays=3;};
  expect(ids('2026-12-10T15:00:00',short).some(x=>x.startsWith('weekly-meals'))).toBe(false);
  // Jueves 3: ni vigente ni dentro del anticipo de ninguna (con anticipo 3 para la semanal) → solo hero + delivery.
  expect(ids('2026-12-03T15:00:00',short)).toEqual([]);
 });
 it('anticipo y textos: «SE VIENE · DESDE EL VIERNES 11/12», sin enlace al beneficio; vigente: enlace al beneficio',()=>{
  const [weekly,tables]=editorialHeroPromos(menuFor(),ba('2026-12-08T15:00:00'));
  const up=docOf('<div>'+editorialHeroPromoSlide(tables)+'</div>');
  expect(up.querySelector('[data-hero-promo-state]').textContent).toBe('SE VIENE · DESDE EL VIERNES 11/12');
  expect(up.querySelector('a').getAttribute('href')).not.toContain('beneficio=');
  const on=docOf('<div>'+editorialHeroPromoSlide(weekly)+'</div>');
  expect(on.querySelector('[data-hero-promo-state]').dataset.heroPromoState).toBe('active');
  expect(on.querySelector('h2').textContent).toBe(HERO_FIXTURE_WEEKLY.name);
  expect(on.querySelector('.hero-promo-message').textContent).toBe(HERO_FIXTURE_WEEKLY.advertising.message);
  expect(on.querySelector('.hero-promo-message strong').textContent).toBe('Hasta 15%');
  expect(on.querySelector('a').getAttribute('href')).toBe('pedir/?beneficio=weekly-meals#pedido');
  // Hasta tres productos, primero los que tienen foto, con la foto del menú; el resto se cuenta.
  expect([...on.querySelectorAll('.hero-promo-products img')].map(i=>i.getAttribute('src'))).toEqual(['/preview/p1779467294622.jpg','/preview/sandwich_falafel.jpg','/preview/shawarma_pollo.jpg']);
  expect(on.querySelector('.hero-promo-more')).toBeNull();
 });
 it('se evalúa con la hora de Buenos Aires: el jueves 10 a las 23:30 (viernes en UTC) central-tables todavía no está vigente',()=>{
  const when=ba('2026-12-10T23:30:00');
  expect(when.getUTCDay()).toBe(5);
  expect(ids('2026-12-10T23:30:00')).toContain('central-tables@2026-12-11');
  expect(ids('2026-12-11T00:30:00')).toContain('central-tables');
 });
 it('el texto visible de cada placa contiene el mensaje entero de su campaña (las condiciones no se recortan)',()=>{
  for(const when of ['2026-12-08T15:00:00','2026-12-11T20:00:00','2026-12-19T13:00:00']){
   const promos=editorialHeroPromos(menuFor(),ba(when));
   expect(promos.length).toBeGreaterThan(0);
   for(const p of promos){
    const text=docOf('<div>'+editorialHeroPromoSlide(p)+'</div>').body.textContent.replace(/\s+/g,' ');
    expect(text).toContain(p.campaign.advertising.message);
   }
  }
  const weekly=editorialHeroPromos(menuFor(),ba('2026-12-08T15:00:00')).find(p=>p.campaign.id==='weekly-meals');
  expect(docOf('<div>'+editorialHeroPromoSlide(weekly)+'</div>').body.textContent).toContain('Hasta 15% con efectivo o transferencia en platos seleccionados');
 });
 it('ningún producto sin foto aparece en el hero (regla del dueño): «y N más» cuenta los demás',()=>{
  for(const when of ['2026-12-08T15:00:00','2026-12-11T20:00:00']){
   for(const p of editorialHeroPromos(menuFor(),ba(when))){
    const d=docOf('<div>'+editorialHeroPromoSlide(p)+'</div>');
    const items=[...d.querySelectorAll('.hero-promo-products li:not(.hero-promo-more)')];
    expect(items.length).toBeGreaterThan(0);
    for(const li of items){const img=li.querySelector('img');expect(img).not.toBeNull();expect(img.getAttribute('src')).toBeTruthy();}
    const withPhoto=p.products.filter(x=>x.image);
    expect(items.map(li=>li.textContent)).toEqual(withPhoto.slice(0,3).map(x=>x.name));
    const rest=p.products.length-items.length;
    expect(d.querySelector('.hero-promo-more')?.textContent||'').toBe(rest?'y '+rest+' más':'');
   }
  }
  // Si la «Tabla para Compartir» no tuviera foto en el menú, no aparece y se cuenta en «y 1 más».
  const noPhoto=m=>{delete m.products.find(p=>p.id==='tabla_compartir').image;};
  const tables=editorialHeroPromos(menuFor(noPhoto),ba('2026-12-11T20:00:00')).find(p=>p.campaign.id==='central-tables');
  const html=editorialHeroPromoSlide(tables);
  expect(html).not.toContain('Tabla para Compartir');
  expect(html).toContain('Tabla para Celebrar');
  expect(html).toContain('y 1 más');
 });
 it('las fotos crecen según cuántas haya (1 grande, 2 collage, 3 mosaico), con medidas fijas 4:3 para no mover el diseño',()=>{
  const count=(change,id,when='2026-12-11T20:00:00')=>{const p=editorialHeroPromos(menuFor(change),ba(when)).find(x=>x.campaign.id===id);return docOf('<div>'+editorialHeroPromoSlide(p)+'</div>');};
  expect(count(m=>m,'central-tables').querySelector('.hero-promo-products').dataset.count).toBe('2');
  expect(count(m=>{m.promotions.campaigns[0].productIds=['tabla_celebrar'];},'central-tables').querySelector('.hero-promo-products').dataset.count).toBe('1');
  const weekly=count(m=>m,'weekly-meals','2026-12-08T15:00:00');
  expect(weekly.querySelector('.hero-promo-products').dataset.count).toBe('3');
  for(const img of weekly.querySelectorAll('.hero-promo-products img')){expect(img.getAttribute('width')).toBe('800');expect(img.getAttribute('height')).toBe('600');}
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  for(const n of ['1','2','3'])expect(css).toContain('.hero-promo-products[data-count="'+n+'"]');
  expect(css).toMatch(/\.hero-promo-products>li:not\(\.hero-promo-more\)\{[^}]*aspect-ratio:4\/3/);
 });
 it('un id de campaña que no está en el catálogo no rompe la placa ni aparece',()=>{
  const menu=menuFor();
  for(const id of HERO_FIXTURE_NOT_IN_CATALOG){expect(HERO_FIXTURE_WEEKLY.productIds).toContain(id);expect(menu.products.some(p=>p.id===id)).toBe(false);}
  const weekly=editorialHeroPromos(menu,ba('2026-12-08T15:00:00')).find(p=>p.campaign.id==='weekly-meals');
  expect(weekly.products.map(p=>p.id)).toEqual(['p1779467294622','sandwich_falafel','shawarma_pollo']);
  const d=docOf('<div>'+editorialHeroPromoSlide(weekly)+'</div>');
  expect([...d.querySelectorAll('.hero-promo-products li:not(.hero-promo-more)')].map(li=>li.textContent)).toEqual(['Promo Fatay (3U)','Sandwich de Falafel','Shawarma de Pollo']);
  expect(d.querySelector('.hero-promo-more')).toBeNull();
  const html=d.body.innerHTML;
  for(const id of HERO_FIXTURE_NOT_IN_CATALOG)expect(html).not.toContain(id);
  expect(html).not.toMatch(/undefined|null|Promo Compartir Clásico|Arabe Clásico/);
  // Una campaña con todos sus ids fuera del catálogo no tiene productos para vender: no hay placa, y las demás siguen.
  const ghost=m=>{m.promotions.campaigns.push({id:'fantasma',name:'Fantasma',kind:'public',enabled:true,channels:['online'],schedule:null,productIds:['no-existe','tampoco'],advertising:{enabled:true,message:'Hasta 10%'}});};
  expect(editorialHeroPromos(menuFor(ghost),ba('2026-12-08T15:00:00')).map(p=>p.campaign.id)).toEqual(['weekly-meals','central-tables']);
 });
 it('una campaña sin ningún producto con foto: placa con nombre, mensaje completo y botón, y el ícono de promoción en lugar de productos',()=>{
  const menu=menuFor(m=>{for(const p of m.products)if(HERO_FIXTURE_WEEKLY.productIds.includes(p.id))delete p.image;});
  const weekly=editorialHeroPromos(menu,ba('2026-12-08T15:00:00')).find(p=>p.campaign.id==='weekly-meals');
  const d=docOf('<div>'+editorialHeroPromoSlide(weekly)+'</div>');
  expect(d.querySelector('h2').textContent).toBe(HERO_FIXTURE_WEEKLY.name);
  expect(d.body.textContent).toContain(HERO_FIXTURE_WEEKLY.advertising.message);
  expect(d.querySelector('a.button').getAttribute('href')).toBe('pedir/?beneficio=weekly-meals#pedido');
  expect(d.querySelector('.hero-promo-products li,img')).toBeNull();
  expect(d.querySelector('.hero-promo-badge .promo-icon')).not.toBeNull();
  expect(d.querySelector('.hero-promo-badge p').textContent).toBe('3 productos participan');
  for(const id of HERO_FIXTURE_WEEKLY.productIds){const p=menu.products.find(x=>x.id===id);if(p)expect(d.body.textContent).not.toContain(p.name);}
 });
 it('apagada, sin anuncio habilitado, promociones o tienda apagadas, precios ocultos, otro canal o sin productos: no hay placa',()=>{
  const tue='2026-12-08T15:00:00';
  expect(ids(tue,m=>{m.promotions.campaigns[1].enabled=false;})).toEqual(['central-tables@2026-12-11']);
  expect(ids(tue,m=>{m.promotions.campaigns[1].advertising.enabled=false;})).toEqual(['central-tables@2026-12-11']);
  expect(ids(tue,m=>{m.promotions.campaigns[1].kind='upsell';})).toEqual(['central-tables@2026-12-11']);
  expect(ids(tue,m=>{m.promotions.campaigns[1].channels=['mostrador'];})).toEqual(['central-tables@2026-12-11']);
  expect(ids(tue,m=>{m.promotions.enabled=false;})).toEqual([]);
  expect(ids(tue,m=>{m.config.enabled=false;})).toEqual([]);
  expect(ids(tue,m=>{m.config.showPrices=false;})).toEqual([]);
  expect(ids(tue,m=>{for(const p of m.products)if(HERO_FIXTURE_WEEKLY.productIds.includes(p.id))p.salesAvailability={paused:true};})).toEqual(['central-tables@2026-12-11']);
 });
 it('cualquier otra campaña pública habilitada también tiene su placa; texto e importes salen de la configuración',()=>{
  const extra=m=>{m.promotions.campaigns.push({id:'otra',name:'Otra campaña',kind:'public',enabled:true,channels:['online'],schedule:null,extraPercent:2,productIds:['fatay'],advertising:{enabled:true,message:'Hasta 12% en fatay'}});};
  const promos=editorialHeroPromos(menuFor(extra),ba('2026-12-08T15:00:00'));
  expect(promos.map(p=>p.campaign.id)).toEqual(['weekly-meals','otra','central-tables']);
  const html=editorialHeroPromoSlide(promos[1]);
  expect(html).toContain('Otra campaña');expect(html).toContain('<strong>Hasta 12%</strong>');expect(html).not.toContain('15%');
  const code=fs.readFileSync('scripts/deploy/editorial-hero.mjs','utf8')+fs.readFileSync('src/online/editorial-state.js','utf8');
  expect(code).not.toMatch(/15\s?%|Segundo y tercer|central-tables|weekly-meals/);
 });
});

describe('hero rotativo: las mismas guardas comerciales que la sección de promociones',()=>{
 const tue=ba('2026-12-08T15:00:00');
 const hero=change=>editorialHeroPromos(menuFor(change),tue).filter(p=>p.active).map(p=>p.campaign.id);
 const section=change=>(editorialCampaignMarkup(menuFor(change),tue).match(/data-public-promotion="([^"]+)"/g)||[]).map(x=>x.split('"')[1]);
 it('punto de partida: el martes «Lunes a miércoles» está en la sección y en el hero',()=>{
  expect(section(m=>m)).toEqual(['weekly-meals']);
  expect(hero(m=>m)).toEqual(['weekly-meals']);
 });
 it('efectivo y transferencia apagados: la sección la oculta y el hero también (vigentes y «Se viene»)',()=>{
  const off=m=>{m.payments.methods={...m.payments.methods,efectivo:false,transferencia:false};};
  expect(section(off)).toEqual([]);
  expect(editorialHeroPromos(menuFor(off),tue)).toEqual([]);
 });
 it('puntos adicionales en 0: la sección la oculta y el hero también',()=>{
  const zero=m=>{m.promotions.campaigns.find(c=>c.id==='weekly-meals').extraPercent=0;};
  expect(section(zero)).toEqual([]);
  expect(hero(zero)).toEqual([]);
  expect(editorialHeroPromos(menuFor(m=>{m.promotions.campaigns.find(c=>c.id==='central-tables').extraPercent=-1;}),tue).map(p=>p.campaign.id)).toEqual(['weekly-meals']);
 });
 it('beneficio del 10 % apagado: el mensaje «Hasta 15%» deja de ser cierto (el total sería 5 %) y el hero no lo publica',()=>{
  const noBenefit=m=>{m.payments.benefit.enabled=false;};
  expect(hero(noBenefit)).toEqual([]);
  expect(editorialHeroPromos(menuFor(noBenefit),tue)).toEqual([]);
  // La sección la sigue mostrando, con el total recalculado («Hasta 5% total»), sin repetir el mensaje del dueño.
  expect(editorialCampaignMarkup(menuFor(noBenefit),tue)).toContain('Hasta 5% total');
  // Si el mensaje anuncia el total que corresponde, se publica.
  expect(hero(m=>{noBenefit(m);m.promotions.campaigns.find(c=>c.id==='weekly-meals').advertising.message='Hasta 5% con efectivo o transferencia';})).toEqual(['weekly-meals']);
 });
 it('el hero y la sección usan la misma función de guardas (editorialCampaignOffer)',()=>{
  const code=fs.readFileSync('src/online/editorial-state.js','utf8');
  const body=name=>code.slice(code.indexOf('export function '+name+'('),code.indexOf('\n}\n',code.indexOf('export function '+name+'(')));
  expect(body('editorialCampaignMarkup')).toContain('editorialCampaignOffer(menu,c,now)');
  expect(body('editorialHeroPromos')).toContain('editorialCampaignOffer(menu,c,now)');
 });
});

describe('hero rotativo: dos placas seguidas nunca comparten fondo ni diagramación',()=>{
 const family=s=>s==='deep'?'green':s;
 const check=kinds=>{
  const looks=editorialHeroLayout(kinds);
  looks.forEach((look,i)=>{
   const next=looks[(i+1)%looks.length];
   if(looks.length<2||next===look)return;
   expect(family(look.surface)).not.toBe(family(next.surface));
   expect(look.layout).not.toBe(next.layout);
   expect(['orange','green','cream','deep']).toContain(look.surface);
  });
  return looks;
 };
 it('con 0, 1, 2 y 3 promociones visibles, incluido el paso de la última a la primera',()=>{
  expect(check(['inicio','delivery'])).toEqual([{surface:'orange',layout:'right'},{surface:'green',layout:'left'}]);
  expect(check(['inicio','delivery','promo'])).toEqual([{surface:'orange',layout:'right'},{surface:'green',layout:'left'},{surface:'cream',layout:'stack'}]);
  expect(check(['inicio','delivery','promo','promo']).map(x=>x.surface+'/'+x.layout)).toEqual(['orange/right','green/left','cream/right','deep/left']);
  check(['inicio','delivery','promo','promo','promo']);
  check(['inicio','promo','promo']);
 });
 it('control positivo del chequeo: dos fondos iguales seguidos se detectan',()=>{
  const looks=[{surface:'green',layout:'left'},{surface:'deep',layout:'right'}];
  expect(family(looks[0].surface)).toBe(family(looks[1].surface));
 });
 it('el armado aplica la regla a las placas sin JavaScript (hero naranja a la derecha, delivery verde con el mapa a la izquierda)',async()=>{
  const d=docOf(await home()),[hero,delivery]=d.querySelectorAll('[data-hero-slide]');
  expect([hero.dataset.surface,hero.dataset.heroLayout]).toEqual(['orange','right']);
  expect([delivery.dataset.surface,delivery.dataset.heroLayout]).toEqual(['green','left']);
 });
});

// El runtime publicado (editorial/home.js), armado como en el deploy, con un reloj fijo en el navegador simulado.
// editorial/home.js tal como lo arma el deploy (sahten-safe-promo-checkout.mjs): ayudantes del motor + estado + runtime.
const homeScript=()=>"const PROMOTIONS_TZ='America/Argentina/Buenos_Aires';\n"+[localDateParts,scheduleMatches,activeCampaigns,salesPaused].map(f=>f.toString()).join('\n')+'\n'
 +['src/online/editorial-state.js','src/online/web-state.js'].map(f=>fs.readFileSync(f,'utf8').replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'')).join('\n')+'\n'+fs.readFileSync('media/sahten-editorial/home-runtime.js','utf8');
const fakeMatchMedia=q=>({matches:/reduce/.test(q)?false:/hover/.test(q),media:q,addEventListener(){},addListener(){}});
function runtimeAt(html,fixed,{fetch}={}){
 const dom=new JSDOM(html.replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g,''),{runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 w.matchMedia=fakeMatchMedia;w.WebSocket=undefined;
 if(fetch)w.fetch=fetch;
 w.eval('(function(){var F='+Number(fixed)+',R=Date;Date=function(...a){return a.length?new R(...a):new R(F)};Date.now=function(){return F};Date.UTC=R.UTC;Date.parse=R.parse;Date.prototype=R.prototype;})();');
 w.eval(homeScript());
 return dom;
}
describe('hero rotativo: runtime en el navegador',()=>{
 const look=d=>[...d.querySelectorAll('.hero-slides>[data-hero-slide]')].map(s=>s.dataset.heroSlide+':'+(s.dataset.surface||'')+'/'+s.dataset.heroLayout);
 it('martes: 2 promos (semanal vigente y tablas «se viene»); 2.º viernes: 2; jueves sin anticipo: ninguna. Fondos sin repetir',async()=>{
  const html=await home();
  let dom=runtimeAt(html,ba('2026-12-08T15:00:00')),d=dom.window.document;
  expect(look(d)).toEqual(['inicio:orange/right','delivery:green/left','promo-weekly-meals:cream/right','promo-central-tables:deep/left']);
  expect([...d.querySelectorAll('[data-hero-dots] .hero-dot')].map(b=>b.textContent)).toEqual(['Una mesa, muchas historias','Delivery en 7 barrios','Lunes a miércoles','Tablas para compartir']);
  expect(d.querySelector('[data-hero-slide="promo-central-tables"]').textContent).toContain('SE VIENE · DESDE EL VIERNES 11/12');
  dom.window.close();
  dom=runtimeAt(html,ba('2026-12-11T20:00:00'));d=dom.window.document;
  expect(look(d).slice(2)).toEqual(['promo-central-tables:cream/right','promo-weekly-meals:deep/left']);
  expect(d.querySelector('[data-hero-slide="promo-central-tables"]').textContent).toContain(HERO_FIXTURE_CAMPAIGN.advertising.message);
  dom.window.close();
  const quiet=menuFor(m=>{m.promotions.campaigns[1].advertising.advanceDays=3;});
  dom=runtimeAt(await home(quiet),ba('2026-12-03T15:00:00'));d=dom.window.document;
  expect(look(d)).toEqual(['inicio:orange/right','delivery:green/left']);
  expect(d.querySelectorAll('[data-hero-dots] .hero-dot')).toHaveLength(2);
  dom.window.close();
 });
 it('anterior/siguiente, pausar y placas ocultas fuera del foco y de la lectura',async()=>{
  const dom=runtimeAt(await home(),ba('2026-12-08T15:00:00')),d=dom.window.document;
  const active=()=>d.querySelector('.hero-slides>.is-active').dataset.heroSlide;
  expect(active()).toBe('inicio');
  d.querySelector('[data-hero-prev]').click();expect(active()).toBe('promo-central-tables');
  d.querySelector('[data-hero-next]').click();expect(active()).toBe('inicio');
  d.querySelector('[data-hero-next]').click();expect(active()).toBe('delivery');
  // Las placas inactivas quedan fuera de la lectura y del foco, salvo la primera (su h1 es el título de la página; M3).
  const hidden=[...d.querySelectorAll('.hero-slides>[data-hero-slide]:not(.is-active):not([data-hero-slide="inicio"])')];
  expect(hidden.length).toBe(2);
  expect(hidden.every(s=>s.getAttribute('aria-hidden')==='true'&&s.hasAttribute('inert'))).toBe(true);
  expect(d.querySelector('.hero-slides>.is-active').getAttribute('aria-label')).toBe('2 de 4: Delivery en 7 barrios');
  const toggle=d.querySelector('[data-hero-toggle]');
  toggle.click();
  expect(toggle.textContent).toBe('Reanudar');
  expect(d.querySelector('.hero-slides').getAttribute('aria-live')).toBe('polite');
  dom.window.close();
 });
 it('al enfocar un barrio se levanta y muestra su rótulo; con el menú vivo, una campaña que se apaga se va',async()=>{
  const dom=runtimeAt(await home(),ba('2026-12-08T15:00:00')),d=dom.window.document,w=dom.window;
  const chip=d.querySelector('[data-barrio-link="olivos"]');
  chip.dispatchEvent(new w.FocusEvent('focus'));
  expect(d.querySelector('.hero-map-label[data-barrio="olivos"]').classList.contains('is-hot')).toBe(true);
  expect(d.querySelector('.hero-map-lift use[data-barrio="olivos"]').classList.contains('is-hot')).toBe(true);
  expect(d.querySelector('.hero-map').classList.contains('has-hot')).toBe(true);
  chip.dispatchEvent(new w.FocusEvent('blur'));
  expect(d.querySelector('.hero-map .is-hot')).toBeNull();
  const live=JSON.parse(d.getElementById('editorial-menu').textContent);
  live.promotions.campaigns.find(c=>c.id==='weekly-meals').enabled=false;
  d.dispatchEvent(new w.CustomEvent('sahten:menu',{detail:live}));
  expect(look(d).map(x=>x.split(':')[0])).toEqual(['inicio','delivery','promo-central-tables']);
  expect(look(d)[2]).toBe('promo-central-tables:cream/stack');
  dom.window.close();
 });
});

describe('hero rotativo: revisión del PR #171 (I2, M3, M4)',()=>{
 it('I2: el menú vivo que trae el runtime real (consulta a Supabase) llega al hero: una campaña apagada en la nube desaparece',async()=>{
  const supabase={url:'https://ejemplo.supabase.co',anonKey:'clave-de-prueba',storeId:'tienda-de-prueba'};
  const html=await home(menuFor(m=>{m.supabase=supabase;}));
  const live=JSON.parse(new JSDOM(html).window.document.getElementById('editorial-menu').textContent);
  live.promotions.campaigns.find(c=>c.id==='weekly-meals').enabled=false;
  const calls=[];
  const fetch=async url=>{calls.push(String(url));if(String(url).includes('/rpc/get_store_web_revisions'))return {ok:false,status:404};if(decodeURIComponent(String(url)).includes('select=updated_at,'))return {ok:true,json:async()=>[{updated_at:'live',whatsapp_enabled:false}]};return String(url).includes('/rest/v1/menus')?{ok:true,json:async()=>[live]}:{ok:true,json:async()=>[]};};
  const dom=runtimeAt(html,ba('2026-12-08T15:00:00'),{fetch}),d=dom.window.document;
  // Al cargar, la copia publicada todavía trae la campaña.
  expect(d.querySelector('[data-hero-slide="promo-weekly-meals"]')).not.toBeNull();
  await new Promise(r=>setTimeout(r,50));
  expect(calls.some(u=>u.startsWith(supabase.url+'/rest/v1/menus'))).toBe(true);
  expect(d.querySelector('[data-hero-slide="promo-weekly-meals"]')).toBeNull();
  expect([...d.querySelectorAll('[data-hero-slide]')].map(x=>x.dataset.heroSlide)).toEqual(['inicio','delivery','promo-central-tables']);
  dom.window.close();
 });
 it('M3: al rotar, el h1 de la primera placa sigue en el árbol de accesibilidad (sin aria-hidden ni inert encima)',async()=>{
  const dom=runtimeAt(await home(),ba('2026-12-08T15:00:00')),d=dom.window.document;
  d.querySelector('[data-hero-next]').click();
  expect(d.querySelector('.hero-slides>.is-active').dataset.heroSlide).toBe('delivery');
  const h1=d.querySelector('h1');
  expect(h1.closest('[aria-hidden="true"],[inert]')).toBeNull();
  // Las demás placas inactivas sí quedan fuera.
  expect(d.querySelector('[data-hero-slide="promo-weekly-meals"]').getAttribute('aria-hidden')).toBe('true');
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  expect(css).toContain('.hero-js .hero-slides>.hero[data-hero-slide]:not(.is-active) h1{visibility:visible}');
  dom.window.close();
 });
 const pageWith=(html,inlineRuntime)=>new JSDOM(html.replace(/<script\b[^>]*\bsrc="editorial\/home\.js[^"]*"[^>]*><\/script>/,inlineRuntime?()=>'<script>'+homeScript()+'</script>':'').replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g,''),
  {runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.matchMedia=fakeMatchMedia;}});
 const loaded=dom=>new Promise(r=>dom.window.document.readyState==='loading'?dom.window.document.addEventListener('DOMContentLoaded',()=>setTimeout(r,0)):setTimeout(r,0));
 it('M4: si editorial/home.js no carga, al terminar de leer la página se vuelve a la versión sin JavaScript (sin controles muertos)',async()=>{
  const html=await home();
  expect(html).toMatch(/<script\b[^>]*src="editorial\/home\.js/);
  const dom=pageWith(html,false);await loaded(dom);
  const d=dom.window.document;
  expect(d.documentElement.classList.contains('hero-js')).toBe(false);
  expect(d.querySelector('[data-hero-rotator]').classList.contains('is-ready')).toBe(false);
  dom.window.close();
 });
 it('M4: con el runtime cargado, el carrusel inicia (is-ready) y la clase hero-js se mantiene',async()=>{
  const dom=pageWith(await home(),true);await loaded(dom);
  const d=dom.window.document;
  expect(d.querySelector('[data-hero-rotator]').classList.contains('is-ready')).toBe(true);
  expect(d.documentElement.classList.contains('hero-js')).toBe(true);
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  expect(css).toContain('.hero-js .hero-rotator:not(.is-ready) .hero-controls{visibility:hidden}');
  dom.window.close();
 });
});
