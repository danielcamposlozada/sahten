// Páginas de zona de servicio por barrio (/delivery-y-retiro/<slug>/), página madre, 404, redirecciones y sitemap.
// Decisión del dueño del 08/12/2026: siete barrios, cada uno con su concepto y orden de secciones; sin tarifas ni
// mínimos (28/11/2026); sin afirmar vegano, sin gluten ni alérgenos; productos y precios del menú vigente.
// Cada control se prueba primero contra un caso que debe fallar (control positivo).
import {it,expect,describe} from 'vitest';
import {JSDOM} from 'jsdom';
import fs from 'node:fs';
import {barriosFixtureMenu,withTestPhotos,barriosMenuFromCatalog} from './barrios-fixture.js';
import {buildSitePages} from '../src/online/pages.js';
import {seoServiceHoursText,seoServiceSchema,discoveryFiles} from '../src/online/seo.js';
import {accurateEditorialMenu,correctedPreservedPage,deliveryPageDescription,assertDeliveryPageClean} from '../scripts/deploy/editorial-home.mjs';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';
import {BARRIOS} from '../scripts/deploy/barrios-data.mjs';
import {BARRIO_SLUGS,REDIRECTS,buildBarrioPage,barrioPageProblems,assertBarrioPageClean,barrioNeighbours,barrioMapSvg,
 addBarriosToDeliveryPage,buildNotFoundPage,redirectsFile,sitemapWithBarrios,safeDescription,barrioUrl,phoneLabel,ADDRESS_NOTE,barrioContentHash,barrioTitle,barriosIndexProblems,barriosIndexMarkup,FAMILY_NAMES} from '../scripts/deploy/barrios-pages.mjs';

