// _posToast como un aviso más de la pila de sahtenToast.
import { beforeAll, describe, expect, it } from 'vitest';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';

describe('_posToast (Mostrador) usa la pila de sahtenToast', () => {
  beforeAll(() => buildTestBundle(), 120000);
  it('va a #sahten-toasts (role="status"), sin posición propia, con el mismo texto, tilde y 2,8 s', async () => {
    const { window: w } = await openApp();
    loadRawDemo(w); w.showPanel('mostrador');
    const d = w.document;
    d.getElementById('sahten-toasts')?.remove();
    const out = w._posToast('Cliente "Ana & Co" creado y asignado');
    expect(out).toBeUndefined();                                          // sin valor de retorno, como antes
    const host = d.getElementById('sahten-toasts');
    expect(host.getAttribute('role')).toBe('status');
    expect(host.getAttribute('aria-live')).toBe('polite');
    const t = host.querySelector('.st-toast');
    expect(t.classList.contains('pos')).toBe(true);
    expect(t.textContent).toBe('Cliente "Ana & Co" creado y asignado');  // texto literal (no HTML)
    expect(t.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    expect(t.getAttribute('style')).toBeNull();
    // Ningún aviso suelto fuera de la pila (el de antes iba fijo a 30 px del borde, encima de la barra).
    expect([...d.body.children].filter(n => n !== host && /position:\s*fixed/.test(n.getAttribute('style') || '') && /bottom:\s*30px/.test(n.getAttribute('style') || ''))).toHaveLength(0);
    await new Promise(r => setTimeout(r, 2700));
    expect(t.classList.contains('out')).toBe(false);
    await new Promise(r => setTimeout(r, 200));
    expect(t.classList.contains('out')).toBe(true);
    w.close();
  }, 60000);
  it('agregar un producto sigue marcando la tarjeta y anunciando el pedido (sin aviso nuevo)', async () => {
    const { window: w } = await openApp();
    loadRawDemo(w); w.showPanel('mostrador');
    const d = w.document;
    d.querySelector('.most-product-add').click();
    expect(d.getElementById('most-cart-announcement').textContent).toMatch(/^Producto agregado\. 1 en el pedido\.$/);
    w.close();
  }, 60000);
});
