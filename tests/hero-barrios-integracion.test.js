// Integración del hero rotativo (#171) con las páginas de barrio (#170).
// Los enlaces del hero van a /delivery-y-retiro/<slug>/: cada slug tiene que tener su página generada,
// y la nota de dirección tiene que ser la misma que eligió el dueño para las páginas de barrio.
import { describe, it, expect } from 'vitest';
import { HERO_BARRIOS, HERO_ADDRESS_NOTE } from '../scripts/deploy/editorial-hero.mjs';
import { BARRIO_SLUGS, ADDRESS_NOTE } from '../scripts/deploy/barrios-pages.mjs';

export function heroBarrioMismatch(hero, pages) {
  const missing = hero.filter(s => !pages.includes(s));
  const extra = pages.filter(s => !hero.includes(s));
  return { missing, extra };
}

describe('hero ↔ páginas de barrio', () => {
  it('cada barrio del hero tiene página y no sobra ninguna página sin enlace en el hero', () => {
    expect(heroBarrioMismatch(HERO_BARRIOS, BARRIO_SLUGS)).toEqual({ missing: [], extra: [] });
  });

  it('control positivo: detecta un slug del hero sin página', () => {
    expect(heroBarrioMismatch([...HERO_BARRIOS, 'san-isidro'], BARRIO_SLUGS).missing).toEqual(['san-isidro']);
    expect(heroBarrioMismatch(HERO_BARRIOS.slice(1), BARRIO_SLUGS).extra).toEqual([HERO_BARRIOS[0]]);
  });

  it('la nota de dirección del hero es la misma que la de las páginas de barrio', () => {
    expect(HERO_ADDRESS_NOTE).toBe(ADDRESS_NOTE);
  });
});
