// Reportes › Mostrador con la app real (index.html + src/main.js) en jsdom: día de Buenos Aires y sin cancelados.
// El reloj de la ventana se fija a las 22:00 de Buenos Aires del martes 8/12/2026 (= 9/12 01:00 UTC).
// Chart.js se reemplaza por un registro de la configuración de cada gráfico.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';

beforeAll(() => buildTestBundle(), 120000);

const ZONE = 'America/Argentina/Buenos_Aires';
const NOW = '2026-12-08T22:00:00-03:00';
const ORDERS = [
  { id: 'tarde', num: 1, createdAt: '2026-12-08T16:00:00.000Z', total: 10000, status: 'retirado', origin: 'mostrador', paymentName: 'Efectivo', customerName: 'Ana', items: [{ name: 'Shawarma', qty: 2, lineTotal: 10000 }] },
  { id: 'noche', num: 2, createdAt: '2026-12-09T01:30:00.000Z', total: 5000, status: 'retirado', origin: 'menu-online', paymentName: 'Transferencia', customerName: 'Beto', items: [{ name: 'Falafel', qty: 1, lineTotal: 5000 }] },
  { id: 'cancelado', num: 3, createdAt: '2026-12-08T23:00:00.000Z', total: 7000, status: 'cancelado', origin: 'mostrador', paymentName: 'Mercado Pago', customerName: 'Caro', discountAmount: 700, items: [{ name: 'Kibbe', qty: 3, lineTotal: 7000 }] },
  { id: 'ayer', num: 4, createdAt: '2026-12-07T03:30:00.000Z', total: 3000, status: 'retirado', origin: 'mostrador', paymentName: 'Efectivo', items: [{ name: 'Hummus', qty: 1, lineTotal: 3000 }] },
  { id: 'anteayer-noche', num: 5, createdAt: '2026-12-07T02:30:00.000Z', total: 2000, status: 'retirado', origin: 'mostrador', paymentName: 'Efectivo', items: [{ name: 'Baklava', qty: 1, lineTotal: 2000 }] },
  { id: 'sin-fecha', num: 6, total: 900, status: 'retirado', origin: 'mostrador', paymentName: 'Efectivo', items: [{ name: 'Té', qty: 1, lineTotal: 900 }] },
];

const wait = ms => new Promise(r => setTimeout(r, ms));
async function open() {
  const { window: w } = await openApp(); loadRawDemo(w);
  w.eval(`(function(){
    const R = Date, T = R.parse(${JSON.stringify(NOW)});
    class Fijo extends R { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }
    window.Date = Fijo;
    window.__charts = {};
    window.Chart = function (el, cfg) { window.__charts[el.id] = cfg; this.destroy = function () {}; };
  })()`);
  w.sahtenOrders().push(...JSON.parse(JSON.stringify(ORDERS)));
  w.showPanel('reportes');
  return w;
}
const kpis = w => Object.fromEntries([...w.document.querySelectorAll('#rep-content > .rep-kpis > .rep-kpi')]
  .map(k => [k.querySelector('.rep-kpi-label').textContent, k.querySelector('.rep-kpi-value').firstChild.textContent]));
const money = (w, n) => '$' + w.eval(`_f(${n})`);
const historyNums = w => [...w.document.querySelectorAll('#rep-content .rep-chart-card.full:last-child tbody tr td:first-child')].map(td => td.textContent);
const preset = async (w, p) => { w.repSetPreset(p); await wait(200); };

