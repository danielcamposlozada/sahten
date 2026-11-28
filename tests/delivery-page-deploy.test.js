// /delivery-y-retiro/ en el deploy de Sahten: la página conservada se corrige sin regenerarla (decisión del dueño, 28/11/2026:
// sin cifras generales de mínimo ni envío; horarios desde los calendarios). La página real del deploy fijado no se descarga
// en la suite: el fixture es la misma página armada con pages.js desde el contenido conservado del sitio.
import {it,expect,describe} from 'vitest';
import {JSDOM} from 'jsdom';
import fs from 'node:fs';
import {buildSite} from '../src/online/site.js';
import {buildSitePages} from '../src/online/pages.js';
import {seoServiceHoursText,seoServiceSchema} from '../src/online/seo.js';
import {sahtenOpeningHours,sahtenDeliveryHours} from '../src/delivery/preset.js';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';
import {accurateEditorialMenu,accurateDeliveryPage,assertDeliveryPageClean,correctedPreservedPage,deliveryPageDescription,deliveryZoneWithoutAmounts,deliveryCoverageText,editorialSitemap} from '../scripts/deploy/editorial-home.mjs';
import {catalogFingerprint} from '../scripts/deploy/catalog-integrity.mjs';

const BARRIOS='Zona: Belgrano, Núñez, Florida, Vicente López, Olivos, Martínez y La Lucila (unos 6 km a la redonda).';
const AMOUNT=/\$\s?\d/;
const conserved=JSON.parse(fs.readFileSync('docs/brand/sahten/sitio-publicado-2026-10-30.json','utf8')).site;
// Calendario «viejo» de prueba (lo que traía horneado el pie publicado el 28/11/2026): no es configuración del negocio.
const staleOpening=()=>{const h=sahtenOpeningHours();h.weekly=h.weekly.map(p=>p.length?[{start:'12:00',end:'15:00'},{start:'19:00',end:'22:00'}]:[]);return h;};
function menuWith(opening,delivery=sahtenDeliveryHours()){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 return {store:{name:'Sahten',address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:opening},
  config:{enabled:true},products:[{id:'fatay',name:'Fatay',category:'Entradas',price:5850}],delivery:{enabled:true,hours:delivery},site};
}
const page=(menu,slug)=>buildSitePages(menu).find(p=>p.path===slug+'/index.html').data;
const footerFor=text=>'<footer><div class="footer-main"><nav></nav><div class="footer-contact"><details class="opening-hours"><summary>Horarios de apertura y retiro</summary><p data-service-hours="opening" style="white-space:pre-line">'+text+'</p></details></div></div></footer>';
const shell=(html,slug,opening)=>applyEditorialShell(html,{page:slug,homeFooter:footerFor(opening),version:'t',cartStorageKey:'k'});
// Camino del deploy: corrección de la página conservada + cabecera y pie comunes.
function deployed(preserved,current){
 const options={opening:seoServiceHoursText(current,'opening'),delivery:seoServiceHoursText(current,'delivery'),schema:seoServiceSchema(current),description:deliveryPageDescription(current)};
 const fixed=correctedPreservedPage('delivery-y-retiro',preserved,options);
 return {html:shell(fixed.html,'delivery-y-retiro',options.opening),report:fixed.report,options};
}
const visibleText=d=>{const c=d.body.cloneNode(true);c.querySelectorAll('script,style').forEach(x=>x.remove());return c.textContent;};

