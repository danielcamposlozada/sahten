import {it,expect,vi} from 'vitest';
import {JSDOM} from 'jsdom';
import {buildIndexHtml} from '../src/online/publish.js';

// Acción 7 de UX: en la tienda armada, el selector único cambia `pay`, el botón final y los totales igual que antes.
// Caso real de CHANGELOG 0.4.55 (sin la campaña): Shawarma de Carne $18.600 + Promo Fatay (3U) $16.850 = $35.450;
// con 10 % en efectivo o transferencia −$3.545 → $31.905; con Mercado Pago, precio completo $35.450.
const sid='11111111-1111-4111-8111-111111111111';
const baseMenu=(methods)=>({store:{name:'Tienda QA',address:'Local'},config:{enabled:true,showPrices:true,categories:['Platos']},
 products:[{id:'shawarma',name:'Shawarma de Carne',category:'Platos',price:18600},{id:'fatay',name:'Promo Fatay (3U)',category:'Platos',price:16850}],
 site:{enabled:true,orderPage:true,order:['hero','menu'],hero:{title:'Tienda QA',cta:'Pedir',highlights:[]}},
 payments:{methods,benefit:{enabled:true,percent:10,channels:{online:true}}},
 delivery:{enabled:false},supabase:{url:'https://backend.invalid',anonKey:'example-anon',storeId:sid}});
const ok=body=>({ok:true,json:async()=>body});
function setup(m){
 const dom=new JSDOM(buildIndexHtml(m,{storefront:true}),{runScripts:'dangerously',url:'https://tienda.example/pedir/',pretendToBeVisual:true,
  beforeParse(w){w.scrollTo=()=>{};w.fetch=async url=>{const t=String(url);
   if(t.includes('/sahten-payments/config'))return ok({enabled:true,mode:'test'});
   if(t.includes('/loyalty'))return ok({benefit:null});
   if(t.includes('menu.json'))return ok(m);
   if(t.includes('/get_public_loyalty_programs')||t.includes('/menus'))return ok([]);
   return {ok:false,json:async()=>({})};};}});
 return dom;
}
async function open(d){
 await vi.waitFor(()=>expect(d.querySelectorAll('#grid [data-inc]').length).toBe(2));
 for(const i of [0,1])d.querySelectorAll('#grid [data-inc]')[i].click();
 await vi.waitFor(()=>expect(d.getElementById('bar-n').textContent).toContain('2'));d.querySelector('#bar button').click();
 d.querySelector('[data-checkout-step="details"]').click();
 await vi.waitFor(()=>expect(d.querySelector('.payment-choices')).not.toBeNull());
 const p=d.querySelector('[data-type="pickup"]');if(p)p.click();
}
const send=d=>d.getElementById('send').textContent;
const total=d=>d.querySelector('[data-order-total]').textContent;
const amount=(d,id)=>d.querySelector(`.payment-choice[data-payment-choice="${id}"] .payment-choice-amount`).textContent;

