// Los turnos de cada día se muestran en orden de inicio (mediodía antes que noche),
// aunque en la app se hayan cargado al revés. Caso real de /delivery-y-retiro/ (09/12/2026):
// «Lun: 18:00 a 22:00 y 12:00 a 15:00».
import { describe, it, expect } from 'vitest';
import { seoServiceHoursText } from '../src/online/seo.js';

const week = (day) => ({ enabled: true, timeZone: 'America/Argentina/Buenos_Aires', weekly: [[], day, day, day, day, day, day] });
const night = { start: '18:00', end: '22:00' }, noon = { start: '12:00', end: '15:00' };

describe('orden de los turnos en el texto de horarios', () => {
  it('pone el turno del mediodía antes que el de la noche aunque estén cargados al revés', () => {
    const text = seoServiceHoursText({ delivery: { hours: week([night, noon]) } }, 'delivery');
    expect(text.split('\n')[1]).toBe('Lun: 12:00 a 15:00 y 18:00 a 22:00');
  });

  it('no cambia los datos cargados', () => {
    const day = [night, noon];
    seoServiceHoursText({ delivery: { hours: week(day) } }, 'delivery');
    expect(day[0]).toBe(night);
  });

  it('control positivo: el orden cargado sin ordenar daría la noche primero', () => {
    const unsorted = [night, noon].map(p => p.start + ' a ' + p.end).join(' y ');
    expect(unsorted).toBe('18:00 a 22:00 y 12:00 a 15:00');
  });

  it('respeta el turno que cruza la medianoche', () => {
    const text = seoServiceHoursText({ delivery: { hours: week([{ start: '20:00', end: '01:00' }, noon]) } }, 'delivery');
    expect(text.split('\n')[1]).toBe('Lun: 12:00 a 15:00 y 20:00 a 01:00 (día siguiente)');
  });
});
