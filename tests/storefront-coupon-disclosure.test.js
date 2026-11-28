import {it,expect,vi} from 'vitest';
import {JSDOM} from 'jsdom';
import {buildIndexHtml} from '../src/online/publish.js';

// Acción 3 de UX: el cupón arranca plegado y el motivo del botón Enviar bloqueado por el cupón es explícito.
const sid='11111111-1111-4111-8111-111111111111';
const code='SHT-ABCDEFGH';
const VERIFYING='Esperá: estamos verificando tu cupón.';
const UNAPPLIED='Aplicá el cupón o borralo para enviar el pedido.';
const NOMETHOD='Este medio de pago no admite cupones. Elegí otro medio de pago para usarlo o borrarlo.';
const menu={store:{name:'Tienda QA',address:'Local'},config:{enabled:true,showPrices:true,categories:['Entradas']},
 products:[{id:'fatay',name:'Fatay',category:'Entradas',price:40000}],
 site:{enabled:true,orderPage:true,order:['hero','menu'],hero:{title:'Tienda QA',cta:'Pedir',highlights:[]}},
 payments:{methods:{efectivo:true,transferencia:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
 promotions:{enabled:true,version:1,paymentPercent:10,campaigns:[]},
 delivery:{enabled:false},supabase:{url:'https://backend.invalid',anonKey:'example-anon',storeId:sid}};
const ok=body=>({ok:true,json:async()=>body});
// coupon: 'ok' | 'error' | 'pending'
function setup({coupon='ok',m=menu,cartQuote='ok'}={}){
 const calls=[];let release;const dom=new JSDOM(buildIndexHtml(m,{storefront:true}),{
  runScripts:'dangerously',url:'https://tienda.example/pedir/',
  beforeParse(w){w.scrollTo=()=>{};w.fetch=async(url,opts)=>{
   const target=String(url),body=opts?.body?JSON.parse(opts.body):{};calls.push({target,body});
   if(target.includes('/loyalty'))return ok({benefit:null});
   if(target.includes('/quote')){
    if(!body.couponCode&&cartQuote==='error')return {ok:false,json:async()=>({message:'No pudimos verificar los descuentos.'})};
    if(!body.couponCode)return ok({order:{total:36000,discount:4000,promotionSnapshot:{discount:4000,paymentPercent:10,appliedPromotionIds:[],lines:[{paymentDiscount:4000,promotionDiscount:0,net:36000}]}}});
    if(coupon==='pending')return new Promise(r=>{release=r;});
    if(coupon==='error')return {ok:false,json:async()=>({message:'El cupón no existe.'})};
    return ok({order:{total:30000,discount:10000,promotionSnapshot:{couponId:'manual',discount:10000,paymentPercent:10,
     appliedPromotionIds:['manual'],lines:[{paymentDiscount:4000,promotionDiscount:6000,net:30000}]}}});
   }
   if(target.includes('/order'))return ok({order:{...body.order,num:7}});
   if(target.includes('menu.json'))return ok(m);
   if(target.includes('/get_public_loyalty_programs')||target.includes('/menus'))return ok([]);
   return {ok:false,json:async()=>({})};
  };}
 });return {dom,calls,release:()=>release};
}
async function open(d,calls){
 await vi.waitFor(()=>expect(d.querySelector('#grid [data-inc]')).not.toBeNull());
 d.querySelector('#grid [data-inc]').click();d.querySelector('#bar button').click();
 d.querySelector('[data-checkout-step="details"]').click();
 await vi.waitFor(()=>expect(d.querySelector('#f-phone')).not.toBeNull());
 for(const [id,v] of [['f-name','Ana'],['f-phone','11 5555 1234']]){const el=d.getElementById(id);el.value=v;el.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));}
 // Espera a que termine la consulta de beneficios por teléfono para no dejar promesas vivas al cerrar la ventana.
 await vi.waitFor(()=>expect(calls.some(c=>c.target.includes('/loyalty'))).toBe(true),{timeout:3000});
 await new Promise(r=>setTimeout(r,50));
}
const box=d=>d.querySelector('#sheet details.promo-coupon-entry');
const status=d=>d.getElementById('send-status').textContent;
const type=(d,v)=>{const i=d.getElementById('coupon-code');i.value=v;i.dispatchEvent(new d.defaultView.Event('input',{bubbles:true}));};
// La hoja se rearma completa al volver del paso «pedido» a «entrega y pago».
const rerender=d=>{d.querySelector('[data-checkout-step="cart"]').click();d.querySelector('[data-checkout-step="details"]').click();};
// Deja terminar consultas en curso (beneficio por teléfono) antes de cerrar la ventana.
const settle=()=>new Promise(r=>setTimeout(r,400));
const tryClose=d=>{const b=box(d);b.open=false;b.dispatchEvent(new d.defaultView.Event('toggle'));};

