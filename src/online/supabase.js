// ═══════════════════════════════════════════════════════════
// Cliente mínimo de Supabase (REST + Auth + Realtime) sin SDK. Todo inyectable (fetch, WebSocket, reloj) para probarlo.
// SOLO anon key: una service_role key se rechaza (nunca va en la app ni en la web).
// ═══════════════════════════════════════════════════════════

export class SupabaseError extends Error {
  constructor(message, { status = 0, code = '', offline = false } = {}) { super(message); this.name = 'SupabaseError'; this.status = status; this.code = code; this.offline = offline; }
}

const b64urlDecode = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return typeof atob === 'function' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString('utf8'); };

/** Valida URL y clave. Devuelve { ok, problem }. Rechaza claves de servicio. */
export function validateConnection({ url, anonKey }) {
  const u = String(url || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9-]+\.(supabase\.co|supabase\.in)$/i.test(u) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(u)) return { ok: false, problem: 'La URL debe ser la de tu proyecto, por ejemplo https://abcd1234.supabase.co.' };
  const k = String(anonKey || '').trim();
  if (!k) return { ok: false, problem: 'Falta la anon key (Project Settings › API).' };
  if (/^sb_secret_/.test(k)) return { ok: false, problem: 'Esa es una clave SECRETA. Usá la anon key (pública): la clave secreta nunca va en la app.' };
  if (k.split('.').length === 3) {
    try { const pl = JSON.parse(b64urlDecode(k.split('.')[1])); if (pl.role === 'service_role') return { ok: false, problem: 'Esa es la clave service_role. Usá la anon key (pública): la service_role da acceso total y nunca va en la app.' }; } catch (e) { return { ok: false, problem: 'La anon key no tiene un formato válido.' }; }
  } else if (!/^sb_publishable_/.test(k)) return { ok: false, problem: 'La anon key no tiene un formato válido.' };
  return { ok: true, url: u, anonKey: k };
}

