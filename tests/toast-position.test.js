// Avisos (sahtenToast, .st-host) por encima de la barra inferior en el celular (decisión del dueño, 29/11/2026).
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL('../src/styles/' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const ui = read('sahten-ui.css');
const ws = read('sahten-workspace.css');
const most = read('sahten-mostrador.css');
const src = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const workspace = src('ui/workspace.js');
const mostJs = src('legacy/sahten-mostrador.js');

/** Reglas en orden de aparición: { media: condición de la @media que la contiene o null, sel, body }. */
function rules(css) {
  const out = []; let i = 0; const stack = [];
  while (i < css.length) {
    const open = css.indexOf('{', i), close = css.indexOf('}', i);
    if (close !== -1 && (open === -1 || close < open)) { stack.pop(); i = close + 1; continue; }
    if (open === -1) break;
    const head = css.slice(i, open).trim();
    if (head.startsWith('@')) { stack.push(head.replace(/^@media\s*/, '')); i = open + 1; continue; }
    const end = css.indexOf('}', open);
    out.push({ media: stack.length ? stack[stack.length - 1] : null, sel: head, body: css.slice(open + 1, end).trim() });
    i = end + 1;
  }
  return out;
}

/** Bloques `@media (max-width: 768px) { … }` de primer nivel (con llaves anidadas). */
function mobileBlocks(css) {
  const out = []; const re = /@media\s*\(max-width:\s*768px\)\s*\{/g; let m;
  while ((m = re.exec(css))) {
    let i = re.lastIndex, depth = 1;
    while (depth && i < css.length) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; }
    out.push(css.slice(re.lastIndex, i - 1));
  }
  return out.join('\n');
}
const outside = css => { let s = css; for (const b of [...s.matchAll(/@media[^{]*\{/g)].reverse()) { let i = b.index + b[0].length, d = 1; while (d && i < s.length) { if (s[i] === '{') d++; else if (s[i] === '}') d--; i++; } s = s.slice(0, b.index) + s.slice(i); } return s; };
const decl = (css, sel, prop) => { const r = new RegExp('(^|\\})\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'm').exec(css); if (!r) return null; const p = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([^;]+)').exec(r[2]); return p ? p[1].trim() : null; };

describe('Avisos sobre la barra inferior', () => {
  it('en la computadora (fuera de @media) el aviso sigue a 20 px del borde', () => {
    expect(decl(outside(ui), '.st-host', 'bottom')).toBe('20px');
  });
  it('en ≤768 px sube el alto de la barra (la misma variable que usa la barra, con safe-area) + 20 px', () => {
    const mob = mobileBlocks(ui);
    expect(decl(mob, '.st-host', 'bottom')).toBe('calc(var(--bottom-nav-height, 0px) + 20px)');
    // La variable es la que fija el alto de la barra en el celular e incluye la zona segura.
    const wsMob = mobileBlocks(ws);
    expect(wsMob).toMatch(/--bottom-nav-height:\s*calc\(68px \+ env\(safe-area-inset-bottom, 0px\)\)/);
    expect(decl(wsMob, '.bottom-nav', 'height')).toBe('var(--bottom-nav-height)');
  });
  const MOST = '[data-order-layout="overlay"][data-current-panel="mostrador"] .st-host';
  const MOST_OTRA = '[data-order-layout="overlay"][data-current-panel="mostrador"]:has(#panel-mostrador:not([data-most-tab="pedido"])) .st-host';
  it('en Mostrador con el pedido en panel (a cualquier ancho, también 769–900 px) queda por encima de «Ver pedido», con los mismos números de sahten-mostrador.css', () => {
    // Fuera de toda media query: el pedido va en panel siempre que .main mida hasta 900 px (src/ui/workspace.js).
    expect(decl(outside(ui), MOST, 'bottom')).toBe('calc(var(--bottom-nav-height, 0px) + 12px + 52px + 20px)');
    expect(decl(mobileBlocks(ui), MOST, 'bottom')).toBeNull();
    const ver = outside(most);
    expect(decl(ver, '.most-cart-open', 'bottom')).toBe('calc(var(--bottom-nav-height, 0px) + 12px)');
    expect(decl(ver, '.most-cart-open', 'min-height')).toBe('52px');
    expect(ver).toMatch(/\[data-order-layout="overlay"\] \.most-cart-open\s*\{\s*display:\s*flex;?\s*\}/);
    // Entre 769 y 900 px no hay barra: la variable vale 0 fuera del celular.
    expect(outside(ws)).toMatch(/:root\s*\{[^}]*--bottom-nav-height:\s*0px/);
    expect(workspace).toMatch(/orderLayout = width <= 900 \? 'overlay' : 'columns'/);
  });
  it('en las pestañas de Mostrador sin «Ver pedido» (Pedidos, Historial, Clientes) el aviso vuelve a la altura general', () => {
    expect(decl(outside(ui), MOST_OTRA, 'bottom')).toBe('calc(var(--bottom-nav-height, 0px) + 20px)');
    // «Ver pedido» solo se dibuja en la pestaña «Nuevo pedido» y el panel declara la pestaña en data-most-tab.
    expect(mostJs).toMatch(/panel\.dataset\.mostTab = mostradorTab;/);
    const fn = mostJs.slice(mostJs.indexOf('function _renderPedidoTab('));
    expect(fn.slice(0, fn.indexOf('\nfunction ')).includes('id="most-cart-open"')).toBe(true);
    expect(mostJs.match(/id="most-cart-open"/g)).toHaveLength(1);
    // Regla aparte, después de la general: si :has() no se entiende, solo se pierde esta (el aviso queda más alto).
    expect(ui.indexOf(MOST_OTRA)).toBeGreaterThan(ui.indexOf(MOST + ' {'));
  });
  it('con el pedido en columna (computadora) ninguna regla de .st-host depende de la barra', () => {
    const fuera = rules(ui).filter(r => !r.media && /\.st-host/.test(r.sel) && /bottom-nav/.test(r.body));
    expect(fuera.map(r => r.sel)).toEqual([MOST, MOST_OTRA]);
    expect(fuera.every(r => r.sel.startsWith('[data-order-layout="overlay"]'))).toBe(true);
  });
  // Control de cascada (observación del revisor): leer el texto no alcanza si una regla posterior pisa a éstas.
  it('no hay otra regla de .st-host con bottom (ni después, ni en otra hoja de estilos) que pise estas', () => {
    const conBottom = rules(ui).filter(r => /\.st-host/.test(r.sel) && /(^|;)\s*(bottom|inset)\s*:/.test(r.body))
      .map(r => [r.media, r.sel, decl(`}${r.sel}{${r.body}}`, r.sel, 'bottom')]);
    expect(conBottom).toEqual([
      [null, '.st-host', '20px'],
      ['(max-width: 768px)', '.st-host', 'calc(var(--bottom-nav-height, 0px) + 20px)'],
      [null, MOST, 'calc(var(--bottom-nav-height, 0px) + 12px + 52px + 20px)'],
      [null, MOST_OTRA, 'calc(var(--bottom-nav-height, 0px) + 20px)'],
    ]);
    // Ni !important ni otra posición en las reglas del aviso.
    expect(rules(ui).filter(r => /\.st-host/.test(r.sel)).some(r => /!important|position:(?!\s*fixed)/.test(r.body))).toBe(false);
    for (const f of readdirSync(new URL('../src/styles/', import.meta.url)).filter(f => f.endsWith('.css') && f !== 'sahten-ui.css')) {
      expect(read(f), f).not.toMatch(/st-host|sahten-toasts/);
    }
  });
});
