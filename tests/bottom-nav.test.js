// Barra inferior del celular (decisión del dueño, 28/11/2026): Mostrador, Pedidos, Stock, Reportes y Más.
// «Pedidos» no es una ruta: abre Mostrador en su pestaña Pedidos. Inicio sigue en el cajón «Más».
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';
import { applyRole } from '../src/online/roleView.js';

beforeAll(() => buildTestBundle(), 120000);
const wait = ms => new Promise(r => setTimeout(r, ms));
const items = d => [...d.querySelectorAll('#bottom-nav > button')];
const active = d => items(d).filter(b => b.classList.contains('active')).map(b => b.querySelector('span').textContent);
const current = d => items(d).filter(b => b.getAttribute('aria-current') === 'page').map(b => b.querySelector('span').textContent);
const visible = d => items(d).filter(b => b.style.display !== 'none').map(b => b.querySelector('span').textContent);
const tab = d => d.getElementById('panel-mostrador').dataset.mostTab;

describe('barra inferior del celular', () => {
  it('muestra Mostrador, Pedidos, Stock, Reportes y Más, en ese orden y con sus destinos', async () => {
    const { window: w } = await openApp(); const d = w.document;
    expect(items(d).map(b => b.querySelector('span').textContent)).toEqual(['Mostrador', 'Pedidos', 'Stock', 'Reportes', 'Más']);
    expect(items(d).map(b => b.dataset.panel || null)).toEqual(['mostrador', 'mostrador', 'stock', 'reportes', null]);
    expect(items(d).map(b => b.dataset.mostNav || null)).toEqual(['venta', 'pedidos', null, null, null]);
    expect(d.getElementById('bn-more').getAttribute('onclick')).toBe('toggleDrawer()');
    // los íconos siguen la convención SVG de trazo de la barra, sin emojis
    items(d).forEach(b => { expect(b.querySelector('svg[stroke="currentColor"]')).not.toBeNull(); expect(b.textContent).not.toMatch(/\p{Extended_Pictographic}/u); });
    // Inicio queda en el cajón «Más»; el destino «Pedidos» no crea un panel ni una ruta nueva
    expect(d.querySelector('.app-drawer-item[data-panel="dashboard"]')).not.toBeNull();
    expect(d.getElementById('panel-pedidos')).toBeNull();
    expect(d.querySelector('#bottom-nav [data-panel="dashboard"]')).toBeNull();
    // en Inicio ningún ítem de la barra queda marcado
    expect(active(d)).toEqual([]);
    w.close();
  }, 60000);

  it('«Pedidos» abre Mostrador en la pestaña Pedidos y marca «Pedidos»; Atrás vuelve a la pantalla anterior', async () => {
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w);
    d.getElementById('bn-stock').click();
    expect(w.currentPanel).toBe('stock'); expect(active(d)).toEqual(['Stock']);
    d.getElementById('bn-pedidos').click(); await wait(60);
    expect(w.currentPanel).toBe('mostrador');
    expect(w.location.hash).toBe('#/mostrador');
    expect(tab(d)).toBe('delivery');
    expect(d.querySelector('#panel-mostrador .most-tab.active').textContent).toContain('Pedidos');
    expect(d.querySelector('.most-tab-delivery').classList.contains('active')).toBe(true);
    expect(active(d)).toEqual(['Pedidos']); expect(current(d)).toEqual(['Pedidos']);
    w.location.hash = '#/stock'; await wait(60);          // como el botón Atrás: hashchange
    expect(w.currentPanel).toBe('stock'); expect(active(d)).toEqual(['Stock']);
    w.close();
  }, 60000);

  it('el ítem marcado sigue a la pestaña de Mostrador', async () => {
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w);
    d.getElementById('bn-mostrador').click(); await wait(60);
    expect(tab(d)).toBe('pedido'); expect(active(d)).toEqual(['Mostrador']);
    [...d.querySelectorAll('#panel-mostrador .most-tab')].find(b => b.textContent.includes('Historial')).click();
    expect(active(d)).toEqual(['Mostrador']);
    d.querySelector('#panel-mostrador .most-tab-delivery').click();
    expect(tab(d)).toBe('delivery'); expect(active(d)).toEqual(['Pedidos']);
    [...d.querySelectorAll('#panel-mostrador .most-tab')].find(b => b.textContent.includes('Clientes')).click();
    expect(active(d)).toEqual(['Mostrador']); expect(current(d)).toEqual(['Mostrador']);
    // «Mostrador» desde Pedidos vuelve a Nuevo pedido; desde Historial o Clientes respeta la pestaña
    d.getElementById('bn-pedidos').click(); await wait(60);
    d.getElementById('bn-mostrador').click(); await wait(60);
    expect(tab(d)).toBe('pedido'); expect(active(d)).toEqual(['Mostrador']);
    w.mostSetTab('historial');
    d.getElementById('bn-mostrador').click(); await wait(60);
    expect(tab(d)).toBe('historial');
    // el menú lateral y el cajón siguen abriendo Mostrador en la pestaña donde quedó
    w.mostSetTab('delivery'); d.getElementById('bn-stock').click();
    d.querySelector('.sidebar [data-panel="mostrador"]').click(); await wait(60);
    expect(tab(d)).toBe('delivery'); expect(active(d)).toEqual(['Pedidos']);
    w.close();
  }, 60000);

  it('si la pestaña Pedidos todavía no se armó, «Pedidos» igual termina en ella', async () => {
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w);
    expect(d.querySelector('.most-tab-delivery')).toBeNull();           // Mostrador nunca se mostró
    d.getElementById('bn-pedidos').click(); await wait(60);
    expect(tab(d)).toBe('delivery');
    expect(d.querySelector('.most-tab-delivery.active')).not.toBeNull();
    expect(active(d)).toEqual(['Pedidos']);
    w.close();
  }, 60000);

  it('cada rol ve solo lo que ya tenía permitido; «Más» queda para todos', async () => {
    const { window: w } = await openApp(); const d = w.document; loadRawDemo(w);
    const seen = {};
    for (const role of ['cajero', 'encargado', 'lectura', 'admin', null]) {
      applyRole(role, w); seen[role] = visible(d);
    }
    expect(seen.cajero).toEqual(['Mostrador', 'Pedidos', 'Más']);
    expect(seen.encargado).toEqual(['Mostrador', 'Pedidos', 'Stock', 'Más']);
    expect(seen.lectura).toEqual(['Reportes', 'Más']);
    expect(seen.admin).toEqual(['Mostrador', 'Pedidos', 'Stock', 'Reportes', 'Más']);
    expect(seen.null).toEqual(['Mostrador', 'Pedidos', 'Stock', 'Reportes', 'Más']);
    // el cajero llega a Pedidos con su barra
    applyRole('cajero', w);
    d.getElementById('bn-pedidos').click(); await wait(60);
    expect(w.currentPanel).toBe('mostrador'); expect(tab(d)).toBe('delivery');
    w.close();
  }, 60000);
});
