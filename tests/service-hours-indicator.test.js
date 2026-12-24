import {it,expect,vi,describe} from 'vitest';
import {JSDOM} from 'jsdom';
import {serviceHoursIndicator,serviceHoursClosedMessage} from '../src/core/service-hours.js';
import {sahtenOpeningHours,sahtenDeliveryHours} from '../src/delivery/preset.js';
import {serviceHoursPageScript} from '../src/online/serviceHoursPage.js';
import {buildIndexHtml} from '../src/online/publish.js';
import {applyEditorialShell} from '../scripts/deploy/editorial-shell.mjs';

// Calendarios de prueba (no son datos del negocio). Hora de Argentina (UTC-3); 2/12/2026 es miércoles.
const TZ='America/Argentina/Buenos_Aires';
const at=(date,clock)=>Date.parse(date+'T'+clock+':00-03:00');
const wed=clock=>at('2026-12-02',clock);
const week=(...periods)=>Array.from({length:7},()=>periods.map(([start,end])=>({start,end})));
const hours=weekly=>({enabled:true,timeZone:TZ,weekly,exceptions:[]});
// Turno partido de lunes a viernes, sábado solo noche, domingo cerrado; delivery de lunes a sábado 18 a 22.
const split=()=>({store:{openingHours:sahtenOpeningHours()},delivery:{hours:sahtenDeliveryHours()}});
const continuous=()=>({store:{openingHours:hours(week(['12:00','23:00']))},delivery:{hours:hours(week(['12:00','22:00']))}});

