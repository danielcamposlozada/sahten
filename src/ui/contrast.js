// Colores opacos de marca: el texto se elige por contraste, no por el nombre de la paleta.
export function luminance(hex) {
  let value = String(hex || '').replace(/^#/, '');
  if (/^[\da-f]{3}$/i.test(value)) value = value.split('').map(c => c + c).join('');
  if (!/^[\da-f]{6}$/i.test(value)) return null;
  const rgb = [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16) / 255)
    .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}

export function contrastRatio(a, b) {
  const x = luminance(a), y = luminance(b);
  return x == null || y == null ? 1 : (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

export function contrastText(background) {
  if (contrastRatio('#1c1c1e', background) >= 4.5) return '#1c1c1e';
  return contrastRatio('#ffffff', background) >= 4.5 ? '#ffffff' : '#000000';
}

// ── Texto de acento ───────────────────────────────────────
// `--accent` es el color de la marca para fondos, bordes y rellenos; como letra sobre fondos claros
// no llega a 4,5:1. El texto y los íconos usan `--accent-text`, derivado del acento de cada tienda.
// Paleta de fábrica (verde #235328 + naranja #F28C00): valores decididos por el dueño (29/11/2026).
export const FACTORY_ACCENT_TEXT = { accent: '#f28c00', primary: '#235328', light: '#9C5300', dark: '#FFA733', onPrimary: '#FFA733' };
// Fondos claros reales de la app donde aparece texto de acento (blanco, --sand, cremas, beige de paneles).
export const LIGHT_TEXT_SURFACES = ['#ffffff', '#f4f6f4', '#fff8e8', '#fff4d6', '#f4e9d5', '#fef4e6'];

export function hexToHsl(hex) {
  const value = String(hex || '').replace(/^#/, '');
  if (!/^[\da-f]{6}$/i.test(value)) return null;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

export function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))) * 255).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Las mismas superficies que `applyPaletteColors` (src/legacy/sahten-enhancements.js) calcula desde el primario.
export function paletteSurfaces(primary) {
  const hsl = hexToHsl(primary);
  if (!hsl) return { light: [], dark: [] };
  const s = Math.min(hsl.s * .35, 25), side = Math.min(hsl.s * .6, 45), lightS = Math.min(hsl.s * .18, 18);
  return {
    light: [hslToHex(hsl.h, lightS, 96), hslToHex(hsl.h, lightS, 92)],
    dark: [6, 9, 13, 18].map(l => hslToHex(hsl.h, s, l)).concat([7, 12].map(l => hslToHex(hsl.h, side, l))),
  };
}

const mix = (hex, toward, t) => {
  const a = String(hex).replace(/^#/, ''), b = toward.replace(/^#/, '');
  return '#' + [0, 2, 4].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
};
const minRatio = (color, backgrounds) => Math.min(...backgrounds.map(bg => contrastRatio(color, bg)));

// Oscurece (hacia negro) o aclara (hacia blanco) el color en pasos de 1 % hasta que cumpla el mínimo
// contra todos los fondos. Conserva el tono; devuelve el primer paso que cumple (el cambio más chico).
export function shiftToContrast(color, backgrounds, toward, min = 4.5) {
  const base = String(color || '').toLowerCase();
  if (!/^#[\da-f]{6}$/.test(base) || !backgrounds.length) return base;
  for (let step = 0; step <= 100; step++) {
    const candidate = mix(base, toward, step / 100);
    if (minRatio(candidate, backgrounds) >= min) return candidate;
  }
  return toward;
}

// Texto de acento por paleta: `light` sobre fondos claros, `dark` sobre las superficies oscuras (y el
// primario si es oscuro), `onPrimary` sobre el primario (barra lateral, barra inferior y cajón en modo claro).
export function accentTextColors(accent, primary, primaryDark) {
  const a = String(accent || '').toLowerCase(), p = String(primary || '').toLowerCase();
  if (a === FACTORY_ACCENT_TEXT.accent && p === FACTORY_ACCENT_TEXT.primary) {
    const { light, dark, onPrimary } = FACTORY_ACCENT_TEXT;
    return { light, dark, onPrimary };
  }
  const surfaces = paletteSurfaces(p);
  const greens = [p, primaryDark].filter(c => luminance(c) != null);
  const darkPrimary = greens.length > 0 && contrastRatio('#ffffff', p) >= contrastRatio('#000000', p);
  const light = shiftToContrast(a, LIGHT_TEXT_SURFACES.concat(surfaces.light), '#000000');
  const dark = shiftToContrast(a, surfaces.dark.concat(darkPrimary ? greens : []), '#ffffff');
  const onPrimary = shiftToContrast(a, greens, darkPrimary ? '#ffffff' : '#000000');
  return { light, dark, onPrimary };
}
