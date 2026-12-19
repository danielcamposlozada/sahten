// Portada editorial del deploy: lleva la ficha Restaurant (JSON-LD) de buildSeo(menu).schema, la misma de /menu/ y
// /delivery-y-retiro/, con areaServed y horarios del calendario vigente. Antes la portada solo tenía los VideoObject:
// buildEditorialHome borraba todos los <script>, incluidos los del seoHead.
import {it,expect,describe} from 'vitest';
import {JSDOM} from 'jsdom';
import fs from 'node:fs';
import {buildSite} from '../src/online/site.js';
import {buildSitePages} from '../src/online/pages.js';
import {buildSeo,renderSeoHead,seoServiceSchema} from '../src/online/seo.js';
import {sahtenOpeningHours} from '../src/delivery/preset.js';
import {accurateEditorialMenu,buildEditorialHome,assertHomeStructuredData} from '../scripts/deploy/editorial-home.mjs';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';

const BARRIOS=['Belgrano','Núñez','Florida','Vicente López','Olivos','Martínez','La Lucila'];
const conserved=JSON.parse(fs.readFileSync('docs/brand/sahten/sitio-publicado-2026-10-30.json','utf8')).site;
// Menú con el contenido conservado tal cual (sus preguntas frecuentes traen cifras de envío viejas).
function rawMenu(storeName='Sahten'){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 return {store:{name:storeName,address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:sahtenOpeningHours()},
  config:{enabled:true},products:[{id:'fatay',name:'Fatay',category:'Entradas',price:5850,image:'https://example.com/fatay.jpg'}],
  payments:{methods:{efectivo:true},benefit:{enabled:true,percent:10,channels:{online:true}}},delivery:{enabled:true},site};
}
// Como en el deploy: accurateEditorialMenu corrige las respuestas de envío antes de armar el seoHead y la portada.
const menuFor=(storeName='Sahten')=>accurateEditorialMenu(rawMenu(storeName));
// Mismo camino que scripts/deploy/sahten-safe-promo-checkout.mjs: buildEditorialHome con renderSeoHead y después la cabecera común.
async function deployedHome(menu,seoHead=renderSeoHead(menu)){
 const html=await buildEditorialHome(menu,{seoHead,openingHours:'Lun: 12:00 a 15:30',now:new Date('2026-12-08T12:00:00Z')});
 const footer=html.match(/<footer\b[\s\S]*?<\/footer>/)[0];
 return applyEditorialShell(html,{page:'home',homeFooter:footer,version:'t',cartStorageKey:'k'});
}
const ldOf=d=>[...d.querySelectorAll('script[type="application/ld+json"]')].map(s=>({el:s,data:JSON.parse(s.textContent)}));

describe('ficha Restaurant en la portada publicada por el deploy',()=>{
 it('incluye un solo Restaurant en el <head>, con areaServed de los 7 barrios, @id y url canónicos, y conserva los 4 VideoObject',async()=>{
  const menu=menuFor(),d=new JSDOM(await deployedHome(menu)).window.document;
  const all=ldOf(d),restaurants=all.filter(x=>x.data['@type']==='Restaurant');
  expect(restaurants).toHaveLength(1);
  const [{el,data}]=restaurants;
  expect(el.id).toBe('restaurant-schema');
  expect(el.parentElement).toBe(d.head);
  expect(data['@id']).toBe('https://sahten.online/#restaurant');
  expect(data.url).toBe('https://sahten.online/');
  expect(data.areaServed).toEqual(BARRIOS.map(name=>({'@type':'Place',name})));
  expect(data.priceRange).toBe('$$');
  expect(all.filter(x=>x.data['@type']==='VideoObject')).toHaveLength(4);
 });
 it('es el mismo objeto que /menu/, con los horarios del calendario vigente (seoServiceSchema)',async()=>{
  const menu=menuFor(),d=new JSDOM(await deployedHome(menu)).window.document;
  const home=JSON.parse(d.getElementById('restaurant-schema').textContent);
  const menuPage=new JSDOM(buildSitePages(menu).find(p=>p.path==='menu/index.html').data).window.document;
  expect(home).toEqual(JSON.parse(menuPage.getElementById('restaurant-schema').textContent));
  expect(home).toEqual(buildSeo(menu).schema);
  expect(home.openingHours).toEqual(seoServiceSchema(menu).openingHours);
  expect(home.openingHours).toContain('We 12:00-15:30');
 });
 it('escapa «<» dentro del JSON-LD: un nombre con </script> no corta el bloque',async()=>{
  const name='Sahten </script><script>alert(1)</script>';
  const html=await deployedHome(menuFor(name)),d=new JSDOM(html).window.document;
  expect(html).not.toContain('</script><script>alert(1)');
  expect(JSON.parse(d.getElementById('restaurant-schema').textContent).name).toBe(name);
 });
 it('no se duplica si el seoHead ya trae otra ficha Restaurant',async()=>{
  const menu=menuFor(),head=renderSeoHead(menu);
  const extra='<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'Restaurant',name:'Copia'})+'</script>';
  const d=new JSDOM(await deployedHome(menu,head+extra)).window.document;
  const restaurants=ldOf(d).filter(x=>x.data['@type']==='Restaurant');
  expect(restaurants).toHaveLength(1);
  expect(restaurants[0].data.name).toBe('Sahten');
 });
 it('los scripts de la maqueta siguen sin publicarse y sin seoHead no se inventa una ficha',async()=>{
  const menu=menuFor(),html=await buildEditorialHome(menu,{seoHead:''}),d=new JSDOM(html).window.document;
  expect(html).not.toContain('maplibre-gl.js');expect(html).not.toContain('vida-a.js');
  expect(ldOf(d).filter(x=>x.data['@type']==='Restaurant')).toHaveLength(0);
  expect(ldOf(d).filter(x=>x.data['@type']==='FAQPage')).toHaveLength(0);
 });
});

