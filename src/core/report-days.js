// Días y horas de Reportes › Mostrador con el mismo calendario de Buenos Aires que el bloque «Hoy» de Inicio
// (localDayKey de today-summary.js). Los rangos se calculan sobre fechas 'AAAA-MM-DD' de calendario, sin
// depender de la zona horaria del equipo. Los datos importados de planillas ya traen el día y no pasan por acá.
import { localDayKey, TODAY_ZONE } from './today-summary.js';

export { localDayKey, TODAY_ZONE };

const toDate = day => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const toKey = date => date.toISOString().slice(0, 10);
const addDays = (day, n) => { const d = toDate(day); d.setUTCDate(d.getUTCDate() + n); return toKey(d); };

/** Día de hoy (AAAA-MM-DD) en Buenos Aires. */
export const reportToday = (now = new Date()) => localDayKey(now);

/** Día de un pedido en Buenos Aires (por `createdAt`); null si no tiene fecha válida. */
export const orderDay = order => localDayKey(order?.createdAt);

const hourFormat = new Intl.DateTimeFormat('en-US', { timeZone: TODAY_ZONE, hour: '2-digit', hourCycle: 'h23' });
/** Hora (0–23) de un pedido en Buenos Aires; null si no tiene fecha válida. */
export function orderHour(order) {
  const stamp = order?.createdAt;
  if (stamp == null || stamp === '') return null;
  const d = new Date(stamp);
  return Number.isFinite(d.valueOf()) ? Number(hourFormat.format(d)) % 24 : null;
}

/** Rango {from, to} de un botón de Reportes. Mismas reglas que antes, con «hoy» de Buenos Aires. */
export function reportDateRange(preset, now = new Date()) {
  const today = reportToday(now);
  if (!today) return { from: null, to: null };
  const t = toDate(today), y = t.getUTCFullYear(), m = t.getUTCMonth();
  // La semana va de lunes a domingo: un domingo pertenece a la semana que empezó el lunes anterior
  // (antes daba el lunes siguiente y «Esta semana» quedaba vacía los domingos).
  const weekStart = addDays(today, -((t.getUTCDay() + 6) % 7));
  const back = n => ({ from: addDays(today, -n), to: today });
  switch (preset) {
    case 'today': return { from: today, to: today };
    case 'yesterday': { const d = addDays(today, -1); return { from: d, to: d }; }
    case 'week': return { from: weekStart, to: today };
    case 'last_week': { const s = addDays(weekStart, -7); return { from: s, to: addDays(s, 6) }; }
    case 'month': return { from: toKey(new Date(Date.UTC(y, m, 1))), to: today };
    case 'last_month': return { from: toKey(new Date(Date.UTC(y, m - 1, 1))), to: toKey(new Date(Date.UTC(y, m, 0))) };
    case '7d': return back(6);
    case '30d': return back(29);
    case '90d': return back(89);
    default: return { from: null, to: null };
  }
}

/**
 * Pedidos del rango por su día de Buenos Aires. Sin desde ni hasta («Todo») pasan todos, también los
 * que no tienen fecha; con alguna fecha, un pedido sin fecha válida no cuenta (igual que «Hoy»).
 */
export function ordersInRange(orders, { from = null, to = null } = {}) {
  const list = Array.isArray(orders) ? orders.filter(Boolean) : [];
  if (!from && !to) return list;
  return list.filter(o => {
    const day = orderDay(o);
    return !!day && !(from && day < from) && !(to && day > to);
  });
}

/** Pedidos que cuentan como venta: todos menos los cancelados (igual que «Hoy» y Rentabilidad). */
export const salesOrders = orders => (Array.isArray(orders) ? orders : []).filter(o => o && o.status !== 'cancelado');