it('arranca plegado, con el título en el summary y la etiqueta del campo conservada',async()=>{
 const {dom,calls}=setup();try{const d=dom.window.document;await open(d,calls);
  const b=box(d);expect(b).not.toBeNull();expect(b.open).toBe(false);
  expect(b.querySelector('summary').textContent).toBe('¿Tenés un cupón de Sahten?');
  expect(b.querySelector('label[for="coupon-code"]').textContent).toBe('Código del cupón');
  expect(b.querySelector('#coupon-code')).not.toBeNull();
  expect(d.querySelectorAll('#sheet .promo-coupon-entry')).toHaveLength(1);
  expect(status(d)).not.toBe(VERIFYING);expect(status(d)).not.toBe(UNAPPLIED);
 }finally{dom.window.close();}
},12000);

it('si el cliente lo abre, sigue abierto tras rearmar la hoja; si lo cierra vacío, queda cerrado',async()=>{
 const {dom,calls}=setup();try{const d=dom.window.document;await open(d,calls);
  const b=box(d);b.open=true;b.dispatchEvent(new d.defaultView.Event('toggle'));
  rerender(d);expect(box(d)).not.toBe(b);expect(box(d).open).toBe(true);
  tryClose(d);expect(box(d).open).toBe(false);
  rerender(d);expect(box(d).open).toBe(false);
 }finally{dom.window.close();}
},12000);

it('con texto sin aplicar queda abierto, conserva lo escrito y explica el bloqueo del envío',async()=>{
 const {dom,calls}=setup();try{const d=dom.window.document;await open(d,calls);
  type(d,'sht-abc');
  expect(d.getElementById('send').disabled).toBe(true);
  expect(status(d)).toBe(UNAPPLIED);
  tryClose(d);expect(box(d).open).toBe(true);
  rerender(d);
  expect(box(d).open).toBe(true);expect(d.getElementById('coupon-code').value).toBe('SHT-ABC');
  expect(status(d)).toBe(UNAPPLIED);expect(d.getElementById('send').disabled).toBe(true);
  // al borrarlo deja de bloquear por el cupón
  type(d,'');expect(status(d)).not.toBe(UNAPPLIED);
 }finally{dom.window.close();}
},12000);

it('durante la verificación queda abierto y dice que se está verificando el cupón',async()=>{
 const {dom,calls,release}=setup({coupon:'pending'});try{const d=dom.window.document;await open(d,calls);
  type(d,code);d.querySelector('[data-coupon-apply]').click();
  await vi.waitFor(()=>expect(release()).toBeTypeOf('function'));
  expect(box(d).open).toBe(true);
  expect(d.getElementById('send').disabled).toBe(true);
  expect(status(d)).toBe(VERIFYING);
  tryClose(d);expect(box(d).open).toBe(true);
 }finally{dom.window.close();}
},12000);

it('con un error del cupón queda abierto con el mensaje visible tras rearmar la hoja',async()=>{
 const {dom,calls}=setup({coupon:'error'});try{const d=dom.window.document;await open(d,calls);
  type(d,code);d.querySelector('[data-coupon-apply]').click();
  await vi.waitFor(()=>expect(box(d).textContent).toContain('El cupón no existe.'));
  expect(box(d).open).toBe(true);
  expect(status(d)).toBe(UNAPPLIED);
  rerender(d);
  expect(box(d).open).toBe(true);expect(box(d).textContent).toContain('El cupón no existe.');
 }finally{dom.window.close();}
},12000);

