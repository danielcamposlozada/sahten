// Hero rotativo de la portada (pedido del dueño, 08/12/2026). El hero de siempre sigue siendo la primera placa (mismo LCP);
// se suman delivery en los 7 barrios (mapa SVG + CSS, sin tarifas ni mínimos), las tablas del menú y la promoción de tablas,
// que el navegador muestra solo cuando corresponde por calendario y anticipo (hora de Buenos Aires).
import {describe,it,expect} from 'vitest';
import {JSDOM} from 'jsdom';
import fs from 'node:fs';
import {accurateEditorialMenu,buildEditorialHome,publishedAmount} from '../scripts/deploy/editorial-home.mjs';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';
import {editorialHeroPromo,editorialHeroPromoMarkup} from '../src/online/editorial-state.js';
import {localDateParts,scheduleMatches,activeCampaigns} from '../src/core/promotions.js';
import {salesPaused} from '../src/core/sales-availability.js';
import {heroFixtureMenu,HERO_FIXTURE_CAMPAIGN} from './home-hero-fixture.js';

const SLUGS=['vicente-lopez','florida','olivos','la-lucila','martinez','nunez','belgrano'];
const NAMES=['Vicente López','Florida','Olivos','La Lucila','Martínez','Núñez','Belgrano'];
const PROTECTED=/banner-tortas|banner-plato|catering-mesa/;
// Hora de Buenos Aires (UTC-3, sin horario de verano). Diciembre de 2026: viernes 4 (1.º), 11 (2.º) y 18 (3.º).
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

