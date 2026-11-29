// Bloque «Hoy» de Inicio (#dash-today, index.html): solo lectura.
// Se dibuja con Inicio (renderDashboard, showPanel), al cargar datos y, con Inicio a la vista, cuando se guardan
// los pedidos (_saveOrders: alta, cambio de estado, cobro, pedidos de la web), así sigue al día sin ir a Reportes.
// Los pedidos son los de este equipo (sahtenOrders); no promete los de otro equipo sin sincronizar.
import { state } from '../core/state.js';
import { fmt } from '../core/format.js';
import { todaySummary, localDayKey } from '../core/today-summary.js';
import { afterRender, onDataChanged } from '../events.js';
import './today-summary.css';

export const BURST_MS = 200;
const NO_DATA = '<span aria-hidden="true">—</span><span class="sr-only">sin pedidos</span>';

export function installTodaySummary(w = window) {
  const d = w.document;
  const orders = () => (typeof w.sahtenOrders === 'function' ? w.sahtenOrders() : []) || [];
  function render() {
    const grid = d.getElementById('dash-today-kpis');
    if (!grid) return;
    const t = todaySummary(orders());
    const money = cents => fmt(state, cents / 100);
    const cell = (key, label, value) => '<div class="kpi" data-today="' + key + '"><dt class="kpi-label">' + label + '</dt><dd class="kpi-value">' + value + '</dd></div>';
    grid.innerHTML =
      cell('sales', 'Ventas de hoy', money(t.salesCents)) +
      cell('orders', 'Pedidos de hoy', String(t.orders)) +
      cell('pending', 'Pedidos pendientes', String(t.pending)) +
      cell('avg', 'Ticket promedio', t.avgCents == null ? NO_DATA : money(t.avgCents));
    const empty = d.getElementById('dash-today-empty');
    if (empty) empty.hidden = t.orders > 0;
  }
  // Guardar pedidos puede repetirse cientos de veces seguidas (al reconectar se importa el historial):
  // solo se redibuja con Inicio a la vista y, en una ráfaga, una vez al principio y otra al final.
  const visible = () => !!d.getElementById('panel-dashboard')?.classList.contains('active');
  let lastDay = null, timer = null, again = false;
  const draw = () => { lastDay = localDayKey(new Date()); render(); };
  function onOrdersSaved() {
    if (!visible()) return;                 // al volver a Inicio lo dibuja showPanel/renderDashboard
    if (timer) { again = true; return; }
    draw();
    timer = w.setTimeout(() => { timer = null; if (again) { again = false; if (visible()) draw(); } }, BURST_MS);
  }
  afterRender('renderDashboard', draw);
  afterRender('showPanel', () => { if (visible()) draw(); });
  afterRender('_saveOrders', onOrdersSaved);
  onDataChanged(draw);
  // La app puede quedar abierta de un día para el otro: al cambiar el día de Buenos Aires se redibuja.
  const dayCheck = () => { if (visible() && lastDay && localDayKey(new Date()) !== lastDay) draw(); };
  w.setInterval(dayCheck, 60000);
  d.addEventListener('visibilitychange', dayCheck);
  return { render: draw, dayCheck };
}
