import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
import {buildIndexHtml} from '../src/online/publish.js';

// Acción 7c de UX: el fondo oscuro detrás de la hoja del pedido (#ov) tenía onclick="…closeSheet()" en línea, pero
// closeSheet vive dentro de la IIFE de la tienda y no es global: tocar el fondo daba ReferenceError y no cerraba.
// Ahora el fondo cierra con la misma función que la × y la tecla Escape, sin perder carrito ni datos del formulario.
const menu=()=>({store:{name:'Tienda QA',address:'Local'},config:{enabled:true,showPrices:true,categories:['Platos']},
 products:[{id:'shawarma',name:'Shawarma de Carne',category:'Platos',price:18600,image:'img/no-existe.jpg'},{id:'fatay',name:'Promo Fatay (3U)',category:'Platos',price:16850}],
 site:{enabled:true,orderPage:true,order:['hero','favoritos','menu'],hero:{title:'Tienda QA',cta:'Pedir',highlights:[]},favoritos:{title:'Favoritos'}},
 payments:{methods:{efectivo:true,transferencia:true},benefit:{enabled:true,percent:10,channels:{online:true}}},delivery:{enabled:false}});
function setup(options={storefront:true},m=menu(),{url='https://tienda.example/pedir/',api=null,before=null}={}){
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(String(e&&e.message||e)));
 const dom=new JSDOM(buildIndexHtml(m,options),{runScripts:'dangerously',url,pretendToBeVisual:true,virtualConsole:vc,
  beforeParse(w){w.scrollTo=()=>{};w.open=()=>null;w.addEventListener('error',e=>errors.push(String(e.message)));if(before)before(w);
   w.fetch=async(target,opts)=>String(target).includes('menu.json')?{ok:true,json:async()=>m}:(api&&await api(String(target),opts))||{ok:false,json:async()=>({})};}});
 return {dom,d:dom.window.document,w:dom.window,errors};
}
const isOpen=d=>d.getElementById('ov').classList.contains('on');
const type=(w,el,value)=>{el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
async function details(d,w){
 await vi.waitFor(()=>expect(d.querySelectorAll('#grid [data-inc]').length).toBe(2));
 d.querySelectorAll('#grid [data-inc]')[0].click();d.querySelectorAll('#grid [data-inc]')[1].click();
 d.querySelector('#bar button').focus();d.querySelector('#bar button').click();expect(isOpen(d)).toBe(true);
 d.querySelector('[data-checkout-step="details"]').click();
 await vi.waitFor(()=>expect(d.getElementById('f-name')).not.toBeNull());
 d.querySelector('[data-type="pickup"]')?.click();
 type(w,d.getElementById('f-name'),'Cliente Prueba');type(w,d.getElementById('f-phone'),'1100000000');
 d.querySelector('[data-payment-choice="transferencia"]')?.click();
}
const snapshot=d=>({bar:d.getElementById('bar-n').textContent,name:d.getElementById('f-name').value,phone:d.getElementById('f-phone').value,
 pay:d.querySelector('[data-payment-choice][aria-checked="true"]')?.dataset.paymentChoice});
const tapBackdrop=(w,target)=>{for(const t of ['pointerdown','pointerup','click'])target.dispatchEvent(new w.MouseEvent(t,{bubbles:true}));};
async function reopen(d){d.querySelector('#bar button').click();d.querySelector('[data-checkout-step="details"]').click();await vi.waitFor(()=>expect(d.getElementById('f-name')).not.toBeNull());}

it('tocar el fondo cierra la hoja igual que la ×, sin errores, y al reabrir conserva carrito y formulario',async()=>{
 const result={};
 for(const how of ['fondo','x']){
  const {dom,d,w,errors}=setup();
  try{
   await details(d,w);const before=snapshot(d);expect(before.pay).toBe('transferencia');
   if(how==='fondo')tapBackdrop(w,d.getElementById('ov'));else d.querySelector('#sheet [data-close]').click();
   expect(errors).toEqual([]);expect(isOpen(d)).toBe(false);
   expect(d.body.classList.contains('modal-open')).toBe(false);
   result[how]={focus:d.activeElement===d.querySelector('#bar button')};
   await reopen(d);expect(snapshot(d)).toEqual(before);expect(errors).toEqual([]);
  }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
 }
 expect(result.fondo).toEqual(result.x);expect(result.fondo.focus).toBe(true);
},15000);

it('tocar dentro de la hoja, o apretar adentro y soltar sobre el fondo, no la cierra',async()=>{
 const {dom,d,w,errors}=setup();
 try{
  await details(d,w);
  tapBackdrop(w,d.getElementById('sheet'));expect(isOpen(d)).toBe(true);
  tapBackdrop(w,d.getElementById('f-name'));expect(isOpen(d)).toBe(true);
  // Arrastre (p. ej. seleccionar texto del nombre): el clic final cae en el ancestro común, el fondo.
  d.getElementById('f-name').dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
  d.getElementById('ov').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  expect(isOpen(d)).toBe(true);expect(d.getElementById('f-name').value).toBe('Cliente Prueba');
  expect(errors).toEqual([]);
 }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
},15000);

// Decisión del dueño (29/11/2026): el fondo cierra solo en «Revisá tu pedido» y en «Entrega y pago». Nunca mientras se envía,
// en la hoja de Mercado Pago ni en la confirmación (número de pedido y datos de la transferencia); ahí la × sigue cerrando.
const backend={url:'https://backend.invalid',anonKey:'example-anon',storeId:'11111111-1111-4111-8111-111111111111'};
const bank={bankName:'Banco de prueba',accountHolder:'Titular de prueba',alias:'alias.de.prueba'};
const title=d=>d.getElementById('sheet-title')?.textContent||d.querySelector('#sheet h2,#sheet h3')?.textContent;
const closeX=d=>d.querySelector('#sheet [data-close]').click();

it('el fondo cierra en «Revisá tu pedido» y en «Entrega y pago»',async()=>{
 const {dom,d,w,errors}=setup();
 try{
  await vi.waitFor(()=>expect(d.querySelectorAll('#grid [data-inc]').length).toBe(2));
  d.querySelector('#grid [data-inc]').click();d.querySelector('#bar button').click();
  expect(title(d)).toBe('Revisá tu pedido');tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(false);
  await reopen(d);expect(title(d)).toBe('Entrega y pago');tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(false);
  expect(errors).toEqual([]);
 }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
},15000);

for(const outcome of ['ok','falla'])it(`el fondo no cierra mientras se envía el pedido (envío ${outcome==='ok'?'con éxito':'con falla'})`,async()=>{
 let answer;const m=menu();m.supabase=backend;m.payments.bank=bank;
 const {dom,d,w,errors}=setup({storefront:true},m,{api:target=>target.includes('/rest/v1/orders')?new Promise(r=>{answer=r;}):null});
 try{
  await details(d,w);await vi.waitFor(()=>expect(d.getElementById('send').disabled).toBe(false));
  d.getElementById('send').click();await vi.waitFor(()=>expect(answer).toBeTypeOf('function'));
  expect(d.getElementById('send-status').textContent).toBe('Enviando pedido…');
  tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(true);
  answer(outcome==='ok'?{ok:true,json:async()=>({})}:{ok:false,status:503,json:async()=>({})});
  if(outcome==='ok'){
   await vi.waitFor(()=>expect(d.getElementById('sheet').dataset.step).toBe('done'));
   expect(d.getElementById('sheet').textContent).toContain('Datos para la transferencia');
   tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(true);
   closeX(d);expect(isOpen(d)).toBe(false);
  }else{
   await vi.waitFor(()=>expect(d.getElementById('err').textContent).toContain('No pudimos enviar tu pedido'));
   expect(title(d)).toBe('Entrega y pago');
   tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(false);
  }
  expect(errors).toEqual([]);
 }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
},15000);

it('el fondo no cierra la confirmación con los datos de la transferencia; la × sí',async()=>{
 const m=menu();m.payments.bank=bank;
 const {dom,d,w,errors}=setup({storefront:true},m);
 try{
  await details(d,w);await vi.waitFor(()=>expect(d.getElementById('send').disabled).toBe(false));
  d.getElementById('send').click();
  await vi.waitFor(()=>expect(d.getElementById('sheet').dataset.step).toBe('done'));
  expect(d.getElementById('sheet').textContent).toContain('Datos para la transferencia');
  tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(true);
  expect(d.getElementById('sheet').textContent).toContain('alias.de.prueba');
  closeX(d);expect(isOpen(d)).toBe(false);expect(errors).toEqual([]);
 }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
},15000);

it('el fondo no cierra la hoja de Mercado Pago; la × sí',async()=>{
 const m=menu();m.supabase=backend;m.payments.methods.mercadopago=true;
 const pending={id:'pago-1',proof:'ab'.repeat(32),requestId:'00000000-0000-4000-8000-000000000001',fingerprint:'x',cart:{shawarma:1},createdAt:Date.now()};
 const {dom,d,w,errors}=setup({storefront:true},m,{url:'https://tienda.example/pedir/?mp_checkout=pago-1',
  before:w=>w.sessionStorage.setItem('sahten-mp:'+backend.storeId,JSON.stringify(pending)),
  api:target=>target.includes('sahten-payments/config')?{ok:true,json:async()=>({enabled:true})}:
   target.includes('sahten-payments/status')?{ok:true,json:async()=>({id:'pago-1',paymentStatus:'pending',total:18600,mode:'test'})}:null});
 try{
  await vi.waitFor(()=>expect(d.getElementById('sheet').dataset.step).toBe('mp'));
  await vi.waitFor(()=>expect(d.getElementById('sheet').textContent).toContain('Pago pendiente'));
  expect(isOpen(d)).toBe(true);
  tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(true);
  closeX(d);expect(isOpen(d)).toBe(false);expect(errors).toEqual([]);
 }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
},15000);

it('apretar en el fondo y soltar dentro de la hoja no la cierra',async()=>{
 const {dom,d,w,errors}=setup();
 try{
  await details(d,w);
  // Con mouse, el clic final cae en el ancestro común (el fondo) aunque se haya soltado sobre la hoja.
  d.getElementById('ov').dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
  d.getElementById('f-name').dispatchEvent(new w.MouseEvent('pointerup',{bubbles:true}));
  d.getElementById('ov').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  expect(isOpen(d)).toBe(true);
  // Y el gesto siguiente, completo en el fondo, sí cierra.
  tapBackdrop(w,d.getElementById('ov'));expect(isOpen(d)).toBe(false);expect(errors).toEqual([]);
 }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
},15000);

// Inventario: cada manejador en línea (onclick, onerror, …) de la página armada solo puede llamar funciones globales.
// Si alguien agrega otro onclick="algo()" con «algo» dentro de la IIFE, esta prueba falla.
const KEYWORDS=new Set(['if','for','while','switch','return','function','typeof','new','catch']);
// Llamadas sueltas (algo()) y calificadas con el objeto global (window.algo(), self.algo(), globalThis.algo()).
const calls=code=>[...[...code.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]).filter(n=>!KEYWORDS.has(n)),
 ...[...code.matchAll(/(?<![\w$.])(?:window|self|globalThis)\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1])];
