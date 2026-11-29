// Acción 10 de la auditoría de UX (decisión del dueño, 28/11/2026, «Ayuda en línea»): la guía por sección es una
// franja dentro del contenido del panel (no flota), se cierra y no vuelve; el recorrido guiado no se abre solo y se
// inicia desde Ajustes o desde «Ver el recorrido» de la guía de Inicio. La clave `sahten-guide` conserva su formato.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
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

// Decisiones del dueño del 28/11/2026: franja compacta en el celular («Guía: <sección>», «Ver» despliega; no «Más», que
// se confundía con el «Más» de la barra inferior); asistente y recorrido sin
// franja detrás; el mismo nodo (con su estado y su foco) tras recalcAll y redibujados.
const mobileCss = a => { const c = guideCss(a); const i = c.indexOf('@media(max-width:768px){\n.sg-tip{'); const end = '.sg-x{top:4px}}'; return i < 0 ? '' : c.slice(i, c.indexOf(end, i) + end.length); };

describe('franja compacta en el celular', () => {
  it('una línea («Guía: <sección>», «Ver», ×) por debajo de 769 px; en la computadora ni prefijo ni «Ver» y se ve completa', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    const tip = await show(a, 'productos');
    const head = tip.querySelector('.sg-head');
    const h5 = head.querySelector('h5');
    expect(h5.textContent).toBe('Guía: Productos');
    expect(h5.querySelector('.sg-pre').textContent).toBe('Guía: ');       // el prefijo es un span aparte…
    expect(h5.hasAttribute('title')).toBe(false);                         // sin tooltip nuevo en la computadora
    const more = head.querySelector('button.sg-more');
    expect(more.textContent).toBe('Ver'); expect(more.getAttribute('type')).toBe('button');
    expect(more.getAttribute('aria-label')).toBe('Ver la guía de Productos');   // contiene el texto visible
    expect(more.getAttribute('aria-expanded')).toBe('false');
    const ids = more.getAttribute('aria-controls').split(' ');
    expect(ids.map(id => a.d.getElementById(id) && tip.contains(a.d.getElementById(id)))).toEqual([true, true]);
    expect(tip.querySelector('#' + ids[0]).textContent).toMatch(/precio final por canal/);   // el texto de siempre
    expect(tip.querySelector('#' + ids[1]).textContent).toMatch(/Entendido.*No mostrar más guías/);
    const m = mobileCss(a), css = guideCss(a), desk = css.replace(m, '');
    expect(m).toMatch(/\.sg-tip:not\(\.sg-open\) \.sg-txt,\.sg-tip:not\(\.sg-open\) \.sg-act\{display:none\}/);
    expect(m).toMatch(/\.sg-head\{display:flex;[^}]*min-height:44px/);
    expect(m).toMatch(/\.sg-tip h5\{[^}]*white-space:nowrap[^}]*text-overflow:ellipsis/);
    expect(m).toMatch(/\.sg-more\{display:inline-flex;[^}]*min-width:44px;min-height:44px/);
    expect(m).toMatch(/\.sg-pre\{display:inline\}/);                    // celular: «Guía: »
    expect(desk).toMatch(/\.sg-more,\.sg-pre\{display:none\}/);          // computadora: sin «Ver» ni prefijo…
    expect(desk).not.toMatch(/sg-open|\.sg-txt|\.sg-head/);              // …y nada que pliegue el texto
    a.window.close();
  }, 60000);

  it('«Ver» despliega y «Menos» pliega; el foco queda en el mismo botón', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    const tip = await show(a, 'stock'); const more = tip.querySelector('.sg-more');
    more.focus(); more.click();
    expect(tip.classList.contains('sg-open')).toBe(true);
    expect(more.getAttribute('aria-expanded')).toBe('true'); expect(more.textContent).toBe('Menos');
    expect(more.getAttribute('aria-label')).toBe('Ver menos de la guía de Stock');
    expect(a.d.activeElement).toBe(more);
    more.click();
    expect(tip.classList.contains('sg-open')).toBe(false);
    expect(more.getAttribute('aria-expanded')).toBe('false'); expect(more.textContent).toBe('Ver');
    expect(more.getAttribute('aria-label')).toBe('Ver la guía de Stock');
    expect(tip.textContent).not.toMatch(/\bMás\b/);                       // nunca «Más» (el de la barra inferior)
    a.window.close();
  }, 60000);

  for (const [sec, redraw] of [['reportes', "repSetTab('fudo_ventas')"], ['reportes', 'recalcAll()'], ['menuonline', 'recalcAll()'], ['stock', 'recalcAll()']]) {
    it(`${sec}: ${redraw} repone el MISMO nodo, desplegado y con el foco donde estaba`, async () => {
      const a = await demo(); a.window.sahtenTour.close();
      const tip = await show(a, sec); const more = tip.querySelector('.sg-more');
      more.click(); more.focus();
      a.ev(redraw); await wait(0);
      expect(a.d.querySelectorAll('#sg-tip').length).toBe(1);
      expect(a.d.getElementById('sg-tip')).toBe(tip);
      expect(tip.parentElement.id).toBe('panel-' + sec);
      expect(tip.classList.contains('sg-open')).toBe(true);
      expect(a.d.activeElement).toBe(more);
      a.window.close();
    }, 60000);
  }

  it('si el foco ya se había ido de la franja, un redibujado no lo trae de vuelta', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    const tip = await show(a, 'reportes'); const x = tip.querySelector('[data-sg-close]');
    x.focus(); x.blur(); await wait(10);
    a.ev('recalcAll()'); await wait(0);
    expect(a.d.getElementById('sg-tip')).toBe(tip);
    expect(tip.contains(a.d.activeElement)).toBe(false);
    a.window.close();
  }, 60000);
});

