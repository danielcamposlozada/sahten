// Reencuentro de equipos desfasados: los costos históricos por pedido (costs.saleCosts) se fusionan
// por id de pedido en toda sincronización, igual que los pedidos. Contra el esquema REAL de Supabase (PGlite),
// con datos sintéticos: ningún host real.
import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './helpers.js';
import { createSync } from '../src/online/sync.js';
import { SupabaseError } from '../src/online/supabase.js';
import { emptyFile } from '../src/project/schema.js';
import { toPublicProject } from '../src/online/roles.js';
import { localMonthlyProfit } from '../src/core/local-profit.js';

const schema = fs.readFileSync(path.join(root, 'supabase/schema.sql'), 'utf8');
const prelude = fs.readFileSync(path.join(root, 'tests/fixtures/supabase-prelude.sql'), 'utf8');
const ID = { owner: '00000000-0000-0000-0000-0000000000b1', caj: '00000000-0000-0000-0000-0000000000b3', enc: '00000000-0000-0000-0000-0000000000b2' };
const MAIL = { owner: 'duena@sintetico.test', caj: 'caja@sintetico.test', enc: 'enc@sintetico.test' };
let db;

function pgClient(who) {
  const run = async fn => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub','${ID[who]}',false); select set_config('request.jwt.claims','${JSON.stringify({ sub: ID[who], email: MAIL[who] })}',false); set role authenticated`);
    try { return await fn(); } finally { await db.exec('reset role'); }
  };
  const cast = k => (k === 'p_name' ? 'text' : k.startsWith('p_') ? 'jsonb' : k === 'pid' ? 'uuid' : k === 'base_version' ? 'bigint' : 'text');
  return {
    auth: { token: async () => 'tok-' + who, user: { id: ID[who], email: MAIL[who] } },
    async rpc(name, args) {
      return run(async () => {
        const keys = Object.keys(args); const vals = keys.map(k => (cast(k) === 'jsonb' ? (args[k] === null ? null : JSON.stringify(args[k])) : args[k]));
        const sql = `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}::${cast(k)}`).join(', ')}) as r`;
        try { return (await db.query(sql, vals)).rows[0].r; } catch (e) { throw new SupabaseError(String(e.message), { status: 403, code: '42501' }); }
      });
    },
    async raw(p) {
      return run(async () => { const m = /id=eq\.([0-9a-f-]+)/.exec(p); return (await db.query('select id, version, updated_at, name from public.projects where id = $1', [m[1]])).rows; });
    },
  };
}

const copy = v => JSON.parse(JSON.stringify(v));
function device(who, { remoteId = null, file, role } = {}) {
  const d = { file: copy(file || emptyFile('Local')), remoteId, cfg: {}, timers: [], role: role || 'owner' };
  d.sync = createSync({
    client: pgClient(who), remoteId: () => d.remoteId, setRemoteId: id => { d.remoteId = id; }, role: () => d.role, projectId: () => 'local-1',
    collect: () => copy(d.file), apply: async f => { d.file = copy(f); },
    publicOf: f => toPublicProject(f, () => ({ mostrador: 1000 })),
    backupBeforeSync: async () => true,
    store: { get: (k, dflt) => (k in d.cfg ? d.cfg[k] : dflt), set: (k, v) => { d.cfg[k] = v; } },
    timer: { set: (fn, ms) => { d.timers.push({ fn, ms }); return d.timers.length; }, clear: () => {} }, now: () => Date.now(),
  });
  return d;
}
const cloud = async id => (await db.query('select version, data from public.projects where id = $1', [id])).rows[0];

// ── Datos sintéticos (importes en centavos enteros; el registro guarda pesos con 2 decimales) ──
const MONTH = '2026-11', NOW = new Date('2026-11-29T18:00:00-03:00');
const pesos = c => c / 100;
const entry = ({ basis, at, revenue, variable, fixed, commission }) => ({
  version: 1, orderCreatedAt: at, capturedAt: at, basis, channel: 'mostrador', currency: { currencySymbol: '$', locale: 'es-AR', roundTo: 50 },
  items: [{ productId: 'shawarma', name: 'Shawarma', qty: 1, unitPrice: pesos(revenue), revenue: pesos(revenue), unitVariable: pesos(variable), unitFixed: pesos(fixed),
    variable: pesos(variable), fixed: pesos(fixed), commissionRate: commission ? 0.1 : 0, commission: pesos(commission), revision: null, policy: {} }],
});
// p1..p5: Mostrador en la computadora del local (sin subir); o1..o3: pedidos online que ya están en la nube.
const SALES = [
  ...[1, 2, 3, 4, 5].map(i => ({ id: 'p' + i, origin: 'mostrador', at: `2026-11-${String(7 + i * 3).padStart(2, '0')}T13:00:00-03:00`, basis: 'at-sale',
    revenue: 1234550 + i * 10000, variable: 432110 + i * 1000, fixed: 123405, commission: 0 })),
  ...[1, 2, 3].map(i => ({ id: 'o' + i, origin: 'menu-online', at: `2026-11-${String(8 + i * 4).padStart(2, '0')}T20:00:00-03:00`, basis: 'published-quote',
    revenue: 2000000 + i * 5000, variable: 700000, fixed: 150000, commission: 200000 + i * 500 })),
];
const order = s => ({ id: s.id, origin: s.origin, status: s.origin === 'mostrador' ? 'retirado' : 'entregado', createdAt: s.at, updatedAt: s.at, total: pesos(s.revenue),
  items: [{ productId: 'shawarma', name: 'Shawarma', qty: 1, unitPrice: pesos(s.revenue), lineTotal: pesos(s.revenue) }] });
const EXPECTED_CENTS = SALES.reduce((a, s) => a + s.revenue - s.variable - s.fixed - s.commission, 0);
const IDS = SALES.map(s => s.id).sort();

const baseFile = () => { const f = emptyFile('Sahten sintético'); f.project.id = 'local-1'; f.catalog.productos = [{ id: 'shawarma', name: 'Shawarma', category: 'Platos' }]; f.stock.items = { carne: { actual: 50 } }; return f; };
const addSales = (f, ids) => {
  for (const s of SALES.filter(x => ids.includes(x.id))) { f.sales.orders.unshift(order(s)); f.costs.saleCosts[s.id] = entry(s); }
};
const profit = f => {
  const q = localMonthlyProfit({ project: f.project, orders: f.sales.orders, saleCosts: f.costs.saleCosts }, { month: MONTH, now: NOW });
  return { cents: Math.round(q.profit * 100), covered: q.covered, missing: q.missing };
};
const ids = f => f.sales.orders.map(o => o.id).sort();
const costIds = f => Object.keys(f.costs.saleCosts || {}).sort();

async function settle(devs, choices = []) {
  // Rondas de sincronización hasta que todos queden al día (como el temporizador de 30 s de la app).
  // Si vuelve a aparecer el aviso de conflicto, cada equipo elige lo mismo que eligió antes.
  for (let round = 0; round < 6; round++) {
    const acts = [];
    for (const [i, d] of devs.entries()) {
      const r = await d.sync.sync();
      acts.push(r.action);
      if (r.action === 'conflict') await d.sync.resolve(choices[i] || 'mine');
    }
    if (acts.every(a => a === 'noop')) return round;
  }
  throw new Error('No convergió');
}

/** A = computadora del local desfasada; B = dueño al día con la nube y con un guardado propio sin subir. */
async function setup() {
  const A = device('owner', { file: baseFile() });
  const rid = await A.sync.link();                                                     // v1: los dos equipos parten de acá
  const B = device('owner', { remoteId: rid, file: baseFile() });
  expect((await B.sync.sync()).action).toBe('conflict');
  expect((await B.sync.resolve('theirs')).action).toBe('pull');
  // A sigue vendiendo en Mostrador sin subir: pedidos, costos y stock.
  addSales(A.file, ['p1', 'p2', 'p3', 'p4', 'p5']); A.file.stock.items.carne.actual = 35;
  // B recibe los pedidos online y los sube (v2).
  addSales(B.file, ['o1', 'o2', 'o3']);
  expect((await B.sync.sync()).action).toBe('push');
  // Guardado propio de B, todavía sin subir.
  B.file.costs.gastosOp = [{ id: 'g1', name: 'Gas', amount: 1000 }];
  return { A, B, rid };
}

beforeAll(async () => {
  db = new PGlite(); await db.exec(prelude);
  for (const k of Object.keys(ID)) await db.query('insert into auth.users (id, email) values ($1,$2)', [ID[k], MAIL[k]]);
  await db.exec(schema);
}, 60000);

describe('reencuentro de la computadora del local con la nube: no se pierde ningún costo', () => {
  const SEQUENCES = [
    { name: 'A primero (mía), después B (mía)', first: 'A', a: 'mine', b: 'mine' },
    { name: 'A primero (mía), después B (de la nube)', first: 'A', a: 'mine', b: 'theirs' },
    { name: 'A primero (de la nube), después B (mía)', first: 'A', a: 'theirs', b: 'mine' },
    { name: 'A primero (de la nube), después B (de la nube)', first: 'A', a: 'theirs', b: 'theirs' },
    { name: 'B primero, después A (mía)', first: 'B', a: 'mine' },
    { name: 'B primero, después A (de la nube)', first: 'B', a: 'theirs' },
  ];
  for (const seq of SEQUENCES) {
    it(seq.name, async () => {
      const { A, B, rid } = await setup();
      if (seq.first === 'A') {
        expect((await A.sync.sync()).action).toBe('conflict');
        await A.sync.resolve(seq.a);
        // Con «de la nube», A todavía no subió lo recuperado: B puede subir sin conflicto.
        if ((await B.sync.sync()).action === 'conflict') await B.sync.resolve(seq.b);
      } else {
        expect((await B.sync.sync()).action).toBe('push');
        expect((await A.sync.sync()).action).toBe('conflict');
        await A.sync.resolve(seq.a);
      }
      await settle([A, B], [seq.a, seq.b]);
      const nube = (await cloud(rid)).data;
      for (const f of [A.file, B.file, nube]) {
        expect(ids(f)).toEqual(IDS);
        expect(costIds(f)).toEqual(IDS);
        for (const s of SALES) expect(f.costs.saleCosts[s.id].basis).toBe(s.basis);
      }
      const pa = profit(A.file), pb = profit(B.file), pn = profit(nube);
      expect(pa).toEqual({ cents: EXPECTED_CENTS, covered: 8, missing: 0 });
      expect(pb).toEqual(pa); expect(pn).toEqual(pa);
    });
  }

  it('resolución silenciosa (solo difieren pedidos): conserva los costos que ya estaban', async () => {
    const A = device('owner', { file: baseFile() }); addSales(A.file, ['p1']);
    const rid = await A.sync.link();
    const B = device('owner', { remoteId: rid, file: copy(A.file) });
    await B.sync.sync(); await B.sync.resolve('theirs');
    A.file.sales.orders.unshift({ id: 'sin-costo-a', origin: 'mostrador', status: 'pendiente', createdAt: '2026-11-20T10:00:00-03:00' });
    B.file.sales.orders.unshift({ id: 'sin-costo-b', origin: 'mostrador', status: 'pendiente', createdAt: '2026-11-21T10:00:00-03:00' });
    await A.sync.sync();
    expect((await B.sync.sync()).action).toBe('push');                                   // sin diálogo: misma estructura
    const nube = (await cloud(rid)).data;
    expect(costIds(nube)).toEqual(['p1']); expect(ids(nube)).toEqual(['p1', 'sin-costo-a', 'sin-costo-b']);
  });
});

describe('un rol sin costos en el medio no borra costos', () => {
  it('cajero sincronizando entre los dos reencuentros: la nube conserva los 8 costos', async () => {
    const { A, B, rid } = await setup();
    await db.exec(`reset role; select set_config('request.jwt.claim.sub','${ID.owner}',false); select set_config('request.jwt.claims','${JSON.stringify({ sub: ID.owner, email: MAIL.owner })}',false); set role authenticated`);
    await db.query('select public.invite_member($1,$2,$3)', [rid, MAIL.caj, 'cajero']); await db.exec('reset role');
    await pgClient('caj').rpc('accept_invites', {});
    const CAJ = device('caj', { remoteId: rid, role: 'cajero' });
    expect((await A.sync.sync()).action).toBe('conflict'); await A.sync.resolve('mine');
    CAJ.file.sales.orders = [{ id: 'c1', origin: 'mostrador', status: 'retirado', createdAt: '2026-11-28T12:00:00-03:00', updatedAt: '2026-11-28T12:00:00-03:00' }];
    expect((await CAJ.sync.sync()).action).toBe('ops');
    expect(CAJ.file.costs.saleCosts).toEqual({});                                        // el cajero sigue sin costos
    expect(costIds((await cloud(rid)).data)).toEqual(['o1', 'o2', 'o3', 'p1', 'p2', 'p3', 'p4', 'p5']);
    expect((await B.sync.sync()).action).toBe('conflict'); await B.sync.resolve('theirs');
    await settle([A, B], ['mine', 'theirs']);
    const nube = (await cloud(rid)).data;
    expect(costIds(nube)).toEqual(IDS);
    expect(ids(nube)).toEqual([...IDS, 'c1'].sort());
    expect(profit(nube)).toEqual({ cents: EXPECTED_CENTS, covered: 8, missing: 1 });     // c1: venta del cajero, sin costo (no se inventa)
    expect(profit(A.file)).toEqual(profit(nube)); expect(profit(B.file)).toEqual(profit(nube));
  });
});