describe('página de delivery publicada por el deploy',()=>{
 const current=menuWith(sahtenOpeningHours());
 // Variante A: página conservada tal como la arma pages.js con el calendario viejo.
 const rawStale=page(menuWith(staleOpening()),'delivery-y-retiro');
 // Variante B: página conservada que ya pasó por la cabecera común en un deploy anterior (pie con horario viejo).
 const shelledStale=shell(rawStale,'delivery-y-retiro',seoServiceHoursText(menuWith(staleOpening()),'opening'));

 it('control positivo: la página conservada sin corregir trae las cifras y el horario viejo',()=>{
  for(const html of [rawStale,shelledStale]){
   expect(html).toContain('$45.000');expect(html).toContain('Pedido mínimo');expect(html).toContain('12:00 a 15:00 y 19:00 a 22:00');
  }
 });

 for(const [name,preserved] of [['armada con pages.js',rawStale],['que ya tenía la cabecera común',shelledStale]]){
  it('sin importes, «Envío gratis desde» ni «Pedido mínimo» en cuerpo y descripción ('+name+')',()=>{
   const {html,report}=deployed(preserved,current),d=new JSDOM(html).window.document;
   expect(report.leftovers).toEqual([]);expect(report.zone).toBe('updated');
   const text=visibleText(d);
   expect(text).not.toMatch(AMOUNT);expect(text).not.toMatch(/env[ií]o gratis desde/i);expect(text).not.toMatch(/pedido m[ií]nimo/i);
   expect(html).not.toContain('$45.000');expect(html).not.toContain('$15.000');
   for(const sel of ['meta[name="description"]','meta[property="og:description"]']){
    const content=d.querySelector(sel).getAttribute('content');
    expect(content).not.toMatch(/\d/);expect(content).toContain('Validá tu dirección en la tienda');
   }
  });
  it('barrios y texto de cobertura bajo «Zona de reparto y envío», sin enlace extra: el botón «Pedir online» ya está debajo ('+name+')',()=>{
   const {html,report}=deployed(preserved,current),d=new JSDOM(html).window.document;
   const h2=[...d.querySelectorAll('main h2')].find(h=>h.textContent==='Zona de reparto y envío');
   const zone=h2.nextElementSibling,coverage=zone.nextElementSibling;
   expect(zone.textContent).toBe(BARRIOS);
   expect(coverage.textContent).toBe(deliveryCoverageText);
   expect(coverage.nextElementSibling.tagName).toBe('H2');
   expect(report.storeLink).toBe(false);expect(html).not.toContain('Ir a la tienda');
   expect([...d.querySelectorAll('main a.cta')].map(a=>a.textContent)).toContain('Pedir online');
   expect(report.metadataUpdated).toEqual({description:true,schemaHours:true});
  });
  it('cuerpo y pie muestran el mismo horario de apertura, el del calendario vigente ('+name+')',()=>{
   const {html,options}=deployed(preserved,current),d=new JSDOM(html).window.document;
   const body=d.querySelector('main [data-service-hours="opening"]').textContent,foot=d.querySelector('footer [data-service-hours="opening"]').textContent;
   expect(body).toBe(foot);expect(body).toBe(options.opening);
   expect(body).toContain('Mié: 12:00 a 15:30 y 18:00 a 22:00');expect(html).not.toContain('12:00 a 15:00 y 19:00 a 22:00');
   expect(d.querySelector('main [data-service-hours="delivery"]').textContent).toBe(seoServiceHoursText(current,'delivery'));
   expect(JSON.parse(d.getElementById('restaurant-schema').textContent).openingHours).toContain('We 12:00-15:30');
   expect(d.querySelectorAll('main [data-service-hours="opening"]')).toHaveLength(1);
  });
 }

 it('sin «Dónde estamos» ni texto viejo: no se lleva los botones de pedir y no repite la cobertura',()=>{
  const noAddress=menuWith(staleOpening());delete noAddress.store.address;
  const corrected=accurateEditorialMenu(noAddress);
  for(const source of [noAddress,corrected]){
   const {html,report}=deployed(page(source,'delivery-y-retiro'),current),d=new JSDOM(html).window.document;
   expect(d.querySelector('main a.cta[href="../pedir/"]').textContent).toBe('Pedir online');
   expect(d.querySelector('main a.cta.alt').textContent).toBe('Consultar por WhatsApp');
   expect(d.querySelector('main [data-delivery-zone]').textContent).toBe(BARRIOS);
   expect(d.querySelector('main').textContent.split('Validá tu dirección en la tienda').length-1).toBe(1);
   expect(report.leftovers).toEqual([]);expect(report.storeLink).toBe(false);
  }
 });

 it('si la página no trae el botón «Pedir online», deja un enlace simple a la tienda',()=>{
  const html='<!doctype html><html><head></head><body><main><h1>Delivery</h1><h2>Zona de reparto y envío</h2><p>'+BARRIOS+' Pedido mínimo $15.000.</p></main></body></html>';
  const r=accurateDeliveryPage(html,{opening:'',delivery:''}),a=new JSDOM(r.html).window.document.querySelector('main [data-delivery-coverage] a');
  expect(a.getAttribute('href')).toBe('../pedir/');expect(a.textContent).toBe('Pedir online ↗');expect(r.report.storeLink).toBe(true);
  const twice=accurateDeliveryPage(r.html,{}).html;expect(new JSDOM(twice).window.document.querySelectorAll('main a[href="../pedir/"]')).toHaveLength(1);
 });

 it('corregir dos veces no duplica párrafos ni pierde los barrios',()=>{
  const once=deployed(rawStale,current).html,twice=deployed(once,current).html,d=new JSDOM(twice).window.document;
  expect(d.querySelectorAll('main [data-delivery-zone]')).toHaveLength(1);expect(d.querySelectorAll('main [data-delivery-coverage]')).toHaveLength(1);
  expect(d.querySelector('main [data-delivery-zone]').textContent).toBe(BARRIOS);
 });

 it('marcado inesperado: no rompe el armado, deja lo que no encuentra y el deploy lo rechaza si quedan cifras',()=>{
  const odd='<!doctype html><html><head><meta name="description" content="Envío gratis desde $45.000"></head><body><main><h2>Envíos</h2><p>Pedido mínimo $15.000.</p></main></body></html>';
  const {html,report}=accurateDeliveryPage(odd,{opening:'x',delivery:'y',description:'Sin cifras.'});
  expect(report.zone).toBe('missing');expect(report.warnings).toContain('no se encontró «Zona de reparto y envío»');
  expect(html).toContain('Pedido mínimo $15.000.');
  expect(()=>assertDeliveryPageClean(report)).toThrow(/no se puede publicar/);
  const broken=correctedPreservedPage('delivery-y-retiro','<html',{});expect(broken.report).toBeTruthy();
  const noMain=accurateDeliveryPage('<p>x</p>',{});expect(noMain.html).toBe('<p>x</p>');expect(()=>assertDeliveryPageClean(noMain.report)).toThrow(/<main>/);
  expect(()=>assertDeliveryPageClean(null)).toThrow(/no se publica/);
 });

 it('sin calendario válido oculta el bloque en vez de dejar un horario viejo, y lo informa',()=>{
  const broken=menuWith({enabled:false});
  const {html,report}=deployed(rawStale,broken),d=new JSDOM(html).window.document;
  expect(report.hiddenHours).toContain('opening');expect(d.querySelector('main [data-service-hours="opening"]').closest('[data-service-hours-block]').hidden).toBe(true);
 });
});

