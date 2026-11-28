import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

// Las tarjetas de video 2 y 3 de la portada quedan envueltas en <details class="extra-reel">
// (scripts/deploy/editorial-home.mjs). Dentro del <details> cada .reel es :nth-child(2), así que la
// regla «.route-c .reel:nth-child(2){background:verde}» pintaba de verde también la tercera, que está
// declarada data-surface="orange" y lleva tinta oscura: texto ilegible.
describe('portada: color de las tarjetas de video', () => {
  const css = fs.readFileSync('media/sahten-editorial/production.css', 'utf8');
  const home = fs.readFileSync('media/sahten-editorial/home-approved.html', 'utf8');
  it('el diseño aprobado declara naranja, verde, naranja', () => {
    const surfaces = [...home.matchAll(/<article class="reel" data-surface="(\w+)"/g)].map(m => m[1]);
    expect(surfaces).toEqual(['orange', 'green', 'orange']);
  });
  it('una tarjeta naranja envuelta en .extra-reel conserva su fondo y su tinta', () => {
    expect(css).toMatch(/\.extra-reel \.reel\[data-surface="orange"\]\{background:var\(--orange\);color:var\(--surface-ink\)\}/);
    expect(css).toMatch(/\.extra-reel \.reel\[data-surface="orange"\] :is\(\.reel-index,small\)\{color:var\(--surface-ink\)\}/);
  });
});
