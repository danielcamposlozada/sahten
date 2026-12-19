// Los pedidos son registros operativos: una descarga parcial nunca los borra.
// Conservamos los IDs locales y remotos, los estados pendientes de transmitir y
// las instantáneas de precio/ticket que ya existen en un equipo.
const arr = v => Array.isArray(v) ? v : [];
const stamp = row => Date.parse(row?.updatedAt || row?.completedAt || row?.createdAt || '') || 0;
export const orderIdentity = row => row?.remoteId ? 'web:' + row.remoteId :
  row?.id ? 'local:' + row.id : null;

export function mergeOrderHistory(localOrders = [], cloudOrders = []) {
  const byKey = new Map();
  const aliases = new Map();
  const insert = (row, origin) => {
    if (!row || typeof row !== 'object' || (!row.id && !row.remoteId)) return;
    const key = orderIdentity(row);
    const second = row.id ? 'id:' + row.id : null;
    const first = row.remoteId ? 'remote:' + row.remoteId : null;
    const existingKey = [first, second, key].map(k => aliases.get(k)).find(Boolean) || key;
    const current = byKey.get(existingKey);
    if (!current) byKey.set(existingKey, { ...row });
    else {
      // Una modificación local de estado pendiente de publicar no se revierte.
      const protectLocal = current.remoteStatusPending && origin === 'cloud';
      const remoteIsNewer = stamp(row) > stamp(current);
      const winner = protectLocal ? current : remoteIsNewer ? row :
        stamp(row) === stamp(current) && origin === 'cloud' ? row : current;
      const loser = winner === row ? current : row;
      byKey.set(existingKey, { ...loser, ...winner });
    }
    if (first) aliases.set(first, existingKey);
    if (second) aliases.set(second, existingKey);
    aliases.set(key, existingKey);
  };
  arr(localOrders).forEach(o => insert(o, 'local'));
  arr(cloudOrders).forEach(o => insert(o, 'cloud'));
  return [...byKey.values()].sort((a,b) => stamp(b)-stamp(a) ||
    String(a.id||a.remoteId).localeCompare(String(b.id||b.remoteId)));
}

// ── Costo histórico por pedido (costs.saleCosts) ──────────────────────────
// Es un registro privado que se captura UNA vez por pedido y no se reescribe
// (captureSaleCosts no pisa una entrada existente). Al reunir dos equipos se
// conserva la unión por id de pedido; si los dos tienen entrada para el mismo
// pedido, gana, en este orden:
//   1. la entrada válida (ítems completos y numéricos, como exige la ganancia local)
//   2. la base: 'at-sale' (capturada al vender) > 'published-quote' > cualquier otra
//   3. el capturedAt más antiguo (el costo histórico no se reescribe)
//   4. a igualdad, la de JSON canónico menor (solo para que sea determinista)
// La regla es simétrica e idempotente. Las entradas de pedidos que ya no existen
// se conservan: ausencia nunca es borrado.
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const COST_FIELDS = ['revenue', 'variable', 'fixed', 'commission'];
const BASIS_RANK = { 'at-sale': 3, 'published-quote': 2 };
export const validSaleCost = e => isObj(e) && Array.isArray(e.items) && e.items.length > 0 &&
  e.items.every(i => isObj(i) && !i.missing && COST_FIELDS.every(k => Number.isFinite(Number(i[k]))));
const canonical = v => Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']' :
  isObj(v) ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}' :
  v === undefined ? 'undefined' : JSON.stringify(v);
const captured = e => { const t = Date.parse(isObj(e) ? e.capturedAt || '' : ''); return Number.isFinite(t) ? t : Infinity; };
/** >0 si a debe ganar sobre b, <0 si gana b, 0 si son la misma entrada. */
export function compareSaleCosts(a, b) {
  const va = validSaleCost(a) ? 1 : 0, vb = validSaleCost(b) ? 1 : 0;
  if (va !== vb) return va - vb;
  const ra = isObj(a) ? BASIS_RANK[a.basis] || 1 : 0, rb = isObj(b) ? BASIS_RANK[b.basis] || 1 : 0;
  if (ra !== rb) return ra - rb;
  const ta = captured(a), tb = captured(b);
  if (ta !== tb) return ta < tb ? 1 : -1;
  const ca = canonical(a), cb = canonical(b);
  return ca === cb ? 0 : ca < cb ? 1 : -1;
}
const put = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
/** Une dos registros de costos por pedido. Conserva el orden de `downloaded` y agrega al final lo que solo tiene `local`. */
export function mergeSaleCosts(local, downloaded) {
  const base = isObj(downloaded) ? downloaded : {}, extra = isObj(local) ? local : {};
  const out = {};
  for (const [id, entry] of Object.entries(base))
    put(out, id, Object.hasOwn(extra, id) && compareSaleCosts(extra[id], entry) > 0 ? extra[id] : entry);
  for (const [id, entry] of Object.entries(extra)) if (!Object.hasOwn(base, id)) put(out, id, entry);
  return out;
}
const sameSaleCosts = (a, b) => { const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]); };

/** `saleCosts: false` deja los costos de `downloadedFile` tal cual (roles sin costos: encargado y cajero). */
export function preserveLocalSales(localFile, downloadedFile, { saleCosts = true } = {}) {
  const out = { ...downloadedFile, sales: { ...(downloadedFile.sales || {}) } };
  const local = localFile?.sales || {};
  out.sales.orders = mergeOrderHistory(local.orders, out.sales.orders);
  const clients = new Map(arr(out.sales.customers).map(x => [x.id,x]));
  arr(local.customers).forEach(x => {
    if (!x?.id) return;
    const existing = clients.get(x.id);
    if (!existing || stamp(x) >= stamp(existing)) clients.set(x.id,{ ...existing,...x });
  });
  out.sales.customers = [...clients.values()];
  if (saleCosts) {
    const theirs = isObj(downloadedFile.costs?.saleCosts) ? downloadedFile.costs.saleCosts : {};
    const merged = mergeSaleCosts(localFile?.costs?.saleCosts, theirs);
    // Sin cambios no se toca el objeto: la huella de sincronización queda igual.
    if (!sameSaleCosts(merged, theirs)) out.costs = { ...(downloadedFile.costs || {}), saleCosts: merged };
  }
  return out;
}

export const recoveredOrderCount = (localFile, downloadedFile) => {
  const remote = new Set(arr(downloadedFile?.sales?.orders).map(orderIdentity));
  return arr(localFile?.sales?.orders).filter(o=>orderIdentity(o) && !remote.has(orderIdentity(o))).length;
};
