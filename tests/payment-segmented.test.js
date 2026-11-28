import {it,expect} from 'vitest';
import {JSDOM} from 'jsdom';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {paymentChoiceHtml} from '../src/ui/payment-choice.js';
// Acción 7 de UX: la tienda web usa UN grupo de radios (una opción por medio); el Mostrador (compact) no cambia.
it('la tienda web elige con un solo grupo de radios y el Mostrador no duplica medios',()=>{
 const dom=new JSDOM(paymentChoiceHtml({methods:['efectivo','transferencia','mercadopago'],selected:'efectivo',percent:10}));
 try{const d=dom.window.document;const groups=d.querySelectorAll('[role=radiogroup]');expect(groups).toHaveLength(1);
  const radios=[...groups[0].querySelectorAll('[role=radio]')];expect(radios.map(r=>r.dataset.paymentChoice)).toEqual(['efectivo','transferencia','mercadopago']);
  expect(radios.filter(r=>r.getAttribute('aria-checked')==='true').map(r=>r.dataset.paymentChoice)).toEqual(['efectivo']);
  expect(d.querySelector('.payment-choice-direct')).toBeNull();expect(d.querySelector('[aria-pressed]')).toBeNull();expect(d.querySelectorAll('input[type=radio]')).toHaveLength(0);
 const compact=new JSDOM(paymentChoiceHtml({methods:['efectivo','transferencia','qr'],selected:'qr',compact:true}));try{expect(compact.window.document.querySelector('[role=radiogroup]')).toBeNull();expect(compact.window.document.querySelector('[role=radio]')).toBeNull();expect(compact.window.document.querySelectorAll('[data-payment-choice]')).toHaveLength(3);}finally{compact.window.close();}
 }finally{dom.window.close();}
});
it('la rama compacta del Mostrador devuelve exactamente el mismo HTML que antes de la acción 7',()=>{
 const {cases}=JSON.parse(readFileSync(new URL('./fixtures/payment-choice-compact-base.json',import.meta.url),'utf8'));
 expect(cases.length).toBeGreaterThan(100);
 const changed=cases.filter(c=>createHash('sha256').update(paymentChoiceHtml(c.args)).digest('hex')!==c.sha256);
 expect(changed.map(c=>JSON.stringify(c.args))).toEqual([]);
});
