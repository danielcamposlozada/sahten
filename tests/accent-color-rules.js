// Reglas de color de acento (acción 13 de la auditoría de UX, decisión del dueño del 29/11/2026):
// el texto y los íconos de acento usan `--accent-text` (o `--accent-text-on-primary` sobre el verde);
// el texto sobre un fondo de acento usa `--on-accent`. `--accent` queda para fondos, bordes y rellenos.
const TEXT_ACCENT = /(?<![-\w])color\s*:\s*(?:var\(--accent(?:\s*,[^)]*)?\)|#f28c00\b|#d68910\b)/gi;
const STROKE_ACCENT = /(?:stroke|fill)\s*=\s*\\?["']var\(--accent\)/gi;
const ACCENT_BG = /(?<![-\w])background(?:-color)?\s*:\s*(?:var\(--accent(?:-light)?(?:\s*,[^)]*)?\)|#f28c00\b)/i;
const WHITE_TEXT = /(?<![-\w])color\s*:\s*(?:white|#fff(?:fff)?)(?![\w-])/i;

// Devuelve [{ kind, snippet }]. `kind`: 'texto-acento' (letra o ícono con --accent o el naranja fijo) o
// 'blanco-sobre-acento' (letra blanca en una regla o estilo en línea con fondo de acento).
export function accentColorProblems(source) {
  const out = [];
  for (const m of source.matchAll(TEXT_ACCENT)) {
    // Un selector de atributo ([style*="color:#F28C00"]) busca el color; no lo aplica.
    if (/\[style[*^$~|]?=\s*["']$/.test(source.slice(Math.max(0, m.index - 12), m.index))) continue;
    out.push({ kind: 'texto-acento', snippet: source.slice(Math.max(0, m.index - 60), m.index + 40) });
  }
  for (const m of source.matchAll(STROKE_ACCENT)) out.push({ kind: 'texto-acento', snippet: source.slice(Math.max(0, m.index - 60), m.index + 40) });
  // Reglas CSS (también las de CSS dentro de JS): solo bloques de declaraciones sin comillas ni código.
  for (const m of source.matchAll(/\{([^{}'"`$]*)\}/g)) {
    if (ACCENT_BG.test(m[1]) && WHITE_TEXT.test(m[1])) out.push({ kind: 'blanco-sobre-acento', snippet: m[0].slice(0, 160) });
  }
  // Estilos en línea: atributos style="…" (también escapados dentro de cadenas JS) y cssText.
  for (const m of source.matchAll(/style\s*=\s*\\?(["'])([^"'\\]*)|cssText\s*=\s*(["'])([^"']*)/g)) {
    const decl = m[2] ?? m[4] ?? '';
    if (ACCENT_BG.test(decl) && WHITE_TEXT.test(decl)) out.push({ kind: 'blanco-sobre-acento', snippet: decl.slice(0, 160) });
  }
  return out;
}
