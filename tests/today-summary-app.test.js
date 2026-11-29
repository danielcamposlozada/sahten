// Bloque «Hoy» en Inicio, con la app real (index.html + src/main.js) en jsdom.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';

beforeAll(() => buildTestBundle(), 120000);

const nowIso = (minutesAgo = 0) => new Date(Date.now() - minutesAgo * 60000).toISOString();
// Carga pedidos en la lista de este equipo sin guardarlos (así Inicio los lee al dibujarse, no por _saveOrders).
const seed = (w, orders) => { w.sahtenOrders().push(...orders); };
const cells = d => [...d.querySelectorAll('#dash-today-kpis > .kpi')].map(k => [k.querySelector('dt').textContent, k.querySelector('dd').textContent]);
const value = (d, key) => d.querySelector('#dash-today-kpis [data-today="' + key + '"] dd').textContent;

describe('bloque «Hoy» en Inicio', () => {
  it('aparece primero en Inicio, como región «Hoy», con los cuatro indicadores en el orden pedido', async () => {
    const orders = [
      { id: 'a', num: 1, createdAt: nowIso(30), total: 13850, status: 'retirado', origin: 'mostrador', items: [] },
      { id: 'b', num: 2, createdAt: nowIso(10), total: 12050, status: 'pendiente', origin: 'mostrador', items: [] },
      { id: 'viejo', num: 3, createdAt: '2026-01-02T15:00:00.000Z', total: 99999, status: 'retirado', origin: 'mostrador', items: [] },
    ];
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w); seed(w, orders);
    w.showPanel('dashboard');
    const panel = d.getElementById('panel-dashboard');
    const block = d.getElementById('dash-today');
    // primero del contenido de Inicio: antes de los KPI y de la meta de ganancia; arriba solo pueden ir la guía y la lista de pasos
    expect(block.compareDocumentPosition(d.getElementById('dash-kpis')) & w.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const before = []; for (let el = block.previousElementSibling; el; el = el.previousElementSibling) before.push(el.id);
    expect(before.every(id => ['sg-tip', 'sp-check'].includes(id))).toBe(true);
    expect(block.parentElement).toBe(panel);
    // región con nombre
    expect(block.tagName).toBe('SECTION');
    expect(d.getElementById(block.getAttribute('aria-labelledby')).textContent).toBe('Hoy');
    // orden y valores (formato de moneda de Inicio)
    expect(cells(d)).toEqual([
      ['Ventas de hoy', w.fmt(25900)],
      ['Pedidos de hoy', '2'],
      ['Pedidos pendientes', '1'],
      ['Ticket promedio', w.fmt(12950)],
    ]);
    expect(d.getElementById('dash-today-empty').hidden).toBe(true);
    w.close();
  }, 60000);

  it('sin pedidos hoy: ceros, «—» en el ticket promedio y la línea «Todavía no hay pedidos hoy.»', async () => {
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w);
    w.showPanel('dashboard');
    expect(cells(d).map(c => c[0])).toEqual(['Ventas de hoy', 'Pedidos de hoy', 'Pedidos pendientes', 'Ticket promedio']);
    expect(value(d, 'sales')).toBe(w.fmt(0));
    expect(value(d, 'orders')).toBe('0');
    expect(value(d, 'pending')).toBe('0');
    const avg = d.querySelector('#dash-today-kpis [data-today="avg"] dd');
    expect(avg.querySelector('[aria-hidden="true"]').textContent).toBe('—');
    expect(avg.querySelector('.sr-only').textContent).toBe('sin pedidos');
    expect(avg.textContent).not.toMatch(/NaN|\$/);
    const empty = d.getElementById('dash-today-empty');
    expect(empty.hidden).toBe(false);
    expect(empty.textContent).toBe('Todavía no hay pedidos hoy.');
    w.close();
  }, 60000);

  it('se actualiza al cambiar un pedido (alta, cambio de estado) sin volver a abrir Inicio', async () => {
    const orders = [{ id: 'a', num: 1, createdAt: nowIso(5), total: 8000, status: 'pendiente', origin: 'mostrador', items: [] }];
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w); seed(w, orders);
    w.showPanel('dashboard');
    expect(value(d, 'pending')).toBe('1');
    expect(value(d, 'orders')).toBe('1');
    // cambio de estado (el mismo camino que el tablero de Pedidos)
    w.orderSetStatus('a', 'en_preparacion'); expect(value(d, 'pending')).toBe('1');
    w.orderSetStatus('a', 'listo'); w.orderSetStatus('a', 'retirado');
    expect(value(d, 'pending')).toBe('0');
    // alta de un pedido (como llega un pedido de la web: se agrega y se guarda)
    w.sahtenOrders().unshift({ id: 'b', num: 2, createdAt: nowIso(0), total: 4000, status: 'pendiente', origin: 'menu-online', items: [] });
    w._saveOrders();
    expect(value(d, 'orders')).toBe('2');
    expect(value(d, 'pending')).toBe('1');
    expect(value(d, 'sales')).toBe(w.fmt(12000));
    expect(value(d, 'avg')).toBe(w.fmt(6000));
    expect(d.getElementById('dash-today-empty').hidden).toBe(true);
    w.close();
  }, 60000);
});
