// La portada lleva la descripción aprobada por el dueño (09/12/2026) con los 7 barrios,
// aunque el menu.json conservado traiga la anterior («delivery en Olivos, Martínez, Belgrano y Núñez»).
import { describe, it, expect } from 'vitest';
import { accurateEditorialMenu, HOME_SEO_DESCRIPTION } from '../scripts/deploy/editorial-home.mjs';
import { BARRIOS } from '../scripts/deploy/barrios-data.mjs';

const OLD = 'Comida árabe casera en Vicente López: shawarma, fatay y recetas sirias. Pedí online: retiro en Roca 1489 o delivery en Olivos, Martínez, Belgrano y Núñez.';
const base = () => ({ site: { seo: { description: OLD }, faq: { items: [] } }, products: [] });

describe('descripción de la portada', () => {
  it('reemplaza la descripción conservada por la aprobada', () => {
    expect(accurateEditorialMenu(base()).site.seo.description).toBe(HOME_SEO_DESCRIPTION);
  });
  it('control positivo: la conservada no nombra Florida ni La Lucila', () => {
    expect(/Florida|La Lucila/.test(OLD)).toBe(false);
  });
  it('nombra los 7 barrios de las páginas de barrio y entra en 160 caracteres', () => {
    for (const b of BARRIOS) expect(HOME_SEO_DESCRIPTION).toContain(b.nombre || b.name);
    expect(HOME_SEO_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });
  it('no publica cifras de envío ni mínimos', () => {
    expect(/\$|mínimo|gratis/i.test(HOME_SEO_DESCRIPTION)).toBe(false);
  });
});