/** Código de conexión: URL + clave pública + tienda en una sola línea que se copia y se pega (sin contraseña, nada secreto). */
const toB64 = str => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(str))) : Buffer.from(str, 'utf8').toString('base64'));
export function encodeConnection({ url, anonKey, slug }) {
  return 'sahten:' + toB64(JSON.stringify({ u: String(url || ''), k: String(anonKey || ''), s: String(slug || '') })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Acepta el código de arriba o un JSON {url, anonKey, slug}. Devuelve { url, anonKey, slug } o null. */
export function decodeConnection(text) {
  const t = String(text || '').trim(); if (!t) return null;
  try {
    if (t.startsWith('{')) { const j = JSON.parse(t); return { url: j.url || j.u || '', anonKey: j.anonKey || j.k || '', slug: j.slug || j.s || '' }; }
    const m = /^sahten:([A-Za-z0-9_-]+)$/.exec(t); if (!m) return null;
    const j = JSON.parse(b64urlDecode(m[1])); return { url: j.u || '', anonKey: j.k || '', slug: j.s || '' };
  } catch (e) { return null; }
}

export const slugify = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
export const validSlug = s => /^[a-z0-9][a-z0-9-]{2,39}$/.test(s || '');

const MESSAGES = {
  invalid_credentials: 'Email o contraseña incorrectos.', email_not_confirmed: 'Todavía no confirmaste tu email: revisá tu bandeja.',
  user_already_exists: 'Ya existe una cuenta con ese email: iniciá sesión.', weak_password: 'La contraseña es muy débil (mínimo 6 caracteres).',
  '23505': 'Ese nombre de tienda ya existe: elegí otro.', '42501': 'No tenés permiso para hacer eso con tu rol.', '23514': 'El valor no es válido.',
};

/** Interpreta SOLO enlaces originales de Supabase Auth, sin navegar hacia redirect_to.
 * El token del correo es confidencial: no guardarlo, enviarlo a otros dominios ni registrarlo.
 */
export function parseEmailActionLink(link, baseUrl, purpose) {
  const raw = String(link || '').trim();
  if (!raw || raw.length > 8192) throw new SupabaseError('Copiá el enlace ORIGINAL del correo, sin abrirlo.', { code: 'invalid_email_link' });
  let url, origin;
  try { url = new URL(raw); origin = new URL(baseUrl).origin; }
  catch { throw new SupabaseError('Pegá la dirección completa del botón del correo.', { code: 'invalid_email_link' }); }
  if (url.origin !== origin || url.pathname !== '/auth/v1/verify' || url.username || url.password)
    throw new SupabaseError('El enlace no pertenece al sistema de acceso de Sahten. Copiá el original desde el correo.', { code: 'invalid_email_link' });
  const type = url.searchParams.get('type');
  const validTypes = purpose === 'recovery' ? ['recovery'] : ['magiclink', 'email'];
  if (!validTypes.includes(type)) throw new SupabaseError('El enlace corresponde a otra operación. Solicitá uno desde esta pantalla.', { code: 'invalid_email_link' });
  const token = url.searchParams.get('token');
  const tokenHash = url.searchParams.get('token_hash');
  if ((!token && !tokenHash) || (token && tokenHash) || String(token || tokenHash).length > 2048)
    throw new SupabaseError('No se encontró un código válido en el enlace. Solicitá uno nuevo.', { code: 'invalid_email_link' });
  return token ? { type, token } : { type, token_hash: tokenHash };
}

/** Persist only rate-limit metadata, never credentials. localStorage also coordinates
 * same-origin windows; native app config is the restart fallback. */
export function createRequestCooldown(storage, url, browserStorage = null) {
  const key='online-cooldown:'+String(url||'').trim().replace(/\/+$/,'');
  let memory={until:0,status:402,attempt:0};
  const persisted=()=>{try{return storage?.get(key,null);}catch{return null;}};
  const browser=()=>{try{return JSON.parse(browserStorage?.getItem(key)||'null');}catch{return null;}};
  return {
    read(){
      for(const candidate of [persisted(),browser()]){
        if(candidate&&Number.isFinite(candidate.until)&&((candidate.writtenAt||0)>(memory.writtenAt||0)||((candidate.writtenAt||0)===(memory.writtenAt||0)&&candidate.until>memory.until)))memory=candidate;
      }
      return memory;
    },
    write(next){
      const previous=this.read();memory={...next,writtenAt:Math.max(Date.now(),(previous.writtenAt||0)+1)};
      try{storage?.set(key,memory);}catch{}
      try{browserStorage?.setItem(key,JSON.stringify(memory));}catch{}
    },
  };
}
export function createClient({ url, anonKey, fetchImpl, WebSocketImpl, now = () => Date.now(), session = null, quotaState = {until:0}, cooldown = null, onSession = () => {} }) {
  const v = validateConnection({ url, anonKey }); if (!v.ok) throw new SupabaseError(v.problem, { code: 'invalid_connection' });
  const base = v.url, key = v.anonKey;
  const f = fetchImpl || ((...a) => fetch(...a));
  let sess = session, refreshing = null, refreshFailure=null, refreshRetryAt=0, refreshAttempt=0;
  const readCooldown = () => cooldown?.read() || quotaState;
  const writeCooldown = value => { if(cooldown)cooldown.write(value);else Object.assign(quotaState,value); };
  const quotaError = () => {
    const current=readCooldown(),limited=current.status===429;
    return new SupabaseError(limited?'Supabase limitó las solicitudes temporalmente. Se conserva la sesión.':'Supabase restringió temporalmente el proyecto por cuota. Los datos locales se conservan.', {status:limited?429:402,code:limited?'rate_limited':'quota_restricted'});
  };
  const quotaBlocked = () => now() < readCooldown().until;
  const restrictQuota = (status=402,retryAfter=null) => {
    const old=readCooldown(),attempt=old.status===status&&now()-(old.until||0)<3600000?(old.attempt||0)+1:1;
    const seconds=retryAfter==null?NaN:Number(retryAfter);
    const retryMs=Number.isFinite(seconds)?seconds*1000:Date.parse(retryAfter||'')-now();
    const baseDelay=status===402?300000:60000;
    const delay=Math.max(Math.min(1800000,baseDelay*2**Math.min(attempt-1,5)),Number.isFinite(retryMs)?Math.min(3600000,Math.max(0,retryMs)):0);
    writeCooldown({until:Math.max(old.until||0,now()+delay),status,attempt,lastProbeAt:now()});
  };

  const gate=cooldown||quotaState;
  async function raw(path,opts={}) {
    if(quotaBlocked())throw quotaError();
    // Exactly one recovery probe per client group after a restriction, not a
    // burst of token/RPC calls. Never replay a write, even if its result is lost.
    if(gate.probe){await gate.probe;if(quotaBlocked())throw quotaError();}
    const previous=readCooldown();
    if(previous.until>0&&!quotaBlocked()){
      let release;gate.probe=new Promise(resolve=>{release=resolve;});
      try{
        const result=await rawRequest(path,opts);
        if(!quotaBlocked())writeCooldown({until:0,status:402,attempt:0});
        return result;
      }finally{gate.probe=null;release();}
    }
    return rawRequest(path,opts);
  }
  async function rawRequest(path, { method = 'GET', body, headers = {}, token, binary = false, download = false } = {}, recoveryProbe=false) {
    if (!recoveryProbe && quotaBlocked()) throw quotaError();
    let res;
    try { res = await f(base + path, { method, headers: { apikey: key, Authorization: 'Bearer ' + (token || key), 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : (binary ? body : JSON.stringify(body)) }); }
    catch (e) { throw new SupabaseError('Sin conexión con Supabase. Revisá tu internet.', { offline: true }); }
    if (download && res.ok) return new Uint8Array(await res.arrayBuffer());
    let data = null; try { data = res.status === 204 ? null : await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      if (res.status === 402 || res.status === 429) { restrictQuota(res.status,res.headers?.get?.('Retry-After')); throw quotaError(); }
      const code = (data && (data.code || data.error_code || data.error)) || '';
      const msg = MESSAGES[code] || MESSAGES[data && data.error_code] || (data && (data.message || data.msg || data.error_description)) || ('Error ' + res.status);
      throw new SupabaseError(msg, { status: res.status, code: String(code) });
    }
    return data;
  }

  // Explicit user action, never an automatic bypass of Retry-After.
  // One harmless public metadata read per minute, without refreshing a token.
  async function probeRecovery(){
    const old=readCooldown();
    if(!quotaBlocked())return true;
    if(old.status===429||gate.probe||now()-(old.lastProbeAt||0)<60000)throw quotaError();
    writeCooldown({...old,lastProbeAt:now()});const claimed=readCooldown();
    let release;gate.probe=new Promise(resolve=>{release=resolve;});
    try{
      await rawRequest('/rest/v1/stores?select=id&limit=1',{},true);
      const latest=readCooldown();if(latest.writtenAt!==claimed.writtenAt||latest.status!==claimed.status||latest.until!==claimed.until){if(quotaBlocked())throw quotaError();return true;}
      writeCooldown({until:0,status:402,attempt:0});return true;
    }finally{gate.probe=null;release();}
  }

  // ── Auth ─────────────────────────────────────────────
  const setSession = d => { refreshFailure=null;refreshRetryAt=0;refreshAttempt=0; sess = d ? { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(now() / 1000) + (d.expires_in || 3600), user: d.user || (sess && sess.user) } : null; onSession(sess); return sess; };
  const auth = {
    get session() { return sess; },
    async signIn(email, password) { return setSession(await raw('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); },
    async signUp(email, password) { const d = await raw('/auth/v1/signup', { method: 'POST', body: { email, password } }); return d && d.access_token ? setSession(d) : { pendingConfirmation: true, user: d && (d.user || d) }; },
    async refresh() { if (!sess || !sess.refresh_token) throw new SupabaseError('Hay que volver a iniciar sesión.', { code: 'no_session' }); if(refreshing)return refreshing;if(refreshFailure&&now()<refreshRetryAt)throw refreshFailure;const original=sess;refreshing=raw('/auth/v1/token?grant_type=refresh_token', { method:'POST',body:{refresh_token:original.refresh_token} }).then(result=>{
      if(sess!==original)throw new SupabaseError('Cambió la sesión.',{code:'no_session'});
      if(!result?.access_token||!result?.refresh_token)throw new SupabaseError('La renovación devolvió una sesión incompleta.',{status:503});
      return setSession(result);
    }).catch(error=>{
      if(sess===original){
        // Only explicit auth revocation ends the session. Network, quota and
        // throttling errors keep the saved account available for recovery.
        if(['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired'].includes(error.code)){setSession(null);}
        else if(error.offline||error.status>=500){refreshFailure=error;refreshRetryAt=now()+Math.min(300000,15000*2**Math.min(refreshAttempt++,5));}
      }
      throw error;
    }).finally(()=>{refreshing=null;});return refreshing; },
    signOut() { setSession(null); },
    /** Solicita un código temporal solo para cuentas existentes (no crea usuarios). */
    async sendLoginCode(email) {
      await raw('/auth/v1/otp', { method: 'POST', body: { email: String(email).trim(), create_user: false } });
      return true;
    },
    /** Supabase verifica el código; la sesión se guarda únicamente si es válida. */
    async verifyLoginCode(email, code) {
      const token = String(code).trim();
      if (!/^\d{6,10}$/.test(token)) throw new SupabaseError('Ingresá el código numérico que recibiste por correo.', { code: 'invalid_otp' });
      const r = await raw('/auth/v1/verify', { method: 'POST', body: { email: String(email).trim(), token, type: 'email' } });
      if (!r?.access_token || !r?.refresh_token || !r?.user) throw new SupabaseError('No se pudo verificar el código. Solicitá uno nuevo.', { code: 'invalid_otp' });
      return setSession(r);
    },
    /** Solicita el código/link de recuperación. No modifica la sesión local. */
    async recover(email) { await raw('/auth/v1/recover', { method: 'POST', body: { email: String(email).trim() } }); return true; },
    /** Verifica un token de recuperación en un cliente temporal, sin persistirlo. */
    async verifyRecoveryCode(email, code) {
      const token = String(code).trim();
      if (!/^\d{6,10}$/.test(token)) throw new SupabaseError('Ingresá el código numérico que recibiste por correo.', { code: 'invalid_otp' });
      const r = await raw('/auth/v1/verify', { method: 'POST', body: { email: String(email).trim(), token, type: 'recovery' } });
      if (!r?.access_token || !r?.refresh_token || !r?.user) throw new SupabaseError('El código de recuperación no es válido o venció.', { code: 'invalid_otp' });
      return setSession(r);
    },
    /** Consume un enlace original del correo EN LA APP (sin abrir localhost). */
    async verifyEmailActionLink(link, purpose) {
      const body = parseEmailActionLink(link, base, purpose);
      const result = await raw('/auth/v1/verify', { method: 'POST', body });
      if (!result?.access_token || !result?.refresh_token || !result?.user)
        throw new SupabaseError('No se pudo validar el enlace. Solicitá uno nuevo y copialo sin abrirlo.', { code: 'invalid_email_link' });
      return setSession(result);
    },
    async updatePassword(password) {
      if (!sess?.access_token) throw new SupabaseError('Primero verificá el código de recuperación.', { code: 'no_session' });
      await raw('/auth/v1/user', { method: 'PUT', body: { password }, token: await auth.token() });
      return true;
    },
    async token() { if (!sess) return null; if (sess.expires_at - 60 <= Math.floor(now() / 1000)) await auth.refresh(); return sess?.access_token||null; },
    get user() { return sess && sess.user; },
  };

  const authed = async (path, o = {}) => raw(path, { ...o, token: (await auth.token()) || undefined });
  const rpc = (name, args) => authed('/rest/v1/rpc/' + name, { method: 'POST', body: args || {} });

  // ── Tienda y menú ────────────────────────────────────
  const store = {
    async bySlug(slug) { const r = await raw('/rest/v1/stores?select=id,slug,name&slug=eq.' + encodeURIComponent(slug)); return r && r[0] || null; },
    async create({ slug, name, projectId }) {
      const u = auth.user; if (!u) throw new SupabaseError('Iniciá sesión para crear la tienda.', { code: 'no_session' });
      const r = await authed('/rest/v1/stores', { method: 'POST', headers: { Prefer: 'return=representation' }, body: { slug, name, owner: u.id, project_id: projectId || null } });
      return r[0];
    },
    /** Cantidad de productos del menú publicado hoy (para no pisarlo con uno vacío o mucho más chico). */
    async menuCount(storeId) { const r = await raw('/rest/v1/menus?select=json&store_id=eq.' + encodeURIComponent(storeId)); const j = r && r[0] && r[0].json; return j && Array.isArray(j.products) ? j.products.length : 0; },
    async publishMenu(storeId, json) { await authed('/rest/v1/menus?on_conflict=store_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { store_id: storeId, json, updated_at: new Date(now()).toISOString() } }); },
  };

  // ── Pedidos ──────────────────────────────────────────
  const orders = {
    async list(storeId, sinceIso, {offset=0,limit=200}={}) {
      return authed('/rest/v1/orders?select=*&store_id=eq.' + encodeURIComponent(storeId)
        + (sinceIso ? '&created_at=gt.' + encodeURIComponent(sinceIso) : '')
        + '&order=created_at.desc,id.desc&limit='+Math.min(200,Math.max(1,limit))
        +'&offset='+Math.max(0,offset));
    },
    async listMeta(storeId,cursor=null) {
      let page='';
      if(cursor){
        if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.id)||!Number.isFinite(Date.parse(cursor.created_at)))throw new SupabaseError('Cursor de pedidos inválido.');
        // ISO timestamp and UUID comprise stable unique ordering, unlike
        // creation time alone; no offset drift when a new order arrives.
        const at=encodeURIComponent(cursor.created_at),id=encodeURIComponent(cursor.id);
        page='&or=(created_at.lt.'+at+',and(created_at.eq.'+at+',id.lt.'+id+'))';
      }
      return authed('/rest/v1/orders?select=id,status,created_at,payment_provider,payment_status,payment_ref,payment_updated_at&store_id=eq.' + encodeURIComponent(storeId) + '&order=created_at.desc,id.desc&limit=200'+page);
    },
    async byIds(storeId, ids) {
      if (!ids.length) return [];
      return authed('/rest/v1/orders?select=*&store_id=eq.' + encodeURIComponent(storeId) + '&id=in.(' + ids.map(encodeURIComponent).join(',') + ')');
    },
    async listAll(storeId) {
      const all=[],pageSize=200;
      for(let page=0;page<100;page++){
        const rows=await orders.list(storeId,null,{offset:page*pageSize,limit:pageSize});
        if(!Array.isArray(rows))throw new SupabaseError('La nube devolvió una lista incompleta de pedidos.');
        all.push(...rows);
        if(rows.length<pageSize)return all;
      }
      throw new SupabaseError('El historial supera 20.000 pedidos; no se importó parcialmente.');
    },
    async setStatus(id, status) { await authed('/rest/v1/orders?id=eq.' + id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { status } }); },
  };

  // ── Tiempo real (protocolo Phoenix de Supabase Realtime) con respaldo por consulta periódica ──
  function subscribeOrders(storeId, { onInsert, onStatus = () => {}, pollMs = 15000, healthyPollMs = 60000, initialRows = [], heartbeatMs = 25000, setTimer = setInterval, clearTimer = clearInterval }) {
    let ws = null, hb = null, poll = null, retry = null, deadline = null, attempt = 0, closed = false, ref = 0, mode = 'conectando';
    const status = s => { if (!closed) { mode = s; onStatus(s); } };
    const seen = new Map();
    const emit = (row, allowUpdate=false,meta=null) => { if (closed || !row || (seen.has(row.id)&&!allowUpdate)) return; const signature=JSON.stringify([row.payload,row.status,row.payment_provider,row.payment_status,row.payment_ref]); if(seen.get(row.id)===signature)return; seen.set(row.id,signature); onInsert(row,meta); };
    const metaSig = row => JSON.stringify([row.status,row.payment_provider??null,row.payment_status??null,row.payment_ref??null,row.payment_updated_at??null]);
    const metadata = new Map(initialRows.map(row=>[row.id,metaSig(row)]));
    const revisions = new Map();
    let pollingBusy = null, interval = null, legacySchema=false,lastRefreshError=null;
    let deepRequested=true,scanCursor=null,lastDeepAt=0;
    const refresh = (deep=false) => {
      if(deep===true)deepRequested=true;
      if(closed || quotaBlocked())return Promise.resolve(0);
      if(pollingBusy)return pollingBusy;
      lastRefreshError=null;pollingBusy=(async()=>{
        const before = new Map(revisions);
        if(legacySchema){const rows=await orders.list(storeId);if(!closed)rows.slice().reverse().forEach(row=>emit(row,true));return rows.length;}
        let rows;
        try{rows=await orders.listMeta(storeId);}catch(error){
          if(error.code!=='42703'&&error.code!=='PGRST204')throw error;
          legacySchema=true;
          const full=await orders.list(storeId);if(!closed)full.slice().reverse().forEach(row=>emit(row,true));return full.length;
        }
        if(closed)return 0;
        if(!Array.isArray(rows))throw new SupabaseError('Lista de pedidos inválida.');
        // Always check the newest page first; scan older pages on reconnect
        // and every 10 min. Bound each pass (4 pages) and continue later.
        // A row committed late may precede a cursor; repeating from the head
        // repairs that gap. No creation-time watermark is treated as final.
        const deepIds=new Set(),pageOne=rows,scan=deepRequested||scanCursor||now()-lastDeepAt>=600000;
        if(scan){
          deepRequested=false;
          let cursor=scanCursor||pageOne.at(-1);
          if(!scanCursor&&pageOne.length<200){lastDeepAt=now();cursor=null;}
          for(let page=0;cursor&&page<3;page++){
            const more=await orders.listMeta(storeId,cursor);
            if(!Array.isArray(more))throw new SupabaseError('Página de pedidos inválida.');
            if(closed)return 0;
            if(more.some(row=>row.id===cursor.id))throw new SupabaseError('La página de pedidos no avanzó.');
            more.forEach(row=>deepIds.add(row.id));rows=rows.concat(more);
            if(more.length<200){cursor=null;lastDeepAt=now();}else cursor=more.at(-1);
          }
          scanCursor=cursor;
        }
        const unique=[...new Map(rows.map(row=>[row.id,row])).values()];
        const changed=unique.filter(row=>metadata.get(row.id)!==metaSig(row));
        for(let i=0;i<changed.length;i+=50){
          const batch=changed.slice(i,i+50),ids=new Set(batch.map(row=>row.id));
          const full=await orders.byIds(storeId,[...ids]);
          if(closed)return 0;
          for(const row of full.slice().reverse()){
            if(!ids.has(row.id)||revisions.get(row.id)!==before.get(row.id))continue;
            emit(row,true,{historical:deepIds.has(row.id)});metadata.set(row.id,metaSig(row));
          }
        }
        if(mode==='cuota restringida'||mode==='límite temporal'||mode==='sin conexión')status(interval===healthyPollMs?'en vivo':'consulta periódica');
        return rows.length;
      })().catch(e=>{lastRefreshError=e;deepRequested=true;scanCursor=null;if(e.status===402)status('cuota restringida');else if(e.status===429)status('límite temporal');else if(mode!=='en vivo')status('sin conexión');return 0;}).finally(()=>{pollingBusy=null;});
      return pollingBusy;
    };
    const startPolling = (degraded = true) => {
      if (closed) return;
      if (degraded) status(quotaBlocked()?(readCooldown().status===429?'límite temporal':'cuota restringida'):'consulta periódica');
      const next=degraded?pollMs:healthyPollMs;
      if(poll&&interval===next)return;
      clearTimer(poll);interval=next;
      poll=setTimer(refresh,next);
    };
    const WS = WebSocketImpl || (typeof WebSocket !== 'undefined' ? WebSocket : null);
    const topic='realtime:orders-'+storeId;
    const clearConnectionTimers=()=>{clearTimer(hb);clearTimer(deadline);hb=deadline=null;};
    const scheduleRetry=()=>{
      if(closed||!WS||retry)return;
      const delay=quotaBlocked()?60000:[2000,5000,15000,30000,60000][Math.min(attempt++,4)];
      retry=setTimer(()=>{clearTimer(retry);retry=null;connectSocket();},delay);
    };
    function disconnectSocket(socket) {
      if(closed||socket!==ws)return;
      ws=null;clearConnectionTimers();
      try{socket.close();}catch{}
      startPolling();deepRequested=true;scheduleRetry();
    }
    function connectSocket(){
      if(closed||!WS||ws)return;
      if(quotaBlocked()){scheduleRetry();return;}
      let socket;
      try{socket=new WS(base.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(key)+'&vsn=1.0.0');}
      catch{startPolling();scheduleRetry();return;}
      ws=socket;
      const current=()=>!closed&&ws===socket;
      const send=(target,event,payload)=>{const id=String(++ref);socket.send(JSON.stringify({topic:target,event,payload,ref:id}));return id;};
      let heartbeatRef=null,joined=false,accessToken=null;
      deadline=setTimer(()=>disconnectSocket(socket),10000);
      socket.onopen=async()=>{
        try{accessToken=(await auth.token())||key;if(!current())return;
          send(topic,'phx_join',{config:{postgres_changes:[{event:'*',schema:'public',table:'orders',filter:'store_id=eq.'+storeId}]},access_token:accessToken});
          hb=setTimer(async()=>{
            if(!current())return;
            if(heartbeatRef){disconnectSocket(socket);return;}
            try{
              const token=(await auth.token())||key;if(!current())return;
              if(token!==accessToken){send(topic,'access_token',{access_token:token});accessToken=token;}
              heartbeatRef=send('phoenix','heartbeat',{});
            }catch{disconnectSocket(socket);}
          },heartbeatMs);
        }catch{disconnectSocket(socket);}
      };
      socket.onmessage=ev=>{
        if(!current())return;
        let m;try{m=JSON.parse(ev.data);}catch{return;}
        if(m.topic==='phoenix'&&m.event==='phx_reply'&&String(m.ref)===heartbeatRef){heartbeatRef=null;return;}
        if(m.topic===topic&&m.event==='phx_reply'&&!joined){
          if(m.payload?.status!=='ok'){disconnectSocket(socket);return;}
          joined=true;attempt=0;clearTimer(deadline);deadline=null;status('en vivo');startPolling(false);
          // Recover any rows that arrived between disconnect/initial snapshot and ACK.
          void refresh(true);
        }else if(m.topic===topic&&['phx_error','phx_close'].includes(m.event))disconnectSocket(socket);
        else if(m.topic===topic&&m.event==='postgres_changes'){
          const d=m.payload?.data;
          if(d&&['INSERT','UPDATE'].includes(d.type)&&d.record?.id){revisions.set(d.record.id,(revisions.get(d.record.id)||0)+1);metadata.set(d.record.id,metaSig(d.record));emit(d.record,d.type==='UPDATE');}
        }
      };
      socket.onclose=socket.onerror=()=>disconnectSocket(socket);
    }
    startPolling();
    connectSocket();
    return { refresh, async resumeNow(){if(!closed&&!quotaBlocked()){clearTimer(retry);retry=null;connectSocket();const count=await refresh(true);if(lastRefreshError)throw lastRefreshError;return count;}}, get mode() { return mode; }, close() { closed=true;clearConnectionTimers();clearTimer(poll);clearTimer(retry);try{ws?.close();}catch{}ws=null; } };
  }

  const storage = {
    async upload(path, bytes, contentType) {
      if (!auth.user) throw new SupabaseError('Iniciá sesión para subir fotos.', { code: 'no_session' });
      return authed('/storage/v1/object/sahten-photos/' + path.split('/').map(encodeURIComponent).join('/'), {
        method: 'POST', body: bytes, binary: true,
        headers: { 'Content-Type': contentType, 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' },
      });
    },
    async download(path) {
      return raw('/storage/v1/object/public/sahten-photos/' + path.split('/').map(encodeURIComponent).join('/'), { download: true });
    },
  };
  return { url: base, anonKey: key, auth, rpc, getOpsIfChanged:(pid,revision)=>rpc('get_ops_if_changed',{pid,known_revision:revision??null}), store, orders, storage, subscribeOrders, raw, quotaBlocked, restrictQuota, probeRecovery, cooldownInfo:()=>({...readCooldown()}) };
}