describe('indicador del estado del local',()=>{
 it('abierto: muestra hasta qué hora y el delivery si todavía no empezó',()=>{
  expect(serviceHoursIndicator(split(),wed('13:00'))).toEqual({
   opening:{state:'open',text:'Abierto ahora · hasta las 15:30'},
   delivery:{state:'closed',text:'Delivery cerrado · abre hoy a las 18:00'}});
 });
 it('turno partido: a las 16:00 abre hoy a las 18:00 y no repite el delivery que abre igual',()=>{
  expect(serviceHoursIndicator(split(),wed('16:00'))).toEqual({opening:{state:'closed',text:'Cerrado · abrimos hoy a las 18:00'},delivery:null});
 });
 it('cerrado con apertura hoy (antes del primer turno), mañana y otro día de la semana',()=>{
  expect(serviceHoursIndicator(split(),wed('09:00')).opening.text).toBe('Cerrado · abrimos hoy a las 12:00');
  expect(serviceHoursIndicator(split(),wed('23:30')).opening.text).toBe('Cerrado · abrimos mañana a las 12:00');
  // Sábado 23:30: el domingo está cerrado, abre el lunes.
  expect(serviceHoursIndicator(split(),at('2026-12-05','23:30')).opening.text).toBe('Cerrado · abrimos el lunes a las 12:00');
 });
 it('más de una semana sin abrir agrega la fecha; sin ninguna apertura futura dice cerrado sin inventar',()=>{
  const m={store:{openingHours:{...hours(week()),exceptions:[{date:'2026-12-11',periods:[{start:'12:00',end:'15:00'}]}]}}};
  expect(serviceHoursIndicator(m,wed('10:00')).opening.text).toBe('Cerrado · abrimos el viernes 11/12 a las 12:00');
  expect(serviceHoursIndicator({store:{openingHours:hours(week())}},wed('10:00')).opening).toEqual({state:'closed',text:'Cerrado por ahora'});
 });
 it('cierre después de medianoche usa «la 01:00»',()=>{
  expect(serviceHoursIndicator({store:{openingHours:hours(week(['20:00','01:00']))}},wed('23:00')).opening.text).toBe('Abierto ahora · hasta la 01:00');
 });
 it.each([
  ['sin calendario',undefined],
  ['calendario nulo',null],
  ['calendario deshabilitado',{...sahtenOpeningHours(),enabled:false}],
  ['zona horaria inválida',{...sahtenOpeningHours(),timeZone:'No/Existe'}],
  ['semana incompleta',{...sahtenOpeningHours(),weekly:sahtenOpeningHours().weekly.slice(1)}],
  ['horario imposible',{...sahtenOpeningHours(),weekly:week(['25:00','26:00'])}],
 ])('%s: no hay indicador y nunca dice «Abierto» por defecto',(_,openingHours)=>{
  for(const clock of ['03:00','13:00','16:00','23:30']){
   const r=serviceHoursIndicator({store:{openingHours},delivery:{}},wed(clock));
   expect(r).toEqual({opening:null,delivery:null});
   expect(JSON.stringify(r)).not.toContain('Abierto');
  }
 });
 it('el delivery sin calendario válido tampoco genera línea propia',()=>{
  for(const h of [undefined,{...sahtenDeliveryHours(),enabled:false},{...sahtenDeliveryHours(),timeZone:''}]){
   expect(serviceHoursIndicator({store:{openingHours:sahtenOpeningHours()},delivery:{hours:h}},wed('13:00')).delivery).toBeNull();
  }
 });
 it('delivery distinto del local: cerrado por hoy, abierto con el local cerrado y apertura distinta con ambos cerrados',()=>{
  expect(serviceHoursIndicator(continuous(),wed('22:30'))).toEqual({opening:{state:'open',text:'Abierto ahora · hasta las 23:00'},delivery:{state:'closed',text:'Delivery cerrado por hoy'}});
  expect(serviceHoursIndicator(continuous(),wed('15:00')).delivery).toEqual({state:'open',text:'Delivery hasta las 22:00'});
  const m={store:{openingHours:hours(week(['12:00','15:00']))},delivery:{hours:hours(week(['12:00','22:00']))}};
  expect(serviceHoursIndicator(m,wed('19:00'))).toEqual({opening:{state:'closed',text:'Cerrado · abrimos mañana a las 12:00'},delivery:{state:'open',text:'Delivery abierto · hasta las 22:00'}});
  expect(serviceHoursIndicator(split(),wed('23:30')).delivery).toEqual({state:'closed',text:'Delivery cerrado · abre mañana a las 18:00'});
 });
 it('ambos abiertos: avisa solo si el delivery termina antes que el local',()=>{
  // Viernes: local hasta 22:30, delivery hasta 22:00.
  const fri={store:{openingHours:hours(week(['12:00','22:30']))},delivery:{hours:hours(week(['12:00','22:00']))}};
  expect(serviceHoursIndicator(fri,at('2026-12-04','21:50'))).toEqual({opening:{state:'open',text:'Abierto ahora · hasta las 22:30'},delivery:{state:'open',text:'Delivery hasta las 22:00'}});
  const same={store:{openingHours:hours(week(['12:00','22:00']))},delivery:{hours:hours(week(['12:00','22:00']))}};
  expect(serviceHoursIndicator(same,wed('21:00')).delivery).toBeNull();
  const later={store:{openingHours:hours(week(['12:00','22:00']))},delivery:{hours:hours(week(['12:00','22:45']))}};
  expect(serviceHoursIndicator(later,wed('21:00')).delivery).toBeNull();
 });
 it('pasada la medianoche con el local abierto, el delivery que vuelve hoy se lee claro',()=>{
  const m={store:{openingHours:hours(week(['20:00','02:00']))},delivery:{hours:hours(week(['18:00','22:00']))}};
  expect(serviceHoursIndicator(m,wed('00:30')).delivery).toEqual({state:'closed',text:'Delivery cerrado · abre hoy a las 18:00'});
  expect(serviceHoursIndicator(m,wed('23:00')).delivery).toEqual({state:'closed',text:'Delivery cerrado por hoy'});
 });
 it('solo calendario de delivery: la línea del delivery se explica sola',()=>{
  expect(serviceHoursIndicator({store:{},delivery:{hours:sahtenDeliveryHours()}},wed('13:00'))).toEqual({opening:null,delivery:{state:'closed',text:'Delivery cerrado · abre hoy a las 18:00'}});
  expect(serviceHoursIndicator({store:{},delivery:{hours:sahtenDeliveryHours()}},wed('19:00')).delivery.text).toBe('Delivery abierto · hasta las 22:00');
 });
 it('delivery pausado por el local: lo dice aunque su horario esté abierto',()=>{
  const m=split();m.delivery.enabled=false;
  expect(serviceHoursIndicator(m,wed('19:00'))).toEqual({opening:{state:'open',text:'Abierto ahora · hasta las 22:00'},delivery:{state:'paused',text:'Delivery pausado por el local'}});
 });
});

