import {it,expect,vi} from 'vitest';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {buildIndexHtml} from '../src/online/publish.js';

// Acción 6 de UX: en el celular el primer plato entra en la primera pantalla. Se compacta la pantalla de la carta
// sin perder nada: el beneficio conserva su texto completo detrás de «Condiciones» y la categoría elegida queda a la vista.
const CATS=['Bebidas','Ensaladas','Entradas','Picadas','Platos Principales','Postres','Promos','Sandwich'];
const menu={store:{name:'Tienda QA',address:'Local'},config:{enabled:true,showPrices:true,categories:CATS},
 products:CATS.map((c,i)=>({id:'p'+i,name:'Producto '+i,category:c,price:1000+i})),
 site:{enabled:true,orderPage:true,order:['hero','menu'],hero:{title:'Tienda QA',cta:'Pedir',highlights:[]}},
 payments:{methods:{efectivo:true,transferencia:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
 delivery:{enabled:false}};
const LEGAL=['10 % de descuento en productos','Con efectivo o transferencia.','El envío se calcula aparte.','No acumulable con otros descuentos.'];

async function setup(m=menu,programs=null){
 const dom=new JSDOM(buildIndexHtml(m,{storefront:true}),{runScripts:'dangerously',url:'https://tienda.example/pedir/',
  beforeParse(w){w.scrollTo=()=>{};w.fetch=async url=>{
   const target=String(url);
   if(target.includes('menu.json'))return {ok:true,json:async()=>m};
   if(programs&&target.includes('/get_public_loyalty_programs'))return programs.then(rows=>({ok:true,json:async()=>rows}));
   if(target.includes('/menus'))return {ok:true,json:async()=>[]};
   return {ok:false,json:async()=>({})};
  };}});
 const d=dom.window.document;
 await vi.waitFor(()=>expect(d.querySelectorAll('#cats [data-cat]').length).toBe(CATS.length+1));
 return {dom,d,w:dom.window};
}
// Simula una fila de categorías de 300 px que se desliza: cada botón mide 90 px y empieza cada 100 px.
function overflowRow(d,w){
 const nav=d.getElementById('cats');
 Object.defineProperty(nav,'clientWidth',{configurable:true,get:()=>300});
 Object.defineProperty(nav,'scrollWidth',{configurable:true,get:()=>100*(CATS.length+1)});
 nav.getBoundingClientRect=()=>({left:0,right:300,width:300,top:0,bottom:44,height:44});
 const original=w.HTMLElement.prototype.getBoundingClientRect;
 w.HTMLElement.prototype.getBoundingClientRect=function(){
  if(!this.matches('#cats .cat'))return original.call(this);
  const i=[...nav.querySelectorAll('.cat')].indexOf(this),left=i*100-nav.scrollLeft;
  return {left,right:left+90,width:90,top:0,bottom:44,height:44};
 };
 return nav;
}

it('el beneficio conserva el texto legal completo y lo despliega con un botón accesible',async()=>{
 // Los programas de fidelización llegan después: obligan a redibujar el bloque de beneficios con el botón ya abierto.
 let release;const programs=new Promise(r=>{release=r;});
 const m={...structuredClone(menu),promotions:{enabled:true,campaigns:[]},supabase:{url:'https://backend.invalid',anonKey:'example-anon',storeId:'11111111-1111-4111-8111-111111111111'}};
 const {dom,d}=await setup(m,programs);
 try{
  const box=d.querySelector('#catalog-benefit .catalog-benefit[data-benefit-percent="10"]');
  for(const t of LEGAL)expect(box.textContent).toContain(t);
  const btn=box.querySelector('button[data-benefit-terms]'),terms=d.getElementById('catalog-benefit-terms');
  expect(btn.textContent).toBe('Condiciones');expect(btn.type).toBe('button');
  expect(btn.getAttribute('aria-controls')).toBe('catalog-benefit-terms');
  expect(terms.textContent).toBe('Con efectivo o transferencia. El envío se calcula aparte. No acumulable con otros descuentos.');
  expect(btn.getAttribute('aria-expanded')).toBe('false');expect(box.classList.contains('is-open')).toBe(false);
  btn.click();
  expect(btn.getAttribute('aria-expanded')).toBe('true');expect(box.classList.contains('is-open')).toBe(true);
  // Al redibujarse el bloque de beneficios (llegan los programas de fidelización), el estado se conserva.
  release([{id:'second_online',name:'Segunda compra web',productIds:['p0'],extraPercent:5,paymentPercent:10}]);
  await vi.waitFor(()=>expect(d.querySelector('#catalog-benefit [data-public-promotion]')).not.toBeNull());
  const again=d.querySelector('#catalog-benefit [data-benefit-terms]');
  expect(again).not.toBe(btn);expect(again.getAttribute('aria-expanded')).toBe('true');
  expect(again.closest('.catalog-benefit').classList.contains('is-open')).toBe(true);
  again.click();
  expect(again.getAttribute('aria-expanded')).toBe('false');expect(again.closest('.catalog-benefit').classList.contains('is-open')).toBe(false);
 }finally{dom.window.close();}
});

it('sin beneficio activo no aparece el botón de condiciones',async()=>{
 const m=structuredClone(menu);m.payments.benefit.enabled=false;
 const {dom,d}=await setup(m);
 try{expect(d.querySelector('[data-benefit-terms]')).toBeNull();expect(d.getElementById('catalog-benefit').textContent).toBe('');}
 finally{dom.window.close();}
});

it('los filtros siguen siendo botones con estado y la categoría elegida queda dentro de la fila deslizable',async()=>{
 const {dom,d,w}=await setup();
 try{
  const nav=overflowRow(d,w);
  expect(nav.getAttribute('aria-label')).toBe('Categorías de productos');
  const pressed=()=>[...nav.querySelectorAll('[aria-pressed="true"]')].map(b=>b.dataset.cat);
  expect(pressed()).toEqual(['all']);
  // «Sandwich» es la última (de 600 a 690 px con la fila en 0): al elegirla se desplaza la fila, no la página.
  nav.querySelector('[data-cat="Sandwich"]').click();
  expect(pressed()).toEqual(['Sandwich']);
  expect(d.activeElement.dataset.cat).toBe('Sandwich');
  expect(nav.scrollLeft).toBeGreaterThan(0);
  const r=d.activeElement.getBoundingClientRect();
  expect(r.left).toBeGreaterThanOrEqual(0);expect(r.right).toBeLessThanOrEqual(300-32);
  expect(d.querySelectorAll('#grid .card')).toHaveLength(1);
  // Volver a dibujar la carta sin cambiar de categoría no pisa el desplazamiento manual.
  nav.scrollLeft=0;const cards=d.getElementById('grid').firstElementChild;
  // Elegir la categoría ya dejó «#pedido/Sandwich» en la dirección: se vuelve a entrar a esa misma ruta.
  w.history.replaceState(null,'','#pedido');w.location.hash='#pedido/Sandwich';
  await vi.waitFor(()=>expect(d.getElementById('grid').firstElementChild===cards).toBe(false));
  expect(pressed()).toEqual(['Sandwich']);expect(nav.scrollLeft).toBe(0);
  // Con el teclado, la categoría enfocada sale de la zona desvanecida del borde derecho.
  const third=nav.querySelectorAll('.cat')[2];
  expect(third.getBoundingClientRect().right).toBeGreaterThan(300-32);
  third.focus();
  expect(third.getBoundingClientRect().right).toBeLessThanOrEqual(300-32);
  nav.querySelector('[data-cat="all"]').click();
  expect(pressed()).toEqual(['all']);expect(d.querySelectorAll('#grid .card')).toHaveLength(CATS.length);
 }finally{dom.window.close();}
});

it('el estilo compacto solo aplica en celular y respeta área táctil y tamaño mínimo de texto',async()=>{
 const carta=await fs.readFile('src/online/web/carta.css','utf8'),editorial=await fs.readFile('media/sahten-editorial/checkout.css','utf8');
 const tail=carta.slice(carta.indexOf('/* Carta en celular (acción 6'));
 // Fuera del bloque de celular, solo se oculta el botón: en escritorio las condiciones se ven como antes.
 const [before,mobile]=tail.split('@media(max-width:760px){');
 expect(before).toContain('.catalog-benefit-more{display:none}');
 expect(before.replace(/\/\*[\s\S]*?\*\//g,'').replace('.catalog-benefit-more{display:none}','').trim()).toBe('');
 expect(mobile).toMatch(/\.catalog-benefit-terms\{display:none/);
 expect(mobile).toMatch(/\.is-open \.catalog-benefit-terms\{display:block\}/);
 expect(mobile).toMatch(/\.catalog-benefit-more\{[^}]*min-height:44px/);
 expect(mobile).toMatch(/\.catalog-search-box\{min-height:44px\}/);
 expect(mobile).toMatch(/mask-image:linear-gradient/);
 // La fila sigue en una sola línea deslizable (regla previa de la plantilla para celular).
 expect(carta).toMatch(/@media\(max-width:760px\)\{[^\n]*#menuwrap \.cats\{gap:8px;overflow-x:auto;flex-wrap:nowrap/);
 for(const css of [mobile,editorial.slice(editorial.indexOf('/* Carta en celular (acción 6'))])
  for(const [,px] of css.matchAll(/font-size:(\d+(?:\.\d+)?)px/g))expect(Number(px)).toBeGreaterThanOrEqual(12);
 expect(editorial).toMatch(/\/\* Carta en celular \(acción 6\)[^\n]*\n@media\(max-width:760px\)\{/);
});
