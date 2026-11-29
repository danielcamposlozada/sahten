// Avisos (sahtenToast, .st-host) por encima de la barra inferior en el celular (decisión del dueño, 29/11/2026).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../src/styles/' + f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const ui = read('sahten-ui.css');
const ws = read('sahten-workspace.css');
const most = read('sahten-mostrador.css');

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
  it('en Mostrador (≤768 px) queda además por encima de «Ver pedido», con los mismos números de sahten-mostrador.css', () => {
    const mob = mobileBlocks(ui);
    const v = decl(mob, '[data-order-layout="overlay"][data-current-panel="mostrador"] .st-host', 'bottom');
    expect(v).toBe('calc(var(--bottom-nav-height, 0px) + 12px + 52px + 20px)');
    const ver = outside(most);
    expect(decl(ver, '.most-cart-open', 'bottom')).toBe('calc(var(--bottom-nav-height, 0px) + 12px)');
    expect(decl(ver, '.most-cart-open', 'min-height')).toBe('52px');
  });
  it('ninguna regla de .st-host fuera del celular depende de la barra (≥769 px igual que antes)', () => {
    expect(outside(ui)).not.toMatch(/st-host[^{]*\{[^}]*bottom-nav/);
  });
});
