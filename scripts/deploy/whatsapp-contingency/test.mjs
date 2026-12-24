import {readFileSync} from 'node:fs';
import path from 'node:path';
import {strict as assert} from 'node:assert';
import {JSDOM,VirtualConsole} from 'jsdom';
const dir=process.argv[2];if(!dir)throw new Error('usage: node test.mjs <staged directory>');
const html=readFileSync(path.join(dir,'pedir/index.html'),'utf8'),menu=JSON.parse(readFileSync(path.join(dir,'menu.json'),'utf8'));
async function open(date){
 const req=[],err=[],opened=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>err.push(e.message));
 const dom=new JSDOM(html,{url:'https://preview.invalid/pedir/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.Date.now=()=>Date.parse(date);w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.fetch=(u)=>{req.push(u);if(u==='menu.json')return Promise.resolve({ok:true,json:async()=>structuredClone(menu)});return Promise.reject(new Error('network denied'));};
  w.open=(u)=>opened.push(u);
 }});
 await new Promise(r=>setTimeout(r,100));return {dom,doc:dom.window.document,req,err,opened,w:dom.window};
}
function field(d,id,v){const e=d.doc.getElementById(id);assert(e,id);e.value=v;e.dispatchEvent(new d.w.Event('input',{bubbles:true}));}
function click(d,s){const el=d.doc.querySelector(s);assert(el,s);el.click();}
function message(d){return new URL(d.doc.querySelector('#wa-contingency-send').href).searchParams.get('text');}
let d=await open('2026-12-24T00:30:00Z');
assert.equal(d.doc.querySelectorAll('#grid .card').length,41);assert.equal(d.doc.querySelector('#grid [data-inc="kibbe_peq"]'),null);assert.match(d.doc.querySelector('#contingency-notice').textContent,/15 de enero/);assert(d.doc.querySelector('.contingency-dismiss'));click(d,'.contingency-dismiss');assert(d.doc.querySelector('#contingency-notice').hidden);
click(d,'#grid [data-inc="shawarma_mixto"]');click(d,'#grid [data-inc="hummus"]');click(d,'#side-next');assert(!d.doc.querySelector('#wa-contingency-send').hasAttribute('href'));
click(d,'[data-type="delivery"]');field(d,'f-addr','Calle de ejemplo 123, Vicente López');field(d,'f-floor','2');field(d,'f-apartment','B');field(d,'f-reference','Timbre a la derecha');field(d,'f-name','Cliente de ejemplo');field(d,'f-phone','11 0000-0000');click(d,'[data-payment-choice="efectivo"]');field(d,'f-cash','50000');field(d,'f-notes','Sin cebolla');
let m=message(d);assert(m.startsWith('*PEDIDO SAHTEN*\n¡Hola!'));assert.match(m,/Shawarma Mixto.*\$16\.100/);assert.match(m,/Hummus.*\$9\.900/);assert.match(m,/Total productos:\* \$26\.000 \+ envío a confirmar/);assert.match(m,/Depto B/);assert.match(m,/Entrego \$50\.000/);assert.match(m,/Vuelto a confirmar/);assert.match(m,/Sin cebolla/);
assert.match(d.doc.querySelector('#wa-contingency-send').href,/^https:\/\/wa\.me\/5491123937295\?text=/);assert(!d.doc.querySelector('[data-payment-choice="mercadopago"]'));
click(d,'[data-type="pickup"]');m=message(d);assert.match(m,/Vuelto estimado: \$24\.000/);assert(!m.includes('Calle de ejemplo'));click(d,'[data-payment-choice="transferencia"]');m=message(d);assert.match(m,/Transferencia bancaria/);assert(d.doc.querySelector('#contingency-notice').hidden);assert(!m.includes('Entrego'));assert.deepEqual(d.req,['menu.json']);assert.deepEqual(d.opened,[]);assert.deepEqual(d.err,[]);d.dom.window.close();
d=await open('2026-12-24T15:00:00Z');assert.equal(d.doc.querySelectorAll('#grid .card').length,42);assert(d.doc.querySelector('#grid [data-inc="kibbe_peq"]'));assert.deepEqual(d.req,['menu.json']);d.dom.window.close();
d=await open('2027-01-16T15:00:00Z');assert.equal(d.doc.querySelectorAll('#grid .card').length,42);assert(!d.doc.querySelector('#contingency-notice').textContent.includes('15 de enero'));assert.deepEqual(d.req,['menu.json']);d.dom.window.close();
console.log('WhatsApp contingency: 3 date boundaries, delivery/pickup, cash/transfer, full message, no Supabase requests or order submission passed.');