describe('hero rotativo: carrusel accesible',()=>{
 it('región de carrusel etiquetada, placas como grupos, pausar/anterior/siguiente e indicadores desde el armado',async()=>{
  const d=docOf(await home()),root=d.getElementById('inicio');
  expect(root.tagName).toBe('SECTION');
  expect(root.getAttribute('aria-roledescription')).toBe('carrusel');
  expect(root.getAttribute('aria-label')).toBeTruthy();
  const slides=[...root.querySelectorAll('[data-hero-slide]')];
  expect(slides.map(s=>s.dataset.heroSlide)).toEqual(['inicio','delivery','tablas','promo']);
  for(const s of slides){expect(s.getAttribute('role')).toBe('group');expect(s.getAttribute('aria-roledescription')).toBe('placa');expect(s.getAttribute('aria-label')).toBeTruthy();}
  expect(root.querySelector('[data-hero-toggle]').textContent).toContain('Pausar');
  expect(root.querySelector('[data-hero-prev]').getAttribute('aria-label')).toBe('Placa anterior');
  expect(root.querySelector('[data-hero-next]').getAttribute('aria-label')).toBe('Placa siguiente');
  // La promoción no se ve sin el reloj del navegador: el armado deja tres indicadores.
  const dots=[...root.querySelectorAll('[data-hero-dots] .hero-dot')];
  expect(dots.map(b=>b.getAttribute('aria-label'))).toEqual(['Placa 1 de 3: Una mesa, muchas historias','Placa 2 de 3: Delivery en 7 barrios','Placa 3 de 3: Las tablas']);
  expect(dots[0].getAttribute('aria-current')).toBe('true');
 });
 it('sin JavaScript: el aviso «hero-js» es lo único que activa la superposición y la promoción queda oculta y vacía',async()=>{
  const d=docOf(await home()),root=d.getElementById('inicio');
  const inline=root.querySelector('script:not([src])');
  expect(inline.textContent).toBe("document.documentElement.classList.add('hero-js')");
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  expect(css).toContain('.hero-controls{display:none}');
  expect(css).toMatch(/\.hero-js \.hero-slide\{position:absolute;inset:0/);
  const promo=root.querySelector('[data-hero-promo]');
  expect(promo.hidden).toBe(true);expect(promo.innerHTML).toBe('');
 });
 it('con «reducir movimiento» el CSS apaga animaciones y la barra de tiempo (sin barra no hay avance automático)',()=>{
  const css=fs.readFileSync('media/sahten-editorial/production.css','utf8');
  expect(css).toContain('@media(prefers-reduced-motion:reduce){.hero-rotator *,.hero-rotator *::before{animation:none!important;transition:none!important}.hero-progress{display:none}}');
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
  expect(text).not.toMatch(/\$|\d+\s?km|tarifa|env[ií]os?\s+(gratis|sin cargo)|costo/i);
  const promo=editorialHeroPromoMarkup(menuFor(),ba('2026-12-11T20:00:00'));
  expect(promo).not.toMatch(publishedAmount);
  expect(promo).not.toMatch(/m[ií]nimo|tarifa|env[ií]os?\s+gratis/i);
 });
 it('control positivo del chequeo de importes: la misma expresión detecta una tarifa escrita en la placa',async()=>{
  const d=docOf(await home()),slide=d.querySelector('[data-hero-slide="delivery"]');
  slide.querySelector('.hero-note-small').textContent='Envío $1.500 · pedido mínimo $15.000';
  expect(slide.textContent).toMatch(publishedAmount);
 });
 it('si el delivery está apagado en el menú, no hay placa de delivery',async()=>{
  const d=docOf(await home(menuFor(m=>{m.delivery.enabled=false;})));
  expect(d.querySelector('[data-hero-slide="delivery"]')).toBeNull();
  expect(d.querySelectorAll('[data-hero-dots] .hero-dot')).toHaveLength(2);
 });
});

describe('hero rotativo: las tablas',()=>{
 it('nombre, foto y precio de las dos tablas salen del menú; foto diferida; enlace a su categoría de la tienda',async()=>{
  const menu=menuFor(m=>{m.products.find(p=>p.id==='tabla_compartir').price=43210;}),d=docOf(await home(menu));
  const cards=[...d.querySelectorAll('[data-hero-slide="tablas"] .hero-table')];
  expect(cards.map(a=>a.dataset.homeProduct)).toEqual(['tabla_compartir','tabla_celebrar']);
  for(const a of cards){
   const p=menu.products.find(x=>x.id===a.dataset.homeProduct);
   expect(a.querySelector('h3').textContent).toBe(p.name);
   const img=a.querySelector('img');
   expect(img.getAttribute('src')).toBe(p.image);
   expect(img.getAttribute('loading')).toBe('lazy');
   expect(a.getAttribute('href')).toBe('pedir/#pedido/'+encodeURIComponent(p.category));
  }
  expect(cards[0].querySelector('.hero-table-price').textContent).toBe('$43.210');
  expect(cards[1].querySelector('.hero-table-price').textContent).toBe('$1.000');
 });
 it('una tabla retirada no aparece; sin tablas no hay placa; con precios ocultos no hay precio',async()=>{
  let d=docOf(await home(menuFor(m=>{m.products.find(p=>p.id==='tabla_compartir').retired=true;})));
  expect([...d.querySelectorAll('.hero-table')].map(a=>a.dataset.homeProduct)).toEqual(['tabla_celebrar']);
  d=docOf(await home(menuFor(m=>{m.products=m.products.filter(p=>!p.id.startsWith('tabla_'));})));
  expect(d.querySelector('[data-hero-slide="tablas"]')).toBeNull();
  d=docOf(await home(menuFor(m=>{m.config.showPrices=false;})));
  expect(d.querySelector('.hero-table-price')).toBeNull();
 });
});

describe('hero rotativo: fotos reservadas',()=>{
 it('las fotos del banner del 10 % y la de Catering no aparecen en el hero (siguen en sus secciones)',async()=>{
  const d=docOf(await home());
  expect(d.getElementById('inicio').outerHTML).not.toMatch(PROTECTED);
  expect(d.querySelector('.benefit-photos').innerHTML).toMatch(/banner-tortas/);
  expect(d.querySelector('.catering-photo').getAttribute('src')).toMatch(/catering-mesa/);
 });
 it('aunque una tabla del menú traiga una de esas fotos, el hero no la usa',async()=>{
  const menu=menuFor(m=>{m.products.find(p=>p.id==='tabla_compartir').image='editorial/banner-plato.webp';m.products.find(p=>p.id==='p1779997050112').image='editorial/catering-mesa.webp';});
  const d=docOf(await home(menu));
  expect(d.getElementById('inicio').outerHTML).not.toMatch(PROTECTED);
  expect(editorialHeroPromoMarkup(menu,ba('2026-12-11T20:00:00'))).not.toMatch(PROTECTED);
 });
});

describe('hero rotativo: promoción de las tablas según calendario y anticipo',()=>{
 const promoAt=(when,change)=>editorialHeroPromoMarkup(menuFor(change),ba(when));
 it('2.º viernes: vigente, con el nombre y el mensaje de la campaña y el enlace al beneficio',()=>{
  const html=promoAt('2026-12-11T20:00:00');
  const d=docOf('<div>'+html+'</div>');
  expect(d.querySelector('[data-hero-promo-state]').dataset.heroPromoState).toBe('active');
  expect(d.querySelector('h2').textContent).toBe(HERO_FIXTURE_CAMPAIGN.name);
  expect(d.querySelector('.hero-promo-message').textContent).toBe(HERO_FIXTURE_CAMPAIGN.advertising.message);
  expect(d.querySelector('.hero-promo-message strong').textContent).toBe('Hasta 15%');
  expect(d.querySelector('a').getAttribute('href')).toBe('pedir/?beneficio=central-tables#pedido');
  expect([...d.querySelectorAll('.hero-promo-products span')].map(s=>s.textContent)).toEqual(['Tabla para Celebrar','Promo Compartir para Dos']);
  expect(promoAt('2026-12-19T13:00:00')).toContain('PROMOCIÓN VIGENTE'); // 3.er sábado
 });
 it('1.er viernes: no aparece (el 2.º viernes está a 7 días y el anticipo es de 4)',()=>{
  expect(promoAt('2026-12-04T20:00:00')).toBe('');
  expect(promoAt('2026-12-05T20:00:00')).toBe('');
  expect(promoAt('2026-12-25T20:00:00')).toBe(''); // 4.º viernes
 });
 it('anticipo: el martes 8 anuncia «desde el viernes 11/12»; con 2 días de anticipo, todavía no; con 7, el 1.er viernes sí',()=>{
  const html=promoAt('2026-12-08T15:00:00');
  expect(html).toContain('data-hero-promo-state="upcoming"');
  expect(html).toContain('SE VIENE · DESDE EL VIERNES 11/12');
  expect(html).not.toContain('beneficio=');
  expect(editorialHeroPromo(menuFor(),ba('2026-12-08T15:00:00')).startsOn).toBe('2026-12-11');
  expect(promoAt('2026-12-08T15:00:00',m=>{m.promotions.campaigns[0].advertising.advanceDays=2;})).toBe('');
  expect(promoAt('2026-12-04T20:00:00',m=>{m.promotions.campaigns[0].advertising.advanceDays=7;})).toContain('DESDE EL VIERNES 11/12');
  // Sin anuncio habilitado no hay anticipo: solo los días de la campaña.
  expect(promoAt('2026-12-08T15:00:00',m=>{m.promotions.campaigns[0].advertising.enabled=false;})).toBe('');
  expect(promoAt('2026-12-11T20:00:00',m=>{m.promotions.campaigns[0].advertising.enabled=false;})).toContain('PROMOCIÓN VIGENTE');
 });
 it('se evalúa con la hora de Buenos Aires: el jueves 10 a las 23:30 (viernes en UTC) todavía no está vigente',()=>{
  const when=ba('2026-12-10T23:30:00');
  expect(when.getUTCDay()).toBe(5);
  expect(editorialHeroPromo(menuFor(m=>{m.promotions.campaigns[0].advertising.advanceDays=0;}),when)).toBeNull();
  expect(editorialHeroPromo(menuFor(),when).active).toBe(false);
  expect(editorialHeroPromo(menuFor(),ba('2026-12-11T00:30:00')).active).toBe(true);
 });
 it('campaña apagada, promociones apagadas, tienda apagada, precios ocultos o sin productos disponibles: no aparece',()=>{
  const friday='2026-12-11T20:00:00';
  expect(promoAt(friday,m=>{m.promotions.campaigns[0].enabled=false;})).toBe('');
  expect(promoAt(friday,m=>{m.promotions.enabled=false;})).toBe('');
  expect(promoAt(friday,m=>{m.config.enabled=false;})).toBe('');
  expect(promoAt(friday,m=>{m.config.showPrices=false;})).toBe('');
  expect(promoAt(friday,m=>{m.promotions.campaigns[0].channels=['mostrador'];})).toBe('');
  expect(promoAt(friday,m=>{for(const p of m.products)if(m.promotions.campaigns[0].productIds.includes(p.id))p.salesAvailability={paused:true};})).toBe('');
  expect(promoAt(friday,m=>{m.promotions.campaigns=[];})).toBe('');
 });
 it('texto e importes salen de la configuración: otro mensaje y otro nombre se publican tal cual',()=>{
  const html=promoAt('2026-12-11T20:00:00',m=>{const c=m.promotions.campaigns[0];c.name='Otra campaña';c.advertising.message='Hasta 12% en tablas';});
  expect(html).toContain('Otra campaña');expect(html).toContain('<strong>Hasta 12%</strong>');expect(html).not.toContain('15%');
  const code=fs.readFileSync('scripts/deploy/editorial-hero.mjs','utf8')+fs.readFileSync('src/online/editorial-state.js','utf8');
  expect(code).not.toMatch(/15\s?%|Segundo y tercer/);
 });
 it('el armado deja el lugar de la promoción solo si la campaña está publicada y habilitada',async()=>{
  expect(docOf(await home()).querySelector('[data-hero-promo]')).not.toBeNull();
  expect(docOf(await home(menuFor(m=>{m.promotions.campaigns[0].enabled=false;})))).toBeTruthy();
  expect(docOf(await home(menuFor(m=>{m.promotions.campaigns[0].enabled=false;}))).querySelector('[data-hero-promo]')).toBeNull();
  expect(docOf(await home(menuFor(m=>{delete m.promotions;}))).querySelector('[data-hero-promo]')).toBeNull();
 });
});

// El runtime publicado (editorial/home.js), armado como en el deploy, con un reloj fijo en el navegador simulado.
function runtimeAt(html,fixed){
 const state=fs.readFileSync('src/online/editorial-state.js','utf8');
 const code="const PROMOTIONS_TZ='America/Argentina/Buenos_Aires';\n"+[localDateParts,scheduleMatches,activeCampaigns,salesPaused].map(f=>f.toString()).join('\n')+'\n'
  +state.replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'')+'\n'+fs.readFileSync('media/sahten-editorial/home-runtime.js','utf8');
 const dom=new JSDOM(html.replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g,''),{runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 w.matchMedia=q=>({matches:/reduce/.test(q)?false:/hover/.test(q),media:q,addEventListener(){},addListener(){}});
 w.eval('(function(){var F='+Number(fixed)+',R=Date;Date=function(...a){return a.length?new R(...a):new R(F)};Date.now=function(){return F};Date.UTC=R.UTC;Date.parse=R.parse;Date.prototype=R.prototype;})();');
 w.eval(code);
 return dom;
}
describe('hero rotativo: runtime en el navegador',()=>{
 it('el 2.º viernes muestra la promoción como 4.ª placa; el 1.er viernes no; anterior/siguiente y pausar funcionan',async()=>{
  const html=await home();
  let dom=runtimeAt(html,ba('2026-12-11T20:00:00')),d=dom.window.document;
  const promo=d.querySelector('[data-hero-promo]');
  expect(promo.hidden).toBe(false);
  expect(promo.textContent).toContain(HERO_FIXTURE_CAMPAIGN.advertising.message);
  expect(d.querySelectorAll('[data-hero-dots] .hero-dot')).toHaveLength(4);
  expect(d.querySelector('[data-hero-dots] .hero-dot:last-child').getAttribute('aria-label')).toBe('Placa 4 de 4: Promoción de las tablas');
  const active=()=>d.querySelector('.hero-slides>.is-active').dataset.heroSlide;
  expect(active()).toBe('inicio');
  d.querySelector('[data-hero-prev]').click();expect(active()).toBe('promo');
  d.querySelector('[data-hero-next]').click();expect(active()).toBe('inicio');
  d.querySelector('[data-hero-next]').click();expect(active()).toBe('delivery');
  // Las placas ocultas no se leen ni reciben foco.
  const hidden=[...d.querySelectorAll('.hero-slides>[data-hero-slide]:not(.is-active)')];
  expect(hidden.every(s=>s.getAttribute('aria-hidden')==='true'&&s.hasAttribute('inert'))).toBe(true);
  expect(d.querySelector('.hero-slides>.is-active').getAttribute('aria-label')).toBe('2 de 4: Delivery en 7 barrios');
  const toggle=d.querySelector('[data-hero-toggle]');
  expect(toggle.textContent).toBe('Pausar');
  toggle.click();
  expect(toggle.textContent).toBe('Reanudar');
  expect(d.querySelector('[data-hero-rotator]').classList.contains('is-paused')).toBe(true);
  expect(d.querySelector('.hero-slides').getAttribute('aria-live')).toBe('polite');
  dom.window.close();
  dom=runtimeAt(html,ba('2026-12-04T20:00:00'));d=dom.window.document;
  expect(d.querySelector('[data-hero-promo]').hidden).toBe(true);
  expect(d.querySelectorAll('[data-hero-dots] .hero-dot')).toHaveLength(3);
  dom.window.close();
 });
 it('con el menú vivo: si la campaña se apaga, la placa se va; el precio de las tablas se actualiza',async()=>{
  const dom=runtimeAt(await home(),ba('2026-12-11T20:00:00')),d=dom.window.document,w=dom.window;
  const live=JSON.parse(d.getElementById('editorial-menu').textContent);
  live.products.find(p=>p.id==='tabla_compartir').price=55000;
  live.promotions.campaigns[0].enabled=false;
  d.dispatchEvent(new w.CustomEvent('sahten:menu',{detail:live}));
  expect(d.querySelector('[data-hero-promo]').hidden).toBe(true);
  expect(d.querySelectorAll('[data-hero-dots] .hero-dot')).toHaveLength(3);
  expect(d.querySelector('[data-hero-price="tabla_compartir"]').textContent).toBe('$55.000');
  dom.window.close();
 });
});
