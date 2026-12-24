import { describe, it, expect, vi } from 'vitest';
import { createClient, createRequestCooldown, validateConnection, slugify, validSlug, SupabaseError, parseEmailActionLink } from '../src/online/supabase.js';
import { toLocalOrder, STATUS_TO_REMOTE } from '../src/online/orders.js';

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = role => `${b64({ alg: 'HS256' })}.${b64({ role, iss: 'supabase' })}.firma`;
const URL_OK = 'https://abcd1234.supabase.co';
const ANON = jwt('anon');

/** fetch de mentira: rutas → respuesta. Guarda las llamadas. */
function fakeFetch(routes = {}) {
  const calls = [];
  const f = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body ? JSON.parse(opts.body) : undefined });
    const key = Object.keys(routes).find(k => url.includes(k));
    let r = key ? routes[key] : { status: 404, body: { message: 'no route' } };
    if (typeof r === 'function') r = r(calls.at(-1));
    if (r instanceof Error) throw r;
    const status = r.status || 200;
    return { ok: status < 400, status, json: async () => r.body };
  };
  f.calls = calls; return f;
}

describe('conexión: solo anon key', () => {
  it('acepta la URL del proyecto y la anon key (JWT o publishable)', () => {
    expect(validateConnection({ url: URL_OK + '/', anonKey: ANON })).toMatchObject({ ok: true, url: URL_OK });
    expect(validateConnection({ url: URL_OK, anonKey: 'sb_publishable_abc123' }).ok).toBe(true);
    expect(validateConnection({ url: 'http://localhost:54321', anonKey: ANON }).ok).toBe(true);
  });
  it('rechaza la clave service_role y las secretas: nunca se embeben', () => {
    const r = validateConnection({ url: URL_OK, anonKey: jwt('service_role') });
    expect(r.ok).toBe(false); expect(r.problem).toMatch(/service_role/);
    expect(validateConnection({ url: URL_OK, anonKey: 'sb_secret_xyz' }).problem).toMatch(/SECRETA/);
    expect(() => createClient({ url: URL_OK, anonKey: jwt('service_role') })).toThrow(SupabaseError);
  });
  it('mensajes claros para URL o clave inválidas', () => {
    expect(validateConnection({ url: 'https://example.com', anonKey: ANON }).problem).toMatch(/URL/);
    expect(validateConnection({ url: URL_OK, anonKey: '' }).problem).toMatch(/Falta la anon key/);
    expect(validateConnection({ url: URL_OK, anonKey: 'basura' }).problem).toMatch(/formato/);
  });
  it('slugs de tienda', () => {
    expect(slugify('La Esquina Árabe!')).toBe('la-esquina-arabe');
    expect(validSlug('la-esquina')).toBe(true); expect(validSlug('ab')).toBe(false); expect(validSlug('Mal Slug')).toBe(false);
  });
});