describe('reposición: mutaciones que antes pasaban sin detectarse', () => {
  it('Ajustes: si la franja sale del panel, vuelve DEBAJO de la barra de subpestañas (no arriba)', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    a.ev("_ajNavTab('tiers')"); await wait(50);
    const panel = a.d.getElementById('panel-ajustes'), tip = a.d.getElementById('sg-tip');
    expect([panel.children[0].className, panel.children[1]]).toEqual(['aj-injected-tabs', tip]);
    panel.removeChild(tip); await wait(0);                                 // el observador la repone
    expect([panel.children[0].className, panel.children[1]]).toEqual(['aj-injected-tabs', tip]);
    a.window.close();
  }, 60000);

  it('el redibujado repone el nodo original (no un clon) y volver a mostrar la sección tampoco lo recrea', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    const tip = await show(a, 'menuonline');
    a.d.getElementById('panel-menuonline').innerHTML = '<div>redibujado</div>'; await wait(0);
    expect(a.d.getElementById('sg-tip')).toBe(tip);
    a.ev("showPanel('menuonline')"); await wait(0);                      // «ya está en su lugar»: no se toca
    expect(a.d.getElementById('sg-tip')).toBe(tip);
    a.window.close();
  }, 60000);
});

describe('asistente y recorrido: la franja no queda detrás', () => {
  it('primer arranque: con el asistente abierto no hay franja; al cerrarlo aparece la de Inicio', async () => {
    const a = await app(); a.p.adapter.queueSaveAs('Nueva.sahten');
    await a.p.newProject('Nueva'); await wait(50);
    expect(a.d.getElementById('sw-ov')).toBeTruthy();
    expect(a.d.getElementById('sg-tip')).toBeNull();
    a.ev("showPanel('dashboard')"); await wait(50);                      // aunque se redibuje Inicio detrás
    expect(a.d.getElementById('sg-tip')).toBeNull();
    a.ev('swSkipAll()'); await wait(0);
    expect(a.d.getElementById('sw-ov')).toBeNull();
    expect(a.d.getElementById('sg-tip')?.parentElement?.id).toBe('panel-' + a.ev('currentPanel'));
    a.window.close();
  }, 60000);

  it('«Ver el tour» desde Ajustes: sin franja durante el recorrido; al salir, la de la sección donde quedó', async () => {
    const a = await demo(); a.window.sahtenTour.close();
    a.ev("_ajNavTab('ayuda')"); await a.window.SAHTEN.projectUi.renderBackupPanel(); await wait(50);
    Array.from(a.d.querySelectorAll('#aj-tab-ayuda button')).find(b => b.textContent === 'Ver el tour').click(); await wait(0);
    expect(a.window.sahtenTour.isOpen()).toBe(true);
    expect(a.d.getElementById('sg-tip')).toBeNull();
    a.d.querySelector('[data-t=next]').click(); await wait(0);
    expect(a.d.getElementById('sg-tip')).toBeNull();
    a.d.querySelector('[data-t=skip]').click(); await wait(0);
    expect(a.d.getElementById('sg-tip')?.parentElement?.id).toBe('panel-' + a.ev('currentPanel'));
    a.window.close();
  }, 60000);
});

describe('observador de <body> (asistente y recorrido)', () => {
  // Revisión de la acción 10: con `subtree:true` correría en cada cambio de cualquier panel; solo hace falta saber
  // cuándo se agrega o se quita `#sw-ov` o `#st-tour`, que son hijos directos de <body>.
  it('observa solo los hijos directos de <body>: childList, nunca subtree', () => {
    const src = readFileSync(new URL('../src/legacy/sahten-setup.js', import.meta.url), 'utf8');
    const calls = [...src.matchAll(/\.observe\(\s*document\.body\s*,\s*(\{[^}]*\})\s*\)/g)].map(m => m[1].replace(/\s+/g, ''));
    expect(calls).toEqual(['{childList:true}']);
    expect(src).not.toMatch(/observe\(\s*document\.(body|documentElement)\s*,\s*\{[^}]*subtree/);
  });
});