it('con un cupón aplicado nunca se pliega y el envío no muestra los textos del cupón',async()=>{
 const {dom,calls}=setup();try{const d=dom.window.document;await open(d,calls);
  type(d,code);d.querySelector('[data-coupon-apply]').click();
  await vi.waitFor(()=>expect(box(d).textContent).toContain('Cupón validado'));
  expect(box(d).open).toBe(true);
  tryClose(d);expect(box(d).open).toBe(true);
  rerender(d);
  expect(box(d).textContent).toContain('Cupón validado');
  expect(box(d).open).toBe(true);
  expect(d.getElementById('send').disabled).toBe(false);
  expect(status(d)).not.toBe(VERIFYING);expect(status(d)).not.toBe(UNAPPLIED);
 }finally{dom.window.close();}
},12000);

it('no tapa un motivo más importante: con el local cerrado manda el horario aunque haya un cupón escrito',async()=>{
 const closed={...menu,store:{...menu.store,openingHours:{enabled:true,timeZone:'America/Argentina/Buenos_Aires',weekly:[[],[],[],[],[],[],[]],exceptions:[]}}};
 const {dom,calls}=setup({m:closed});try{const d=dom.window.document;await open(d,calls);
  const before=status(d);expect(before).not.toBe(UNAPPLIED);expect(before).not.toBe('Revisá el total y enviá tu pedido.');
  type(d,code);
  expect(d.getElementById('send').disabled).toBe(true);
  expect(status(d)).toBe(before);
  rerender(d);expect(box(d).open).toBe(true);expect(status(d)).toBe(before);
 }finally{dom.window.close();}
},12000);

it('con un medio de pago que no admite cupones explica que hay que cambiar de medio, sin habilitar el campo',async()=>{
 const m={...menu,payments:{...menu.payments,methods:{efectivo:true,transferencia:true,tarjeta:true}}};
 const {dom,calls}=setup({m});try{const d=dom.window.document;await open(d,calls);
  type(d,code);expect(status(d)).toBe(UNAPPLIED);
  d.querySelector('[data-payment-choice="tarjeta"]').click();
  expect(d.getElementById('coupon-code').disabled).toBe(true);
  expect(d.getElementById('coupon-code').value).toBe(code);
  expect(box(d).open).toBe(true);
  expect(d.getElementById('send').disabled).toBe(true);
  expect(status(d)).toBe(NOMETHOD);
  for(const method of ['efectivo','transferencia']){
   d.querySelector(`[data-payment-choice="${method}"]`).click();
   expect(d.getElementById('coupon-code').disabled).toBe(false);
   expect(status(d)).toBe(UNAPPLIED);
  }
 }finally{await settle();dom.window.close();}
},12000);

it('el cupón escrito sin aplicar gana sobre la espera de la cotización de descuentos',async()=>{
 const {dom,calls}=setup({cartQuote:'error'});try{const d=dom.window.document;await open(d,calls);
  await vi.waitFor(()=>expect(status(d)).toBe('No pudimos verificar los descuentos.'),{timeout:3000});
  expect(d.getElementById('send').disabled).toBe(true);
  type(d,code);
  expect(status(d)).toBe(UNAPPLIED);
  type(d,'');
  expect(status(d)).toBe('No pudimos verificar los descuentos.');
 }finally{await settle();dom.window.close();}
},12000);

it('después de enviar un pedido, el cupón del siguiente pedido vuelve a arrancar plegado',async()=>{
 const {dom,calls}=setup();try{const d=dom.window.document;await open(d,calls);
  const b=box(d);b.open=true;b.dispatchEvent(new d.defaultView.Event('toggle'));
  rerender(d);expect(box(d).open).toBe(true);
  await vi.waitFor(()=>expect(d.getElementById('send').disabled).toBe(false),{timeout:3000});
  d.getElementById('send').click();
  await vi.waitFor(()=>expect(d.querySelector('#sheet').dataset.step).toBe('done'),{timeout:3000});
  d.querySelector('#grid [data-inc]').click();d.querySelector('#bar button').click();
  d.querySelector('[data-checkout-step="details"]').click();
  expect(box(d)).not.toBeNull();expect(box(d).open).toBe(false);
 }finally{await settle();dom.window.close();}
},12000);