describe('auth y REST', () => {
  it('iniciar sesión guarda el token y se usa en las llamadas siguientes; sin sesión va con la anon key', async () => {
    const f = fakeFetch({
      '/auth/v1/token?grant_type=password': { body: { access_token: 'T1', refresh_token: 'R1', expires_in: 3600, user: { id: 'u1', email: 'a@x.com' } } },
      '/rest/v1/stores?select': { body: [{ id: 's1', slug: 'mi-local', name: 'Mi local' }] },
      '/rest/v1/orders': { body: [] },
    });
    const sessions = []; const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f, onSession: s => sessions.push(s) });
    expect((await c.store.bySlug('mi-local')).id).toBe('s1');
    expect(f.calls[0].headers.Authorization).toBe('Bearer ' + ANON);               // visitante: anon
    expect(f.calls[0].headers.apikey).toBe(ANON);
    await c.auth.signIn('a@x.com', 'secreto');
    expect(f.calls[1].body).toEqual({ email: 'a@x.com', password: 'secreto' });
    expect(c.auth.user.email).toBe('a@x.com'); expect(sessions.at(-1).access_token).toBe('T1');
    await c.orders.list('s1');
    expect(f.calls.at(-1).headers.Authorization).toBe('Bearer T1');
    expect(f.calls.at(-1).url).toContain('store_id=eq.s1');
  });
  it('errores en español: credenciales, sin conexión, nombre de tienda repetido', async () => {
    const f = fakeFetch({ '/auth/v1/token': { status: 400, body: { error_code: 'invalid_credentials', msg: 'Invalid login credentials' } }, '/rest/v1/stores': { status: 409, body: { code: '23505', message: 'duplicate key' } } });
    const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f });
    await expect(c.auth.signIn('a@x.com', 'mal')).rejects.toThrow('Email o contraseña incorrectos.');
    const off = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: fakeFetch({ '/rest': new Error('Failed to fetch') }) });
    const e = await off.store.bySlug('x').catch(x => x);
    expect(e).toBeInstanceOf(SupabaseError); expect(e.offline).toBe(true); expect(e.message).toMatch(/Sin conexión/);
    // crear tienda requiere sesión
    await expect(c.store.create({ slug: 'mi-local', name: 'x' })).rejects.toThrow(/Iniciá sesión/);
  });
  it('renueva el token cuando está por vencer', async () => {
    let t = 1000000;
    const f = fakeFetch({ '/auth/v1/token?grant_type=refresh_token': { body: { access_token: 'T2', refresh_token: 'R2', expires_in: 3600 } }, '/rest/v1/orders': { body: [] } });
    const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f, now: () => t * 1000, session: { access_token: 'T1', refresh_token: 'R1', expires_at: t + 30, user: { id: 'u' } } });
    await c.orders.list('s1');
    expect(f.calls[0].url).toContain('grant_type=refresh_token');
    expect(f.calls.at(-1).headers.Authorization).toBe('Bearer T2');
  });
  it('crear tienda y publicar menú (upsert) con el usuario logueado', async () => {
    const f = fakeFetch({ '/rest/v1/stores': { status: 201, body: [{ id: 's9', slug: 'nueva' }] }, '/rest/v1/menus': { status: 204 } });
    const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f, session: { access_token: 'T', refresh_token: 'R', expires_at: 9e9, user: { id: 'u1' } } });
    expect((await c.store.create({ slug: 'nueva', name: 'Nueva', projectId: 'p1' })).id).toBe('s9');
    expect(f.calls[0].body).toEqual({ slug: 'nueva', name: 'Nueva', owner: 'u1', project_id: 'p1' });
    await c.store.publishMenu('s9', { products: [] });
    const up = f.calls[1]; expect(up.headers.Prefer).toContain('merge-duplicates'); expect(up.url).toContain('on_conflict=store_id'); expect(up.body.store_id).toBe('s9');
  });
  it('funciones del proyecto por rpc con el token del usuario', async () => {
    const f = fakeFetch({ '/rest/v1/rpc/get_project_data': { body: { data: {}, version: 3 } } });
    const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f, session: { access_token: 'T', refresh_token: 'R', expires_at: 9e9, user: { id: 'u1' } } });
    expect((await c.rpc('get_project_data', { pid: 'p1' })).version).toBe(3);
    expect(f.calls[0].body).toEqual({ pid: 'p1' });
  });
});

class FakeWS {
  static last = null;
  constructor(url) { this.url = url; this.sent = []; FakeWS.last = this; }
  send(s) { this.sent.push(JSON.parse(s)); }
  close() { this.closed = true; }
  async open() { await this.onopen(); }
  msg(o) { this.onmessage({ data: JSON.stringify(o) }); }
}

describe('códigos de correo y recuperación de contraseña', () => {
  it('envía el código solo a cuentas existentes y verifica la sesión en el servidor', async () => {
    const f = fakeFetch({
      '/auth/v1/otp': { body: {} },
      '/auth/v1/verify': { body: { access_token:'A', refresh_token:'B', expires_in:3600, user:{id:'u1',email:'test@x.com'} } },
    });
    const stored=[]; const client=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f,onSession:s=>stored.push(s)});
    await client.auth.sendLoginCode(' test@x.com ');
    expect(f.calls[0].body).toEqual({email:'test@x.com',create_user:false});
    expect(stored).toHaveLength(0);
    await expect(client.auth.verifyLoginCode('test@x.com','no-code')).rejects.toThrow(/código numérico/);
    expect(f.calls).toHaveLength(1);
    await client.auth.verifyLoginCode('test@x.com','123456');
    expect(f.calls[1].body).toEqual({email:'test@x.com',token:'123456',type:'email'});
    expect(client.auth.user.email).toBe('test@x.com');expect(stored).toHaveLength(1);
  });
  it('recupera la contraseña únicamente después de verificar el código y usar el token',async()=>{
    const f=fakeFetch({
      '/auth/v1/recover':{body:{}},
      '/auth/v1/verify':c=>c.body.type==='recovery'?{body:{access_token:'RESET',refresh_token:'R',user:{id:'u1',email:'test@x.com'}}}:{status:422,body:{message:'wrong type'}},
      '/auth/v1/user':{body:{id:'u1',email:'test@x.com'}}
    });
    const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f});
    await c.auth.recover('test@x.com');
    await c.auth.verifyRecoveryCode('test@x.com','654321');
    await c.auth.updatePassword('nueva-clave-segura');
    expect(f.calls.map(x=>x.url.split('/auth/v1/').at(-1))).toEqual(['recover','verify','user']);
    expect(f.calls[1].body).toEqual({email:'test@x.com',token:'654321',type:'recovery'});
    expect(f.calls[2].headers.Authorization).toBe('Bearer RESET');
    expect(f.calls[2].body).toEqual({password:'nueva-clave-segura'});
    expect(f.calls.every(x=>x.headers.apikey===ANON)).toBe(true);
  });
});

