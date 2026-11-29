import {it,expect,vi} from 'vitest';
import {JSDOM} from 'jsdom';
import {buildIndexHtml} from '../src/online/publish.js';
import {quotePromotions} from '../src/core/promotions.js';

// Acción 7b de UX: al cambiar de medio de pago la hoja se rearma; la opción elegida tiene que quedar en el mismo
// lugar de la pantalla aunque el contenido se acorte (desaparece «¿Con cuánto vas a pagar?» o el aviso de descuentos).
// jsdom no hace layout: se simula uno mínimo. El cuerpo de la hoja mide 600 px de alto; el contenido, 1000 px más
// 120 si está el campo de efectivo, 60 si está el aviso «Verificando descuentos…» y el relleno inferior que se le ponga en línea.
// Las opciones de pago están a 650 px del comienzo del contenido. scrollTop se recorta como en el navegador.
// La prueba real de layout es la medición en Chrome (ver docs/AI_HANDOFF.md, acción 7b).
const sid='11111111-1111-4111-8111-111111111111';
const menu=(extra={})=>({store:{name:'Tienda QA',address:'Local'},config:{enabled:true,showPrices:true,categories:['Platos']},
 products:[{id:'shawarma',name:'Shawarma de Carne',category:'Platos',price:18600},{id:'fatay',name:'Promo Fatay (3U)',category:'Platos',price:16850}],
 site:{enabled:true,orderPage:true,order:['hero','menu'],hero:{title:'Tienda QA',cta:'Pedir',highlights:[]}},
 payments:{methods:{efectivo:true,transferencia:true,mercadopago:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
 delivery:{enabled:false},supabase:{url:'https://backend.invalid',anonKey:'example-anon',storeId:sid},...extra});
const ok=body=>({ok:true,json:async()=>body});
function fakeLayout(w){
 const st=new WeakMap(),isBody=e=>e.classList&&e.classList.contains('sheet-body');
 const height=e=>1000+(e.querySelector('#f-cash')?120:0)+(/Verificando descuentos/.test(e.textContent)?60:0)+(parseFloat(e.style.paddingBottom)||0);
 const E=w.Element.prototype,rect=E.getBoundingClientRect;
 Object.defineProperty(E,'scrollTop',{configurable:true,get(){return st.get(this)||0},set(v){st.set(this,isBody(this)?Math.max(0,Math.min(v,this.scrollHeight-this.clientHeight)):0)}});
 Object.defineProperty(E,'scrollHeight',{configurable:true,get(){return isBody(this)?height(this):0}});
 Object.defineProperty(E,'clientHeight',{configurable:true,get(){return isBody(this)?600:0}});
 E.getBoundingClientRect=function(){
  const body=this.closest&&this.closest('.sheet-body');
  if(body&&this.matches('[data-payment-choice]')){const top=100+650-body.scrollTop;return {top,bottom:top+56,left:0,right:300,width:300,height:56,x:0,y:top};}
  return rect.call(this);
 };
}
function setup(m,quote){
 return new JSDOM(buildIndexHtml(m,{storefront:true}),{runScripts:'dangerously',url:'https://tienda.example/pedir/',pretendToBeVisual:true,
  beforeParse(w){fakeLayout(w);w.scrollTo=()=>{};w.fetch=async url=>{const t=String(url);
   if(t.includes('/sahten-payments/config'))return ok({enabled:true,mode:'test'});
   if(quote&&t.includes('/quote'))return quote();
   if(t.includes('/loyalty'))return ok({benefit:null});
   if(t.includes('menu.json'))return ok(m);
   if(t.includes('/get_public_loyalty_programs')||t.includes('/menus')||t.includes('/catalog-offers'))return ok([]);
   return {ok:false,json:async()=>({})};};}});
}
async function open(d){
 await vi.waitFor(()=>expect(d.querySelectorAll('#grid [data-inc]').length).toBe(2));
 for(const i of [0,1])d.querySelectorAll('#grid [data-inc]')[i].click();
 await vi.waitFor(()=>expect(d.getElementById('bar-n').textContent).toContain('2'));d.querySelector('#bar button').click();
 d.querySelector('[data-checkout-step="details"]').click();
 await vi.waitFor(()=>expect(d.querySelector('.payment-choices')).not.toBeNull());
 d.querySelector('[data-type="pickup"]')?.click();
}
const opt=(d,id)=>d.querySelector(`[data-payment-choice="${id}"]`);
const body=d=>d.querySelector('#sheet .sheet-body');
const topOf=(d,id)=>opt(d,id).getBoundingClientRect().top;

it('al final de la hoja, cambiar de medio no corre la opción elegida aunque el contenido se acorte',async()=>{
 const dom=setup(menu());
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  opt(d,'efectivo').click();opt(d,'efectivo').focus();
  expect(d.getElementById('f-cash')).not.toBeNull();
  body(d).scrollTop=1e6;expect(body(d).scrollTop).toBe(520);
  for(const id of ['transferencia','mercadopago','efectivo','mercadopago','transferencia','efectivo']){
   const before=topOf(d,id);opt(d,id).click();
   expect(d.activeElement.dataset.paymentChoice).toBe(id);
   expect(d.activeElement.getAttribute('aria-checked')).toBe('true');
   expect(Math.abs(topOf(d,id)-before)).toBeLessThanOrEqual(2);
  }
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('la opción elegida tampoco se corre cuando llega el rearmado asíncrono de la verificación de descuentos',async()=>{
 // Cotización exitosa simulada: el aviso «Verificando descuentos…» desaparece y el contenido se acorta 60 px.
 const promotions={enabled:true,version:1,paymentPercent:10,campaigns:[]},m=menu({promotions});
 const snapshot=quotePromotions({lines:[{productId:'shawarma',unitPrice:18600,qty:1},{productId:'fatay',unitPrice:16850,qty:1}],
  method:'transferencia',channel:'online',clientPreview:true,config:{...promotions,paymentPercent:10}});
 let quotes=0;
 const dom=setup(m,async()=>{quotes++;await new Promise(r=>setTimeout(r,40));return ok({order:{promotionSnapshot:snapshot}});});
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  opt(d,'mercadopago').click();opt(d,'mercadopago').focus();
  body(d).scrollTop=1e6;
  const before=topOf(d,'transferencia'),n=quotes;opt(d,'transferencia').click();
  expect(d.getElementById('sheet').textContent).toContain('Verificando descuentos');
  expect(Math.abs(topOf(d,'transferencia')-before)).toBeLessThanOrEqual(2);
  await vi.waitFor(()=>expect(quotes).toBeGreaterThan(n));
  await vi.waitFor(()=>expect(d.getElementById('sheet').textContent).not.toContain('Verificando descuentos'));
  expect(d.activeElement.dataset.paymentChoice).toBe('transferencia');
  expect(Math.abs(topOf(d,'transferencia')-before)).toBeLessThanOrEqual(2);
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('tampoco se corre si al tocar la opción el foco no queda en ella (Safari no enfoca botones al tocarlos)',async()=>{
 const dom=setup(menu());
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  opt(d,'efectivo').click();
  body(d).scrollTop=1e6;expect(body(d).scrollTop).toBe(520);
  for(const id of ['transferencia','mercadopago','efectivo','transferencia']){
   d.getElementById('sheet').focus(); // como en Safari: el foco queda en el diálogo, no en la opción tocada
   expect(body(d).contains(d.activeElement)).toBe(false);
   const before=topOf(d,id);opt(d,id).click();
   expect(Math.abs(topOf(d,id)-before)).toBeLessThanOrEqual(2);
   expect(d.activeElement.dataset.paymentChoice).toBe(id);
  }
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('sin foco dentro de la hoja se conserva el desplazamiento como antes y no se agrega relleno',async()=>{
 const dom=setup(menu());
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  body(d).scrollTop=300;d.activeElement?.blur?.();
  d.querySelector('[data-type="pickup"]').click(); // rearmado con el foco fuera del cuerpo (el botón no tiene id)
  expect(body(d).scrollTop).toBe(300);
  expect(body(d).style.paddingBottom).toBe('');
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('con el foco en «¿Con cuánto vas a pagar?», tocar otra opción sin mover el foco tampoco la corre',async()=>{
 // Safari/iOS no enfoca botones al tocarlos: el foco sigue en #f-cash, que desaparece al rearmar. El ancla tiene que ser la opción tocada.
 const dom=setup(menu());
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  opt(d,'efectivo').click();
  body(d).scrollTop=1e6;expect(body(d).scrollTop).toBe(520);
  d.getElementById('f-cash').focus();expect(d.activeElement.id).toBe('f-cash');
  const before=topOf(d,'transferencia');opt(d,'transferencia').click(); // click() de jsdom no mueve el foco
  expect(d.getElementById('f-cash')).toBeNull();
  expect(Math.abs(topOf(d,'transferencia')-before)).toBeLessThanOrEqual(2);
  expect(opt(d,'transferencia').getAttribute('aria-checked')).toBe('true');
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('veinte cambios seguidos al final de la hoja: el relleno inferior no crece',async()=>{
 const dom=setup(menu());
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  opt(d,'efectivo').click();opt(d,'efectivo').focus();
  body(d).scrollTop=1e6;
  const pads=[],shifts=[];
  for(let i=0;i<20;i++){
   const id=['transferencia','mercadopago','efectivo','mercadopago'][i%4],before=topOf(d,id);opt(d,id).click();
   shifts.push(Math.abs(topOf(d,id)-before));pads.push(parseFloat(body(d).style.paddingBottom)||0);
  }
  expect(Math.max(...shifts)).toBeLessThanOrEqual(2);
  // El primer ciclo (4 cambios) fija el relleno necesario; los 16 siguientes no lo pueden superar ni ir sumando.
  const first=Math.max(...pads.slice(0,4));expect(first).toBeGreaterThan(0);
  expect(Math.max(...pads.slice(4))).toBeLessThanOrEqual(first+1);
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);
