// Pila de avisos acotada en pantallas angostas (sahtenToast) y _posToast como un aviso más de esa pila.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { sahtenToast } from '../src/ui/dialog.js';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';

const win = narrow => {
  const { window: w } = new JSDOM('<!doctype html><body></body>');
  w.matchMedia = q => ({ matches: q === '(max-width: 900px)' ? narrow : false, media: q, addListener() {}, removeListener() {} });
  return w;
};
const live = w => [...w.document.querySelectorAll('#sahten-toasts .st-toast')].filter(t => !t.classList.contains('out')).map(t => t.textContent);

describe('sahtenToast: pila acotada', () => {
  afterEach(() => vi.useRealTimers());
  it('hasta 900 px se ven como mucho los 2 avisos más nuevos; el anterior se retira con el desvanecido', () => {
    vi.useFakeTimers(); const w = win(true);
    const r = ['uno', 'dos', 'tres'].map(m => sahtenToast(m, { w }));
    expect(r.every(t => t && t.classList.contains('st-toast'))).toBe(true);  // mismo retorno: el elemento del aviso
    expect(live(w)).toEqual(['dos', 'tres']);
    expect(r[0].classList.contains('out')).toBe(true);
    vi.advanceTimersByTime(250);
    expect(w.document.querySelectorAll('#sahten-toasts .st-toast')).toHaveLength(2);
    sahtenToast('cuatro', { w });
    expect(live(w)).toEqual(['tres', 'cuatro']);
  });
  it('la duración de cada aviso no cambia (4,2 s por defecto, o la pedida)', () => {
    vi.useFakeTimers(); const w = win(true);
    const a = sahtenToast('a', { w }); const b = sahtenToast('b', { w, ms: 1000 });
    vi.advanceTimersByTime(999); expect(b.classList.contains('out')).toBe(false);
    vi.advanceTimersByTime(1); expect(b.classList.contains('out')).toBe(true);
    vi.advanceTimersByTime(4199 - 1000); expect(a.classList.contains('out')).toBe(false);
    vi.advanceTimersByTime(1); expect(a.classList.contains('out')).toBe(true);
  });
  it('en la computadora (más de 900 px) la pila no se acota, como antes', () => {
    const w = win(false);
    ['uno', 'dos', 'tres'].forEach(m => sahtenToast(m, { w }));
    expect(live(w)).toEqual(['uno', 'dos', 'tres']);
  });
  it('en Mostrador con el pedido en panel (data-order-layout="overlay") también se acota, aunque la ventana pase de 900 px', () => {
    const w = win(false); const ds = w.document.documentElement.dataset;
    ds.orderLayout = 'overlay'; ds.currentPanel = 'mostrador';
    ['uno', 'dos', 'tres'].forEach(m => sahtenToast(m, { w }));
    expect(live(w)).toEqual(['dos', 'tres']);
    ds.orderLayout = 'columns';
    ['cuatro', 'cinco'].forEach(m => sahtenToast(m, { w }));
    expect(live(w)).toEqual(['dos', 'tres', 'cuatro', 'cinco']);
  });
  it('a 901 px fuera de Mostrador (Inicio, Stock, Ajustes) se ven 3 aunque .main dé «overlay»; en Mostrador con panel, 2', () => {
    const w = win(false); const ds = w.document.documentElement.dataset;
    ds.orderLayout = 'overlay';                 // workspace.js lo pone por el ancho de .main en todas las secciones
    for (const panel of ['dashboard', 'stock', 'config']) {
      ds.currentPanel = panel; w.document.getElementById('sahten-toasts')?.remove();
      ['uno', 'dos', 'tres'].forEach(m => sahtenToast(m, { w }));
      expect(live(w)).toEqual(['uno', 'dos', 'tres']);
    }
    ds.currentPanel = 'mostrador'; w.document.getElementById('sahten-toasts')?.remove();
    ['uno', 'dos', 'tres'].forEach(m => sahtenToast(m, { w }));
    expect(live(w)).toEqual(['dos', 'tres']);
  });
  it('un aviso de error no se retira antes de tiempo: con 2 avisos después sigue visible sus 4,2 s; se retira el más viejo que no es error', () => {
    vi.useFakeTimers(); const w = win(true);
    const e = sahtenToast('No se pudo sincronizar', { kind: 'error', w });
    vi.advanceTimersByTime(400); const p1 = sahtenToast('Guardado uno', { kind: 'pos', ms: 2800, w });
    vi.advanceTimersByTime(400); sahtenToast('Guardado dos', { kind: 'pos', ms: 2800, w });
    expect(live(w)).toEqual(['No se pudo sincronizar', 'Guardado dos']);
    expect(p1.classList.contains('out')).toBe(true);
    vi.advanceTimersByTime(4199 - 800); expect(e.classList.contains('out')).toBe(false);
    vi.advanceTimersByTime(1); expect(e.classList.contains('out')).toBe(true);
  });
  it('tres errores seguidos se ven los tres; un aviso nuevo nunca se retira al llegar', () => {
    vi.useFakeTimers(); const w = win(true);
    ['e1', 'e2', 'e3'].forEach(m => sahtenToast(m, { kind: 'error', w }));
    expect(live(w)).toEqual(['e1', 'e2', 'e3']);
    sahtenToast('info', { w });
    expect(live(w)).toEqual(['e1', 'e2', 'e3', 'info']);
    sahtenToast('info dos', { w });              // el «info» anterior sí se retira: es el más viejo que no es error
    expect(live(w)).toEqual(['e1', 'e2', 'e3', 'info dos']);
  });
  it('sin matchMedia (entornos viejos) no se acota ni falla', () => {
    const { window: w } = new JSDOM('<!doctype html><body></body>'); delete w.matchMedia;
    ['uno', 'dos', 'tres'].forEach(m => sahtenToast(m, { w }));
    expect(live(w)).toEqual(['uno', 'dos', 'tres']);
  });
});

describe('_posToast (Mostrador) usa la pila de sahtenToast', () => {
  beforeAll(() => buildTestBundle(), 120000);
  it('va a #sahten-toasts (role="status"), sin posición propia, con el mismo texto, tilde y 2,8 s', async () => {
    const { window: w } = await openApp();
    loadRawDemo(w); w.showPanel('mostrador');
    const d = w.document;
    d.getElementById('sahten-toasts')?.remove();
    const out = w._posToast('Cliente "Ana <b>Co</b>" creado y asignado');
    expect(out).toBeUndefined();                                          // sin valor de retorno, como antes
    const host = d.getElementById('sahten-toasts');
    expect(host.getAttribute('role')).toBe('status');
    expect(host.getAttribute('aria-live')).toBe('polite');
    const t = host.querySelector('.st-toast');
    expect(t.classList.contains('pos')).toBe(true);
    expect(t.textContent).toBe('Cliente "Ana <b>Co</b>" creado y asignado');  // texto literal (no HTML)
    expect(t.querySelector('b')).toBeNull();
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
  it('sin sahtenToast, _posToast sigue mostrando su aviso de siempre (role="status")', async () => {
    const { window: w } = await openApp();
    loadRawDemo(w); w.showPanel('mostrador');
    const d = w.document;
    d.getElementById('sahten-toasts')?.remove();
    const before = new Set(d.body.children);
    delete w.sahtenToast;
    w._posToast('Pedido guardado');
    const added = [...d.body.children].filter(n => !before.has(n) && n.getAttribute('role') === 'status');
    expect(added).toHaveLength(1);
    expect(added[0].textContent.trim()).toBe('Pedido guardado');
    expect(d.getElementById('sahten-toasts')).toBeNull();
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
