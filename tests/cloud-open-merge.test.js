// «Abrir proyecto de la nube» sobre el MISMO proyecto que está abierto en el equipo:
// no reemplaza en silencio los pedidos, clientes ni costos que solo tiene este equipo.
// Backend simulado (fetch de mentira), datos sintéticos.
import { beforeAll, it, expect } from 'vitest';
import { buildTestBundle, openApp } from './app-harness.js';
import { createMemoryAdapter } from '../src/project/adapters/memory.js';

const copy = v => JSON.parse(JSON.stringify(v));
const cost = (basis, at, revenue) => ({ version: 1, basis, channel: 'mostrador', capturedAt: at, orderCreatedAt: at,
  items: [{ productId: 'x', name: 'X', qty: 1, revenue, variable: revenue * 0.25, fixed: revenue * 0.25, commission: 0 }] });
const order = (id, origin, at) => ({ id, origin, status: origin === 'mostrador' ? 'retirado' : 'entregado', createdAt: at, updatedAt: at, total: 1000 });

async function setup(sameProject) {
  const a = await openApp(); const w = a.window;
  Object.assign(w.SAHTEN.project.adapter, createMemoryAdapter({ files: {} }));
  w.sahtenConfirm = async () => true;
  await w.SAHTEN.project.openDemo(); w.sahtenTour?.close();
  const base = w.SAHTEN.project.collect();
  // Este equipo: un pedido de Mostrador con su costo capturado al vender, que la nube no tiene.
  const local = copy(base);
  local.sales.orders.unshift(order('pos-local', 'mostrador', '2026-11-20T13:00:00-03:00'));
  local.costs.saleCosts = { ...local.costs.saleCosts, 'pos-local': cost('at-sale', '2026-11-20T16:00:00.000Z', 10000) };
  local.sales.customers.push({ id: 'cli-local', name: 'Cliente sintético' });
  await w.SAHTEN.project.apply(local);
  // La nube: el mismo proyecto con un pedido online y su costo.
  const data = copy(base);
  if (!sameProject) data.project.id = 'otro-proyecto';
  data.sales.orders.unshift(order('web-nube', 'menu-online', '2026-11-21T20:00:00-03:00'));
  data.costs.saleCosts = { ...data.costs.saleCosts, 'web-nube': cost('published-quote', '2026-11-21T23:00:00.000Z', 20000) };
  w.WebSocket = class { send() {} close() {} };
  w.fetch = async u => {
    const routes = {
      '/auth/v1/token': { access_token: 'T', refresh_token: 'R', expires_in: 3600, user: { id: 'u1', email: 'owner@example.test' } },
      '/rest/v1/stores?select': [{ id: 'st-1', slug: 'mi-local', owner: 'u1', project_id: 'pr-1' }],
      '/rest/v1/orders': [],
      '/rest/v1/projects': [{ id: 'pr-1', name: 'Local', version: 2 }],
      '/rest/v1/project_members': [{ project_id: 'pr-1', role: 'owner' }],
      '/rest/v1/rpc/get_project_data': { data, version: 2 },
      '/rest/v1/rpc/get_ops': null,
    };
    const route = Object.keys(routes).find(p => u.includes(p));
    return { ok: !!route, status: route ? 200 : 404, json: async () => route ? routes[route] : {} };
  };
  await w.SAHTEN.online.connect({ url: 'https://abcd1234.supabase.co', anonKey: 'sb_publishable_test', slug: 'mi-local', email: 'owner@example.test', password: 'test-only' });
  return w;
}

beforeAll(() => buildTestBundle(), 180000);

it('mismo proyecto: conserva el pedido, el cliente y el costo locales y suma los de la nube', async () => {
  const w = await setup(true);
  await w.SAHTEN.online.openRemote('pr-1', 'owner');
  const f = w.SAHTEN.project.collect();
  const ids = f.sales.orders.map(o => o.id);
  expect(ids).toEqual(expect.arrayContaining(['pos-local', 'web-nube']));
  expect(f.costs.saleCosts['pos-local'].basis).toBe('at-sale');
  expect(f.costs.saleCosts['web-nube'].basis).toBe('published-quote');
  expect(f.sales.customers.map(c => c.id)).toContain('cli-local');
  w.close();
}, 60000);

it('otro proyecto abierto: se abre la copia de la nube tal cual (sin mezclar negocios)', async () => {
  const w = await setup(false);
  await w.SAHTEN.online.openRemote('pr-1', 'owner');
  const f = w.SAHTEN.project.collect();
  expect(f.project.id).toBe('otro-proyecto');
  expect(f.sales.orders.map(o => o.id)).not.toContain('pos-local');
  expect(f.costs.saleCosts['pos-local']).toBeUndefined();
  expect(f.costs.saleCosts['web-nube'].basis).toBe('published-quote');
  w.close();
}, 60000);