describe('aviso del checkout fuera de horario',()=>{
 it('reaperturas distintas: nombra cada servicio, la más próxima primero',()=>{
  const m={store:{openingHours:hours(week(['12:00','15:30']))},delivery:{hours:hours(week(['18:00','22:00']))}};
  for(const source of ['delivery','pickup'])expect(serviceHoursClosedMessage(m,source,wed('16:00'))).toBe('El retiro en local y el delivery están fuera de horario. Delivery: hoy a las 18:00. Retiro: mañana a las 12:00.');
 });
 it('un calendario inválido no se llama «fuera de horario» y no se pierde la vuelta del otro servicio',()=>{
  const m={store:{openingHours:{...sahtenOpeningHours(),timeZone:'No/Existe'}},delivery:{hours:sahtenDeliveryHours()}};
  expect(serviceHoursClosedMessage(m,'delivery',wed('16:00'))).toBe('El retiro en local no está disponible: el local debe revisar su horario. El delivery está fuera de horario. Vuelve hoy a las 18:00.');
  const d={store:{openingHours:sahtenOpeningHours()},delivery:{hours:{...sahtenDeliveryHours(),weekly:[]}}};
  expect(serviceHoursClosedMessage(d,'pickup',wed('16:00'))).toBe('El retiro en local está fuera de horario. Vuelve hoy a las 18:00. El delivery no está disponible: el local debe revisar su horario.');
 });
 it('con retiro y delivery cerrados nombra a los dos y cuándo abre el local',()=>{
  expect(serviceHoursClosedMessage(split(),'delivery',wed('16:00'))).toBe('El retiro en local y el delivery están fuera de horario. Abrimos hoy a las 18:00.');
  expect(serviceHoursClosedMessage(split(),'pickup',wed('23:30'))).toBe('El retiro en local y el delivery están fuera de horario. Retiro: mañana a las 12:00. Delivery: mañana a las 18:00.');
 });
 it('si solo uno está cerrado conserva el mensaje anterior; abierto no hay mensaje',()=>{
  expect(serviceHoursClosedMessage(split(),'delivery',wed('13:00'))).toBe('El delivery está fuera de horario. Vuelve hoy a las 18:00.');
  expect(serviceHoursClosedMessage(split(),'delivery',wed('19:00'))).toBe('');
 });
 it('retiro cerrado con delivery pausado lo dice así',()=>{
  const m=continuous();m.delivery.enabled=false;
  expect(serviceHoursClosedMessage(m,'pickup',wed('23:30'))).toBe('El retiro en local está fuera de horario. Vuelve mañana a las 12:00. El delivery está pausado por el local.');
 });
});

