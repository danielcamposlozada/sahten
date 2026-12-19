// Bloque «Hoy» de Inicio: lógica pura (src/core/today-summary.js).
import { describe, it, expect } from 'vitest';
import { todaySummary, localDayKey, toCents } from '../src/core/today-summary.js';

// 29/11/2026 a las 23:00 en Buenos Aires = 30/11 02:00 UTC.
const NOW = new Date('2026-11-29T23:00:00-03:00');
const order = (id, createdAt, total, status = 'retirado', extra = {}) => ({ id, createdAt, total, status, ...extra });

describe('día calendario de Buenos Aires', () => {
  it('un pedido de las 22:30 locales cuenta para ese día aunque en UTC ya sea el siguiente', () => {
    const at = '2026-11-30T01:30:00.000Z'; // 29/11 22:30 en Buenos Aires
    expect(at.split('T')[0]).toBe('2026-11-30'); // lo que hace Reportes hoy (UTC)
    expect(localDayKey(at)).toBe('2026-11-29');
    const t = todaySummary([order('a', at, 12500)], { now: NOW });
    expect(t.orders).toBe(1);
    expect(t.salesCents).toBe(1250000);
  });

  it('un pedido de las 00:30 locales es del día nuevo, no del anterior', () => {
    const at = '2026-11-30T03:30:00.000Z'; // 30/11 00:30 en Buenos Aires
    expect(localDayKey(at)).toBe('2026-11-30');
    expect(todaySummary([order('a', at, 9000)], { now: NOW }).orders).toBe(0);
    expect(todaySummary([order('a', at, 9000)], { now: new Date('2026-11-30T10:00:00-03:00') }).orders).toBe(1);
  });

  it('el 29/11 a las 00:30 locales (29/11 03:30 UTC) también es de hoy', () => {
    expect(todaySummary([order('a', '2026-11-29T03:30:00.000Z', 100)], { now: NOW }).orders).toBe(1);
    expect(todaySummary([order('b', '2026-11-29T02:59:59.000Z', 100)], { now: NOW }).orders).toBe(0); // 28/11 23:59:59
  });

  it('un pedido sin fecha o con fecha inválida no cuenta para hoy', () => {
    const t = todaySummary([order('a', undefined, 500), order('b', 'no-es-fecha', 500)], { now: NOW });
    expect(t.orders).toBe(0); expect(t.salesCents).toBe(0);
  });
});

describe('ventas, pedidos y ticket promedio (criterio de Reportes › Mostrador)', () => {
  it('suma totales reales en centavos enteros y promedia sin errores de coma flotante', () => {
    // importes reales de la carta (Mostrador): 13.850, 12.050 y 0,10 + 0,20 para forzar la coma flotante
    const list = [
      order('a', '2026-11-29T15:00:00-03:00', 13850),
      order('b', '2026-11-29T16:10:00-03:00', 12050),
      order('c', '2026-11-29T17:00:00-03:00', 0.1),
      order('d', '2026-11-29T18:00:00-03:00', 0.2),
      order('ayer', '2026-11-28T21:00:00-03:00', 99999),
    ];
    const t = todaySummary(list, { now: NOW });
    expect(t.day).toBe('2026-11-29');
    expect(t.orders).toBe(4);
    expect(t.salesCents).toBe(2590030);
    expect(Number.isInteger(t.salesCents)).toBe(true);
    expect(t.avgCents).toBe(647508); // 2.590.030 / 4 = 647.507,5 → 647.508
    expect(Number.isInteger(t.avgCents)).toBe(true);
  });

  it('un pedido cancelado no cuenta en ventas, pedidos ni ticket (decisión del dueño), ni como pendiente', () => {
    const list = [
      order('a', '2026-11-29T12:00:00-03:00', 10000, 'retirado'),
      order('x', '2026-11-29T12:30:00-03:00', 5000, 'cancelado'),
    ];
    const t = todaySummary(list, { now: NOW });
    expect(t.orders).toBe(1);
    expect(t.salesCents).toBe(1000000);
    expect(t.avgCents).toBe(1000000);
    expect(t.pending).toBe(0);
    // Solo cancelados: como un día sin pedidos (ticket «—», no $0).
    const solo = todaySummary([list[1]], { now: NOW });
    expect(solo.orders).toBe(0); expect(solo.salesCents).toBe(0); expect(solo.avgCents).toBeNull();
  });

  it('un total ausente o no numérico vale 0 (como `o.total||0` en Reportes)', () => {
    const t = todaySummary([order('a', '2026-11-29T12:00:00-03:00', undefined), order('b', '2026-11-29T12:00:00-03:00', 'x'), order('c', '2026-11-29T12:00:00-03:00', '2500')], { now: NOW });
    expect(t.orders).toBe(3); expect(t.salesCents).toBe(250000);
    expect(toCents(null)).toBe(0); expect(toCents(1234.565)).toBe(123457);
  });

  it('sin pedidos hoy: ceros y ticket promedio null (se muestra «—», nunca NaN)', () => {
    for (const list of [[], null, undefined, [order('ayer', '2026-11-28T12:00:00-03:00', 4000)]]) {
      const t = todaySummary(list, { now: NOW });
      expect(t.orders).toBe(0); expect(t.salesCents).toBe(0); expect(t.avgCents).toBeNull();
    }
  });
});

describe('pedidos pendientes (tablero de Pedidos: activeOnlineOrders)', () => {
  it('cuenta pendiente, en preparación, listo y en camino, de cualquier día; no retirado, entregado ni cancelado', () => {
    const list = ['pendiente', 'en_preparacion', 'listo', 'enviado', 'retirado', 'entregado', 'cancelado', 'completada']
      .map((s, i) => order('p' + i, '2026-11-29T12:00:00-03:00', 1000, s));
    list.push(order('viejo', '2026-11-20T12:00:00-03:00', 1000, 'listo'));
    const t = todaySummary(list, { now: NOW });
    expect(t.pending).toBe(5);
    expect(t.orders).toBe(7);   // los 8 de hoy menos el cancelado
  });
});
