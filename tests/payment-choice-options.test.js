import {describe,it,expect} from 'vitest';
import {JSDOM} from 'jsdom';
import {paymentChoiceHtml,paymentChoiceKeydown} from '../src/ui/payment-choice.js';

// Acción 7 de UX: un solo selector de pago en la tienda web (rama no compacta de paymentChoiceHtml).
const ALL=['efectivo','transferencia','mercadopago'];
const render=args=>{const dom=new JSDOM('<!doctype html><body>'+paymentChoiceHtml(args)+'</body>');return {dom,d:dom.window.document};};
const opts=d=>[...d.querySelectorAll('[data-payment-choice]')];

describe('selector de pago de la tienda web',()=>{
 it('un solo grupo, una opción por medio habilitado, en el orden Efectivo, Transferencia, Mercado Pago',()=>{
  const {dom,d}=render({methods:['mercadopago','transferencia','efectivo'],selected:'transferencia',percent:10});
  try{
   expect(d.querySelectorAll('fieldset')).toHaveLength(1);
   expect(d.querySelectorAll('[role=radiogroup]')).toHaveLength(1);
   expect(opts(d).map(o=>o.dataset.paymentChoice)).toEqual(ALL);
   // Hermanas entre sí: el mismo padre para todas las opciones.
   expect(new Set(opts(d).map(o=>o.parentElement)).size).toBe(1);
   expect(opts(d).map(o=>o.querySelector('strong').textContent)).toEqual(['Efectivo','Transferencia','Mercado Pago']);
  }finally{dom.window.close();}
 });
 it('semántica de radios: uno marcado, foco itinerante y un solo nombre accesible «Forma de pago»',()=>{
  const {dom,d}=render({methods:ALL,selected:'mercadopago',percent:10});
  try{
   const group=d.querySelector('[role=radiogroup]');
   expect(group.tagName).toBe('FIELDSET');expect(group.querySelector('legend').textContent).toBe('Forma de pago');
   expect(d.querySelectorAll('[aria-label],[aria-labelledby],[role=group]')).toHaveLength(0);
   const radios=opts(d);
   radios.forEach(r=>{expect(r.getAttribute('role')).toBe('radio');expect(r.hasAttribute('aria-pressed')).toBe(false);expect(r.tagName).toBe('BUTTON');expect(r.type).toBe('button');});
   expect(radios.map(r=>r.getAttribute('aria-checked'))).toEqual(['false','false','true']);
   expect(radios.map(r=>r.getAttribute('tabindex'))).toEqual(['-1','-1','0']);
   expect(radios.map(r=>r.classList.contains('is-selected'))).toEqual([false,false,true]);
   // id estable por medio: la tienda devuelve el foco por id al rearmar la hoja.
   expect(radios.map(r=>r.id)).toEqual(['payment-choice-efectivo','payment-choice-transferencia','payment-choice-mercadopago']);
   expect(radios.map(r=>r.querySelector('.payment-choice-check').textContent)).toEqual(['','','✓']);
  }finally{dom.window.close();}
  const none=render({methods:ALL,selected:'',percent:0});
  try{expect(opts(none.d).map(r=>r.getAttribute('tabindex'))).toEqual(['0','-1','-1']);expect(none.d.querySelector('[aria-checked=true]')).toBeNull();}finally{none.dom.window.close();}
 });
 it('cada opción muestra su importe y el chip con el porcentaje real solo en efectivo y transferencia',()=>{
  const amounts={efectivo:'$31.905',transferencia:'$31.905',mercadopago:'$35.450'};
  const {dom,d}=render({methods:ALL,selected:'efectivo',percent:15,amounts});
  try{
   expect(opts(d).map(o=>o.querySelector('.payment-choice-amount').textContent)).toEqual(['$31.905','$31.905','$35.450']);
   expect(opts(d).map(o=>o.querySelector('.payment-choice-badge')?.textContent||null)).toEqual(['15 % de descuento','15 % de descuento',null]);
   // Contrato de refreshTotals: .payment-choice[data-payment-choice] con un hijo .payment-choice-amount.
   expect(d.querySelectorAll('.payment-choice[data-payment-choice] .payment-choice-amount')).toHaveLength(3);
  }finally{dom.window.close();}
  const off=render({methods:ALL,selected:'efectivo',percent:0,amounts});
  try{expect(off.d.querySelector('.payment-choice-badge')).toBeNull();expect(off.d.querySelector('.payment-choice-hint')).toBeNull();expect(opts(off.d)).toHaveLength(3);expect(off.d.querySelectorAll('[role=radio]')).toHaveLength(3);}finally{off.dom.window.close();}
 });
 it('con un solo medio habilitado lo muestra como dato, no como un control clicable',()=>{
  const {dom,d}=render({methods:['efectivo'],selected:'efectivo',percent:10,amounts:{efectivo:'$9.000'}});
  try{
   const only=opts(d);expect(only).toHaveLength(1);
   expect(only[0].tagName).not.toBe('BUTTON');expect(only[0].hasAttribute('role')).toBe(false);expect(only[0].hasAttribute('tabindex')).toBe(false);
   expect(d.querySelector('button,input,[role=radio],[role=radiogroup],[aria-pressed]')).toBeNull();
   expect(only[0].querySelector('strong').textContent).toBe('Pagás con efectivo');
   expect(only[0].querySelector('.payment-choice-amount').textContent).toBe('$9.000');
   expect(only[0].querySelector('.payment-choice-badge').textContent).toBe('10 % de descuento');
   expect(only[0].classList.contains('payment-choice')).toBe(true);
  }finally{dom.window.close();}
  const mp=render({methods:['mercadopago'],selected:'mercadopago',percent:10,amounts:{mercadopago:'$10.000'}});
  try{expect(mp.d.querySelector('strong').textContent).toBe('Pagás con Mercado Pago');expect(mp.d.querySelector('.payment-choice-badge')).toBeNull();expect(mp.d.querySelector('.payment-choice-hint')).toBeNull();}finally{mp.dom.window.close();}
 });
 it('la ayuda nombra solo los medios con beneficio que están habilitados',()=>{
  const hint=methods=>{const {dom,d}=render({methods,selected:methods[0],percent:10});try{return d.querySelector('.payment-choice-hint')?.textContent||null;}finally{dom.window.close();}};
  expect(hint(ALL)).toBe('10 % sobre los productos con efectivo o transferencia. El envío no tiene descuento. No acumulable con otros descuentos de la orden: se aplica el mayor.');
  expect(hint(['efectivo','mercadopago'])).toMatch(/^10 % sobre los productos con efectivo\. /);
  expect(hint(['transferencia','mercadopago'])).toMatch(/^10 % sobre los productos con transferencia\. /);
  expect(hint(['efectivo'])).toMatch(/^10 % sobre los productos con efectivo\. /);
  expect(hint(['mercadopago'])).toBeNull();
 });
 it('las flechas, Inicio y Fin mueven el foco y eligen con un solo clic por opción',()=>{
  const {dom,d}=render({methods:ALL,selected:'efectivo',percent:10});
  try{
   const w=dom.window,clicks=[];d.addEventListener('keydown',paymentChoiceKeydown);
   opts(d).forEach(o=>o.addEventListener('click',function(){clicks.push(this.dataset.paymentChoice);}));
   const press=key=>d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
   d.querySelector('[data-payment-choice=efectivo]').focus();
   press('ArrowRight');expect(d.activeElement.dataset.paymentChoice).toBe('transferencia');
   press('ArrowDown');expect(d.activeElement.dataset.paymentChoice).toBe('mercadopago');
   press('ArrowRight');expect(d.activeElement.dataset.paymentChoice).toBe('efectivo');
   press('ArrowLeft');expect(d.activeElement.dataset.paymentChoice).toBe('mercadopago');
   press('Home');expect(d.activeElement.dataset.paymentChoice).toBe('efectivo');
   press('End');expect(d.activeElement.dataset.paymentChoice).toBe('mercadopago');
   expect(clicks).toEqual(['transferencia','mercadopago','efectivo','mercadopago','efectivo','mercadopago']);
   press('a');press('Enter');expect(clicks).toHaveLength(6);
  }finally{dom.window.close();}
 });
});
