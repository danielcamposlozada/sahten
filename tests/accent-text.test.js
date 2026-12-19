// Acción 13 de la auditoría de UX (decisión del dueño, 29/11/2026): el texto naranja pasa a un ámbar
// oscuro con contraste suficiente y el texto sobre el naranja pasa a oscuro. El naranja de marca
// (--accent) no cambia en fondos, bordes, botones ni logos.
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './helpers.js';
import { buildTestBundle, openApp } from './app-harness.js';
import { contrastRatio, accentTextColors, paletteSurfaces, shiftToContrast, LIGHT_TEXT_SURFACES, FACTORY_ACCENT_TEXT } from '../src/ui/contrast.js';
import { accentColorProblems } from './accent-color-rules.js';

const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const enhancements = read('src/legacy/sahten-enhancements.js');
const PALETTES = [...enhancements.slice(enhancements.indexOf('const PALETTES'), enhancements.indexOf('const DEFAULT_CUST'))
  .matchAll(/id:\s*'(\w+)'[^}]*?primary:\s*'(#[\da-f]{6})',\s*primaryDark:\s*'(#[\da-f]{6})'[^}]*?accent:\s*'(#[\da-f]{6})'/gi)]
  .map(m => ({ id: m[1], primary: m[2], primaryDark: m[3], accent: m[4] }));