const GEO=JSON.parse(fs.readFileSync('scripts/deploy/barrios-geo.json','utf8'));
const menu=()=>accurateEditorialMenu(barriosFixtureMenu());
const footer='<footer><div class="footer-main"><nav></nav><div class="footer-contact"><a href="pedir/">Pedir</a><img src="editorial/logo.svg" alt=""></div></div></footer>';
// Mismo camino que scripts/deploy/sahten-safe-promo-checkout.mjs: página de barrio + cabecera y pie comunes.
const deployed=(m,slug)=>applyEditorialShell(buildBarrioPage(m,slug,{version:'t'}),{page:'barrio',root:'../../',homeFooter:footer,version:'t',cartStorageKey:'k'});
const doc=html=>new JSDOM(html).window.document;
const mainText=html=>doc(html).querySelector('main').textContent.replace(/\s+/g,' ').trim();
const sections=html=>[...doc(html).querySelectorAll('main [data-seccion]')].map(s=>s.dataset.seccion);
const trigrams=text=>{const w=text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').match(/[a-z0-9ñ]+/g)||[];const out=new Set();for(let i=0;i+2<w.length;i++)out.add(w[i]+' '+w[i+1]+' '+w[i+2]);return out;};
const jaccard=(a,b)=>{const x=trigrams(a),y=trigrams(b);let n=0;for(const t of x)if(y.has(t))n++;return n/(x.size+y.size-n);};
const pairs=list=>list.flatMap((a,i)=>list.slice(i+1).map(b=>[a,b]));
const ldNodes=html=>[...doc(html).querySelectorAll('script[type="application/ld+json"]')].map(s=>JSON.parse(s.textContent));

const M=menu(),PAGES=Object.fromEntries(BARRIO_SLUGS.map(s=>[s,deployed(M,s)]));

describe('siete páginas, cada una con contenido propio (regla anti «páginas puerta»)',()=>{
 it('están los siete barrios del brief, con las rutas pedidas',()=>{
  expect(BARRIO_SLUGS).toEqual(['vicente-lopez','florida','olivos','la-lucila','martinez','nunez','belgrano']);
  for(const slug of BARRIO_SLUGS)expect(GEO.barrios[slug]).toBeTruthy();
 });
 it('control positivo: una copia con el nombre cambiado supera el umbral de similitud',()=>{
  const clone=PAGES.florida.replaceAll('Florida','Olivos');
  expect(jaccard(mainText(clone),mainText(PAGES.florida))).toBeGreaterThan(0.5);
 });
 it('el texto principal de cada par de páginas tiene similitud (Jaccard de trigramas) menor a 0,5',()=>{
  const scores=pairs(BARRIO_SLUGS).map(([a,b])=>[a+'/'+b,jaccard(mainText(PAGES[a]),mainText(PAGES[b]))]);
  for(const [pair,score] of scores)expect(score,pair).toBeLessThan(0.5);
 });
 it('control positivo y prueba: el orden de secciones difiere en cada par',()=>{
  expect(sections(PAGES.olivos)).toEqual(sections(PAGES.olivos.replaceAll('Olivos','Florida')));
  for(const [a,b] of pairs(BARRIO_SLUGS))expect(sections(PAGES[a]).join(),a+'/'+b).not.toBe(sections(PAGES[b]).join());
 });
 it('cada página arranca con la respuesta directa, el botón principal de su barrio y el aviso chico de dirección',()=>{
  for(const slug of BARRIO_SLUGS){
   const d=doc(PAGES[slug]),first=d.querySelector('main [data-seccion]'),name=GEO.barrios[slug].nombre;
   expect(first.dataset.seccion).toBe('respuesta');
   expect(first.querySelector('.barrio-respuesta').textContent).toMatch(new RegExp('^Sí, hacemos delivery de comida árabe en '+name));
   const main=first.querySelector('a.barrio-boton');
   expect(main.getAttribute('href')).toBe('../../pedir/');
   expect(main.textContent.trim()).toBe((['martinez','belgrano'].includes(slug)?'Validá tu dirección y pedí':'Pedí ahora')+' ↗');
   expect(first.querySelector('.barrio-aviso-chico').textContent).toBe(ADDRESS_NOTE);
   expect(ADDRESS_NOTE).toBe('Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.');
   expect(first.querySelector('.barrio-validar')).toBeNull();
   expect(d.querySelectorAll('h1')).toHaveLength(1);
  }
 });
 it('cada concepto tiene su componente principal y su acento',()=>{
  const component={'vicente-lopez':'pedido-directo',florida:'mapa',olivos:'grilla','la-lucila':'historia',martinez:'dos-caminos',nunez:'garbanzos',belgrano:'recorrido'};
  for(const slug of BARRIO_SLUGS)expect(sections(PAGES[slug])[1],slug).toBe(component[slug]);
  expect(new Set(BARRIO_SLUGS.map(s=>doc(PAGES[s]).querySelector('main').dataset.acento)).size).toBe(7);
  expect(doc(PAGES.florida).querySelector('.barrio-mapa--grande')).not.toBeNull();
 });
});

describe('sin cifras de envío ni afirmaciones de dieta o alérgenos',()=>{
 it('control positivo: el chequeo detecta un monto de envío, un mínimo y «vegano»',()=>{
  const bad=PAGES.nunez.replace('</main>','<p>Envío $2.500. Pedido mínimo $15.000. Opción vegana y sin TACC.</p></main>');
  const problems=barrioPageProblems(bad).join(' | ');
  expect(problems).toContain('importe');expect(problems).toContain('mínimo');expect(problems).toMatch(/vegan|TACC/i);
  expect(()=>assertBarrioPageClean('nunez',bad)).toThrow('no se puede publicar');
 });
 it('ninguna página publica montos fuera del precio de un plato, ni vegano, sin gluten o sin TACC',()=>{
  for(const slug of BARRIO_SLUGS){
   expect(barrioPageProblems(PAGES[slug]),slug).toEqual([]);
   const text=mainText(PAGES[slug])+' '+doc(PAGES[slug]).title;
   expect(text).not.toMatch(/vegan|sin gluten|sin tacc|cel[ií]ac/i);
   expect(text).not.toMatch(/env[ií]o gratis|pedido m[ií]nimo/i);
  }
  expect(mainText(PAGES.nunez)).toContain('Consultá ingredientes');
 });
 it('una descripción del menú con cifras o afirmaciones de dieta no llega a la página',()=>{
  const m=menu(),hummus=m.products.find(p=>p.id==='hummus');
  hummus.description='Crema de garbanzos. Apto vegano y sin gluten. Envío gratis desde $20.000.';
  const html=deployed(m,'nunez');
  expect(safeDescription(hummus.description)).toBe('Crema de garbanzos.');
  expect(barrioPageProblems(html)).toEqual([]);
  expect(mainText(html)).toContain('Crema de garbanzos.');
 });
});

describe('datos estructurados y SEO',()=>{
 it('control positivo: detecta un LocalBusiness con dirección en el barrio',()=>{
  const fake='<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'LocalBusiness',name:'Sahten Olivos',address:{'@type':'PostalAddress',streetAddress:'Av. Maipú 2000, Olivos'}})+'</script></head>';
  expect(barrioPageProblems(PAGES.olivos.replace('</head>',fake)).join()).toMatch(/dirección distinta|sin la dirección real/);
 });
 it('BreadcrumbList Inicio › Delivery y retiro › barrio y WebPage sobre el Restaurant de la portada',()=>{
  for(const slug of BARRIO_SLUGS){
   const nodes=ldNodes(PAGES[slug]),url='https://sahten.online/delivery-y-retiro/'+slug+'/',name=GEO.barrios[slug].nombre;
   const crumbs=nodes.find(n=>n['@type']==='BreadcrumbList');
   expect(crumbs.itemListElement.map(i=>[i.position,i.name,i.item])).toEqual([[1,'Inicio','https://sahten.online/'],[2,'Delivery y retiro','https://sahten.online/delivery-y-retiro/'],[3,name,url]]);
   const page=nodes.find(n=>n['@type']==='WebPage');
   expect(page.url).toBe(url);expect(page.about).toEqual({'@id':'https://sahten.online/#restaurant'});
   expect(page.spatialCoverage).toEqual({'@type':'Place',name,containedInPlace:{'@type':'AdministrativeArea',name:GEO.barrios[slug].partido}});
   expect(nodes.some(n=>/LocalBusiness|Restaurant/.test(n['@type'])||n.address)).toBe(false);
  }
 });
 it('title, descripción, canonical y Open Graph propios de cada barrio',()=>{
  const descriptions=new Set();
  for(const slug of BARRIO_SLUGS){
   const d=doc(PAGES[slug]),name=GEO.barrios[slug].nombre,url=barrioUrl(M,slug);
   expect(d.title).toBe('Comida árabe con delivery en '+name+' | SAHTEN');
   expect(d.title.length,slug).toBeLessThanOrEqual(60);
   const description=d.querySelector('meta[name="description"]').content;
   expect(description.length).toBeLessThanOrEqual(160);expect(description).not.toMatch(/\$\s?\d/);descriptions.add(description);
   expect(d.querySelector('link[rel="canonical"]').href).toBe(url);
   expect(d.querySelector('meta[property="og:url"]').content).toBe(url);
   expect(d.querySelector('meta[property="og:title"]').content).toBe(d.title);
   expect(d.querySelector('meta[property="og:image"]').content).toMatch(/^https:\/\/sahten\.online\/brand\//);
  }
  expect(descriptions.size).toBe(7);
 });
 it('el botón de pedido va a /pedir/ sin UTM y hay enlaces a la página madre y a los vecinos reales',()=>{
  const expected={'vicente-lopez':['florida','olivos','nunez'],florida:['vicente-lopez','olivos','nunez'],olivos:['vicente-lopez','florida','la-lucila','martinez'],'la-lucila':['olivos','martinez'],martinez:['olivos','la-lucila'],nunez:['vicente-lopez','florida','belgrano'],belgrano:['nunez']};
  for(const slug of BARRIO_SLUGS){
   expect(barrioNeighbours(slug)).toEqual(expected[slug]);
   const d=doc(PAGES[slug]);
   expect(PAGES[slug]).not.toMatch(/utm_/);
   expect(d.querySelector('[data-seccion="respuesta"] a.barrio-boton').getAttribute('href')).toBe('../../pedir/');
   const links=[...d.querySelectorAll('[data-seccion="vecinos"] a')].map(a=>a.getAttribute('href'));
   expect(links).toContain('../');
   for(const n of expected[slug])expect(links).toContain('../'+n+'/');
  }
 });
});

describe('mapa propio y distancias reales',()=>{
 it('mapa SVG con el barrio resaltado, los vecinos tenues, el local y el anillo de 6,5 km, con texto alternativo',()=>{
  for(const slug of BARRIO_SLUGS){
   const svg=doc(PAGES[slug]).querySelector('svg.mapa-barrio');
   expect(svg.getAttribute('role')).toBe('img');
   expect(svg.querySelector('title').textContent).toContain(GEO.barrios[slug].nombre);
   expect(svg.querySelector('desc').textContent).toContain('6,5 km');
   expect(svg.querySelectorAll('.mapa-foco')).toHaveLength(1);
   expect(svg.querySelectorAll('.mapa-vecino')).toHaveLength(6);
   expect(svg.querySelector('.mapa-radio').getAttribute('r')).toBe('650');
   expect(svg.querySelector('.mapa-local')).not.toBeNull();
  }
  expect(barrioMapSvg({title:'t',desc:'d'})).not.toContain('mapa-foco');
 });
 it('las distancias salen de barrios-geo.json, en línea recta, sin tarifas',()=>{
  const fmt=n=>n.toFixed(1).replace('.',',')+' km';
  for(const slug of ['olivos','la-lucila','martinez','nunez','belgrano']){
   const g=GEO.barrios[slug],text=doc(PAGES[slug]).querySelector('[data-seccion="mapa"]').textContent;
   for(const n of [g.minKm,g.medianaKm,g.maxKm])expect(text,slug).toContain(fmt(n));
   expect(text).toContain('en línea recta');expect(text).toContain('la tienda confirma con el recorrido');
  }
  expect(mainText(PAGES.florida)).toContain('88 %');
  const florida=doc(PAGES.florida).querySelector('[data-seccion="mapa"]').textContent;
  expect(florida).toContain('2,5 km');expect(florida).not.toContain('punto más cercano');
 });
});

describe('contenido tomado del menú publicado',()=>{
 it('3 o 4 preguntas frecuentes visibles por barrio',()=>{
  for(const slug of BARRIO_SLUGS){
   const n=doc(PAGES[slug]).querySelectorAll('[data-seccion="faq"] .barrio-pregunta').length;
   expect(n,slug).toBeGreaterThanOrEqual(3);expect(n,slug).toBeLessThanOrEqual(4);
  }
 });
 it('precios, nombres y bajas de la carta se reflejan al armar (nada escrito a mano)',()=>{
  const m=withTestPhotos(menu());
  m.products.find(p=>p.id==='shawarma_carne').price=12345;
  m.products.find(p=>p.id==='shawarma_pollo').retired=true;
  const d=doc(deployed(m,'olivos'));
  expect(d.querySelector('[data-producto="shawarma_carne"] [data-precio]').textContent).toBe('$12.345');
  expect(d.querySelector('[data-producto="shawarma_pollo"]')).toBeNull();
  expect(d.querySelector('[data-producto="shawarma_carne"] a').getAttribute('href')).toBe('../../pedir/#pedido/Sandwich');
  expect(d.querySelector('[data-producto="shawarma_carne"] img').getAttribute('loading')).toBe('lazy');
  const real=doc(deployed(accurateEditorialMenu(barriosMenuFromCatalog('# prueba\nshawarma_carne|18600|a.jpg\np1779299917243|16850|b.jpg\nfatay|5850|')),'olivos'));
  expect(real.querySelector('[data-producto="shawarma_carne"] [data-precio]').textContent).toBe('$18.600');
  expect(real.querySelector('[data-producto="shawarma_carne"] img').getAttribute('src')).toMatch(/^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\/sahten-photos\/.+\/a\.jpg$/);
  expect(()=>barriosMenuFromCatalog('inventado|100|x.jpg')).toThrow('Producto sin nombre');
 });
 it('si falta un plato que nombra el título, se usa el título general (no se promete lo que no hay)',()=>{
  const m=menu();m.products=m.products.filter(p=>p.id!=='falafel');
  const d=doc(deployed(m,'nunez'));
  expect(d.querySelector('h1').textContent).toBe('Comida árabe con delivery en Núñez');
  expect(d.querySelector('meta[name="description"]').content).not.toContain('Falafel');
  expect(doc(PAGES.nunez).querySelector('h1').textContent).toContain('Falafel');
 });
 it('Belgrano solo recorre recetas que existen, con su descripción publicada',()=>{
  const d=doc(PAGES.belgrano),ids=[...d.querySelectorAll('[data-seccion="recorrido"] [data-producto]')].map(li=>li.dataset.producto);
  expect(ids).toEqual(['yabra','muhammara','kibbe_peq','benjameli_grd','mamul_nuez','mamul_datil','baklava']);
  expect(d.querySelector('[data-producto="yabra"] .plato-desc').textContent).toContain('Hojas de parra');
  const m=menu();m.products=m.products.filter(p=>p.id!=='yabra');
  expect(deployed(m,'belgrano')).not.toContain('¿Qué es la yabra?');
 });
 it('Vicente López muestra el beneficio solo si está activo en la configuración publicada',()=>{
  expect(mainText(PAGES['vicente-lopez'])).toContain('10 % de descuento pagando con efectivo o transferencia');
  const m=menu();m.payments.benefit.enabled=false;
  const text=mainText(deployed(m,'vicente-lopez'));
  expect(text).not.toContain('10 %');expect(text).not.toContain('¿Hay algún beneficio');
 });
 it('La Lucila resume la historia con hechos publicados, sin copiarla, y enlaza a /nuestra-historia/',()=>{
  const m=menu(),story=m.site.historia.text.split(/\n\s*\n/)[0].trim(),section=doc(PAGES['la-lucila']).querySelector('[data-seccion="historia"]');
  expect(mainText(PAGES['la-lucila'])).not.toContain(story);
  expect(section.querySelectorAll('p:not(:has(a))').length).toBeLessThanOrEqual(3);
  expect(section.textContent).toContain('recetas sirias');expect(section.textContent).toContain('Vicente López');
  expect(section.querySelector('a[href="../../nuestra-historia/"]').textContent).toContain('Leé nuestra historia');
  expect(section.querySelector('img').alt).toBe('Foto de familia de Sahten');
  expect(section.querySelector('figcaption')).toBeNull();
 });
 it('control positivo y prueba: ninguna página de barrio nombra a la familia',()=>{
  const bad=PAGES['la-lucila'].replace('</main>','<p>Las recetas de Marcelle Wakil.</p></main>');
  expect(barrioPageProblems(bad).join()).toContain('nombra a la familia');
  expect(barrioPageProblems(PAGES['la-lucila'].replace('alt="Foto de familia de Sahten"','alt="María Teresa"')).join()).toContain('nombra a la familia');
  for(const slug of BARRIO_SLUGS){
   const d=doc(PAGES[slug]),text=mainText(PAGES[slug])+' '+d.head.textContent+' '+[...d.querySelectorAll('meta[content]')].map(x=>x.content).join(' ')+' '+[...d.querySelectorAll('main img')].map(i=>i.alt).join(' ');
   expect(text,slug).not.toMatch(/Marcel|Wakil|Mar[ií]a Teresa|Kamisso/i);
  }
 });
 it('Florida: «a metros de Av. Maipú» (dato del dueño), sin «menos de 100 m»; Av. Maipú solo en Florida',()=>{
  const d=doc(PAGES.florida);
  expect(d.querySelector('.barrio-respuesta').textContent).toBe('Sí, hacemos delivery de comida árabe en Florida. Estamos en Gral. Julio A. Roca 1489, a metros de Av. Maipú, muy cerca del barrio: también podés pasar a retirar.');
  expect(d.querySelector('meta[name="description"]').content).toContain('a metros de Av. Maipú');
  expect(mainText(PAGES.florida)).toContain('El punto más lejano de Florida está a 2,5 km en línea recta y la mitad del barrio, a menos de 1,3 km.');
  for(const slug of BARRIO_SLUGS){
   expect(PAGES[slug],slug).not.toMatch(/100\s*m(?:etros)?\b/);
   if(slug!=='florida')expect(PAGES[slug],slug).not.toContain('Maipú');
  }
 });
 it('Martínez: dos caminos lado a lado (juntada en casa y evento) y después la grilla de tablas',()=>{
  const d=doc(PAGES.martinez);
  expect(d.querySelector('h1').textContent).toBe('Comida árabe en Martínez: tablas para compartir y catering para eventos');
  expect(d.querySelector('.barrio-respuesta').textContent).toBe('Sí, hacemos delivery de comida árabe en Martínez. La cobertura depende del recorrido desde el local: validá tu dirección para confirmar que llegamos a la tuya.');
  expect(sections(PAGES.martinez).slice(0,3)).toEqual(['respuesta','dos-caminos','tablas']);
  const [home,event]=d.querySelectorAll('.barrio-camino');
  expect(home.querySelector('.barrio-camino-pregunta').textContent).toBe('¿Una juntada en casa?');
  expect(home.querySelector('h3').textContent).toBe('Tablas y combos para compartir');
  expect(home.textContent).toContain('Pedilas en la tienda: delivery o retiro en Roca 1489.');
  expect(home.querySelector('a.barrio-boton').getAttribute('href')).toBe('#tablas');
  expect(home.querySelector('a.barrio-boton').textContent).toContain('Ver tablas');
  expect(event.querySelector('.barrio-camino-pregunta').textContent).toBe('¿Un evento?');
  expect(event.querySelector('h3').textContent).toBe('Catering con mesa árabe');
  expect([...event.querySelectorAll('ol li')].map(li=>li.textContent)).toEqual(['Escribinos por WhatsApp: fecha, cantidad de personas y dirección.','Hacelo con 48 h de anticipación.','Te respondemos por WhatsApp para armar la mesa.']);
  expect(event.querySelector('a[href^="https://wa.me/5491123937295"]').textContent).toContain('Consultar por WhatsApp');
  expect(event.querySelector('a[href="../../catering/"]').textContent).toContain('Más sobre el catering');
  expect(mainText(PAGES.martinez)).toContain('El catering cubre todo CABA y GBA Zona Norte');
  expect(phoneLabel('5491123937295')).toBe('+54 9 11 2393-7295');
  const m=menu();m.products=m.products.filter(p=>!/tabla|^p177999|arabe_clasico/.test(p.id));
  const empty=doc(deployed(m,'martinez'));
  expect(empty.querySelector('.barrio-camino a.barrio-boton').getAttribute('href')).toBe('../../pedir/');
  expect(empty.querySelector('h1').textContent).toBe('Comida árabe en Martínez: delivery y catering para eventos');
 });
 it('imagen principal de cada página: del menú vivo por id, alt con el nombre, prioridad alta y medidas fijas',()=>{
  const m=withTestPhotos(menu()),hero={florida:'shawarma_carne',olivos:'p1779299917243','la-lucila':'fatay',martinez:'tabla_celebrar',nunez:'falafel',belgrano:'yabra'};
  const seen=new Set();
  for(const slug of BARRIO_SLUGS){
   const d=doc(deployed(m,slug)),img=d.querySelector('[data-seccion="respuesta"] .barrio-portada img');
   expect(img,slug).not.toBeNull();
   expect(img.getAttribute('fetchpriority')).toBe('high');expect(img.hasAttribute('loading')).toBe(false);
   expect([img.getAttribute('width'),img.getAttribute('height')]).toEqual(['800','600']);
   if(slug==='vicente-lopez'){expect(img.getAttribute('src')).toBe('../../img/site_historia.jpg');expect(img.alt).toBe(m.site.historia.imageAlt);}
   else{const p=m.products.find(x=>x.id===hero[slug]);expect(img.getAttribute('src')).toBe(p.image);expect(img.alt).toBe(p.name);}
   seen.add(img.getAttribute('src'));
   expect(d.querySelectorAll('main img[fetchpriority]')).toHaveLength(1);
   for(const other of d.querySelectorAll('main img:not([fetchpriority])'))expect(other.getAttribute('loading'),slug).toBe('lazy');
  }
  expect(seen.size).toBe(7);
  // No se repite en la grilla con fotos de su propia página, pero sigue nombrado en las preguntas.
  const olivos=doc(deployed(m,'olivos')),martinez=doc(deployed(m,'martinez'));
  expect(olivos.querySelector('[data-seccion="grilla"] [data-producto="p1779299917243"]')).toBeNull();
  expect(olivos.querySelector('[data-seccion="faq"]').textContent).toContain('Shawarma SUPERMIX');
  expect(martinez.querySelector('[data-seccion="tablas"] [data-producto="tabla_celebrar"]')).toBeNull();
  expect(martinez.querySelector('[data-seccion="tablas"] [data-producto="tabla_compartir"] img').getAttribute('src')).toBe('https://example.invalid/tabla_compartir.jpg');
 });
 it('sin la foto del producto, o si es una foto protegida, la sección principal se arma sin imagen',()=>{
  const plain=doc(PAGES.olivos);
  expect(plain.querySelector('.barrio-portada')).toBeNull();
  expect(plain.querySelector('[data-seccion="respuesta"] h1')).not.toBeNull();
  const m=withTestPhotos(menu());m.products.find(p=>p.id==='fatay').image='https://example.invalid/editorial/catering-mesa.webp';
  m.products=m.products.filter(p=>p.id!=='yabra');
  expect(doc(deployed(m,'la-lucila')).querySelector('.barrio-portada')).toBeNull();
  expect(doc(deployed(m,'belgrano')).querySelector('.barrio-portada')).toBeNull();
 });
 it('control positivo y prueba: sin videos ni portadas de video en las páginas de barrio',()=>{
  expect(barrioPageProblems(PAGES.martinez.replace('</main>','<video src="x.mp4"></video></main>')).join()).toContain('video');
  expect(barrioPageProblems(PAGES.martinez.replace('</main>','<img src="../../editorial/compartir.jpg" alt="x"></main>')).join()).toContain('foto protegida');
  const m=withTestPhotos(menu());
  for(const slug of BARRIO_SLUGS){const html=deployed(m,slug);expect(html,slug).not.toMatch(/<video|editorial\/(?:celebrar|compartir|supermix|tutorial)\.jpg/);expect(barrioPageProblems(html)).toEqual([]);}
 });
 it('La Lucila: foto de familia compacta (4:5, ancho acotado) y la 404 de revisión con rutas relativas',()=>{
  const css=fs.readFileSync('media/sahten-editorial/barrios.css','utf8');
  expect(css).toMatch(/\.barrio-historia-foto img\{[^}]*aspect-ratio:4\/5/);
  expect(css).toMatch(/\.barrio-seccion--historia\{[^}]*240px/);
  const preview=buildNotFoundPage(M,{root:'./'});
  expect(preview).not.toMatch(/\s(?:href|src)="\//);
  expect(buildNotFoundPage(M)).toContain('href="/pedir/"');
 });
 it('ninguna página de barrio usa las fotos protegidas (Catering y banner del 10 %) ni tipografías ajenas a la marca',()=>{
  for(const slug of BARRIO_SLUGS)expect(PAGES[slug],slug).not.toMatch(/catering-mesa|banner-tortas|banner-plato/);
  const css=fs.readFileSync('media/sahten-editorial/barrios.css','utf8');
  expect(css).not.toMatch(/Georgia|Times/);
  expect(css).toContain("url('fonts/lora-latin-italic.woff2')");
  expect([...css.matchAll(/font-family:([^;}]+)/g)].map(m=>m[1].split(',')[0].trim().replace(/['"]/g,'')).every(f=>['DM','Lora','inherit'].includes(f))).toBe(true);
 });
 it('reseñas y fotos del barrio: la sección existe oculta hasta que haya datos reales',()=>{
  for(const slug of BARRIO_SLUGS){const s=doc(PAGES[slug]).querySelector('[data-seccion="resenas"]');expect(s.hidden,slug).toBe(true);expect(s.textContent).toBe('');}
  const olivos=BARRIOS.find(b=>b.slug==='olivos');
  olivos.resenas.push({texto:'Muy rico',autor:'Cliente de prueba',fuente:'Google'});
  try{const s=doc(deployed(M,'olivos')).querySelector('[data-seccion="resenas"]');expect(s.hidden).toBe(false);expect(s.textContent).toContain('Muy rico');}
  finally{olivos.resenas.length=0;}
 });
 it('el horario sale del calendario vigente y lo actualiza el script de horarios',()=>{
  const d=doc(PAGES.olivos);
  expect(d.querySelector('[data-service-hours="delivery"]').textContent).toBe(seoServiceHoursText(M,'delivery'));
  expect(d.querySelector('[data-service-hours="opening"]').textContent).toBe(seoServiceHoursText(M,'opening'));
 });
});

describe('cabecera común en páginas de dos niveles y 404',()=>{
 it('la cabecera y el pie apuntan a la raíz correcta y no cambian el SEO',()=>{
  const d=doc(PAGES.belgrano);
  expect(d.body.dataset.editorialShell).toBe('barrio');
  expect(d.querySelector('[data-editorial-menu]').getAttribute('href')).toBe('../../pedir/#catalog-title');
  expect(d.querySelector('footer a[href="../../pedir/"]')).not.toBeNull();
  expect(d.querySelector('link[href^="../../editorial/editorial-shell.css"]')).not.toBeNull();
  expect(d.querySelector('link[href^="../../editorial/barrios.css"]')).not.toBeNull();
  expect(()=>applyEditorialShell(buildBarrioPage(M,'olivos'),{page:'barrio',root:'https://otro.sitio/',homeFooter:footer,version:'t',cartStorageKey:'k'})).toThrow('Raíz inválida');
 });
 it('la 404 no se indexa y funciona en cualquier ruta (enlaces desde la raíz)',()=>{
  const html=applyEditorialShell(buildNotFoundPage(M,{version:'t'}),{page:'404',root:'/',homeFooter:footer,version:'t',cartStorageKey:'k'}),d=doc(html);
  expect(d.querySelector('meta[name="robots"]').content).toBe('noindex');
  expect(d.querySelector('h1').textContent).toBe('No encontramos esta página');
  for(const el of d.querySelectorAll('main a,footer a,link[rel=stylesheet]'))expect(el.getAttribute('href'),el.outerHTML).toMatch(/^\/|^https:/);
  expect(d.querySelector('footer img').getAttribute('src')).toBe('/editorial/logo.svg');
 });
 it('_redirects: 301 de /delivery/ y /historia/ a páginas que existen, sin pisar rutas del sitio',()=>{
  const text=redirectsFile(),lines=text.split('\n').filter(l=>l&&!l.startsWith('#'));
  expect(lines).toEqual(['/delivery /delivery-y-retiro/ 301','/delivery/ /delivery-y-retiro/ 301','/historia /nuestra-historia/ 301','/historia/ /nuestra-historia/ 301']);
  const deploy=fs.readFileSync('scripts/deploy/sahten-safe-promo-checkout.mjs','utf8');
  const files=JSON.parse('['+/const FILES=\[([\s\S]*?)\];/.exec(deploy)[1].replace(/'/g,'"')+']');
  expect(files).toHaveLength(19);
  for(const [from,to] of REDIRECTS){
   expect(files.some(f=>f===from||f.startsWith(from.replace(/\/?$/,'/'))),from).toBe(false);
   expect(files).toContain(to+'index.html');
  }
  for(const f of ['/pedir/index.html','/menu/index.html','/catering/index.html','/index.html'])expect(lines.some(l=>l.startsWith(f.replace('index.html','')+' '))).toBe(false);
 });
});

describe('página madre /delivery-y-retiro/ y sitemap',()=>{
 const preserved=()=>{
  const m=M,page=buildSitePages(m).find(p=>p.path==='delivery-y-retiro/index.html').data;
  const options={opening:seoServiceHoursText(m,'opening'),delivery:seoServiceHoursText(m,'delivery'),schema:seoServiceSchema(m),description:deliveryPageDescription(m)};
  return correctedPreservedPage('delivery-y-retiro',page,options);
 };
 it('control positivo: la página conservada no tiene el bloque de barrios',()=>{
  expect(preserved().html).not.toContain('data-barrios-madre');
 });
 it('suma «Barrios donde repartimos» con los siete enlaces y el mapa, sin romper la corrección de cifras',()=>{
  const fixed=preserved();assertDeliveryPageClean(fixed.report);
  const once=addBarriosToDeliveryPage(fixed.html,{version:'t'}),twice=addBarriosToDeliveryPage(once,{version:'t'});
  const html=applyEditorialShell(twice,{page:'delivery-y-retiro',homeFooter:footer,version:'t',cartStorageKey:'k'}),d=doc(html);
  expect(d.querySelectorAll('[data-barrios-madre]')).toHaveLength(1);
  expect(d.querySelectorAll('link[href*="editorial/barrios.css"]')).toHaveLength(1);
  expect([...d.querySelectorAll('[data-barrios-madre] li a')].map(a=>a.getAttribute('href'))).toEqual(BARRIO_SLUGS.map(s=>s+'/'));
  expect(d.querySelector('[data-barrios-madre] svg.mapa-barrio desc').textContent).toContain('6,5 km');
  const block=d.querySelector('[data-barrios-madre]');
  expect(block.nextElementSibling.textContent).toMatch(/Dónde estamos/);
  const body=d.querySelector('main').textContent;
  expect(body).not.toMatch(/\$\s?\d/);expect(body).not.toMatch(/pedido m[ií]nimo|env[ií]o gratis desde/i);
  expect(d.querySelector('[data-delivery-coverage]')).not.toBeNull();
 });
 it('el sitemap suma las siete URLs nuevas una sola vez, con fecha',()=>{
  const base=discoveryFiles(M).find(f=>f.path==='sitemap.xml').data;
  const url=s=>'<loc>https://sahten.online/delivery-y-retiro/'+s+'/</loc>';
  for(const s of BARRIO_SLUGS)expect(base).not.toContain(url(s));
  const at=new Date('2026-12-08T12:00:00Z'),xml=sitemapWithBarrios(sitemapWithBarrios(base,'https://sahten.online/',at),'https://sahten.online/',at);
  for(const s of BARRIO_SLUGS)expect(xml.split(url(s)).length-1,s).toBe(1);
  expect(xml.match(/<lastmod>2026-12-08T12:00:00.000Z<\/lastmod>/g)).toHaveLength(7);
  expect(xml).toContain('<loc>https://sahten.online/delivery-y-retiro/</loc>');
 });
 it('control positivo y prueba: el lastmod de los barrios no cambia en cada deploy si el contenido no cambió',()=>{
  const base=discoveryFiles(M).find(f=>f.path==='sitemap.xml').data,canonical='https://sahten.online/';
  const lastmod=(xml,slug)=>new RegExp('<loc>https://sahten.online/delivery-y-retiro/'+slug+'/</loc><lastmod>([^<]+)</lastmod>').exec(xml)[1];
  const day1=new Date('2026-12-08T12:00:00Z'),day2=new Date('2026-12-09T12:00:00Z');
  // Sin huellas (comportamiento anterior) la fecha cambia en cada armado.
  const old=sitemapWithBarrios(sitemapWithBarrios(base,canonical,day1),canonical,day2);
  expect(lastmod(old,'olivos')).toBe(day2.toISOString());
  const hashes=Object.fromEntries(BARRIO_SLUGS.map(s=>[s,barrioContentHash(buildBarrioPage(M,s,{version:'a'}))]));
  const first=sitemapWithBarrios(base,canonical,day1,hashes);
  // Otro deploy con otra versión de recursos pero el mismo contenido: misma huella, misma fecha.
  const again=Object.fromEntries(BARRIO_SLUGS.map(s=>[s,barrioContentHash(buildBarrioPage(M,s,{version:'b'}))]));
  expect(again).toEqual(hashes);
  const second=sitemapWithBarrios(first,canonical,day2,again);
  for(const s of BARRIO_SLUGS)expect(lastmod(second,s),s).toBe(day1.toISOString());
  // Cambia un precio: solo esa página se fecha de nuevo.
  const m=menu();m.products.find(p=>p.id==='shawarma_carne').price=2000;
  const changed={...again,olivos:barrioContentHash(buildBarrioPage(m,'olivos'))};
  const third=sitemapWithBarrios(second,canonical,day2,changed);
  expect(lastmod(third,'olivos')).toBe(day2.toISOString());expect(lastmod(third,'florida')).toBe(day1.toISOString());
  expect(third.split('<loc>https://sahten.online/delivery-y-retiro/olivos/</loc>').length-1).toBe(1);
 });
 it('el deploy arma las páginas de barrio, la 404 y _redirects sin cambiar las once rutas conservadas',()=>{
  const deploy=fs.readFileSync('scripts/deploy/sahten-safe-promo-checkout.mjs','utf8');
  for(const piece of ['buildBarrioPage(menu,slug','assertBarrioPageClean(slug,raw)',"root:'../../'","'404.html'","'_redirects'",'addBarriosToDeliveryPage(raw','sitemapWithBarrios('])expect(deploy).toContain(piece);
  const workflow=fs.readFileSync('.github/workflows/sahten-promo-checkout.yml','utf8');
  expect(workflow).toContain('assert.equal(r.preserved.length,11);');
  expect(workflow).toContain('barrioPageProblems(rendered)');
 });
});

describe('correcciones del revisor: cobertura, textos según la carta, títulos y <head>',()=>{
 it('control positivo y prueba: ninguna página afirma que todo el barrio está cubierto',()=>{
  expect(barrioPageProblems(PAGES.olivos.replace('</main>','<p>Todo Olivos está dentro del radio de 6,5 km.</p></main>')).join()).toContain('cobertura total');
  for(const slug of BARRIO_SLUGS){
   const text=mainText(PAGES[slug])+' '+doc(PAGES[slug]).querySelector('meta[name="description"]').content;
   expect(text,slug).not.toMatch(/\btodo\s+\S+(?:\s+\S+)?\s+(?:est[aá]|queda)\s+dentro|dentro del radio/i);
   expect(text,slug).not.toMatch(/en todo (?:el barrio|vicente|florida|olivos|la lucila|mart|n[uú]|belgrano)/i);
  }
  expect(mainText(PAGES.olivos)).toContain('en línea recta');
 });
 it('Martínez y Belgrano: la cobertura depende del recorrido, en la respuesta, la descripción y una pregunta',()=>{
  for(const [slug,name] of [['martinez','Martínez'],['belgrano','Belgrano']]){
   const d=doc(PAGES[slug]);
   expect(d.querySelector('.barrio-respuesta').textContent).toBe('Sí, hacemos delivery de comida árabe en '+name+'. La cobertura depende del recorrido desde el local: validá tu dirección para confirmar que llegamos a la tuya.');
   expect(d.querySelector('meta[name="description"]').content).toContain('La cobertura depende del recorrido');
   expect(d.querySelector('[data-seccion="faq"]').textContent).toMatch(/depende del recorrido/i);
  }
 });
 it('control positivo y prueba: sin los platos requeridos, la respuesta y el concepto también usan la versión general',()=>{
  const olivos=doc(PAGES.olivos);
  expect(olivos.querySelector('.barrio-concepto').textContent).toBe('Shawarma y combos');
  expect(olivos.querySelector('.barrio-respuesta').textContent).toContain('los shawarmas, los combos');
  const m=menu();m.products=m.products.filter(p=>!/shawarma/i.test(p.name));
  const d=doc(deployed(m,'olivos'));
  expect(d.querySelector('h1').textContent).toBe('Comida árabe con delivery en Olivos');
  expect(d.querySelector('.barrio-concepto').textContent).toBe('Delivery en Olivos');
  expect(d.querySelector('.barrio-respuesta').textContent).toBe('Sí, hacemos delivery de comida árabe en Olivos desde nuestro local de Vicente López.');
  expect(d.querySelector('[data-seccion="respuesta"]').textContent).not.toMatch(/shawarma/i);
  const n=menu();n.products=n.products.filter(p=>p.id!=='falafel');
  const nd=doc(deployed(n,'nunez'));
  expect(nd.querySelector('.barrio-concepto').textContent).toBe('Delivery en Núñez');
  expect(nd.querySelector('.barrio-respuesta').textContent).not.toMatch(/garbanzos/);
  // Belgrano no nombra «mamul» en textos de arriba salvo que lo exija.
  const belgrano=BARRIOS.find(b=>b.slug==='belgrano'),required=[...(belgrano.requiere.ids||[])];
  for(const field of ['h1','descripcion','respuesta','concepto'])if(/mamul/i.test(belgrano[field]))expect(required.some(id=>id.startsWith('mamul_')),field).toBe(true);
  expect(doc(PAGES.belgrano).querySelector('meta[name="description"]').content).not.toMatch(/mamul/i);
 });
 it('control positivo y prueba: títulos de hasta 60 caracteres con comida árabe, delivery, el barrio y SAHTEN',()=>{
  expect(('Comida árabe con delivery en La Lucila | SAHTEN Gastronomía Árabe').length).toBeGreaterThan(60);
  const vl=BARRIOS.find(b=>b.slug==='vicente-lopez'),name=vl.nombre;
  vl.nombre='Vicente López y alrededores de la costa';
  try{expect(()=>buildBarrioPage(M,'vicente-lopez')).toThrow('más de 60');}finally{vl.nombre=name;}
  for(const b of BARRIOS){
   const title=barrioTitle(b);
   expect(title.length,title).toBeLessThanOrEqual(60);
   for(const word of ['Comida árabe','delivery',b.nombre,'SAHTEN'])expect(title).toContain(word);
  }
 });
 it('control positivo y prueba: importes y palabras prohibidas también se revisan en <title> y descripciones',()=>{
  const withDesc=(html,text)=>html.replace(/(<meta name="description" content=")[^"]*/,(_,start)=>start+text);
  expect(barrioPageProblems(withDesc(PAGES.olivos,'Envío desde $1.500 en Olivos')).join()).toContain('importe en el título o la descripción');
  expect(barrioPageProblems(PAGES.olivos.replace(/<title>[^<]*/,'<title>Pedido mínimo bajo | SAHTEN')).join()).toContain('condición de envío o un mínimo');
  expect(barrioPageProblems(PAGES.olivos.replace(/(<meta property="og:description" content=")[^"]*/,'$1Opción vegana')).join()).toContain('vegana');
  for(const slug of BARRIO_SLUGS)expect(barrioPageProblems(PAGES[slug]),slug).toEqual([]);
 });
});

describe('segunda revisión: nombres, anticipación publicada y página madre',()=>{
 it('control positivo y prueba: los nombres del equipo de docs/SEO-GEO-AEO.md tampoco van en las páginas de barrio',()=>{
  const doc_=fs.readFileSync('docs/SEO-GEO-AEO.md','utf8');
  const line=doc_.split('\n').find(l=>l.startsWith('Datos personales públicos confirmados por el dueño'));
  const names=[...line.matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]);
  expect(names).toEqual(['Marcel Kamisso','María T. Ortega Levi de Kamisso','Choukri Antonio Kamisso','Daniel Campos Lozada']);
  for(const name of [...names,'Choukri','María T.','Ortega Levi','Daniel J. Campos Lozada','Marcelle Wakil','María Teresa']){
   expect(FAMILY_NAMES.test(name),name).toBe(true);
   expect(barrioPageProblems(PAGES.florida.replace('</main>','<p>'+name+'</p></main>')).join(),name).toContain('nombra a la familia');
  }
  for(const slug of BARRIO_SLUGS)expect(barrioPageProblems(PAGES[slug]),slug).toEqual([]);
 });
 it('la anticipación del catering sale del dato publicado (sin «48 h» escrito a mano en los datos)',()=>{
  const data=fs.readFileSync('scripts/deploy/barrios-data.mjs','utf8').split('\n').filter(l=>!l.trim().startsWith('//')).join('\n');
  expect(data).not.toMatch(/\b48\s*(?:h\b|horas)/);
  const event=doc(PAGES.martinez).querySelectorAll('.barrio-camino')[1];
  expect(event.querySelectorAll('li')[1].textContent).toBe('Hacelo con 48 h de anticipación.');
  const m=menu(),info=m.site.catering.info.find(i=>/anticip/i.test(i.label));info.value='Mínimo 72 horas de anticipación';
  const d=doc(deployed(m,'martinez'));
  expect(d.querySelectorAll('.barrio-camino')[1].querySelectorAll('li')[1].textContent).toBe('Hacelo con 72 h de anticipación.');
  expect(d.querySelector('meta[name="description"]').content).toContain('72 h de anticipación');
  expect(d.querySelector('[data-seccion="faq"]').textContent).toContain('Mínimo 72 horas de anticipación');
 });
 it('control positivo y prueba: la página madre usa un texto prudente y pasa el control de cobertura',()=>{
  const block=new JSDOM(barriosIndexMarkup()).window.document.querySelector('[data-barrios-madre]');
  expect(block.textContent).toContain('Hacemos delivery en estos barrios alrededor del local; la cobertura de cada dirección depende del recorrido.');
  expect(block.textContent).not.toMatch(/Repartimos en estos siete barrios/);
  expect(barriosIndexProblems(block)).toEqual([]);
  const bad=new JSDOM(barriosIndexMarkup().replace('Hacemos delivery en estos barrios','Repartimos en estos siete barrios. Todo Belgrano está dentro del radio. Hacemos delivery en estos barrios')).window.document.querySelector('[data-barrios-madre]');
  expect(barriosIndexProblems(bad).join()).toContain('cobertura total');
 });
});