// Preguntas visibles de «Unas dudas, resueltas»: texto final de la portada, sin el «+» decorativo.
const visibleFaq=d=>[...d.querySelectorAll('.faq details')].map(det=>{const s=det.querySelector('summary').cloneNode(true);s.querySelectorAll('span').forEach(x=>x.remove());return {q:s.textContent.trim(),a:det.querySelector('p').textContent.trim()};});
const faqOf=d=>ldOf(d).filter(x=>x.data['@type']==='FAQPage');
const SHIPPING_FIGURE=/\$\s?\d|env[ií]o gratis desde|gratis a partir de|pedido m[ií]nimo es/i;

describe('preguntas frecuentes (FAQPage) en la portada publicada por el deploy',()=>{
 it('lleva un solo FAQPage en el <head>, idéntico a las preguntas y respuestas visibles, y sin cifras de envío',async()=>{
  const menu=menuFor(),d=new JSDOM(await deployedHome(menu)).window.document;
  const faq=faqOf(d);
  expect(faq).toHaveLength(1);
  expect(faq[0].el.id).toBe('faq-schema');
  expect(faq[0].el.parentElement).toBe(d.head);
  const visible=visibleFaq(d);
  expect(visible.length).toBeGreaterThan(0);
  expect(faq[0].data.mainEntity.map(x=>({q:x.name.trim(),a:x.acceptedAnswer.text.trim()}))).toEqual(visible);
  // Las respuestas de envío son las reescritas por editorial-home.mjs (28/11/2026), no las del contenido conservado.
  const answers=faq[0].data.mainEntity.map(x=>x.acceptedAnswer.text);
  expect(answers.some(a=>SHIPPING_FIGURE.test(a))).toBe(false);
  expect(JSON.stringify(faq[0].data)).not.toMatch(/\$\s?\d/);
  expect(answers).toContain('El mínimo y el costo de envío dependen de tu dirección y del recorrido. La tienda calcula ambos antes de confirmar el pedido.');
  // Control: el contenido conservado sí traía cifras; el test detectaría si se colaran.
  expect(rawMenu().site.faq.items.some(f=>SHIPPING_FIGURE.test(f.a))).toBe(true);
 });
 it('si el FAQPage del seoHead no coincide con lo visible (respuestas viejas con cifras), no se publica; el Restaurant sí',async()=>{
  const menu=menuFor(),staleHead=renderSeoHead(rawMenu());
  expect(staleHead).toMatch(/\$15\.000/);
  const html=await deployedHome(menu,staleHead),d=new JSDOM(html).window.document;
  expect(faqOf(d)).toHaveLength(0);
  expect(ldOf(d).filter(x=>x.data['@type']==='Restaurant')).toHaveLength(1);
  expect(html).not.toMatch(/\$15\.000|\$45\.000/);
 });
 it('aunque coincida con lo visible, un FAQPage con cifras de envío no se publica',async()=>{
  const raw=rawMenu(),html=await deployedHome(raw,renderSeoHead(raw)),d=new JSDOM(html).window.document;
  expect(visibleFaq(d).some(x=>SHIPPING_FIGURE.test(x.a))).toBe(true);
  expect(faqOf(d)).toHaveLength(0);
 });
 it('si cambia una sola respuesta visible, tampoco se publica',async()=>{
  const menu=menuFor(),head=renderSeoHead(menu);
  const edited=structuredClone(menu);edited.site.faq.items[0].a+=' Texto nuevo.';
  const d=new JSDOM(await deployedHome(edited,head)).window.document;
  expect(faqOf(d)).toHaveLength(0);
 });
 it('no se duplica si el seoHead trae otro FAQPage',async()=>{
  const menu=menuFor(),head=renderSeoHead(menu);
  const extra='<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',mainEntity:[]})+'</script>';
  const d=new JSDOM(await deployedHome(menu,head+extra)).window.document;
  expect(faqOf(d)).toHaveLength(1);
  expect(faqOf(d)[0].data.mainEntity.length).toBe(visibleFaq(d).length);
 });
});