describe('enlaces de correos que redirigen a localhost',()=>{
  const magic=URL_OK+'/auth/v1/verify?token=TOKEN-123&type=magiclink&redirect_to=http%3A%2F%2Flocalhost%3A3000';
  const reset=URL_OK+'/auth/v1/verify?token_hash=HASH-456&type=recovery&redirect_to=http%3A%2F%2Flocalhost%3A3000';
  it('valida en Sahten el token original del enlace, ignorando localhost',async()=>{
    expect(parseEmailActionLink(magic,URL_OK,'login')).toEqual({type:'magiclink',token:'TOKEN-123'});
    expect(parseEmailActionLink(reset,URL_OK,'recovery')).toEqual({type:'recovery',token_hash:'HASH-456'});
    const f=fakeFetch({'/auth/v1/verify':{body:{access_token:'TOKEN',refresh_token:'REF',user:{id:'u1'}}}});
    const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f});
    await c.auth.verifyEmailActionLink(magic,'login');
    expect(f.calls[0].url).toBe(URL_OK+'/auth/v1/verify');
    expect(f.calls[0].body).toEqual({type:'magiclink',token:'TOKEN-123'});
    expect(f.calls[0].url).not.toContain('localhost');
    expect(c.auth.session.access_token).toBe('TOKEN');
  });
  it('rechaza phishing, URL del error y cambio de propósito sin llamar a ningún host',async()=>{
    const f=fakeFetch();const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f});
    for(const link of [
      'http://localhost:3000/#access_token=private',
      'https://phishing.example/auth/v1/verify?token=T&type=magiclink',
      URL_OK+'/auth/v1/verify?token=T&type=recovery',
      URL_OK+'/auth/v1/verify?type=magiclink',
      URL_OK+'/auth/v1/verify?token=T&type=signup'
    ]){
      await expect(c.auth.verifyEmailActionLink(link,'login')).rejects.toThrow();
    }
    expect(f.calls).toHaveLength(0);
    expect(c.auth.session).toBeNull();
  });
  it('recupera contraseña usando un enlace sin abrirlo, con sesión temporal',async()=>{
    const f=fakeFetch({'/auth/v1/verify':{body:{access_token:'RESET',refresh_token:'REF',user:{id:'u1'}}},
      '/auth/v1/user':{body:{id:'u1'}}});
    const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f});
    await c.auth.verifyEmailActionLink(reset,'recovery');
    await c.auth.updatePassword('password-segura');
    expect(f.calls[0].body).toEqual({token_hash:'HASH-456',type:'recovery'});
    expect(f.calls[1].headers.Authorization).toBe('Bearer RESET');
    expect(f.calls[1].body).toEqual({password:'password-segura'});
  });
});