describe('texto de acento por paleta', () => {
  it('la paleta de fábrica usa los valores decididos: #9C5300 en claro, #FFA733 en oscuro y sobre el verde', () => {
    expect(accentTextColors('#F28C00', '#235328', '#1a3e1f')).toEqual({ light: '#9C5300', dark: '#FFA733', onPrimary: '#FFA733' });
    // El peor fondo claro conocido (beige de paneles #F4E9D5) y el verde de la barra lateral.
    expect(contrastRatio('#9C5300', '#f4e9d5')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFA733', '#2c4d31')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFA733', '#235328')).toBeGreaterThanOrEqual(4.5);
    // Control positivo: el naranja de marca como letra no llega en ninguno de esos fondos.
    expect(contrastRatio('#F28C00', '#ffffff')).toBeLessThan(4.5);
    expect(contrastRatio('#F28C00', '#2c4d31')).toBeLessThan(4.5);
  });

  it('cada paleta cumple 4,5:1 en claro, en oscuro y sobre su primario', () => {
    expect(PALETTES).toHaveLength(8);
    for (const p of PALETTES) {
      const t = accentTextColors(p.accent, p.primary, p.primaryDark), s = paletteSurfaces(p.primary);
      for (const bg of LIGHT_TEXT_SURFACES.concat(s.light)) expect(contrastRatio(t.light, bg), `${p.id} claro sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
      for (const bg of s.dark.concat([p.primary, p.primaryDark])) expect(contrastRatio(t.dark, bg), `${p.id} oscuro sobre ${bg}`).toBeGreaterThanOrEqual(4.5);
      for (const bg of [p.primary, p.primaryDark]) expect(contrastRatio(t.onPrimary, bg), `${p.id} sobre el primario ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('cambia el acento lo mínimo: el paso anterior no llega y un acento que ya cumple no se toca', () => {
    const bgs = ['#ffffff', '#f4e9d5'], worst = c => Math.min(...bgs.map(b => contrastRatio(c, b)));
    const c = shiftToContrast('#E8A53D', bgs, '#000000');
    const step = [...Array(101).keys()].find(k => mix('#e8a53d', k / 100) === c);
    expect(step).toBeGreaterThan(0);
    expect(worst(c)).toBeGreaterThanOrEqual(4.5);
    expect(worst(mix('#e8a53d', (step - 1) / 100))).toBeLessThan(4.5);
    expect(shiftToContrast('#1c1c1e', bgs, '#000000')).toBe('#1c1c1e');
  });

  it('node scripts/check-contrast.mjs pasa e informa las combinaciones de texto de acento', () => {
    const out = execFileSync(process.execPath, [path.join(root, 'scripts/check-contrast.mjs')], { encoding: 'utf8' });
    expect(out).toMatch(/Texto de acento: \d+ pares cumplen 4,5:1/);
    expect(out).toContain('Fábrica: #9C5300 en claro, #FFA733 en oscuro, #FFA733 sobre el verde.');
    expect(FACTORY_ACCENT_TEXT.light).toBe('#9C5300');
  });
});

function mix(hex, t) {
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('');
}

describe('reglas de color de acento en las hojas tratadas', () => {
  // Archivos de esta pasada. Quedan fuera (otra acción en curso o zona protegida, ver el handoff):
  // src/ui/local-profit.*, src/legacy/sahten-menuonline.js, src/styles/sahten-menuonline.css, src/ui/dialog.js, src/online/roles.js.
  const TREATED = [
    'index.html',
    'src/styles/app.css', 'src/styles/sahten-enhancements.css', 'src/styles/sahten-mostrador.css', 'src/styles/sahten-projects.css',
    'src/styles/sahten-workspace.css', 'src/styles/sahten-ui.css', 'src/styles/promotions.css', 'src/styles/sahten-reportes.css',
    'src/legacy/app.js', 'src/legacy/app-late.js', 'src/legacy/sahten-mostrador.js', 'src/legacy/sahten-tienda.js', 'src/legacy/sahten-ux.js',
    'src/legacy/sahten-setup.js', 'src/legacy/sahten-estrategia.js', 'src/legacy/sahten-reportes.js', 'src/legacy/sahten-enhancements.js',
    'src/ui/tour.js', 'src/ui/ask.js',
  ];

  it('control positivo: detecta texto con --accent, naranja fijo como letra y blanco sobre acento', () => {
    const bad = [
      '.x { color: var(--accent); }',
      '.x{color:var(--accent, #F28C00)}',
      '<span style="font-size:10px;color:#F28C00">a</span>',
      "'<span style=\"color:#d68910\">'",
      '<svg stroke="var(--accent)"></svg>',
      '.b { background: var(--accent); color: white; }',
      '.b{background:var(--accent);border-color:var(--accent);color:#fff}',
      '<button style="background:var(--accent,#F28C00);color:#fff">a</button>',
      "b.style.cssText = 'background:var(--accent);color:#ffffff'",
    ];
    for (const s of bad) expect(accentColorProblems(s).length, s).toBeGreaterThan(0);
  });

  it('no da falsos positivos con bordes, fondos, rellenos ni el texto correcto', () => {
    const ok = [
      '.x { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }',
      '.x { border-bottom-color: var(--accent); background-color: rgba(242,140,0,.1); color: var(--accent-text); }',
      '.bar { background: var(--accent); }',
      '.c { background: var(--primary); color: white; }',
      '.d { outline-color: var(--accent); caret-color: var(--accent); }',
      '<div style="background:var(--accent);height:3px"></div><span style="color:#fff">x</span>',
      '.p[style*="color:#F28C00"] { color: var(--accent-text) !important; }',
      "const pc = ['#F28C00', '#d68910'];",
    ];
    for (const s of ok) expect(accentColorProblems(s), s).toEqual([]);
  });

  it('ninguna hoja tratada usa --accent como letra ni deja letra blanca sobre el acento', () => {
    for (const f of TREATED) expect(accentColorProblems(read(f)).map(p => `${p.kind}: ${p.snippet}`), f).toEqual([]);
  });

  it('las clases corregidas usan --on-accent sobre el fondo de acento', () => {
    const css = ['src/styles/app.css', 'src/styles/sahten-enhancements.css', 'src/styles/sahten-mostrador.css'].map(read).join('\n')
      + read('src/legacy/sahten-setup.js') + read('src/legacy/sahten-estrategia.js');
    for (const sel of ['.sw-btn.pri', '.stock-tab.active .stock-tab-count', '.wk-badge.orange', '.es-btn.pri', '.rep-preset-btn.active', '[data-theme="dark"] .btn-accent']) {
      const at = css.indexOf(sel + '{') >= 0 ? css.indexOf(sel + '{') : css.indexOf(sel + ' {');
      expect(at, sel).toBeGreaterThanOrEqual(0);
      expect(css.slice(at, css.indexOf('}', at)), sel).toMatch(/(?<![-\w])color\s*:\s*var\(--on-accent\)/);
    }
  });

  it('--accent sigue siendo el naranja de marca; el texto de acento se define en claro y en oscuro', () => {
    expect(read('src/styles/app.css')).toMatch(/--accent:\s*#F28C00/);
    const ws = read('src/styles/sahten-workspace.css');
    expect(ws).toMatch(/:root \{[^}]*--accent-text-light: #9C5300;[^}]*--accent-text: var\(--accent-text-light\)/);
    expect(ws).toMatch(/\[data-theme="dark"\] \{ --accent-text: var\(--accent-text-dark\); --accent-text-on-primary: var\(--accent-text-dark\); \}/);
  });
});

describe('ámbar de semáforo como letra: --warn-text (decisión del dueño, 29/11/2026)', () => {
  // No es el naranja de marca: márgenes del 30 al 45 % (marginColor), stock «Bajo» y merma. Tiene variable propia
  // (no --accent-text) para seguir siendo ámbar con cualquier paleta.
  const ws = read('src/styles/sahten-workspace.css'), enh = read('src/styles/sahten-enhancements.css');
  const varValue = (css, name) => (css.match(new RegExp(name + ':\\s*(#[\\da-f]{6})', 'i')) || [])[1];
  const LIGHT = varValue(ws, '--warn-text-light'), DARK = varValue(ws, '--warn-text-dark');
  const over = (rgb, a, base) => '#' + [1, 3, 5].map((i, k) => Math.round(rgb[k] * a + parseInt(base.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');
  // Fondos reales en claro: insignias de margen (#fef9e7), stock y merma (#fff8e1), tablas y tarjetas (blanco, #f1f4f1),
  // caja del indicador de stock (#f9f6ee) con la píldora #d6891022 encima. Esa caja queda crema también en modo oscuro.
  const LIGHT_BGS = ['#fef9e7', '#fff8e1', '#ffffff', '#f1f4f1', '#f9f6ee', over([214, 137, 16], 0x22 / 255, '#f9f6ee')];
  // En oscuro: superficies de la paleta de fábrica y las fijas, sin tinte y con los tintes que el modo oscuro pone
  // a #fef9e7 (rgba(242,140,0,.12)) y a #fff8e1 (rgba(242,140,0,.10)).
  const DARK_BASES = [...new Set(paletteSurfaces('#235328').dark.concat(['#0e1610', '#162019', '#1e2b22', '#273830']))];
  const DARK_BGS = DARK_BASES.flatMap(b => [b, over([242, 140, 0], 0.12, b), over([242, 140, 0], 0.10, b)]);
  const worst = (c, bgs) => Math.min(...bgs.map(b => contrastRatio(c, b)));

  it('--warn-text vale #9C5300 en claro y #f0a830 en oscuro, y no depende de la paleta', () => {
    expect(LIGHT).toBe('#9C5300');
    expect(DARK).toBe('#f0a830');
    expect(ws).toMatch(/:root \{[^}]*--warn-text: var\(--warn-text-light\)/);
    expect(ws).toMatch(/\[data-theme="dark"\] \{ --warn-text: var\(--warn-text-dark\); \}/);
    // applyPaletteColors no la toca: con otra paleta sigue siendo ámbar.
    expect(read('src/legacy/sahten-enhancements.js')).not.toContain('--warn-text');
  });

  it('se lee (4,5:1) sobre sus fondos reales en claro y en oscuro; el ámbar anterior no', () => {
    expect(worst(LIGHT, LIGHT_BGS)).toBeGreaterThanOrEqual(4.5);
    expect(worst(DARK, DARK_BGS)).toBeGreaterThanOrEqual(4.5);
    // Control positivo: con #d68910 como letra en claro la comprobación falla en todos los fondos claros.
    for (const bg of LIGHT_BGS) expect(contrastRatio('#d68910', bg), bg).toBeLessThan(4.5);
    expect(worst('#d68910', LIGHT_BGS)).toBeLessThan(3);
    // y el valor oscuro sobre la caja crema del indicador tampoco: por eso ahí va -light.
    expect(worst(DARK, LIGHT_BGS.slice(-2))).toBeLessThan(4.5);
  });

  it('app.js: margen medio y merma usan la variable; umbrales y demás colores sin cambios', () => {
    const app = read('src/legacy/app.js');
    expect(app).toContain("if(pct>=0.30) return {bg:'#fef9e7',text:'var(--warn-text)'};");
    expect(app).toContain("if(pct>=0.45) return {bg:'#d6eed7',text:'#235328'};");
    expect(app).toContain("const mtexts={ingreso:'#235328',egreso:'#c0392b',ajuste:'#2980b9',merma:'var(--warn-text)'};");
    expect(app).toContain("const mcolors={ingreso:'#d6eed7',egreso:'#fde8e6',ajuste:'#d6eaf8',merma:'#fff8e1'};");
    // Stock «Bajo»: #d68910 sigue siendo color de la barra y del borde; la letra la cambia una regla de CSS.
    expect(app).toMatch(/sb = '#fff8e1'; st = '#d68910'; sl = 'Bajo'/);
    expect(enh).toContain('.stock-alert[style*="color:#d68910"] { color: var(--warn-text) !important; }');
    expect(enh).toContain('#sm-stock-indicator [style*="color:#d68910"] { color: var(--warn-text-light) !important; }');
  });

  it('el parche oscuro de #d68910 sigue mientras queden letras con ese literal (tiers, informes)', () => {
    const patch = '[data-theme="dark"] [style*="color:#d68910"] { color: #f0a830 !important; }';
    expect(read('src/legacy/app.js')).toMatch(/\{ id:'T2'[^}]*color:'#d68910'/);
    expect(enh).toContain(patch);
    // Control positivo: sin el parche, la comprobación falla.
    expect(enh.replace(patch, '')).not.toContain(patch);
  });
});

describe('la app pinta el ámbar de semáforo con --warn-text', () => {
  beforeAll(() => buildTestBundle(), 120000);

  it('margen del 30 al 45 % en Tabla y Grilla, merma en el historial e indicador «Bajo»', async () => {
    const a = await openApp(), w = a.window, d = w.document;
    try {
      await w.SAHTEN.project.openDemo();
      // Umbrales intactos.
      expect(w.eval('marginColor(0.2999).text')).toBe('#c0392b');
      expect(w.eval('marginColor(0.30).text')).toBe('var(--warn-text)');
      expect(w.eval('marginColor(0.4499).text')).toBe('var(--warn-text)');
      expect(w.eval('marginColor(0.45).text')).toBe('#235328');
      // Caso armado: un producto propio con margen del 38 % (no se depende de los datos de ejemplo).
      w.INGREDIENTES.push({ id: 'warn_ing', name: 'Insumo ámbar', unit: 'g', cantidad: 1000, grPaquete: 1000, precioPkg: 1000 });
      w.PRODUCTS.push({ id: 'warn_prod', name: 'Producto ámbar', tier: 'T3', ingredients: [{ ingId: 'warn_ing', qty: 1000, unit: 'g' }], packaging: [], combos: [], porciones: 1 });
      w.initStock();
      const p = w.PRODUCTS.at(-1), cost = w.costPerUnit(p) + w.gfAssigned(p);
      p.precioMostrador = Math.round(cost / 0.62);
      const m = w.marginPct(w.mostradorFinalPrice(p), cost);
      expect(m).toBeGreaterThanOrEqual(0.30); expect(m).toBeLessThan(0.45);
      w.showPanel('productos');
      const pct = (m * 100).toFixed(1) + '%';
      w.setProdView('tabla');
      const row = [...d.querySelectorAll('#prod-tbody .margin-badge')].find(e => e.textContent === pct);
      expect(row?.getAttribute('style')).toContain('color:var(--warn-text)');
      w.setProdView('grilla');
      const card = [...d.querySelectorAll('#prod-grid-container .prod-card-margin')].find(e => e.textContent === pct);
      expect(card?.getAttribute('style')).toContain('color:var(--warn-text)');
      expect(card?.getAttribute('style')).toContain('background:#fef9e7');
      // Merma de hoy en el historial de Stock.
      w.MOVIMIENTOS.push({ fecha: new Date().toLocaleDateString('es-AR') + ' 10:00', ing: 'Insumo ámbar', tipo: 'merma', qty: 5, nota: 'prueba', categoria: 'ingrediente', unit: 'g' });
      w.showPanel('stock');
      const merma = [...d.querySelectorAll('#stock-movs .mov-badge')].find(e => e.textContent === 'merma');
      expect(merma?.getAttribute('style')).toBe('background:#fff8e1;color:var(--warn-text)');
      // Indicador del movimiento con stock bajo: mantiene el literal (la píldora usa #d6891022 de fondo) y la regla lo toma.
      w.STOCK.warn_ing.actual = 10; w.STOCK.warn_ing.minimo = 100;
      w.showStockModal(); d.getElementById('sm-ing').value = 'warn_ing'; w.updateStockIndicator();
      const pill = [...d.querySelectorAll('#sm-stock-indicator span')].find(e => e.textContent === 'Bajo');
      expect(pill?.getAttribute('style')).toContain('background:#d6891022;color:#d68910');
      expect(pill?.matches('#sm-stock-indicator [style*="color:#d68910"]')).toBe(true);
    } finally { w.close(); }
  }, 60000);
});

describe('la app aplica el texto de acento de cada paleta', () => {
  beforeAll(() => buildTestBundle(), 120000);

  it('fábrica y otras paletas: --accent intacto y texto de acento derivado en línea', async () => {
    const a = await openApp();
    const w = a.window, style = () => w.document.documentElement.style;
    w.eval(`_cust.paletteId='sahten'; _cust.customPrimary=null; _cust.customAccent=null; custApply();`);
    expect(style().getPropertyValue('--accent').toLowerCase()).toBe('#f28c00');
    expect(style().getPropertyValue('--accent-text-light')).toBe('#9C5300');
    expect(style().getPropertyValue('--accent-text-dark')).toBe('#FFA733');
    expect(style().getPropertyValue('--accent-text-on-primary-light')).toBe('#FFA733');
    // Nunca se fija --accent-text en línea: así [data-theme="dark"] puede cambiarlo.
    expect(style().getPropertyValue('--accent-text')).toBe('');
    for (const p of PALETTES.filter(x => x.id !== 'sahten')) {
      w.eval(`_cust.paletteId='${p.id}'; custApply();`);
      const t = accentTextColors(p.accent, p.primary, p.primaryDark);
      expect(style().getPropertyValue('--accent').toLowerCase(), p.id).toBe(p.accent.toLowerCase());
      expect(style().getPropertyValue('--accent-text-light'), p.id).toBe(t.light);
      expect(style().getPropertyValue('--accent-text-dark'), p.id).toBe(t.dark);
      expect(style().getPropertyValue('--accent-text-on-primary-light'), p.id).toBe(t.onPrimary);
    }
    // Colores propios: mismo cálculo sobre el acento elegido.
    w.eval(`_cust.paletteId='sahten'; _cust.customPrimary='#123456'; _cust.customAccent='#ffcc00'; custApply();`);
    const custom = accentTextColors('#ffcc00', '#123456', w.eval(`shadeColor('#123456', -20)`));
    expect(style().getPropertyValue('--accent-text-light')).toBe(custom.light);
    expect(contrastRatio(custom.light, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    w.close();
  }, 60000);
});
