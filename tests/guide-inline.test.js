// Acción 10 de la auditoría de UX (decisión del dueño, 28/11/2026, «Ayuda en línea»): la guía por sección es una
// franja dentro del contenido del panel (no flota), se cierra y no vuelve; el recorrido guiado no se abre solo y se
// inicia desde Ajustes o desde «Ver el recorrido» de la guía de Inicio. La clave `sahten-guide` conserva su formato.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp } from './app-harness.js';
import { createMemoryAdapter } from '../src/project/adapters/memory.js';

beforeAll(async () => { await buildTestBundle(); }, 120000);

const wait = ms => new Promise(r => setTimeout(r, ms));
async function app(storage = {}) {
  const a = await openApp({ storage });
  Object.assign(a.window.SAHTEN.project.adapter, createMemoryAdapter({ files: {} }));
  a.p = a.window.SAHTEN.project; a.d = a.window.document; a.ev = c => a.window.eval(c);
  return a;
}
async function demo(storage) { const a = await app(storage); await a.p.openDemo(); await wait(600); return a; }
async function show(a, name) { a.ev(`showPanel('${name}')`); await wait(320); return a.d.getElementById('sg-tip'); }
const guideCss = a => Array.from(a.d.querySelectorAll('style')).map(s => s.textContent).find(t => t.includes('.sg-tip{')) || '';

describe('guía por sección: franja dentro del contenido', () => {
  it('en Inicio va dentro del panel, arriba, sin posición fija ni absoluta', async () => {
    const a = await demo();
    a.ev("showPanel('stock')"); await wait(50);
    const tip = await show(a, 'dashboard');
    expect(tip).toBeTruthy();
    const panel = a.d.getElementById('panel-dashboard');
    expect(tip.parentElement).toBe(panel);
    expect(panel.firstElementChild).toBe(tip);
    expect(a.d.getElementById('main-content').contains(tip)).toBe(true);
    expect(a.window.getComputedStyle(tip).position).not.toMatch(/fixed|absolute|sticky/);
    const rule = guideCss(a).match(/\.sg-tip\{[^}]*\}/)[0];
    expect(rule).not.toMatch(/position:\s*(fixed|absolute|sticky)/);
    expect(rule).not.toMatch(/z-index/);
    expect(guideCss(a)).not.toMatch(/\.sg-tip\{([^}]*;)?bottom:/);   // nada que la pegue abajo (sobre la barra inferior)
    expect(tip.textContent).toMatch(/Resumen del negocio/);
    expect(tip.textContent).toMatch(/Entendido/);
    expect(tip.textContent).toMatch(/No mostrar más guías/);
    a.window.close();
  }, 60000);

  it('tiene «Cerrar» con nombre accesible y 44 px; al cerrarla se guarda y no reaparece, ni tras recargar', async () => {
    const a = await demo();
    a.ev("showPanel('stock')"); await wait(50);
    const tip = await show(a, 'dashboard');
    const x = tip.querySelector('[data-sg-close]');
    expect(x).toBeTruthy(); expect(x.tagName).toBe('BUTTON'); expect(x.getAttribute('type')).toBe('button');
    expect(x.getAttribute('aria-label')).toBe('Cerrar');
    expect(guideCss(a)).toMatch(/\.sg-x\{[^}]*width:44px;height:44px/);
    x.click();
    expect(a.d.getElementById('sg-tip')).toBeNull();
    expect(JSON.parse(a.window.localStorage.getItem('sahten-guide'))).toEqual({ dashboard: 1 });
    a.ev("showPanel('stock')"); await wait(320);
    expect(await show(a, 'dashboard')).toBeNull();
    const saved = a.window.localStorage.getItem('sahten-guide'); a.window.close();
    const b = await demo({ 'sahten-guide': saved });            // «recarga»: mismo almacenamiento
    b.ev("showPanel('stock')"); await wait(320); b.ev("sahtenGuideOk('stock')");
    expect(await show(b, 'dashboard')).toBeNull();
    b.window.close();
  }, 60000);

  it('respeta el estado guardado con el formato de siempre: secciones vistas y «No mostrar más guías»', async () => {
    const a = await demo({ 'sahten-guide': JSON.stringify({ stock: 1 }) });
    expect(await show(a, 'stock')).toBeNull();
    expect(await show(a, 'ingredientes')).toBeTruthy();
    a.d.querySelector('#sg-tip .sw-link').click();                   // No mostrar más guías
    expect(JSON.parse(a.window.localStorage.getItem('sahten-guide'))).toEqual({ stock: 1, _off: 1 });
    a.window.close();
    const b = await demo({ 'sahten-guide': JSON.stringify({ _off: 1 }) });
    for (const p of ['dashboard', 'ingredientes', 'productos', 'ajustes']) expect(await show(b, p)).toBeNull();
    b.window.close();
  }, 60000);

  it('en Ajustes queda en el panel que se ve (Ajustes abre «Marca y apariencia»), nunca en uno oculto', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    a.ev("showPanel('ajustes')"); await wait(320);
    const tip = a.d.getElementById('sg-tip');
    expect(tip).toBeTruthy();
    expect(tip.parentElement.classList.contains('active')).toBe(true);
    expect(tip.parentElement.id).toBe('panel-' + a.ev('currentPanel'));
    a.window.close();
  }, 60000);

  it('no se muestra dentro de Mostrador (la prioridad es ver el primer producto)', async () => {
    const a = await demo(); a.window.sahtenTour.close();             // sin recorrido abierto, que también bloquea la guía
    expect(await show(a, 'mostrador')).toBeNull();
    expect(a.d.querySelector('#panel-mostrador #sg-tip, body > #sg-tip')).toBeNull();
    expect(JSON.parse(a.window.localStorage.getItem('sahten-guide') || '{}').mostrador).toBeUndefined();
    a.window.close();
  }, 60000);
});

