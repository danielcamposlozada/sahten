// Reportes › Mostrador: días de Buenos Aires (como el bloque «Hoy»), rangos y pedidos que cuentan.
// Los instantes van con su desfase explícito: el resultado no depende de la zona del equipo (el CI corre en UTC).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { reportToday, reportDateRange, orderDay, orderHour, ordersInRange, salesOrders } from '../src/core/report-days.js';
import { localDayKey } from '../src/core/today-summary.js';

const NIGHT = '2026-12-08T22:00:00-03:00';          // martes 8, 22:00 en Buenos Aires = 9/12 01:00 UTC
const at = iso => new Date(iso);

afterEach(() => { vi.useRealTimers(); });

describe('día de Buenos Aires', () => {
  it('«hoy» con el reloj a las 22:00 de Buenos Aires es la fecha local, no la de UTC', () => {
    expect(reportToday(at(NIGHT))).toBe('2026-12-08');
    vi.useFakeTimers(); vi.setSystemTime(at(NIGHT));
    expect(reportToday()).toBe('2026-12-08');
    expect(reportDateRange('today')).toEqual({ from: '2026-12-08', to: '2026-12-08' });
  });

  it('un pedido de las 22:30 (01:30 UTC del día siguiente) cae en su día local; uno de las 00:30 local, en el día nuevo', () => {
    expect(orderDay({ createdAt: '2026-12-09T01:30:00.000Z' })).toBe('2026-12-08');
    expect(orderDay({ createdAt: '2026-12-09T03:30:00.000Z' })).toBe('2026-12-09');
    expect(orderDay({ createdAt: '2026-12-08T22:30:00-03:00' })).toBe('2026-12-08');
    expect(orderDay({})).toBeNull();
    expect(orderDay({ createdAt: 'no es fecha' })).toBeNull();
    expect(orderDay(null)).toBeNull();
  });

  it('la hora del pedido es la de Buenos Aires (gráfico «Ventas por hora»)', () => {
    expect(orderHour({ createdAt: '2026-12-09T01:30:00.000Z' })).toBe(22);
    expect(orderHour({ createdAt: '2026-12-09T03:30:00.000Z' })).toBe(0);
    expect(orderHour({ createdAt: '2026-12-08T16:00:00.000Z' })).toBe(13);
    expect(orderHour({ createdAt: '2026-12-08T13:05:00-03:00' })).toBe(13);
    expect(orderHour({})).toBeNull();
    expect(orderHour({ createdAt: 'no es fecha' })).toBeNull();
  });

  it('usa el mismo cálculo que el bloque «Hoy» (localDayKey)', () => {
    for (const s of ['2026-12-09T01:30:00.000Z', '2026-12-09T02:59:59.999Z', '2026-12-09T03:00:00.000Z', '2026-03-01T02:00:00Z'])
      expect(orderDay({ createdAt: s })).toBe(localDayKey(s));
  });
});

describe('rangos de los botones', () => {
  it('martes 8/12 a las 22:00 de Buenos Aires', () => {
    const r = p => reportDateRange(p, at(NIGHT));
    expect(r('today')).toEqual({ from: '2026-12-08', to: '2026-12-08' });
    expect(r('yesterday')).toEqual({ from: '2026-12-07', to: '2026-12-07' });
    expect(r('week')).toEqual({ from: '2026-12-07', to: '2026-12-08' });
    expect(r('last_week')).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(r('month')).toEqual({ from: '2026-12-01', to: '2026-12-08' });
    expect(r('last_month')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(r('7d')).toEqual({ from: '2026-12-02', to: '2026-12-08' });
    expect(r('30d')).toEqual({ from: '2026-11-09', to: '2026-12-08' });
    expect(r('90d')).toEqual({ from: '2026-09-10', to: '2026-12-08' });
    expect(r('all')).toEqual({ from: null, to: null });
    expect(r('custom')).toEqual({ from: null, to: null });
  });

  it('el último día del mes a la noche sigue siendo ese mes', () => {
    const now = at('2026-11-30T22:00:00-03:00');        // 1/12 01:00 UTC
    expect(reportDateRange('month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(reportDateRange('last_month', now)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(reportDateRange('today', at('2026-12-01T00:30:00-03:00'))).toEqual({ from: '2026-12-01', to: '2026-12-01' });
    expect(reportDateRange('last_month', at('2026-01-10T12:00:00-03:00'))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('la semana va de lunes a domingo: el domingo cae en la semana del lunes anterior', () => {
    expect(reportDateRange('week', at('2026-12-13T21:30:00-03:00'))).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(reportDateRange('last_week', at('2026-12-13T21:30:00-03:00'))).toEqual({ from: '2026-11-30', to: '2026-12-06' });
    expect(reportDateRange('week', at('2026-12-12T12:00:00-03:00'))).toEqual({ from: '2026-12-07', to: '2026-12-12' });
    expect(reportDateRange('week', at('2026-12-07T23:30:00-03:00'))).toEqual({ from: '2026-12-07', to: '2026-12-07' });
  });
});

describe('pedidos que cuentan', () => {
  const orders = [
    { id: 'tarde', createdAt: '2026-12-08T16:00:00.000Z', total: 10000, status: 'retirado' },
    { id: 'noche', createdAt: '2026-12-09T01:30:00.000Z', total: 5000, status: 'retirado' },     // 22:30 del 8
    { id: 'madrugada', createdAt: '2026-12-09T03:30:00.000Z', total: 3000, status: 'listo' },  // 00:30 del 9
    { id: 'cancelado', createdAt: '2026-12-08T23:00:00.000Z', total: 7000, status: 'cancelado' },
    { id: 'sinFecha', total: 900, status: 'retirado' },
    { id: 'roto', createdAt: 'ayer', total: 800, status: 'retirado' },
  ];
  const ids = list => list.map(o => o.id);

  it('el rango compara el día de Buenos Aires', () => {
    expect(ids(ordersInRange(orders, { from: '2026-12-08', to: '2026-12-08' }))).toEqual(['tarde', 'noche', 'cancelado']);
    expect(ids(ordersInRange(orders, { from: '2026-12-09', to: '2026-12-09' }))).toEqual(['madrugada']);
    expect(ids(ordersInRange(orders, { from: '2026-12-09' }))).toEqual(['madrugada']);
    expect(ids(ordersInRange(orders, { to: '2026-12-08' }))).toEqual(['tarde', 'noche', 'cancelado']);
  });

  it('sin fecha (o con fecha inválida) no cuenta en un rango con fechas; en «Todo» sí, como antes', () => {
    expect(ids(ordersInRange(orders, { from: '2000-01-01', to: '2099-12-31' }))).not.toContain('sinFecha');
    expect(ids(ordersInRange(orders, { from: '2000-01-01', to: '2099-12-31' }))).not.toContain('roto');
    expect(ids(ordersInRange(orders, {}))).toEqual(ids(orders));
    expect(ids(ordersInRange(orders))).toEqual(ids(orders));
    expect(ordersInRange(null, {})).toEqual([]);
  });

  it('un cancelado no suma ventas ni pedidos', () => {
    const day = salesOrders(ordersInRange(orders, { from: '2026-12-08', to: '2026-12-08' }));
    expect(ids(day)).toEqual(['tarde', 'noche']);
    expect(day.reduce((s, o) => s + o.total, 0)).toBe(15000);
    expect(salesOrders([null, { status: 'cancelado' }])).toEqual([]);
  });
});
