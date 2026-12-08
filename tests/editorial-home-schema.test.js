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
import {accurateEditorialMenu,buildEditorialHome} from '../scripts/deploy/editorial-home.mjs';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';

const BARRIOS=['Belgrano','Núñez','Florida','Vicente López','Olivos','Martínez','La Lucila'];
const conserved=JSON.parse(fs.readFileSync('docs/brand/sahten/sitio-publicado-2026-10-30.json','utf8')).site;
function menuFor(storeName='Sahten'){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 return accurateEditorialMenu({store:{name:storeName,address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:sahtenOpeningHours()},
  config:{enabled:true},products:[{id:'fatay',name:'Fatay',category:'Entradas',price:5850,image:'https://example.com/fatay.jpg'}],
  payments:{methods:{efectivo:true},benefit:{enabled:true,percent:10,channels:{online:true}}},delivery:{enabled:true},site});
}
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
 });
});