describe('recorrido guiado a pedido', () => {
  it('el ejemplo no abre el recorrido solo; la guía de Inicio ofrece «Ver el recorrido» y lo abre al tocarlo', async () => {
    const a = await demo();
    await wait(400);
    expect(a.window.sahtenTour.isOpen()).toBe(false);
    expect(a.d.getElementById('st-tour')).toBeNull();
    a.ev("showPanel('stock')"); await wait(50);
    const tip = await show(a, 'dashboard');
    const btn = tip.querySelector('[data-sg-tour]');
    expect(btn && btn.textContent).toBe('Ver el recorrido');
    btn.click();
    expect(a.window.sahtenTour.isOpen()).toBe(true);
    for (let i = 0; i < 20 && a.window.sahtenTour.isOpen(); i++) a.d.querySelector('[data-t=next]').click();
    expect(a.window.sahtenTour.seen()).toBe(true);
    a.ev("showPanel('stock')"); await wait(50);
    const again = await show(a, 'dashboard');                        // ya terminado: la guía no lo vuelve a ofrecer
    expect(again && again.querySelector('[data-sg-tour]')).toBeNull();
    a.window.close();
  }, 60000);

  it('se inicia desde Ajustes › Esta app › Ayuda y tour', async () => {
    const a = await demo();
    expect(a.window.sahtenTour.isOpen()).toBe(false);
    await a.window.SAHTEN.projectUi.renderBackupPanel();
    const btn = Array.from(a.d.querySelectorAll('#aj-tab-ayuda button')).find(b => /Ver el tour/.test(b.textContent));
    expect(btn).toBeTruthy();
    btn.click(); expect(a.window.sahtenTour.isOpen()).toBe(true);
    a.window.close();
  }, 60000);

  it('cuenta nueva: sin recorrido solo; la guía y «Próximos pasos» quedan dentro de Inicio', async () => {
    const a = await app(); a.p.adapter.queueSaveAs('Nueva.sahten');
    await a.p.newProject('Nueva');
    expect(a.d.getElementById('sw-ov')).toBeTruthy();
    a.ev("swSet('name','Nueva'); swSet('delivery',false); swSet('online',false); swGo(10)");
    await a.ev('swFinish()'); await wait(700);
    expect(a.window.sahtenTour.isOpen()).toBe(false);
    const tip = a.d.getElementById('sg-tip');
    const panel = a.d.getElementById('panel-dashboard');
    expect(tip && tip.parentElement).toBe(panel);
    expect(panel.querySelector('#sp-check')).toBeTruthy();
    expect(tip.querySelector('[data-sg-tour]')).toBeTruthy();
    expect(a.window.sahtenTour.isOpen()).toBe(false);
    a.window.close();
  }, 60000);

  it('el tutorial «?» no se abre solo al entrar ni al cambiar de sección', async () => {
    const a = await demo();
    for (const p of ['dashboard', 'productos', 'stock', 'ajustes']) { a.ev(`showPanel('${p}')`); await wait(80); }
    expect(a.d.querySelector('.tut-overlay')).toBeNull();
    a.window.close();
  }, 60000);
});