const inline=root=>[...root.querySelectorAll('*')].flatMap(el=>[...el.attributes].filter(a=>/^on/i.test(a.name)).map(a=>({el:el.tagName.toLowerCase()+(el.id?'#'+el.id:''),attr:a.name,code:a.value})));
const missing=(w,list)=>list.flatMap(h=>calls(h.code).filter(n=>typeof w[n]!=='function').map(n=>h.el+' '+h.attr+' → '+n));

it('ningún manejador en línea de la plantilla llama a una función que no sea global en la página armada',async()=>{
 const template=readFileSync(new URL('../src/online/web/index.html',import.meta.url),'utf8');
 const declared=[...template.matchAll(/\s(on[a-z]+)="([^"]*)"/g)].map(m=>({el:'plantilla',attr:m[1],code:m[2]}));
 expect(declared.length).toBeGreaterThan(0);
 // Tienda /pedir/, menú simple (sitio apagado), vista previa y portada con sitio (solo inventario: no tiene carta).
 const simple=()=>{const m=menu();m.site={enabled:false};return m;};
 for(const [options,m,interact] of [[{storefront:true},menu(),true],[{},simple(),true],[{preview:true},simple(),true],[{},menu(),false]]){
  const {dom,d,w,errors}=setup(options,m);
  try{
   await new Promise(r=>setTimeout(r,100));
   if(interact){await vi.waitFor(()=>expect(d.querySelectorAll('[data-inc]').length).toBeGreaterThan(0));
   d.querySelector('[data-inc]').click();d.querySelector('#bar button').click();
   await vi.waitFor(()=>expect(d.querySelector('#sheet .sheet-body')).not.toBeNull());}
   const rendered=inline(d);
   expect(rendered.some(h=>h.attr==='onclick')).toBe(true);
   expect(missing(w,declared),JSON.stringify(options)).toEqual([]);
   expect(missing(w,rendered),JSON.stringify(options)).toEqual([]);
   // Se dispara cada uno: botones con onclick y fotos rotas con onerror.
   if(isOpen(d))d.querySelector('[data-close]').click();
   for(const el of d.querySelectorAll('[onclick]')){el.click();if(isOpen(d))d.querySelector('[data-close]').click();}
   for(const el of d.querySelectorAll('img[onerror]'))el.dispatchEvent(new w.Event('error'));
   // Y cualquier otro on*= (onmouseover, oninput, …) con su propio evento.
   for(const h of inline(d).filter(h=>!['onclick','onerror'].includes(h.attr.toLowerCase())))
    for(const el of d.querySelectorAll('['+h.attr+']'))el.dispatchEvent(new w.Event(h.attr.slice(2).toLowerCase(),{bubbles:true}));
   expect(errors,JSON.stringify(options)).toEqual([]);
  }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
 }
},20000);
