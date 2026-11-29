// Fusión del costo histórico por pedido (costs.saleCosts) entre dos equipos.
import { describe, it, expect } from 'vitest';
import { mergeSaleCosts, compareSaleCosts, validSaleCost, preserveLocalSales } from '../src/online/order-preservation.js';
import { applyPublicToFile } from '../src/online/roles.js';
import { syncHash } from '../src/online/sync.js';
import { emptyFile } from '../src/project/schema.js';
import { localMonthlyProfit } from '../src/core/local-profit.js';

// Importes en centavos enteros; el registro guarda pesos con 2 decimales.
const item = (revenue, variable, fixed, commission = 0) => ({ productId: 'x', name: 'X', qty: 1, revenue: revenue / 100, variable: variable / 100, fixed: fixed / 100, commission: commission / 100 });
const cost = (basis, capturedAt, cents = [1500000, 400000, 300000, 50000]) => ({ version: 1, basis, channel: 'mostrador', capturedAt, items: [item(...cents)] });
const AT_SALE = cost('at-sale', '2026-11-10T15:00:00.000Z');
const AT_SALE_LATER = cost('at-sale', '2026-11-12T15:00:00.000Z', [1500000, 999900, 300000, 50000]);
const QUOTE = cost('published-quote', '2026-11-09T15:00:00.000Z', [1500000, 100000, 100000, 0]);
const FROM_QUOTE = cost('from-quote', '2026-11-01T00:00:00.000Z');
const MISSING = { ...cost('at-sale', '2026-11-01T00:00:00.000Z'), items: [{ productId: 'x', name: 'X', missing: true }] };
const NAN = { ...cost('at-sale', '2026-11-01T00:00:00.000Z'), items: [{ ...item(1, 1, 1), variable: 'n/d' }] };
const EMPTY_ITEMS = { ...cost('at-sale', '2026-11-01T00:00:00.000Z'), items: [] };
const NO_DATE = cost('at-sale', undefined);
const sortKeys = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));

describe('validez de una entrada (la misma condición que usa la ganancia local)', () => {
  it('válida solo con ítems completos y numéricos', () => {
    expect([AT_SALE, QUOTE, FROM_QUOTE, NO_DATE].map(validSaleCost)).toEqual([true, true, true, true]);
    expect([MISSING, NAN, EMPTY_ITEMS, null, undefined, 'x', [], {}].map(validSaleCost)).toEqual([false, false, false, false, false, false, false, false]);
  });
});

describe('mergeSaleCosts', () => {
  it('une las entradas de los dos lados por id de pedido', () => {
    const m = mergeSaleCosts({ p1: AT_SALE, p2: AT_SALE }, { o1: QUOTE });
    expect(Object.keys(m)).toEqual(['o1', 'p1', 'p2']);
    expect(m).toEqual({ o1: QUOTE, p1: AT_SALE, p2: AT_SALE });
  });
  it('prioridad: válida > inválida; at-sale > published-quote > otra; capturedAt más antiguo', () => {
    expect(mergeSaleCosts({ a: MISSING }, { a: QUOTE }).a).toBe(QUOTE);
    expect(mergeSaleCosts({ a: QUOTE }, { a: NAN }).a).toBe(QUOTE);
    expect(mergeSaleCosts({ a: EMPTY_ITEMS }, { a: FROM_QUOTE }).a).toBe(FROM_QUOTE);
    expect(mergeSaleCosts({ a: QUOTE }, { a: AT_SALE }).a).toBe(AT_SALE);              // aunque la cotización sea anterior
    expect(mergeSaleCosts({ a: AT_SALE }, { a: QUOTE }).a).toBe(AT_SALE);
    expect(mergeSaleCosts({ a: FROM_QUOTE }, { a: QUOTE }).a).toBe(QUOTE);
    expect(mergeSaleCosts({ a: AT_SALE_LATER }, { a: AT_SALE }).a).toBe(AT_SALE);
    expect(mergeSaleCosts({ a: AT_SALE }, { a: AT_SALE_LATER }).a).toBe(AT_SALE);
    expect(mergeSaleCosts({ a: NO_DATE }, { a: AT_SALE_LATER }).a).toBe(AT_SALE_LATER);  // sin fecha cuenta como la más nueva
  });
  it('es simétrica e idempotente para todas las combinaciones', () => {
    const variants = [AT_SALE, AT_SALE_LATER, QUOTE, FROM_QUOTE, MISSING, NAN, EMPTY_ITEMS, NO_DATE, null, undefined, { ...AT_SALE }];
    const sides = [];
    for (const v of variants) for (const w of variants) sides.push([{ a: v, b: w }, { a: w, c: v }]);
    for (const [x, y] of sides) {
      const xy = mergeSaleCosts(x, y), yx = mergeSaleCosts(y, x);
      expect(JSON.stringify(sortKeys(xy))).toBe(JSON.stringify(sortKeys(yx)));
      expect(mergeSaleCosts(x, xy)).toEqual(xy);
      expect(mergeSaleCosts(xy, xy)).toEqual(xy);
      expect(mergeSaleCosts(y, mergeSaleCosts(x, xy))).toEqual(xy);
    }
  });
  it('misma entrada con otro orden de claves (como la devuelve jsonb): no cambia nada', () => {
    const reordered = JSON.parse(JSON.stringify(sortKeys({ ...AT_SALE, items: AT_SALE.items.map(sortKeys) })));
    expect(compareSaleCosts(reordered, AT_SALE)).toBe(0);
    const theirs = { p1: reordered };
    expect(mergeSaleCosts({ p1: AT_SALE }, theirs).p1).toBe(reordered);
  });
  it('lado sin saleCosts (undefined, null, {}) y huérfanas: se conserva todo', () => {
    expect(mergeSaleCosts(undefined, { a: AT_SALE })).toEqual({ a: AT_SALE });
    expect(mergeSaleCosts({ a: AT_SALE }, undefined)).toEqual({ a: AT_SALE });
    expect(mergeSaleCosts(null, {})).toEqual({});
    expect(mergeSaleCosts({ a: MISSING }, {})).toEqual({ a: MISSING });                   // inválida y sola: no se borra
    const f = preserveLocalSales({ sales: { orders: [] }, costs: { saleCosts: { huerfano: AT_SALE } } }, { sales: { orders: [{ id: 'p1' }] }, costs: { saleCosts: {} } });
    expect(Object.keys(f.costs.saleCosts)).toEqual(['huerfano']);
  });
  it('no copia "__proto__" al prototipo', () => {
    const local = JSON.parse('{"__proto__":{"basis":"at-sale"}}');
    const m = mergeSaleCosts(local, {});
    expect(Object.getPrototypeOf(m)).toBe(Object.prototype);
    expect(Object.keys(m)).toEqual(['__proto__']);
  });
});

