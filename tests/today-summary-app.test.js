// Bloque «Hoy» en Inicio, con la app real (index.html + src/main.js) en jsdom.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';
import { BURST_MS } from '../src/ui/today-summary.js';
import { contrastRatio } from '../src/ui/contrast.js';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.js';

beforeAll(() => buildTestBundle(), 120000);

const nowIso = (minutesAgo = 0) => new Date(Date.now() - minutesAgo * 60000).toISOString();
// Carga pedidos en la lista de este equipo sin guardarlos (así Inicio los lee al dibujarse, no por _saveOrders).
const seed = (w, orders) => { w.sahtenOrders().push(...orders); };
const cells = d => [...d.querySelectorAll('#dash-today-kpis > .kpi')].map(k => [k.querySelector('dt').textContent, k.querySelector('dd').textContent]);
const tick = () => new Promise(r => setTimeout(r, BURST_MS + 80));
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
    await tick();   // en una ráfaga de guardados se dibuja al principio y una vez más al final
    expect(value(d, 'pending')).toBe('0');
    // alta de un pedido (como llega un pedido de la web: se agrega y se guarda)
    w.sahtenOrders().unshift({ id: 'b', num: 2, createdAt: nowIso(0), total: 4000, status: 'pendiente', origin: 'menu-online', items: [] });
    w._saveOrders();
    await tick();
    expect(value(d, 'orders')).toBe('2');
    expect(value(d, 'pending')).toBe('1');
    expect(value(d, 'sales')).toBe(w.fmt(12000));
    expect(value(d, 'avg')).toBe(w.fmt(6000));
    expect(d.getElementById('dash-today-empty').hidden).toBe(true);
    w.close();
  }, 60000);

  it('una ráfaga de guardados no redibuja cada vez, y fuera de Inicio no redibuja nunca', async () => {
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w);
    w.showPanel('dashboard');
    await tick();
    const grid = d.getElementById('dash-today-kpis');
    let draws = 0;
    new w.MutationObserver(list => { draws += list.filter(m => m.type === 'childList' && m.target === grid).length; }).observe(grid, { childList: true });
    const flush = () => new Promise(r => setTimeout(r, 0));
    for (let i = 0; i < 50; i++) { w.sahtenOrders().unshift({ id: 'r' + i, num: 100 + i, createdAt: nowIso(0), total: 1000, status: 'pendiente', origin: 'menu-online', items: [] }); w._saveOrders(); }
    await tick(); await flush();
    expect(value(d, 'orders')).toBe('50');           // el último estado igual queda en pantalla
    expect(draws).toBeGreaterThanOrEqual(1);         // control: el contador ve los redibujados
    expect(draws).toBeLessThanOrEqual(2);            // principio y final de la ráfaga, no 50
    // Fuera de Inicio: no se dibuja; al volver, sí.
    w.showPanel('mostrador'); await tick(); await flush(); draws = 0;
    w.sahtenOrders().unshift({ id: 'z', num: 999, createdAt: nowIso(0), total: 1000, status: 'pendiente', origin: 'mostrador', items: [] }); w._saveOrders();
    await tick(); await flush();
    expect(draws).toBe(0);
    w.showPanel('dashboard');
    expect(value(d, 'orders')).toBe('51');
    w.close();
  }, 60000);

  it('las etiquetas y la línea «sin pedidos» usan un gris que se lee (4,5:1) en claro y en oscuro', () => {
    const css = fs.readFileSync(path.join(root, 'src/ui/today-summary.css'), 'utf8');
    const light = css.match(/\.dash-today \{[^}]*--muted:\s*(#[0-9a-f]{6})/i)?.[1];
    const dark = css.match(/\[data-theme="dark"\] \.dash-today \{[^}]*--muted:\s*(#[0-9a-f]{6})/i)?.[1];
    expect(light).toBeTruthy(); expect(dark).toBeTruthy();
    for (const bg of ['#ffffff', '#f2f2f7']) expect(contrastRatio(light, bg)).toBeGreaterThanOrEqual(4.5);
    for (const bg of ['#1c1c1e', '#2c2c2e']) expect(contrastRatio(dark, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#8e8e93', '#ffffff')).toBeLessThan(4.5);   // control: el gris de fábrica no llega
  });
});
