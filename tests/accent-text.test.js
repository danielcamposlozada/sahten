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

describe('ámbar de semáforo (#d68910) que app.js escribe en línea', () => {
  // No es el naranja de marca: son los márgenes medios (marginColor), la insignia de stock «Bajo» y la merma.
  // Llegan por variable, así que las reglas estáticas no los ven. En oscuro los aclara un parche de CSS.
  const patch = '[data-theme="dark"] [style*="color:#d68910"] { color: #f0a830 !important; }';
  it('mientras app.js los genere, el parche de modo oscuro sigue en la hoja', () => {
    const app = read('src/legacy/app.js');
    expect(app).toMatch(/text:'#d68910'/);
    expect(app).toMatch(/st = '#d68910'/);
    expect(read('src/styles/sahten-enhancements.css')).toContain(patch);
    // Control positivo: sin el parche, la comprobación falla.
    expect(read('src/styles/sahten-enhancements.css').replace(patch, '')).not.toContain(patch);
  });
  it('el color del parche se lee sobre las superficies oscuras; el original queda pendiente en claro', () => {
    for (const bg of ['#1c1c1e', '#2c2c2e']) expect(contrastRatio('#f0a830', bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#d68910', '#fef9e7')).toBeLessThan(4.5); // pendiente declarado, sin decidir
  });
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
