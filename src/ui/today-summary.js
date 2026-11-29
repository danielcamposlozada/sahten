// Bloque «Hoy» de Inicio (#dash-today, index.html): solo lectura.
// Se dibuja con Inicio (renderDashboard), al cargar datos y cada vez que se guardan los pedidos (_saveOrders:
// alta, cambio de estado, cobro, pedidos de la web), así sigue al día sin ir a Reportes.
// Los pedidos son los de este equipo (sahtenOrders); no promete los de otro equipo sin sincronizar.
import { state } from '../core/state.js';
import { fmt } from '../core/format.js';
import { todaySummary } from '../core/today-summary.js';
import { afterRender, onDataChanged } from '../events.js';
import './today-summary.css';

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
  afterRender('renderDashboard', render);
  afterRender('_saveOrders', render);
  onDataChanged(render);
  return { render };
}
