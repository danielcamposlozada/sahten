// Acción 12 de la auditoría de UX: un solo aviso de «costos por revisar» arriba de la tabla de Productos,
// con «Ver cuáles» / «Ver todos», una marca discreta por fila y nada repetido en Rentabilidad › Productos.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';

beforeAll(async () => { await buildTestBundle(); }, 120000);

async function demoApp() {
  const a = await openApp(); const w = a.window;
  loadRawDemo(w);
  w.showPanel('productos'); w.renderProductos();
  return a;
}
const verify = (w, n) => { w.PRODUCTS.slice(0, n).forEach(p => { p.pricingPolicies = { mostrador: { variableCost: 1000, fixedCost: 500 } }; }); w.renderProductos(); };
const root = w => w.document.getElementById('product-profitability');
const unverifiedRows = w => [...root(w).querySelectorAll('tbody tr[data-cost-unverified]')];

describe('aviso único de costos por revisar', () => {
  it('Productos: una sola línea con N en plural, sin el texto repetido por fila ni el pie «producto(s)»', async () => {
    const a = await demoApp(); const w = a.window; const r = root(w);
    const n = unverifiedRows(w).length;
    expect(n).toBeGreaterThan(1);
    const notices = r.querySelectorAll('[data-cost-notice]');
    expect(notices.length).toBe(1);
    expect(notices[0].textContent).toContain(n + ' productos con costos por revisar');
    expect(notices[0].textContent).toContain('sus márgenes son orientativos');
    // el aviso va antes de la tabla
    expect(notices[0].compareDocumentPosition(r.querySelector('table')) & w.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(r.querySelector('tbody').textContent).not.toContain('Costos por revisar');
    expect(r.querySelector('.local-profit-disclaimer').textContent).not.toMatch(/producto\(s\)|no verificados/);
    w.close();
  }, 60000);

  it('cada fila sin costo verificado tiene una marca con nombre accesible; las verificadas no', async () => {
    const a = await demoApp(); const w = a.window;
    verify(w, 1);
    const r = root(w);
    const rows = [...r.querySelectorAll('tbody tr')];
    for (const tr of rows) {
      const mark = tr.querySelector('.local-cost-mark');
      if (tr.hasAttribute('data-cost-unverified')) {
        expect(mark).not.toBeNull();
        expect(mark.getAttribute('role')).toBe('img');
        expect(mark.getAttribute('aria-label')).toBe('Costos por revisar');
        expect(mark.textContent).toBe('');
      } else expect(mark).toBeNull();
    }
    expect(rows.some(tr => !tr.hasAttribute('data-cost-unverified'))).toBe(true);
    expect(r.querySelectorAll('tbody .local-cost-mark[aria-label="Costos por revisar"]').length).toBe(rows.length - 1);
    w.close();
  }, 60000);

  it('con 1 producto sin verificar el aviso va en singular', async () => {
    const a = await demoApp(); const w = a.window;
    const total = w.PRODUCTS.length;
    verify(w, total);
    // dejar exactamente uno sin verificar entre los que aparecen en la tabla
    const shown = [...root(w).querySelectorAll('tbody tr strong:first-child')].map(e => e.textContent);
    const p = w.PRODUCTS.find(x => x.name === shown[0]); delete p.pricingPolicies; w.renderProductos();
    const notice = root(w).querySelector('[data-cost-notice]');
    expect(unverifiedRows(w).length).toBe(1);
    expect(notice.textContent).toContain('1 producto con costos por revisar');
    expect(notice.textContent).not.toContain('1 productos');
    w.close();
  }, 60000);

  it('con 0 productos sin verificar no hay aviso ni marcas', async () => {
    const a = await demoApp(); const w = a.window;
    verify(w, w.PRODUCTS.length);
    const r = root(w);
    expect(r.querySelector('[data-cost-notice]')).toBeNull();
    expect(r.querySelector('.local-cost-mark')).toBeNull();
    expect(r.textContent).not.toMatch(/0 producto/);
    w.close();
  }, 60000);

  it('«Ver cuáles» deja solo las filas sin verificar y «Ver todos» lo deshace; el foco queda en el botón', async () => {
    const a = await demoApp(); const w = a.window, d = w.document;
    verify(w, 2);
    const all = root(w).querySelectorAll('tbody tr').length, n = unverifiedRows(w).length;
    expect(all).toBeGreaterThan(n);
    let btn = root(w).querySelector('[data-cost-filter]');
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.textContent).toBe('Ver cuáles');
    expect(d.getElementById(btn.getAttribute('aria-controls'))?.tagName).toBe('TBODY');
    btn.click();
    btn = root(w).querySelector('[data-cost-filter]');
    expect(btn.textContent).toBe('Ver todos');
    expect(d.activeElement).toBe(btn);
    const visibleRows = [...root(w).querySelectorAll('tbody tr')].filter(tr => !tr.hidden);
    expect(visibleRows.length).toBe(n);
    expect(visibleRows.every(tr => tr.hasAttribute('data-cost-unverified'))).toBe(true);
    // un re-render (por ejemplo al editar) conserva el filtro
    w.renderProductos();
    expect([...root(w).querySelectorAll('tbody tr')].filter(tr => !tr.hidden).length).toBe(n);
    root(w).querySelector('[data-cost-filter]').click();
    expect(root(w).querySelector('[data-cost-filter]').textContent).toBe('Ver cuáles');
    expect([...root(w).querySelectorAll('tbody tr')].filter(tr => !tr.hidden).length).toBe(all);
    w.close();
  }, 60000);

  it('si se verifican todos con el filtro puesto, el filtro se apaga y se ven todas las filas', async () => {
    const a = await demoApp(); const w = a.window;
    verify(w, 1);
    root(w).querySelector('[data-cost-filter]').click();
    verify(w, w.PRODUCTS.length);
    expect([...root(w).querySelectorAll('tbody tr')].every(tr => !tr.hidden)).toBe(true);
    w.close();
  }, 60000);

  it('abrir Rentabilidad › Productos no apaga el filtro de Productos: con recalcAll, «Ver todos» vuelve a la tabla completa de un toque', async () => {
    const a = await demoApp(); const w = a.window, d = w.document;
    verify(w, 2);
    const all = root(w).querySelectorAll('tbody tr').length, n = unverifiedRows(w).length;
    d.querySelector('.sidebar [data-panel="rentabilidad"]').click();
    d.querySelector('#panel-rentabilidad [data-local-tab="productos"]').click();
    expect(d.getElementById('rentabilidad-productos-table')).not.toBeNull();
    d.querySelector('.sidebar [data-panel="productos"]').click();
    root(w).querySelector('[data-cost-filter]').click();
    w.recalcAll();
    const shown = () => [...root(w).querySelectorAll('tbody tr')].filter(tr => !tr.hidden).length;
    const label = () => root(w).querySelector('[data-cost-filter]').textContent;
    // tras recalcAll (que también redibuja Rentabilidad) botón y filas siguen sincronizados
    expect(label()).toBe('Ver todos');
    expect(shown()).toBe(n);
    root(w).querySelector('[data-cost-filter]').click();
    expect(label()).toBe('Ver cuáles');
    expect(shown()).toBe(all);
    w.close();
  }, 60000);

  it('al salir de Productos y volver a entrar, el filtro se apaga', async () => {
    const a = await demoApp(); const w = a.window, d = w.document;
    verify(w, 2);
    const all = root(w).querySelectorAll('tbody tr').length;
    root(w).querySelector('[data-cost-filter]').click();
    expect([...root(w).querySelectorAll('tbody tr')].filter(tr => !tr.hidden).length).toBeLessThan(all);
    d.querySelector('.sidebar [data-panel="stock"]').click();
    d.querySelector('.sidebar [data-panel="productos"]').click();
    expect(root(w).querySelector('[data-cost-filter]').textContent).toBe('Ver cuáles');
    expect([...root(w).querySelectorAll('tbody tr')].filter(tr => !tr.hidden).length).toBe(all);
    w.close();
  }, 60000);

  it('con el filtro activo el encabezado dice «N de M productos» y vuelve a «M productos» al desactivarlo; el botón cambia de nombre sin aria-pressed', async () => {
    const a = await demoApp(); const w = a.window;
    verify(w, 2);
    const all = root(w).querySelectorAll('tbody tr').length, n = unverifiedRows(w).length;
    const count = () => root(w).querySelector('.local-products-count').textContent;
    expect(count()).toBe(all + ' productos');
    expect(root(w).querySelector('[data-cost-filter]').hasAttribute('aria-pressed')).toBe(false);
    root(w).querySelector('[data-cost-filter]').click();
    expect(count()).toBe(n + ' de ' + all + ' productos');
    expect(root(w).querySelector('[data-cost-filter]').hasAttribute('aria-pressed')).toBe(false);
    root(w).querySelector('[data-cost-filter]').click();
    expect(count()).toBe(all + ' productos');
    w.close();
  }, 60000);

  it('si todas las filas de la tabla están sin verificar, hay aviso pero no «Ver cuáles» (no habría nada que ocultar)', async () => {
    const a = await demoApp(); const w = a.window;
    const all = root(w).querySelectorAll('tbody tr').length;
    expect(unverifiedRows(w).length).toBe(all);
    expect(root(w).querySelector('[data-cost-notice]')).not.toBeNull();
    expect(root(w).querySelector('[data-cost-filter]')).toBeNull();
    verify(w, 1);
    expect(root(w).querySelector('[data-cost-filter]')).not.toBeNull();
    w.close();
  }, 60000);

  it('Rentabilidad › Productos: la misma marca por fila, sin aviso ni pie de costos', async () => {
    const a = await demoApp(); const w = a.window, d = w.document;
    d.querySelector('.sidebar [data-panel="rentabilidad"]').click();
    d.querySelector('#panel-rentabilidad [data-local-tab="productos"]').click();
    const t = d.getElementById('rentabilidad-productos-table');
    expect(t).not.toBeNull();
    expect(t.querySelector('[data-cost-notice]')).toBeNull();
    expect(t.querySelector('[data-cost-filter]')).toBeNull();
    expect(t.textContent).not.toMatch(/con costos por revisar|producto\(s\)|no verificados/);
    const marks = t.querySelectorAll('tbody tr[data-cost-unverified] .local-cost-mark[aria-label="Costos por revisar"]');
    expect(marks.length).toBe(t.querySelectorAll('tbody tr[data-cost-unverified]').length);
    expect(marks.length).toBeGreaterThan(0);
    w.close();
  }, 60000);

  it('un rol sin costos no ve la tabla, ni el aviso, ni las marcas', async () => {
    const a = await demoApp(); const w = a.window, d = w.document;
    expect(root(w)).not.toBeNull();
    d.body.classList.add('role-no-costs');
    w.renderProductos();
    expect(root(w)).toBeNull();
    expect(d.querySelector('[data-cost-notice]')).toBeNull();
    expect(d.querySelector('.local-cost-mark')).toBeNull();
    w.close();
  }, 60000);
});