it('cada opción del selector único cambia el medio, el botón final y los totales como antes',async()=>{
 const dom=setup(baseMenu({efectivo:true,transferencia:true,mercadopago:true}));
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio][data-payment-choice]')).toHaveLength(3));
  expect([...d.querySelectorAll('[data-payment-choice]')].map(o=>o.dataset.paymentChoice)).toEqual(['efectivo','transferencia','mercadopago']);
  expect(d.querySelectorAll('[role=radiogroup]')).toHaveLength(1);
  expect(['efectivo','transferencia','mercadopago'].map(id=>amount(d,id))).toEqual(['$31.905','$31.905','$35.450']);
  const expected={efectivo:['Enviar pedido · $31.905','$31.905',true],transferencia:['Enviar pedido · $31.905','$31.905',false],mercadopago:['Ir a Mercado Pago · $35.450','$35.450',false]};
  for(const id of ['transferencia','mercadopago','efectivo','mercadopago','transferencia']){
   d.querySelector(`[data-payment-choice="${id}"]`).click();
   const [cta,tot,cash]=expected[id];
   expect(send(d)).toBe(cta);expect(total(d)).toBe(tot);expect(!!d.getElementById('f-cash')).toBe(cash);
   const chosen=d.querySelector('[role=radio][aria-checked=true]');expect(chosen.dataset.paymentChoice).toBe(id);
   expect(d.querySelectorAll('[role=radio][aria-checked=true]')).toHaveLength(1);
   expect(chosen.getAttribute('tabindex')).toBe('0');
   // Tras el re-render el foco queda en la opción elegida (no en otra con el mismo data-payment-choice).
   expect(d.activeElement).toBe(chosen);
  }
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('con flechas se recorre y elige dentro del grupo, sin salir del selector',async()=>{
 const dom=setup(baseMenu({efectivo:true,transferencia:true,mercadopago:true}));
 try{const d=dom.window.document,w=dom.window;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  d.querySelector('[data-payment-choice="efectivo"]').click();
  const press=key=>d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  press('ArrowRight');
  expect(d.activeElement.dataset.paymentChoice).toBe('transferencia');expect(d.activeElement.getAttribute('aria-checked')).toBe('true');
  expect(send(d)).toBe('Enviar pedido · $31.905');expect(d.getElementById('f-cash')).toBeNull();
  press('ArrowDown');
  expect(d.activeElement.dataset.paymentChoice).toBe('mercadopago');expect(send(d)).toBe('Ir a Mercado Pago · $35.450');
  press('ArrowRight');
  expect(d.activeElement.dataset.paymentChoice).toBe('efectivo');expect(send(d)).toBe('Enviar pedido · $31.905');expect(d.getElementById('f-cash')).not.toBeNull();
  press('ArrowUp');expect(d.activeElement.dataset.paymentChoice).toBe('mercadopago');
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('con un solo medio habilitado se muestra el medio como dato y se puede enviar igual',async()=>{
 const dom=setup(baseMenu({efectivo:true,transferencia:false,mercadopago:false}));
 try{const d=dom.window.document;await open(d);
  const only=[...d.querySelectorAll('[data-payment-choice]')];expect(only).toHaveLength(1);
  expect(only[0].tagName).toBe('P');expect(d.querySelector('.payment-choices button,.payment-choices [role=radio]')).toBeNull();
  expect(only[0].textContent).toContain('Pagás con efectivo');expect(amount(d,'efectivo')).toBe('$31.905');
  expect(d.querySelector('.payment-choice-hint').textContent).toMatch(/^10 % sobre los productos con efectivo\. /);
  expect(send(d)).toBe('Enviar pedido · $31.905');expect(d.getElementById('f-cash')).not.toBeNull();
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);

it('el foco sigue en la opción elegida cuando la hoja se rearma al llegar la verificación de descuentos',async()=>{
 const m={...baseMenu({efectivo:true,transferencia:true,mercadopago:true}),promotions:{enabled:true,version:1,paymentPercent:10,campaigns:[]}};
 let quotes=0;const dom=new JSDOM(buildIndexHtml(m,{storefront:true}),{runScripts:'dangerously',url:'https://tienda.example/pedir/',pretendToBeVisual:true,
  beforeParse(w){w.scrollTo=()=>{};w.fetch=async url=>{const t=String(url);
   if(t.includes('/sahten-payments/config'))return ok({enabled:true,mode:'test'});
   if(t.includes('/quote')){quotes++;await new Promise(r=>setTimeout(r,40));return {ok:false,status:503,json:async()=>({message:'No pudimos verificar los descuentos.'})};}
   if(t.includes('menu.json'))return ok(m);
   if(t.includes('/get_public_loyalty_programs')||t.includes('/menus')||t.includes('/catalog-offers'))return ok([]);
   return {ok:false,json:async()=>({})};};}});
 try{const d=dom.window.document;await open(d);
  await vi.waitFor(()=>expect(d.querySelectorAll('[role=radio]')).toHaveLength(3));
  d.querySelector('[data-payment-choice="mercadopago"]').click();
  const before=quotes;d.querySelector('[data-payment-choice="transferencia"]').click();
  expect(d.activeElement.dataset.paymentChoice).toBe('transferencia');
  await vi.waitFor(()=>expect(quotes).toBeGreaterThan(before));
  await vi.waitFor(()=>expect(d.getElementById('sheet').textContent).toContain('No pudimos verificar los descuentos.'));
  expect(d.activeElement.dataset.paymentChoice).toBe('transferencia');
  expect(d.activeElement.getAttribute('aria-checked')).toBe('true');
 }finally{await new Promise(r=>setTimeout(r,300));dom.window.close();}
},15000);