// Control de la portada final (lo llaman buildEditorialHome y el deploy, después de la cabecera común).
const withExtraLd=(html,data,{id=''}={})=>html.replace('</head>','<script type="application/ld+json"'+(id?' id="'+id+'"':'')+'>'+JSON.stringify(data)+'</script></head>');
describe('control de datos estructurados de la portada final',()=>{
 it('acepta la portada real del deploy y la portada sin seoHead',async()=>{
  const menu=menuFor(),head=renderSeoHead(menu),html=await deployedHome(menu,head);
  expect(assertHomeStructuredData(head,html)).toMatchObject({restaurants:1,restaurantIds:1,faqs:1});
  expect(assertHomeStructuredData('',await buildEditorialHome(menu,{seoHead:''}))).toMatchObject({restaurants:0,faqs:0});
 });
 it('falla si el seoHead traía ficha Restaurant y la portada final no la tiene',async()=>{
  const menu=menuFor(),withoutSchema=await buildEditorialHome(menu,{seoHead:''});
  expect(()=>assertHomeStructuredData(renderSeoHead(menu),withoutSchema)).toThrow(/se perdió la ficha Restaurant/);
 });
 it('falla con dos fichas Restaurant, con una fuera del <head> o sin id, y con dos FAQPage',async()=>{
  const menu=menuFor(),head=renderSeoHead(menu),html=await deployedHome(menu,head);
  const restaurant={'@context':'https://schema.org','@type':'Restaurant',name:'Copia'};
  expect(()=>assertHomeStructuredData(head,withExtraLd(html,restaurant))).toThrow(/hay 2 fichas Restaurant/);
  const moved=html.replace(/<script type="application\/ld\+json" id="restaurant-schema">[\s\S]*?<\/script>/,'').replace('</body>','<script type="application/ld+json" id="restaurant-schema">'+JSON.stringify(restaurant)+'</script></body>');
  expect(()=>assertHomeStructuredData(head,moved)).toThrow(/no está en el <head>/);
  const noId=html.replace('id="restaurant-schema"','');
  expect(()=>assertHomeStructuredData(head,noId)).toThrow(/no está en el <head>/);
  expect(()=>assertHomeStructuredData(head,withExtraLd(html,{'@context':'https://schema.org','@type':'FAQPage',mainEntity:[]}))).toThrow(/hay 2 FAQPage/);
 });
 it('la verificación posterior a publicar del workflow exige exactamente un id="restaurant-schema" en la portada',async()=>{
  const workflow=fs.readFileSync('.github/workflows/sahten-promo-checkout.yml','utf8');
  const line=workflow.split('\n').find(l=>l.includes("page==='home'")&&l.includes('restaurant-schema'));
  expect(line).toBeDefined();
  const count=html=>(html.match(/id="restaurant-schema"/g)||[]).length;
  expect(line).toContain('(html.match(/id="restaurant-schema"/g)||[]).length!==1');
  const menu=menuFor(),head=renderSeoHead(menu),html=await deployedHome(menu,head);
  expect(count(html)).toBe(1);
  expect(count(await buildEditorialHome(menu,{seoHead:''}))).toBe(0);
  expect(count(withExtraLd(html,{'@type':'Restaurant'},{id:'restaurant-schema'}))).toBe(2);
 });
});
