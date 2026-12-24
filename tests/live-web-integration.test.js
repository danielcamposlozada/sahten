import {beforeAll,afterAll,it,expect,vi} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import {JSDOM,VirtualConsole} from 'jsdom';
import {buildIndexHtml,sharedScript} from '../src/online/publish.js';
import {serviceHoursPageScript} from '../src/online/serviceHoursPage.js';
import {publicPromotionsPageScript} from '../src/online/public-promotions-page.js';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'),owner='00000000-0000-4000-8000-000000000001';
let db,sid,source,quota=false,onlineOrders=0,clock=Date.parse('2026-12-23T21:00:00Z');
const windows=[],sockets=[],calls=[];
const menu=async()=> (await db.query('select json from public.menus where store_id=$1',[sid])).rows[0].json;
async function mutate(fn){const m=await menu();fn(m);await db.query('update public.menus set json=$2 where store_id=$1',[sid,m]);signal();}
async function toggle(enabled,revision){await db.exec("select set_config('request.jwt.claim.sub','"+owner+"',false);set role authenticated");try{await db.query('select public.set_store_whatsapp_order_state($1,$2,$3)',[sid,enabled,revision]);}finally{await db.exec('reset role');}signal();}
function signal(){for(const socket of sockets)if(socket.ready){socket.onmessage?.({data:JSON.stringify({topic:socket.topic,event:'postgres_changes',payload:{data:{schema:'public',table:'store_web_revisions',record:{store_id:sid}}}})});}}
class MockWS {
 constructor(url){this.url=url;sockets.push(this);setTimeout(()=>{this.onopen?.();},0);}
 send(raw){const m=JSON.parse(raw);if(m.event==='phx_join'){this.topic=m.topic;this.ready=true;this.subscribe=m.payload.config.postgres_changes;setTimeout(()=>this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})}),0);}else if(m.event==='heartbeat')this.onmessage?.({data:JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok'}})});}
 close(){this.ready=false;this.onclose?.();}
}
async function fetchFor(name,url,opts={}){
 const u=new URL(url,'https://store.test/');calls.push({name,path:u.pathname,select:u.searchParams.get('select'),method:opts.method});
 if(u.pathname.endsWith('/menu.json'))return Response.json(source);
 if(quota)return Response.json({},{status:402});
 if(u.pathname.includes('/rest/v1/stores'))return Response.json([{id:sid,menus:{json:await menu()}}]);
 if(u.pathname.includes('/rpc/get_store_web_revisions'))return Response.json((await db.query('select public.get_store_web_revisions($1) as v',[sid])).rows[0].v);
 if(u.pathname.includes('/rpc/get_store_whatsapp_order_state'))return Response.json((await db.query('select public.get_store_whatsapp_order_state($1) as v',[sid])).rows[0].v);
 if(u.pathname.includes('/rpc/get_public_loyalty_programs'))return Response.json([]);
 if(u.pathname.includes('/rest/v1/menus')){const m=await menu(),select=u.searchParams.get('select');const result={};for(const part of select.split(',')){const [key,expr]=part.split(':');if(expr?.startsWith('json->'))result[key]=m[expr.slice(6)];else if(key==='updated_at')result[key]='test-stamp';}return Response.json([result]);}
 if(u.pathname.includes('/sahten-payments/config'))return Response.json({enabled:!!(await menu()).payments.methods.mercadopago});
 if(u.pathname.includes('/rest/v1/orders')||u.pathname.endsWith('/order')){onlineOrders++;return Response.json({},{status:201});}
 return Response.json({},{status:404});
}
function browser(name,html){const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',e=>{if(!String(e.message).includes('navigation'))console.error(e.message);});const dom=new JSDOM(html,{url:'https://store.test/pedir/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){
 w.WebSocket=MockWS;w.scrollTo=()=>{};w.matchMedia=()=>({matches:true,addEventListener(){}});w.Date.now=()=>clock;w.fetch=(url,opts)=>fetchFor(name,url,opts);
 }});windows.push(dom);return dom.window;}