const zonePage=(zone,after='<h2>Dónde estamos</h2><p>Roca 1489.</p><p><a class="cta" href="../pedir/">Pedir online</a></p>')=>'<!doctype html><html><head><meta name="description" content="Horarios. Pedido mínimo $15.000."></head><body><main><h1>Delivery</h1><h2>Zona de reparto y envío</h2>'+zone+after+'</main></body></html>';
const fix=zone=>{const r=accurateDeliveryPage(zonePage(zone),{description:'Sin cifras.'});return {...r,d:new JSDOM(r.html).window.document};};
describe('corte de oraciones y condiciones que frenan el deploy',()=>{
 it('<br> pegado entre barrios y cifras, salto en el fuente y mayúscula pegada conservan los barrios',()=>{
  for(const zone of ['<p>'+BARRIOS+'<br>Pedido mínimo $15.000.<br>Envío gratis desde $45.000.</p>','<p>'+BARRIOS+'<br>\nPedido mínimo $15.000.</p>','<p>'+BARRIOS+'Pedido mínimo $15.000.Envío gratis desde $45.000.</p>']){
   const {report,d}=fix(zone);
   expect(d.querySelector('[data-delivery-zone]').textContent).toBe(BARRIOS);expect(report.leftovers).toEqual([]);expect(()=>assertDeliveryPageClean(report)).not.toThrow();
  }
 });
 it('sin punto final: corta en «)» y en « - »',()=>{
  const {report,d}=fix('<p>Zona: Belgrano, Núñez y Olivos (6 km) - Pedido mínimo $15.000</p>');
  expect(d.querySelector('[data-delivery-zone]').textContent).toBe('Zona: Belgrano, Núñez y Olivos (6 km)');expect(report.leftovers).toEqual([]);
 });
 it('frena el deploy si se pierde la oración de barrios habiendo texto de zona',()=>{
  const {report}=fix('<p>Zona: Olivos y Martínez con pedido mínimo $15.000</p>');
  expect(report.barrios).toBe(false);expect(report.leftovers.join(' ')).toContain('se perdió la oración de barrios');
  expect(()=>assertDeliveryPageClean(report)).toThrow(/se perdió la oración de barrios/);
 });
 for(const [label,zone,after] of [
  ['un importe','<p>'+BARRIOS+'</p>','<h2>Dónde estamos</h2><p>Recargo de $2.000 fuera de zona.</p>'],
  ['«Pedido mínimo»','<p>'+BARRIOS+'</p>','<div>Pedido mínimo según zona</div>'],
  ['«Envío gratis desde»','<p>'+BARRIOS+'</p>','<div>Envío gratis desde cierto monto</div>'],
 ])it('frena el deploy si queda '+label+' en el cuerpo',()=>{
  const r=accurateDeliveryPage(zonePage(zone,after),{description:'Sin cifras.'});
  expect(r.report.leftovers.length).toBeGreaterThan(0);expect(()=>assertDeliveryPageClean(r.report)).toThrow(/no se puede publicar/);
 });
 it('frena el deploy si la descripción conserva un importe (no hubo descripción nueva)',()=>{
  const r=accurateDeliveryPage(zonePage('<p>'+BARRIOS+'</p>'),{});
  expect(r.report.metadataUpdated.description).toBe(false);expect(()=>assertDeliveryPageClean(r.report)).toThrow(/description/);
 });
 it('control: la página publicada (una oración corrida) pasa sin pendientes',()=>{
  const {report}=fix('<p>'+conserved.delivery.extra+'</p>');expect(report.leftovers).toEqual([]);expect(report.barrios).toBe(true);
 });
 it('conserva oraciones legítimas del dueño y sus párrafos',()=>{
  const {d}=fix('<p>'+BARRIOS+'</p><p>Hacemos envíos a todo Vicente López. Pedido mínimo $15.000.</p><p>Retiro gratis en el local.</p>');
  expect([...d.querySelectorAll('[data-delivery-zone]')].map(p=>p.textContent)).toEqual([BARRIOS,'Hacemos envíos a todo Vicente López.','Retiro gratis en el local.']);
  expect(deliveryZoneWithoutAmounts('Zona: Olivos.\n\nRetiro gratis en el local.\n\nEnvíos a todo Vicente López. Envío sin cargo desde $30.000.')).toBe('Zona: Olivos.\n\nRetiro gratis en el local.\n\nEnvíos a todo Vicente López.');
  for(const gone of ['Mínimo de compra: consultá.','Costo de envío fijo.','Envíos gratis todos los martes.','Envío sin cargo en Olivos.'])expect(deliveryZoneWithoutAmounts(gone)).toBe('');
 });
});

