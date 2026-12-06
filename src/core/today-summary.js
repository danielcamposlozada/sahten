// Resumen «Hoy» de Inicio (solo lectura): ventas, pedidos, pendientes y ticket promedio del día.
// Cada pedido del día cuenta con su `total`; el ticket promedio es ventas ÷ pedidos.
// Los cancelados NO cuentan (decisión del dueño, 29/11/2026), igual que en Rentabilidad.
// Diferencias con Reportes › Mostrador (src/legacy/sahten-reportes.js, _renderMostradorReport), que no se tocó:
// Reportes suma los cancelados, corta el día por la fecha UTC de `createdAt` (acá es el calendario de
// Buenos Aires) y deja pasar los pedidos sin fecha en cualquier rango (acá no cuentan para hoy).
// Pendientes: los activos del tablero de Pedidos (activeOnlineOrders), de cualquier día.
import { activeOnlineOrders } from '../online/order-workflow.js';

export const TODAY_ZONE = 'America/Argentina/Buenos_Aires';
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TODAY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Día calendario (AAAA-MM-DD) de un instante en Buenos Aires; null si la fecha no es válida. */
export function localDayKey(stamp) {
  if (stamp == null || stamp === '') return null;
  const d = new Date(stamp);
  return Number.isFinite(d.valueOf()) ? dayFormat.format(d) : null;
}

/** Importe en pesos → centavos enteros (lo no numérico vale 0, como `o.total||0` en Reportes). */
export const toCents = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : 0; };

/**
 * @returns {{day:string, orders:number, salesCents:number, avgCents:number|null, pending:number}}
 *   avgCents es null cuando no hay pedidos hoy (se muestra «—»).
 */
export function todaySummary(orders, { now = new Date() } = {}) {
  const list = Array.isArray(orders) ? orders.filter(Boolean) : [];
  const day = localDayKey(now);
  let count = 0, salesCents = 0;
  for (const o of list) {
    if (o.status === 'cancelado' || localDayKey(o.createdAt) !== day) continue;
    count++;
    salesCents += toCents(o.total);
  }
  return { day, orders: count, salesCents, avgCents: count ? Math.round(salesCents / count) : null, pending: activeOnlineOrders(list).length };
}