// Correcciones de la revisión de la acción 10: sin salto de contenido, persistencia al redibujar y foco del recorrido.
describe('franja: en su lugar desde el primer dibujado y estable', () => {
  // Temporizadores falsos de la ventana de la app: se encolan y no corren mientras se mide.
  function freezeTimers(w) {
    const real = w.setTimeout, queued = [];
    w.setTimeout = (fn, ms) => { queued.push({ fn, ms }); return queued.length; };
    return { queued, restore() { w.setTimeout = real; } };
  }

  it('la franja ya está en el panel al terminar showPanel, sin avanzar los 250 ms', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    a.ev("showPanel('stock')"); await wait(50); a.ev("sahtenGuideOk('stock')");
    for (const p of ['dashboard', 'productos', 'ingredientes']) {
      const t = freezeTimers(a.window);
      try {
        a.ev(`showPanel('${p}')`);
        const tip = a.d.getElementById('sg-tip');
        expect(tip, p).toBeTruthy();
        expect(tip.parentElement.id).toBe('panel-' + p);
        expect(t.queued.some(q => /sahtenGuide/.test(String(q.fn)))).toBe(false);
      } finally { t.restore(); }
    }
    a.window.close();
  }, 60000);

  it('Ajustes: al cambiar de subpestaña la barra queda arriba y la franja debajo, sin reordenarse después', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    a.ev("_ajNavTab('impresion')"); await wait(50);
    const order = () => { const pn = a.d.getElementById('panel-ajustes'); return [pn.children[0].className, pn.children[1].id]; };
    const t = freezeTimers(a.window);
    try { a.ev("_ajNavTab('tiers')"); expect(order()).toEqual(['aj-injected-tabs', 'sg-tip']); } finally { t.restore(); }
    await wait(320);
    expect(order()).toEqual(['aj-injected-tabs', 'sg-tip']);
    expect(a.d.querySelectorAll('#sg-tip').length).toBe(1);
    a.window.close();
  }, 60000);

  it('si la sección redibuja su panel (innerHTML) la franja sigue, una sola; cerrada, no vuelve', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    const tip = await show(a, 'reportes');
    expect(tip).toBeTruthy();
    const panel = a.d.getElementById('panel-reportes');
    panel.innerHTML = '<div id="rep-x">redibujado</div>'; await wait(0);
    expect(a.d.querySelectorAll('#sg-tip').length).toBe(1);
    expect(panel.firstElementChild.id).toBe('sg-tip');
    a.ev("renderReportes()"); await wait(0);                         // el render real de Reportes
    expect(a.d.querySelectorAll('#sg-tip').length).toBe(1);
    expect(panel.firstElementChild.id).toBe('sg-tip');
    a.d.querySelector('#sg-tip [data-sg-close]').click();
    panel.innerHTML = '<div>otra vez</div>'; await wait(0);
    expect(a.d.getElementById('sg-tip')).toBeNull();
    a.window.close();
  }, 60000);

  it('al salir de la sección deja de reponerla en el panel anterior', async () => {
    const a = await demo({ 'sahten-guide': JSON.stringify({ stock: 1 }) }); a.window.sahtenTour.close();
    expect(await show(a, 'reportes')).toBeTruthy();
    a.ev("showPanel('stock')");                                        // Stock ya vista: no tiene franja propia
    a.d.getElementById('panel-reportes').innerHTML = '<div>x</div>'; await wait(0);
    expect(a.d.getElementById('sg-tip')).toBeNull();
    a.window.close();
  }, 60000);

  it('«Ver el recorrido» no deja el foco en #main-content ni en la franja tapada', async () => {
    const a = await demo();
    a.ev("showPanel('stock')"); await wait(50);
    const tip = await show(a, 'dashboard');
    const btn = tip.querySelector('[data-sg-tour]');
    btn.focus(); btn.click(); await wait(320);
    expect(a.window.sahtenTour.isOpen()).toBe(true);
    const f = a.d.activeElement;
    expect(f.id).not.toBe('main-content');
    expect(a.d.getElementById('sg-tip')?.contains(f) || false).toBe(false);
    expect(f.closest('[role=dialog]')).toBeTruthy();
    a.window.close();
  }, 60000);
});
