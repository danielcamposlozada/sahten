import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {JSDOM,VirtualConsole} from 'jsdom';
const html=readFileSync('staged-v6/pedir/index.html','utf8'),menu=JSON.parse(readFileSync('staged-v6/menu.json','utf8')),cfg=JSON.parse(readFileSync('delivery-public-20261223.json','utf8')),center=cfg.delivery.deliveryV2.center;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function point(km){return {lat:center.lat+km/6371*180/Math.PI,lon:center.lng};}
async function open({date='2026-12-24T00:30:00Z',km=4,ambiguity=false,error=false,shawarma=1,hummus=1}={}){
 const req=[],errs=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(e.message));
 const dom=new JSDOM(html,{url:'https://preview.invalid/pedir/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.Date.now=()=>Date.parse(date);w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=async(u)=>{const url=String(u);req.push(url);if(url==='menu.json')return {ok:true,json:async()=>structuredClone(menu)};if(url.includes('supabase.co'))throw Error('Supabase forbidden');
   if(error)throw Error('geocoder unreachable');
   if(url.includes('departamentos?'))return {ok:true,json:async()=>({departamentos:[{id:'home',centroide:{lat:center.lat,lon:center.lng}}]})};
   if(url.includes('/ubicacion?'))return {ok:true,json:async()=>({ubicacion:{departamento:{id:'home'}}})};
   if(url.includes('/direcciones?'))return {ok:true,json:async()=>({direcciones:[{altura:{valor:123},calle:{nombre:'Calle ficticia'},nomenclatura:'Calle ficticia 123, Vicente López',ubicacion:point(km)},...(ambiguity?[{altura:{valor:123},calle:{nombre:'Calle ficticia'},nomenclatura:'Calle ficticia 123, Florida',ubicacion:point(km+0.1)}]:[])]})};
   throw Error('unexpected network '+url);
  };
 }});
 await wait(70);
 const d=dom.window.document,w=dom.window;
 const click=(s)=>{const e=d.querySelector(s);assert(e,s);e.click();};
 const field=(id,v)=>{const e=d.getElementById(id);assert(e,id);e.value=v;e.dispatchEvent(new w.Event('input',{bubbles:true}));};
 for(let i=0;i<shawarma;i++)click('#grid [data-inc="shawarma_mixto"]');for(let i=0;i<hummus;i++)click('#grid [data-inc="hummus"]');
 click('#side-next');click('[data-type="delivery"]');field('f-name','Cliente ficticio');field('f-phone','1100000000');field('f-addr','Calle ficticia 123, Vicente López');click('[data-payment-choice="efectivo"]');field('f-cash','50000');
 const msg=()=>new URL(d.getElementById('wa-contingency-send').href).searchParams.get('text');
 const search=async()=>{click('#wa-address-search');for(let i=0;i<60;i++){if(d.querySelector('[data-wa-address-index]')||d.getElementById('wa-address-results')?.textContent.includes('no está disponible'))break;await wait(25);}};
 return {d,w,req,errs,click,field,msg,search,close(){assert.equal(req.filter(u=>u.includes('supabase.co')).length,0);assert(!req.some(u=>u.includes('/orders')||u.includes('wa.me')||u.includes('mercadopago')));assert.deepEqual(errs,[]);dom.window.close();}};
}
for(const [km,fee,total] of [[1.99,0,26000],[2.01,3000,29000],[3.49,3000,29000],[3.51,4000,30000],[4.99,4000,30000],[5.01,5500,31500],[6.49,5500,31500]]){
 const x=await open({km});await x.search();assert.match(x.msg(),/envío a confirmar/);x.click('[data-wa-address-index="0"]');const m=x.msg();assert(m.includes('Envío estimado: $'+fee.toLocaleString('es-AR')+' (línea recta)'),m);assert(m.includes('*Total estimado:* $'+total.toLocaleString('es-AR')),m);assert(m.includes('Vuelto estimado: $'+(50000-total).toLocaleString('es-AR')),m);x.close();
}
for(const [km,shawarma,hummus,expected] of [[4,1,0,'pedido mínimo de esta zona es $19.000'],[6,1,0,'pedido mínimo de esta zona es $19.000'],[6.51,1,1,'zona pausados'],[8.6,1,1,'requiere confirmación de cobertura']]){
 const x=await open({km,shawarma,hummus});await x.search();x.click('[data-wa-address-index="0"]');assert.match(x.msg(),/envío a confirmar/);assert(x.d.getElementById('wa-delivery-estimate').textContent.includes(expected),x.d.getElementById('wa-delivery-estimate').textContent);x.close();
}
for(const [km,shawarma,hummus,fee] of [[4,2,1,2000],[4,2,2,0],[6,4,0,2750],[6,5,0,0]]){
 const x=await open({km,shawarma,hummus});await x.search();x.click('[data-wa-address-index="0"]');assert(x.msg().includes('Envío estimado: $'+fee.toLocaleString('es-AR')));x.close();
}
let x=await open({km:4,ambiguity:true});await x.search();assert.equal(x.d.querySelectorAll('[data-wa-address-index]').length,2);assert.match(x.msg(),/envío a confirmar/);x.click('[data-wa-address-index="0"]');assert.match(x.msg(),/Total estimado/);x.field('f-addr','Dirección modificada 555');assert.match(x.msg(),/envío a confirmar/);x.close();
x=await open({date:'2026-12-24T02:30:00Z'});assert.match(x.msg(),/envío a confirmar/);assert.match(x.d.getElementById('wa-delivery-estimate').textContent,/fuera del horario/);assert(x.d.getElementById('wa-contingency-send').hasAttribute('href'));x.click('[data-type="pickup"]');assert.match(x.msg(),/Total estimado:\* \$26\.000 \(sin envío\)/);assert.match(x.msg(),/Vuelto estimado: \$24\.000/);x.close();
x=await open({error:true});await x.search();assert.match(x.msg(),/envío a confirmar/);assert(x.d.getElementById('wa-address-results').textContent.includes('no está disponible'));x.close();
console.log('PASS: 7 radial boundaries; both $19k minima; paused/outside coverage; 4 benefits; ambiguous/address edit; closure/pickup; geocoder failure; cash; no Supabase/order/WA network.');