describe('Reportes › Mostrador', () => {
  it('«Hoy» a las 22:00 de Buenos Aires: el pedido de las 22:30 cuenta hoy y el cancelado no suma', async () => {
    const w = await open();
    await preset(w, 'today');
    expect(w.document.getElementById('rep-date-from').value).toBe('2026-12-08');
    expect(w.document.getElementById('rep-date-to').value).toBe('2026-12-08');
    const k = kpis(w);
    expect(k['Total vendido']).toBe(money(w, 15000));
    expect(k['Órdenes']).toBe('2');
    expect(k['Ticket promedio']).toBe(money(w, 7500));
    expect(k['Productos vendidos']).toBe('3');
    expect(k['Descuentos']).toBe(money(w, 0));
    expect(k['Mejor día']).toBe(money(w, 15000));
    const evo = w.__charts['rc-most-evo'].data;
    expect(evo.labels).toEqual(['08/12']);
    expect(evo.datasets[0].data).toEqual([15000]);
    expect(evo.datasets[1].data).toEqual([2]);
    // medios de pago: leyenda y torta (antes la torta no se dibujaba: buscaba 'rc-mostPago')
    expect(w.__charts['rc-most-pago'].data.datasets[0].data).toEqual([10000, 5000]);
    const pago = [...w.document.querySelectorAll('#rep-content .rep-legend-row')].map(r => [r.querySelector('.rep-legend-name').textContent, r.querySelector('.rep-legend-val').textContent]);
    expect(pago).toEqual([['Efectivo', money(w, 10000)], ['Transferencia', money(w, 5000)]]);
    expect(w.__charts['rc-most-prods'].data.labels).toEqual(['Shawarma', 'Falafel']);
    // ventas por hora, en hora de Buenos Aires: 13:00 y 22:00 (no 16:00 ni 01:00 de UTC)
    const hora = w.__charts['rc-most-hora'].data.datasets[0].data;
    expect(Object.fromEntries(hora.map((v, h) => [h, v]).filter(([, v]) => v))).toEqual({ 13: 10000, 22: 5000 });
    // el historial y el gráfico de estados sí muestran el cancelado
    expect(historyNums(w)).toEqual(['#0001', '#0002', '#0003']);
    expect(w.__charts['rc-most-status'].data.datasets[0].data.reduce((a, b) => a + b, 0)).toBe(3);
    // la fecha del historial, en hora de Buenos Aires
    const fecha = new Date('2026-12-09T01:30:00.000Z').toLocaleDateString('es-AR', { timeZone: ZONE, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    expect(w.document.querySelector('#rep-content').textContent).toContain(fecha);
    expect(w.document.querySelector('#rep-content .info-banner').textContent).toContain('no incluyen las órdenes canceladas');
    w.close();
  }, 60000);

  it('«Ayer», un rango a mano y «Todo»: día de Buenos Aires, sin fecha solo en «Todo», sin cancelados', async () => {
    const w = await open();
    await preset(w, 'yesterday');
    expect(kpis(w)['Total vendido']).toBe(money(w, 3000));       // 00:30 del 7; el de las 23:30 del 6 no
    expect(kpis(w)['Órdenes']).toBe('1');
    w.repSetCustomDate('from', '2026-12-06'); w.repSetCustomDate('to', '2026-12-06'); await wait(200);
    expect(kpis(w)['Total vendido']).toBe(money(w, 2000));
    expect(historyNums(w)).toEqual(['#0005']);
    await preset(w, 'all');
    expect(kpis(w)['Total vendido']).toBe(money(w, 20900));
    expect(kpis(w)['Órdenes']).toBe('5');
    expect(historyNums(w)).toHaveLength(6);
    const evo = w.__charts['rc-most-evo'].data;
    expect(evo.labels).toEqual(['06/12', '07/12', '08/12']);
    expect(evo.datasets[0].data).toEqual([2000, 3000, 15000]);
    w.close();
  }, 60000);

  it('el CSV usa el mismo rango, lista el cancelado con su estado y pone fecha y hora de Buenos Aires', async () => {
    const w = await open();
    await preset(w, 'today');
    let blob = null, name = '';
    w.Blob = function (parts) { this.parts = parts; };
    w.URL.createObjectURL = b => { blob = b; return 'blob:prueba'; };
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () { name = this.download; };
    w._exportMostradorXLSX();
    expect(name).toMatch(/_2026-12-08\.csv$/);
    const rows = blob.parts.join('').replace(/^﻿/, '').split('\n').slice(1).map(r => r.split(','));
    expect(rows.map(r => r[0])).toEqual(['0001', '0002', '0003']);
    const at = new Date('2026-12-09T01:30:00.000Z');
    const noche = rows[1];
    expect(noche[1]).toBe(at.toLocaleDateString('es-AR', { timeZone: ZONE }));
    expect(noche[2]).toBe(at.toLocaleTimeString('es-AR', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }));
    expect(rows[2][13]).toBe('cancelado');
    w.close();
  }, 60000);
});