const supabase={url:'https://server.test',storeId:'store-test',anonKey:'public-test-only'};
function pageWithScript(menu,{now,rows}){
 const html='<!doctype html><html><body><header><p class="sahten-shell-status" data-service-status hidden></p></header>'+serviceHoursPageScript(menu)+'</body></html>';
 const calls=[];
 const dom=new JSDOM(html,{url:'https://local.example/catering/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.Date.now=()=>now;w.WebSocket=undefined;w.fetch=async url=>{calls.push(String(url));if(String(url).includes('/rpc/get_store_web_revisions'))return Response.json({},{status:404});if(decodeURIComponent(String(url)).includes('select=updated_at,'))return Response.json([{updated_at:JSON.stringify(rows()),whatsapp_enabled:false}]);const row=rows()[0];return Response.json([{store:{openingHours:row.opening},delivery:{hours:row.delivery??row.legacy}}]);};}});
 return {dom,calls,status:()=>dom.window.document.querySelector('[data-service-status]')};
}

describe('encabezado de las páginas editoriales',()=>{
 it('el script de horarios muestra el estado con el mismo contrato de consulta y lo oculta si el calendario se deshabilita',async()=>{
  let current=sahtenOpeningHours();
  const p=pageWithScript({...split(),supabase},{now:wed('16:00'),rows:()=>[{opening:current,delivery:sahtenDeliveryHours(),legacy:null}]});
  try{
   await vi.waitFor(()=>expect(p.status().hidden).toBe(false));
   expect(p.status().textContent).toBe('Cerrado · abrimos hoy a las 18:00');expect(p.status().dataset.state).toBe('closed');
   await vi.waitFor(()=>expect(p.calls.some(c=>new URL(c).searchParams.get('select')==='store:json->store,delivery:json->delivery')).toBe(true));
   current={...current,enabled:false};
   await vi.waitFor(()=>{p.dom.window.dispatchEvent(new p.dom.window.Event('focus'));expect(p.status().hidden).toBe(true);});expect(p.status().textContent).toBe('');
  }finally{await new Promise(r=>setTimeout(r,50));p.dom.window.close();}
 });
 it('sin calendario publicado el encabezado no muestra nada',async()=>{
  const p=pageWithScript({store:{},delivery:{},supabase},{now:wed('13:00'),rows:()=>[{opening:null,delivery:null,legacy:null}]});
  try{await vi.waitFor(()=>expect(p.calls.length).toBeGreaterThan(0));await new Promise(r=>setTimeout(r,20));expect(p.status().hidden).toBe(true);expect(p.status().textContent).toBe('');}
  finally{await new Promise(r=>setTimeout(r,50));p.dom.window.close();}
 });
 it('la cabecera común trae el lugar del estado y reemplaza la copia anterior del script de horarios',()=>{
  const footer='<footer><div class="footer-main"><nav></nav></div></footer>';
  const page='<!doctype html><html><head><title>Catering</title></head><body><header></header><main><h1>Catering</h1></main><footer></footer><script>var select=\'opening:json->store->openingHours\';/*copia vieja*/</script></body></html>';
  const script=serviceHoursPageScript({...split(),supabase});
  const html=applyEditorialShell(page,{page:'catering',homeFooter:footer,version:'t',cartStorageKey:'k',hoursScript:script});
  const d=new JSDOM(html).window.document;
  expect(d.querySelector('header .sahten-shell-status[data-service-status]').hidden).toBe(true);
  expect(html).not.toContain('copia vieja');
  expect(d.querySelectorAll('script[data-sahten-live-hours]')).toHaveLength(1);
  expect(html).toContain('function serviceHoursIndicator(');
  // Sin script nuevo no se toca lo que ya estaba.
  expect(applyEditorialShell(page,{page:'catering',homeFooter:footer,version:'t',cartStorageKey:'k'})).toContain('copia vieja');
 });
});

function store(menu,{now,editorial=false,hoursScript='',transform=h=>h}){
 let html=transform(buildIndexHtml(menu,{storefront:true}));
 if(editorial)html=applyEditorialShell(html,{page:'pedir',homeFooter:'<footer><div class="footer-main"><nav></nav></div></footer>',version:'t',cartStorageKey:'k',hoursScript});
 const dom=new JSDOM(html,{url:'https://store.test/pedir/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.scrollTo=()=>{};w.Date.now=()=>now;w.fetch=async url=>Response.json(String(url).includes('menu.json')?menu:[]);}});
 return dom;
}
const storeMenu=extra=>({version:1,config:{enabled:true,showPrices:true,categories:['Platos']},store:{name:'Prueba',currency:{symbol:'$',locale:'es-AR'}},products:[{id:'p',name:'Plato',price:12000,category:'Platos'}],payments:{methods:{efectivo:true}},delivery:{},site:{enabled:true,orderPage:true,order:['menu']},...extra});

describe('carta y tienda',()=>{
 it('la tienda sin cabecera editorial muestra el local y el delivery al comienzo de la carta',async()=>{
  const dom=store(storeMenu(continuous()),{now:wed('22:30')}),d=dom.window.document;
  try{
   await vi.waitFor(()=>expect(d.getElementById('catalog-service-status').hidden).toBe(false));
   expect([...d.querySelectorAll('#catalog-service-status .service-status-line')].map(e=>[e.dataset.state,e.textContent])).toEqual([['open','Abierto ahora · hasta las 23:00'],['closed','Delivery cerrado por hoy']]);
  }finally{dom.window.close();}
 });
 it('en /pedir/ editorial el local va en el encabezado y la carta solo agrega el delivery cuando difiere',async()=>{
  const dom=store(storeMenu(continuous()),{now:wed('22:30'),editorial:true}),d=dom.window.document;
  try{
   await vi.waitFor(()=>expect(d.querySelector('[data-store-status]').hidden).toBe(false));
   expect(d.querySelector('[data-store-status]').textContent).toBe('Abierto ahora · hasta las 23:00');
   expect(d.querySelector('[data-service-status]')).toBeNull();
   expect(d.getElementById('catalog-service-status').textContent).toBe('Delivery cerrado por hoy');
  }finally{dom.window.close();}
 });
 it('sin calendario la tienda no muestra indicador; con delivery pausado lo dice',async()=>{
  const dom=store(storeMenu({}),{now:wed('13:00'),editorial:true}),d=dom.window.document;
  try{
   await vi.waitFor(()=>expect(dom.window.__menu()).toBeTruthy());await vi.waitFor(()=>expect(d.querySelector('#grid').textContent).toContain('Plato'));
   expect(d.querySelector('[data-store-status]').hidden).toBe(true);expect(d.getElementById('catalog-service-status').hidden).toBe(true);
  }finally{dom.window.close();}
  const paused=store(storeMenu({...continuous(),delivery:{...continuous().delivery,enabled:false}}),{now:wed('15:00')}),p=paused.window.document;
  try{
   await vi.waitFor(()=>expect(p.getElementById('catalog-service-status').hidden).toBe(false));
   expect(p.getElementById('catalog-service-status').textContent).toBe('Abierto ahora · hasta las 23:00Delivery pausado por el local');
  }finally{paused.window.close();}
 });
 it('/pedir/ como en el deploy real (con el script de horarios): un solo estado en el encabezado, completado por la tienda',async()=>{
  const menu=storeMenu({...continuous(),supabase});
  const dom=store(menu,{now:wed('22:30'),editorial:true,hoursScript:serviceHoursPageScript(menu)}),d=dom.window.document;
  try{
   expect(d.querySelectorAll('script:not([src])').length).toBeGreaterThan(0);
   expect([...d.querySelectorAll('script:not([src])')].some(s=>s.textContent.includes('function paintStatus('))).toBe(true);
   await vi.waitFor(()=>expect(d.querySelector('[data-store-status]').hidden).toBe(false));
   expect(d.querySelectorAll('.sahten-shell-status')).toHaveLength(1);expect(d.querySelector('[data-service-status]')).toBeNull();
   expect(d.querySelector('[data-store-status]').textContent).toBe('Abierto ahora · hasta las 23:00');
   expect(d.getElementById('catalog-service-status').textContent).toBe('Delivery cerrado por hoy');
  }finally{await new Promise(r=>setTimeout(r,50));dom.window.close();}
 });
 it('si el indicador falla, la carta se arma igual y el estado queda oculto',async()=>{
  const broken=h=>h.replace('function serviceHoursIndicator(','function serviceHoursIndicator(){throw new Error("falla de prueba")}\nfunction serviceHoursIndicatorOriginal(');
  const dom=store(storeMenu(continuous()),{now:wed('15:00'),editorial:true,transform:broken}),d=dom.window.document;
  try{
   await vi.waitFor(()=>expect(d.querySelector('#grid').textContent).toContain('Plato'));
   expect(d.querySelector('[data-store-status]').hidden).toBe(true);expect(d.getElementById('catalog-service-status').hidden).toBe(true);
   expect(d.querySelector('button.add, [data-inc]')).toBeTruthy();
  }finally{dom.window.close();}
 });
 it('el recuadro de delivery fuera de horario usa el mismo formato de fecha que el indicador',async()=>{
  const dom=store(storeMenu({...split(),delivery:{...split().delivery,enabled:true}}),{now:wed('16:00')}),d=dom.window.document,w=dom.window;
  try{
   await vi.waitFor(()=>expect(d.querySelector('[data-inc]')).toBeTruthy());
   d.querySelector('[data-inc]').click();w.openCart();d.querySelector('#cart-next').click();
   const box=[...d.querySelectorAll('#sheet .note.err')].map(e=>e.textContent).join(' ');
   expect(box).toContain('El delivery está fuera de horario. Vuelve hoy a las 18:00.');expect(box).not.toContain('Volvemos');
  }finally{dom.window.close();}
 });
});