describe('páginas que no cambian',()=>{
 const m=menuWith(staleOpening());
 for(const slug of ['catering','nuestra-historia'])it(slug+' queda byte a byte igual que antes del cambio',()=>{
  const raw=page(m,slug),fixed=correctedPreservedPage(slug,raw,{opening:'otro',delivery:'otro',description:'otra'});
  expect(fixed.html).toBe(raw);expect(fixed.report).toBeNull();
  expect(shell(fixed.html,slug,'pie')).toBe(shell(raw,slug,'pie'));
 });
});

describe('menú publicado del deploy',()=>{
 it('zona sin cifras: conserva solo las oraciones sin importes',()=>{
  expect(deliveryZoneWithoutAmounts(conserved.delivery.extra)).toBe(BARRIOS);
  expect(deliveryZoneWithoutAmounts('Pedido mínimo $15.000. Envío gratis desde $45.000.')).toBe('');
 });
 it('control positivo: falla si reaparece «$45.000» en lo que se publica de Sahten',()=>{
  const source=menuWith(sahtenOpeningHours());
  expect(JSON.stringify(source.site)).toContain('$45.000');
  const m=accurateEditorialMenu(source),site=JSON.stringify(m.site);
  expect(site).not.toContain('$45.000');expect(site).not.toContain('$15.000');expect(site).not.toMatch(/Env[ií]o gratis desde/);
  expect(m.site.delivery.extra).toBe(BARRIOS+'\n\n'+deliveryCoverageText);
  expect(m.site.hero.highlights.map(h=>h.title)).toEqual(['Recetas familiares','Retiro en el local']);
  expect(source.site.delivery.extra).toContain('$45.000');
  expect(deliveryPageDescription(m)).not.toMatch(/\d/);
 });
 it('conserva highlights legítimos y los párrafos del texto de zona',()=>{
  const m=menuWith(sahtenOpeningHours());
  m.site.hero.highlights=[{title:'Retiro gratis',text:'En el local'},{title:'Delivery',text:'Envíos a toda la zona norte'},{title:'Delivery',text:'Envío gratis desde $45.000.'},{title:'Pedido mínimo',text:'Según zona'}];
  m.site.delivery.extra='Zona: Olivos.\n\nHacemos envíos a todo Vicente López.';
  const out=accurateEditorialMenu(m);
  expect(out.site.hero.highlights.map(h=>h.text)).toEqual(['En el local','Envíos a toda la zona norte']);
  expect(out.site.delivery.extra).toBe('Zona: Olivos.\n\nHacemos envíos a todo Vicente López.\n\n'+deliveryCoverageText);
 });
 it('no cambia la huella comercial ni ningún dato comercial del menú real',()=>{
  const real=JSON.parse(fs.readFileSync('samples/sitio-demo/menu.json','utf8'));real.site=menuWith(sahtenOpeningHours()).site;
  const out=accurateEditorialMenu(real);
  expect(catalogFingerprint(out)).toBe(catalogFingerprint(real));
  for(const key of ['products','config','payments','promotions','delivery','cartRecommendations'])expect(out[key],key).toEqual(real[key]);
  // Control positivo: una mutación de un campo comercial (p. ej. delivery.freeShippingMin) sí la detecta esta comparación.
  const mutated=structuredClone(out);mutated.delivery={...mutated.delivery,freeShippingMin:(Number(real.delivery?.freeShippingMin)||0)+1};
  expect(mutated.delivery).not.toEqual(real.delivery);expect(catalogFingerprint(mutated)).not.toBe(catalogFingerprint(real));
 });
 it('el sitemap fecha también /delivery-y-retiro/ y no toca catering ni nuestra historia',()=>{
  const old='<urlset>'+['','menu/','delivery-y-retiro/','catering/','nuestra-historia/'].map(p=>'<url><loc>https://sahten.online/'+p+'</loc><lastmod>2026-10-31</lastmod></url>').join('')+'</urlset>';
  const xml=editorialSitemap(old,'https://sahten.online/',new Date('2026-11-28T00:00:00Z'));
  expect(xml.match(/2026-11-28T00:00:00.000Z/g)).toHaveLength(3);
  expect(xml).toContain('<loc>https://sahten.online/delivery-y-retiro/</loc><lastmod>2026-11-28');
  for(const p of ['catering/','nuestra-historia/'])expect(xml).toContain('<loc>https://sahten.online/'+p+'</loc><lastmod>2026-10-31</lastmod>');
 });
});