describe('preserveLocalSales con costos', () => {
  const local = () => { const f = emptyFile(); f.sales.orders = [{ id: 'p1', origin: 'mostrador', status: 'retirado', createdAt: '2026-11-10T15:00:00-03:00' }]; f.costs.saleCosts = { p1: AT_SALE }; return f; };
  const cloud = () => { const f = emptyFile(); f.sales.orders = [{ id: 'o1', origin: 'menu-online', status: 'entregado', createdAt: '2026-11-11T15:00:00-03:00' }]; f.costs.saleCosts = { o1: QUOTE }; f.costs.gastosOp = [{ id: 'g', amount: 1 }]; return f; };
  it('los dos sentidos dan los mismos pedidos y costos; el resto del proyecto es el descargado', () => {
    const ab = preserveLocalSales(local(), cloud()), ba = preserveLocalSales(cloud(), local());
    expect(sortKeys(ab.costs.saleCosts)).toEqual(sortKeys(ba.costs.saleCosts));
    expect(Object.keys(ab.costs.saleCosts).sort()).toEqual(['o1', 'p1']);
    expect(ab.costs.gastosOp).toEqual([{ id: 'g', amount: 1 }]); expect(ba.costs.gastosOp).toEqual([]);
    const profit = f => localMonthlyProfit({ project: {}, orders: f.sales.orders, saleCosts: f.costs.saleCosts }, { month: '2026-11' });
    expect(profit(ab)).toEqual(profit(ba));
    expect(Math.round(profit(ab).profit * 100)).toBe((1500000 - 400000 - 300000 - 50000) + (1500000 - 100000 - 100000));
    expect(profit(ab).missing).toBe(0);
  });
  it('sin costos nuevos del otro lado no toca el objeto (la huella no cambia: no hay subida extra)', () => {
    const c = cloud(), l = local(); l.costs.saleCosts = { o1: QUOTE };
    const out = preserveLocalSales(l, c);
    expect(out.costs).toBe(c.costs);
    const noCosts = { sales: { orders: [] } };
    expect(preserveLocalSales({ sales: {} }, noCosts).costs).toBeUndefined();
    const base = emptyFile(); expect(syncHash(preserveLocalSales(emptyFile(), base))).toBe(syncHash(base));
  });
  it('rol sin costos: applyPublicToFile vacía los costos y { saleCosts:false } no los repone', () => {
    const pub = { project: {}, products: [], channels: [], sales: {}, online: {} };
    const staff = applyPublicToFile(local(), pub);
    expect(staff.costs.saleCosts).toEqual({});
    expect(preserveLocalSales(local(), staff, { saleCosts: false }).costs.saleCosts).toEqual({});
  });
});