describe('pedidos en tiempo real', () => {
  const mk = (extra = {}) => {
    const f = fakeFetch({ '/rest/v1/orders': { body: [] } });
    const timers = []; const setTimer = (fn, ms) => { timers.push({ fn, ms }); return timers.length; }; const clearTimer = id => { if (timers[id - 1]) timers[id - 1].fn = null; };
    const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f, WebSocketImpl: FakeWS, session: { access_token: 'TOK', refresh_token: 'R', expires_at: 9e9, user: { id: 'u' } }, ...extra });
    const got = [], states = [];
    const sub = c.subscribeOrders('store-1', { onInsert: r => got.push(r), onStatus: s => states.push(s), setTimer, clearTimer });
    return { c, f, sub, got, states, timers };
  };
  it('se une al canal de la tienda con el token del usuario y escucha INSERT de orders', async () => {
    const { got, states, timers } = mk();
    const ws = FakeWS.last; expect(ws.url).toMatch(/^wss:\/\/abcd1234\.supabase\.co\/realtime\/v1\/websocket\?apikey=/);
    await ws.open();
    const join = ws.sent[0];
    expect(join.event).toBe('phx_join'); expect(join.payload.access_token).toBe('TOK');
    expect(join.payload.config.postgres_changes[0]).toEqual({ event: '*', schema: 'public', table: 'orders', filter: 'store_id=eq.store-1' });
    ws.msg({ topic: join.topic, event: 'phx_reply', payload: { status: 'ok' } });
    expect(states).toContain('en vivo');
    ws.msg({ topic: join.topic, event: 'postgres_changes', payload: { data: { type: 'INSERT', record: { id: 'o1', payload: { customerName: 'Ana' }, created_at: '2026-10-05T10:00:00Z' } } } });
    ws.msg({ topic: join.topic, event: 'postgres_changes', payload: { data: { type: 'INSERT', record: { id: 'o1', payload: {} } } } });   // repetido
    expect(got).toHaveLength(1); expect(got[0].payload.customerName).toBe('Ana');
    ws.msg({topic:join.topic,event:'postgres_changes',payload:{data:{type:'UPDATE',record:{id:'o1',payload:{customerName:'Ana'},payment_status:'refunded'}}}});
    expect(got).toHaveLength(2);expect(got[1].payment_status).toBe('refunded');
    await timers.find(t=>t.ms===25000).fn();                           // latido
    expect(ws.sent.at(-1)).toMatchObject({ topic: 'phoenix', event: 'heartbeat' });
  });
  it('si el canal falla o se cae, sigue por consulta periódica sin perder pedidos', async () => {
    const { f, got, states, timers, sub } = mk();
    const ws = FakeWS.last; await ws.open();
    ws.msg({ topic: ws.sent[0].topic, event: 'phx_reply', payload: { status: 'error' } });
    expect(states).toContain('consulta periódica');
    f.calls.length = 0;
    const poll = timers.find(t => t.ms === 15000 && t.fn);
    await poll.fn();
    expect(f.calls[0].url).toContain('/rest/v1/orders?select=id,status,created_at,payment_provider,payment_status,payment_ref,payment_updated_at&store_id=eq.store-1&order=created_at.desc');
    expect(f.calls[0].url).not.toContain('created_at=gt.');
    sub.close(); expect(ws.closed).toBe(true);
  });
  it('poll sano liviano: una consulta por ciclo, solo descarga pedido cambiado y no repite aviso', async () => {
    const row={id:'o1',status:'pendiente',payload:{items:[{name:'x'.repeat(4096)}]}};
    const f=fakeFetch({'/rest/v1/orders':c=>({body:c.url.includes('select=*')?[row]:[{id:row.id,status:row.status}]})});
    const timers=[];const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f,WebSocketImpl:FakeWS,session:{access_token:'T',refresh_token:'R',expires_at:9e9,user:{id:'u'}}});
    const got=[];const sub=c.subscribeOrders('store-1',{initialRows:[row],onInsert:r=>got.push(r),setTimer:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimer:()=>{}});
    const ws=FakeWS.last;await ws.open();ws.msg({topic:ws.sent[0].topic,event:'phx_reply',payload:{status:'ok'}});
    expect(timers.find(t=>t.ms===60000)).toBeTruthy();
    await Promise.all([sub.refresh(),sub.refresh(),sub.refresh()]);expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).not.toContain('select=*');expect(got).toHaveLength(0);
    row.status='preparando';await sub.refresh();expect(f.calls).toHaveLength(3);expect(got).toHaveLength(1);
    expect(f.calls[2].url).toContain('id=in.(o1)');await sub.refresh();expect(f.calls).toHaveLength(4);expect(got).toHaveLength(1);
    sub.close();
  });
  it('inicia respaldo antes del ACK y vuelve a 15 segundos si se cae un canal sano',async()=>{
    const {f,timers,sub,states}=mk();const ws=FakeWS.last;
    expect(timers.find(t=>t.ms===15000&&t.fn)).toBeTruthy();
    await ws.open();ws.msg({topic:ws.sent[0].topic,event:'phx_reply',payload:{status:'ok'}});
    expect(timers.find(t=>t.ms===15000&&t.fn)).toBeFalsy();
    expect(timers.find(t=>t.ms===60000&&t.fn)).toBeTruthy();
    ws.onclose();
    expect(timers.find(t=>t.ms===60000&&t.fn)).toBeFalsy();
    const poll=timers.find(t=>t.ms===15000&&t.fn);expect(poll).toBeTruthy();
    await poll.fn();expect(f.calls.filter(c=>c.url.includes('/orders'))).toHaveLength(1);
    expect(states.at(-1)).toBe('consulta periódica');sub.close();
  });
  it('reconecta un socket caído y recupera su hueco sin repetir pedidos ni confiar en el socket viejo',async()=>{
    let rows=[];
    const fetchImpl=fakeFetch({'/rest/v1/orders':c=>({body:rows})});
    const timers2=[];const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl,WebSocketImpl:FakeWS,session:{access_token:'T',refresh_token:'R',expires_at:9e9,user:{id:'u'}}});
    const received=[];const feed=c.subscribeOrders('s',{onInsert:r=>received.push(r),setTimer:(fn,ms)=>{timers2.push({fn,ms});return timers2.length;},clearTimer:id=>{if(timers2[id-1])timers2[id-1].fn=null;}});
    const first=FakeWS.last;await first.open();first.msg({topic:first.sent[0].topic,event:'phx_reply',payload:{status:'ok'}});await feed.refresh();
    const row={id:'new',status:'pendiente',created_at:new Date().toISOString(),payload:{total:1}};
    first.msg({topic:first.sent[0].topic,event:'postgres_changes',payload:{data:{type:'INSERT',record:row}}});expect(received).toHaveLength(1);
    first.onclose();rows=[row,{...row,id:'gap'}];
    const retry=timers2.find(t=>t.ms===2000&&t.fn);expect(retry).toBeTruthy();retry.fn();
    const second=FakeWS.last;expect(second).not.toBe(first);await second.open();
    second.msg({topic:second.sent[0].topic,event:'phx_reply',payload:{status:'ok'}});await feed.refresh();
    expect(received.map(r=>r.id)).toEqual(['new','gap']);
    first.msg({topic:first.sent[0].topic,event:'postgres_changes',payload:{data:{type:'INSERT',record:{...row,id:'stale'}}}});
    second.msg({topic:second.sent[0].topic,event:'postgres_changes',payload:{data:{type:'INSERT',record:rows[1]}}});
    expect(received.map(r=>r.id)).toEqual(['new','gap']);feed.close();
  });
  it('un 402 activa un corte de cinco minutos compartido por los RPC y REST',async()=>{
    let now=0;const f=fakeFetch({'/rest/v1/':{status:402,body:{message:'quota'}}});
    const quotaState={until:0};const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f,now:()=>now,quotaState});
    await expect(c.raw('/rest/v1/orders')).rejects.toMatchObject({status:402,code:'quota_restricted'});
    const recreated=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f,now:()=>now,quotaState});
    await expect(recreated.rpc('list_members',{})).rejects.toMatchObject({status:402});
    expect(f.calls).toHaveLength(1);now=300001;
    await expect(c.raw('/rest/v1/orders')).rejects.toMatchObject({status:402});expect(f.calls).toHaveLength(2);
  });
  it('sin WebSocket disponible usa consulta periódica desde el comienzo y entrega lo nuevo', async () => {
    const rows = [{ id: 'n1', payload: {}, created_at: '2999-01-01T00:00:00Z' }];
    const f = fakeFetch({ '/rest/v1/orders': { body: rows } });
    const timers = []; const c = createClient({ url: URL_OK, anonKey: ANON, fetchImpl: f, WebSocketImpl: null, session: { access_token: 'T', refresh_token: 'R', expires_at: 9e9, user: { id: 'u' } } });
    const got = []; const g = globalThis.WebSocket; delete globalThis.WebSocket;
    const sub = c.subscribeOrders('s', { onInsert: r => got.push(r), setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => {} });
    if (g) globalThis.WebSocket = g;
    await timers[0].fn(); await timers[0].fn();
    expect(got.map(r => r.id)).toEqual(['n1']);                // no repite
    expect(sub.mode).toBe('consulta periódica');
  });
});