const waitFor=fn=>vi.waitFor(fn,{timeout:5000,interval:30});
function fill(w){const d=w.document;d.querySelector('#grid [data-inc]').click();w.openCart();d.querySelector('#cart-next').click();d.querySelector('[data-type="pickup"]')?.click();for(const [id,val] of [['f-name','Cliente de prueba'],['f-phone','1100000000']]){const e=d.getElementById(id);e.value=val;e.dispatchEvent(new w.Event('input',{bubbles:true}));}}
beforeAll(async()=>{
 db=new PGlite();await db.exec(read('tests/fixtures/supabase-prelude.sql'));await db.exec(read('supabase/schema.sql'));
 await db.query("insert into auth.users(id,email)values($1,'owner@test.invalid')",[owner]);sid=(await db.query("insert into public.stores(slug,name,owner)values('integration','Prueba',$1)returning id",[owner])).rows[0].id;
 source={version:1,config:{enabled:true,showImages:false,showPrices:true,categories:['Platos']},store:{name:'Prueba',address:'Calle ficticia',whatsapp:'5491100000000',currency:{symbol:'$',locale:'es-AR'}},products:[{id:'p',name:'Plato',price:10000,category:'Platos'}],delivery:{enabled:false},payments:{methods:{efectivo:true,transferencia:true,mercadopago:false}},promotions:{enabled:false},supabase:{url:'https://db.test',storeId:sid,anonKey:'public-test',slug:'integration'}};
 await db.query('insert into public.menus(store_id,json)values($1,$2)',[sid,source]);await db.exec(read('supabase/migrations/20261224010000_whatsapp_order_control.sql'));await db.exec(read('supabase/migrations/20261224011000_public_web_revisions.sql'));
},60000);
afterAll(async()=>{windows.forEach(w=>w.window.close());await db?.close();});
it('dos checkouts abiertos reciben la señal de la migración real, cambios por área y guardia de doble envío; 402 no reintenta sin límite',async()=>{
 const a=browser('a',buildIndexHtml(source)),b=browser('b',buildIndexHtml(source));
 await waitFor(()=>expect(sockets.filter(s=>s.ready)).toHaveLength(2));
 await waitFor(()=>{expect(a.document.querySelector('#grid [data-inc]')).not.toBeNull();expect(b.document.querySelector('#grid [data-inc]')).not.toBeNull();});
 fill(a);fill(b);for(const w of [a,b])expect(w.document.getElementById('send-wa').hidden).toBe(true);
 await toggle(true,0);await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send-wa').hidden).toBe(false);});
 expect(sockets.every(s=>s.subscribe.length===1&&s.subscribe[0].table==='store_web_revisions'&&s.subscribe[0].filter==='store_id=eq.'+sid)).toBe(true);
 const before=calls.length;const stamp=(await db.query('select updated_at from public.menus where store_id=$1',[sid])).rows[0].updated_at;
 await mutate(m=>m.payments.methods.mercadopago=true);await waitFor(()=>{for(const w of [a,b])expect(w.document.querySelector('[data-payment-choice="mercadopago"]')).not.toBeNull();});
 expect((await db.query('select updated_at from public.menus where store_id=$1',[sid])).rows[0].updated_at).toEqual(stamp);
 expect(calls.slice(before).filter(c=>c.select).every(c=>!c.select.includes('products:'))).toBe(true);
 await mutate(m=>m.products[0].salesAvailability={paused:true});await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send').disabled).toBe(true);});
 await mutate(m=>m.products[0].salesAvailability={paused:false});await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send').disabled).toBe(false);});
 await mutate(m=>m.products[0].price=11000);
 await waitFor(()=>{for(const w of [a,b])expect(w.__menu().products[0].price).toBe(10000);});
 await mutate(m=>m.store.openingHours={enabled:true,timeZone:'America/Argentina/Buenos_Aires',weekly:Array.from({length:7},()=>[]),exceptions:[]});
 await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send').disabled).toBe(true);});
 await mutate(m=>m.store.openingHours={enabled:false,timeZone:'America/Argentina/Buenos_Aires',weekly:Array.from({length:7},()=>[]),exceptions:[]});
 await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send').disabled).toBe(false);});
 await mutate(m=>m.delivery.enabled=true);await waitFor(()=>{for(const w of [a,b])expect(w.__menu().delivery.enabled).toBe(true);});
 await mutate(m=>{m.promotions={enabled:true,version:1,campaigns:[]};});await waitFor(()=>{for(const w of [a,b])expect(w.__menu().promotions.enabled).toBe(true);});
 await mutate(m=>m.promotions={enabled:false});await waitFor(()=>{for(const w of [a,b])expect(w.__menu().promotions.enabled).toBe(false);});
 await toggle(false,1);await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send-wa').hidden).toBe(true);});
 for(const w of [a,b])w.document.querySelector('[data-type=pickup]')?.click();
 await toggle(true,2);await waitFor(()=>{for(const w of [a,b])expect(w.document.getElementById('send-wa').hidden).toBe(false);});
 await waitFor(()=>expect(a.document.getElementById('send-wa').disabled).toBe(false));
 a.document.getElementById('send-wa').click();
 await waitFor(()=>expect(a.sessionStorage.getItem('sahten-wa-draft:'+sid)).toBe('1'));
 expect(a.document.getElementById('send').disabled).toBe(true);a.document.getElementById('send').click();expect(onlineOrders).toBe(0);
 a.document.querySelector('[data-cancel-wa-draft]').click();expect(a.document.getElementById('send').disabled).toBe(false);
 a.document.querySelector('[data-checkout-step="cart"]').click();a.document.querySelector('.cart-items [data-remove]').click();
 await waitFor(()=>expect(a.__menu().products[0].price).toBe(11000));
 quota=true;signal();await waitFor(()=>expect(b.document.getElementById('send-wa').hidden).toBe(true));const blocked=calls.length;
 for(let i=0;i<4;i++){b.dispatchEvent(new b.Event('focus'));signal();}
 await new Promise(r=>setTimeout(r,120));expect(calls.length).toBe(blocked);
 expect(onlineOrders).toBe(0);quota=false;
},30000);
it('una página SEO comparte metadatos para horarios y promos, sin descarga de menu completo',async()=>{
 const html='<p data-service-status></p><div id="page-promotions"></div>'+serviceHoursPageScript(source)+publicPromotionsPageScript(source);
 const prior=sockets.length,old=calls.length;browser('seo',html);
 await waitFor(()=>expect(sockets.length).toBe(prior+1));
 await waitFor(()=>expect(calls.slice(old).some(c=>c.name==='seo'&&c.select?.includes('delivery:'))).toBe(true));
 const before=calls.slice(old).filter(c=>c.name==='seo'&&c.select);expect(before.every(c=>c.select!=='json')).toBe(true);
 await waitFor(()=>expect(sockets.slice(prior).every(s=>s.subscribe?.[0].table==='store_web_revisions')).toBe(true));
},10000);

it('portada actualiza disponibilidad y beneficio desde el mismo estado público, sin carta completa ni cambios de diseño',async()=>{
 const initial=await menu();const runtime=read('media/sahten-editorial/home-runtime.js');
 const html='<script type="application/json" id="editorial-menu">'+JSON.stringify(initial)+'</script><span data-payment-benefit>Beneficio</span><div id="live-public-promos"></div><a data-home-product="p"><h3>Plato</h3></a><script>'+sharedScript()+'\n'+runtime+'</script>';
 const w=browser('home',html);
 await waitFor(()=>expect(calls.some(c=>c.name==='home'&&c.select?.includes('products:'))).toBe(true));
 await mutate(m=>m.products[0].salesAvailability={paused:true});
 await waitFor(()=>expect(w.document.querySelector('[data-home-product] h3').textContent).toContain('No disponible'));
 await mutate(m=>m.products[0].salesAvailability={paused:false});
 await waitFor(()=>expect(w.document.querySelector('[data-home-product] h3').textContent).not.toContain('No disponible'));
 expect(calls.filter(c=>c.name==='home'&&c.select).every(c=>c.select!=='json')).toBe(true);
},10000);
