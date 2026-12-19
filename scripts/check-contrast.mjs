import fs from 'node:fs';
import { contrastRatio, contrastText, accentTextColors, paletteSurfaces, LIGHT_TEXT_SURFACES, FACTORY_ACCENT_TEXT } from '../src/ui/contrast.js';

const source = fs.readFileSync(new URL('../src/legacy/sahten-enhancements.js', import.meta.url), 'utf8');
const palettes = source.slice(source.indexOf('const PALETTES'), source.indexOf('const DEFAULT_CUST'));
const colors = [...palettes.matchAll(/(?:primary|accent)(?:Light)?:\s*'(#[\da-f]{6})'/gi)].map(m => m[1]);
if (colors.length < 32) throw new Error('No se encontraron todas las paletas de marca.');
// También cubre los grises de transición, donde elegir siempre blanco u oscuro falla.
for (let n = 0; n <= 255; n++) colors.push('#' + n.toString(16).padStart(2, '0').repeat(3));
for (const background of colors) {
  const foreground = contrastText(background), ratio = contrastRatio(foreground, background);
  if (ratio < 4.5) throw new Error(`${foreground} sobre ${background}: ${ratio.toFixed(2)}:1`);
}
console.log(`Contraste de texto de marca: ${colors.length} pares cumplen 4,5:1.`);
console.log(`Naranja actual: ${contrastText('#F28C00')} sobre #F28C00 = ${contrastRatio(contrastText('#F28C00'), '#F28C00').toFixed(2)}:1.`);

// Texto de acento (--accent-text): cada paleta de fábrica y cada acento de las combinaciones anteriores
// con cada primario de las paletas, en claro, en oscuro y sobre el primario.
const shade = (hex, percent) => '#' + [0, 2, 4].map(i => Math.max(0, Math.min(255, parseInt(hex.slice(1 + i, 3 + i), 16) + Math.round(255 * percent / 100))).toString(16).padStart(2, '0')).join('');
const palettePairs = [...palettes.matchAll(/primary:\s*'(#[\da-f]{6})',\s*primaryDark:\s*'(#[\da-f]{6})'[^}]*?accent:\s*'(#[\da-f]{6})'/gi)].map(m => ({ primary: m[1], primaryDark: m[2], accent: m[3] }));
if (palettePairs.length !== 8) throw new Error(`Se esperaban 8 paletas de marca y se leyeron ${palettePairs.length}.`);
let accentPairs = 0;
const verify = (accent, primary, primaryDark) => {
  const text = accentTextColors(accent, primary, primaryDark), surfaces = paletteSurfaces(primary);
  const darkPrimary = contrastRatio('#ffffff', primary) >= contrastRatio('#000000', primary);
  const sets = {
    light: LIGHT_TEXT_SURFACES.concat(surfaces.light),
    dark: surfaces.dark.concat(darkPrimary ? [primary, primaryDark] : []),
    onPrimary: [primary, primaryDark],
  };
  for (const [mode, backgrounds] of Object.entries(sets)) for (const background of backgrounds) {
    const ratio = contrastRatio(text[mode], background);
    if (ratio < 4.5) throw new Error(`Texto de acento ${mode} ${text[mode]} (acento ${accent}, primario ${primary}) sobre ${background}: ${ratio.toFixed(2)}:1`);
    accentPairs++;
  }
  return text;
};
const factory = verify(FACTORY_ACCENT_TEXT.accent, FACTORY_ACCENT_TEXT.primary, '#1a3e1f');
if (factory.light !== '#9C5300') throw new Error(`El texto de acento de fábrica debe ser #9C5300 (decisión del dueño) y es ${factory.light}.`);
for (const p of palettePairs) verify(p.accent, p.primary, p.primaryDark);
// Colores propios (Ajustes › Marca): el oscuro del primario sale de shadeColor(primary, -20).
for (const accent of colors) for (const p of palettePairs) verify(accent, p.primary, shade(p.primary, -20));
console.log(`Texto de acento: ${accentPairs} pares cumplen 4,5:1 (8 paletas y ${colors.length} acentos × 8 primarios, en claro, oscuro y sobre el primario).`);
console.log(`Fábrica: ${factory.light} en claro, ${factory.dark} en oscuro, ${factory.onPrimary} sobre el verde.`);