describe('pedido de la web → pedido del Mostrador', () => {
  const row = { id: 'abc-1', status: 'pendiente', created_at: '2026-10-05T12:00:00Z', payload: { num: 4321, source: 'delivery', customerName: 'Ana', customerPhone: '1155', address: 'Siempreviva 750', zoneName: 'Zona A', lat: -34.5, lng: -58.4, paymentMethod: 'transferencia',
    items: [{ id: 'pizza_napo', name: 'Pizza Muzzarella', qty: 2, unitPrice: 13500, lineTotal: 27000 }], subtotal: 27000, shipping: 1500, total: 28500, notes: 'sin ajo' } };
  it('conserva el detalle, el envío y la zona; numera a continuación de los locales', () => {
    const o = toLocalOrder(row, [{ num: 5 }, { num: 9 }]);
    expect(o).toMatchObject({ id: 'web_abc-1', remoteId: 'abc-1', num: 10, webNum: 4321, source: 'delivery', status: 'pendiente', customerName: 'Ana', shipping: 1500, _zoneName: 'Zona A', total: 28500, notes: 'sin ajo', origin: 'menu-online' });
    expect(o.items[0]).toMatchObject({ productId: 'pizza_napo', qty: 2, lineTotal: 27000 });
  });
  it('no duplica un pedido ya importado y tolera payloads raros', () => {
    expect(toLocalOrder(row, [{ remoteId: 'abc-1', num: 1 }])).toBeNull();
    expect(toLocalOrder({ id: 'x', payload: null })).toBeNull();
    const o = toLocalOrder({ id: 'y', payload: { items: [{ name: 'A', qty: '2', unitPrice: '100' }] } }, []);
    expect(o.items[0].lineTotal).toBe(200); expect(o.customerName).toBe('Cliente online'); expect(o.num).toBe(1);
  });
  it('retiro y estados', () => {
    expect(toLocalOrder({ ...row, status: 'preparando', payload: { ...row.payload, source: 'pickup' } }, [])).toMatchObject({ source: 'pickup', status: 'en_preparacion' });
    expect(STATUS_TO_REMOTE.en_preparacion).toBe('preparando');
  });
});

describe('request discipline across sessions',()=>{
  const expired={access_token:'T1',refresh_token:'R1',expires_at:-1,user:{id:'u'}};
  it('500 concurrent refresh callers during quota make one request; persists cooldown across reopening',async()=>{
    let now=0,status=402,requests=0;
    const m=new Map(),storage={get:(k,d)=>m.get(k)??d,set:(k,v)=>m.set(k,v)};
    const fetchImpl=async()=>{requests++;return {status,ok:status===200,headers:new Headers(),json:async()=>status===200?{access_token:'T2',refresh_token:'R2',expires_in:3600,user:{id:'u'}}:{message:'quota'}};};
    const make=()=>createClient({url:URL_OK,anonKey:ANON,session:expired,now:()=>now,fetchImpl,cooldown:createRequestCooldown(storage,URL_OK)});
    const first=make();
    const result=await Promise.allSettled(Array.from({length:500},()=>first.auth.token()));
    expect(result.every(r=>r.status==='rejected'&&r.reason.status===402)).toBe(true);expect(requests).toBe(1);
    expect(first.auth.session).toEqual(expired);
    const reopened=make();now=299000;await expect(reopened.auth.token()).rejects.toMatchObject({status:402});expect(requests).toBe(1);
    now=300001;await expect(reopened.auth.token()).rejects.toMatchObject({status:402});expect(requests).toBe(2);
    now+=599000;await expect(make().auth.token()).rejects.toMatchObject({status:402});expect(requests).toBe(2);
    now+=2000;status=200;expect(await reopened.auth.token()).toBe('T2');expect(requests).toBe(3);
    expect(JSON.stringify([...m])).not.toMatch(/T1|R1|T2|R2/);
  });
  it('honors 429 Retry-After, suppresses repeat, retains session and resets cooldown after success',async()=>{
    let now=0,requests=0;const quotaState={until:0};
    const c=createClient({url:URL_OK,anonKey:ANON,session:expired,quotaState,now:()=>now,
      fetchImpl:async()=>{requests++;return requests===1?{ok:false,status:429,headers:new Headers({'Retry-After':'120'}),json:async()=>({})}:{ok:true,status:200,json:async()=>({access_token:'T2',refresh_token:'R2',expires_in:3600})};}});
    await expect(c.auth.token()).rejects.toMatchObject({status:429});
    now=119000;await expect(c.auth.token()).rejects.toMatchObject({status:429});expect(requests).toBe(1);expect(c.auth.session).toEqual(expired);
    now=120001;expect(await c.auth.token()).toBe('T2');expect(requests).toBe(2);expect(quotaState.until).toBe(0);
  });
  it('after sign-out a late refresh cannot revive a session',async()=>{
    let finish;const c=createClient({url:URL_OK,anonKey:ANON,session:expired,fetchImpl:()=>new Promise(r=>finish=r)});
    const pending=c.auth.token();c.auth.signOut();finish({ok:true,status:200,json:async()=>({access_token:'new',refresh_token:'new'})});
    await expect(pending).rejects.toMatchObject({code:'no_session'});expect(c.auth.session).toBeNull();
  });
  it('after quota release serializes a single recovery probe even for unrelated pending reads',async()=>{
    let now=0,count=0,finish;const q={until:1,status:402,attempt:1};
    const client=createClient({url:URL_OK,anonKey:ANON,quotaState:q,now:()=>now,fetchImpl:()=>{count++;return new Promise(r=>finish=r);}});
    now=2;const reads=Array.from({length:50},()=>client.raw('/rest/v1/orders'));expect(count).toBe(1);
    finish({ok:false,status:402,json:async()=>({})});const results=await Promise.allSettled(reads);expect(results.every(r=>r.reason?.status===402)).toBe(true);expect(count).toBe(1);
  });
});
it('manual quota probe is rate limited, public and read-only; 429 honors Retry-After',async()=>{
  let now=1000,status=402;const requests=[];const quotaState={until:0};
  const c=createClient({url:URL_OK,anonKey:ANON,session:{access_token:'private',refresh_token:'r',expires_at:9e9,user:{id:'u'}},quotaState,now:()=>now,fetchImpl:async(url,opts)=>{requests.push({url,opts});return {status,ok:status===200,json:async()=>({})};}});
  await expect(c.raw('/rest/v1/orders')).rejects.toMatchObject({status:402});
  await expect(c.probeRecovery()).rejects.toMatchObject({status:402});expect(requests).toHaveLength(1);
  now+=60001;status=200;expect(await c.probeRecovery()).toBe(true);expect(requests).toHaveLength(2);
  expect(requests[1].url).toContain('/rest/v1/stores?select=id&limit=1');expect(requests[1].opts.headers.Authorization).toBe('Bearer '+ANON);expect(c.quotaBlocked()).toBe(false);
  status=429;await expect(c.raw('/rest/v1/orders')).rejects.toMatchObject({status:429});await expect(c.probeRecovery()).rejects.toMatchObject({status:429});expect(requests).toHaveLength(3);
});
it('successful manual recovery propagates clearing cooldown to another context sharing metadata',async()=>{
 let now=1000,status=402;const m=new Map(),storage={get:(k,d)=>m.get(k)??d,set:(k,v)=>m.set(k,v)};
 const make=()=>createClient({url:URL_OK,anonKey:ANON,now:()=>now,cooldown:createRequestCooldown(storage,URL_OK),fetchImpl:async()=>({status,ok:status===200,json:async()=>({})})});
 const a=make(),b=make();await expect(a.raw('/rest/v1/orders')).rejects.toMatchObject({status:402});expect(b.quotaBlocked()).toBe(true);
 now+=60001;status=200;await a.probeRecovery();expect(b.quotaBlocked()).toBe(false);
});
it('a late successful manual probe does not erase a newer rate limit from another client',async()=>{
 let now=1000,complete;const m=new Map(),storage={get:(k,d)=>m.get(k)??d,set:(k,v)=>m.set(k,v)};
 const a=createClient({url:URL_OK,anonKey:ANON,now:()=>now,cooldown:createRequestCooldown(storage,URL_OK),fetchImpl:()=>new Promise(r=>complete=r)});
 const b=createClient({url:URL_OK,anonKey:ANON,now:()=>now,cooldown:createRequestCooldown(storage,URL_OK)});
 a.restrictQuota();now+=60001;const pending=a.probeRecovery();b.restrictQuota(429,'120');
 complete({ok:true,status:200,json:async()=>({})});await expect(pending).rejects.toMatchObject({status:429});expect(a.quotaBlocked()).toBe(true);
});
it('explicit feed recovery rejects failed reconciliation instead of reporting zero as success',async()=>{
 const f=fakeFetch({'/rest/v1/orders':{status:402,body:{message:'quota'}}});
 const timers=[];const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl:f,WebSocketImpl:FakeWS,session:{access_token:'T',refresh_token:'R',expires_at:9e9,user:{id:'u'}}});
 const feed=c.subscribeOrders('store',{onInsert:()=>{},setTimer:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimer:()=>{}});
 await expect(feed.resumeNow()).rejects.toMatchObject({status:402});expect(feed.mode).toBe('cuota restringida');feed.close();
});
it('reconciles over 200 missed arrivals and an old payment with bounded keyset pages, and never emits a row twice',async()=>{
 const uuid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
 const mk=i=>({id:uuid(i),created_at:new Date(Date.UTC(2026,0,1,0,0,i)).toISOString(),status:'pendiente',payment_status:'pending',payment_updated_at:null,payload:{number:i}});
 const baseline=Array.from({length:650},(_,i)=>mk(i+1));let rows=baseline.map(r=>({...r})),now=0;const calls=[],received=[];
 const sort=(a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id);
 const fetchImpl=async(url)=>{const u=new URL(url);calls.push(u);let result;
  if(u.searchParams.get('select')==='*'){const filter=u.searchParams.get('id');result=rows.filter(r=>filter.includes(r.id));}
  else {let ordered=[...rows].sort(sort);const filter=u.searchParams.get('or');
   if(filter){const at=/created_at\.lt\.([^,]+)/.exec(filter)[1],id=/id\.lt\.([^)]+)/.exec(filter)[1];ordered=ordered.filter(r=>r.created_at<at||(r.created_at===at&&r.id<id));}
   result=ordered.slice(0,200).map(({payload,...meta})=>meta);
  }
  return {ok:true,status:200,json:async()=>result};
 };
 const client=createClient({url:URL_OK,anonKey:ANON,session:{access_token:'T',refresh_token:'R',expires_at:9e9,user:{id:'u'}},now:()=>now,fetchImpl,WebSocketImpl:FakeWS});
 const feed=client.subscribeOrders('store',{initialRows:baseline,onInsert:r=>received.push(r),setTimer:()=>1,clearTimer:()=>{}});
 rows.push(...Array.from({length:260},(_,i)=>mk(651+i)));rows[0]={...rows[0],payment_status:'paid',payment_updated_at:'2026-12-24T00:00:00Z'};
 await feed.refresh(true);expect(received.filter(x=>x.payload.number>650)).toHaveLength(260);
 expect(calls.filter(u=>u.searchParams.get('select')!=='*')).toHaveLength(4);
 expect(received.some(r=>r.id===uuid(1))).toBe(false);
 await feed.refresh();expect(received.find(r=>r.id===uuid(1))?.payment_status).toBe('paid');
 expect(new Set(received.map(r=>r.id)).size).toBe(261);expect(received).toHaveLength(261);
 // Late commit behind the previously completed scan can still be reconciled.
 rows.push({...mk(999),created_at:baseline[4].created_at});now=600001;
 await feed.refresh();await feed.refresh();expect(received.filter(x=>x.id===uuid(999))).toHaveLength(1);
 feed.close();
});
it('an immediate Realtime payment update beats stale detail returned during historical pagination',async()=>{
 const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),mk=i=>({id:id(i),created_at:new Date(Date.UTC(2026,0,1,0,0,i)).toISOString(),status:'pendiente',payment_status:'pending',payment_updated_at:null,payload:{}});
 const baseline=Array.from({length:220},(_,i)=>mk(i+1)),old={...baseline[0],payment_status:'paid',payment_updated_at:'2026-12-24T00:00:00Z'};
 let resolveDetails,startDetails;const waiting=new Promise(r=>startDetails=r),got=[],fetchImpl=async raw=>{
  const u=new URL(raw);if(u.searchParams.get('select')==='*'){startDetails();return new Promise(r=>resolveDetails=()=>r({ok:true,status:200,json:async()=>[old]}));}
  const rows=[old,...baseline.slice(1)].reverse(),result=u.searchParams.has('or')?rows.slice(200):rows.slice(0,200);
  return {ok:true,status:200,json:async()=>result.map(({payload,...meta})=>meta)};
 };
 const c=createClient({url:URL_OK,anonKey:ANON,fetchImpl,WebSocketImpl:FakeWS,session:{access_token:'T',refresh_token:'R',expires_at:9e9,user:{id:'u'}}});
 const feed=c.subscribeOrders('s',{initialRows:baseline,onInsert:r=>got.push(r),setTimer:()=>1,clearTimer:()=>{}});
 const ws=FakeWS.last;await ws.open();const topic=ws.sent[0].topic;ws.msg({topic,event:'phx_reply',payload:{status:'ok'}});
 const pending=feed.refresh();await waiting;const fresh={...old,payment_status:'refunded',payment_updated_at:'2026-12-24T00:01:00Z'};
 ws.msg({topic,event:'postgres_changes',payload:{data:{type:'UPDATE',record:fresh}}});
 resolveDetails();await pending;expect(got).toEqual([fresh]);feed.close();
});
