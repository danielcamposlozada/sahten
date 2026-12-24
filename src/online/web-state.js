// Public, read-only signal for the published storefront. No orders, customer data, or full menu subscription.
export const WEB_REVISION_FIELDS = ['catalog_revision','availability_revision','service_revision','promotions_revision','checkout_revision'];
export function normalizeStoreWebRevisions(raw) {
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') return null;
  const normalize = value => (typeof value === 'number' || typeof value === 'string' && /^\d+$/.test(value)) && Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  const result = { revision: normalize(raw.revision) };
  for (const key of WEB_REVISION_FIELDS) result[key] = normalize(raw[key]);
  return Object.values(result).every(v => v !== null) ? result : null;
}
export function webRevisionAreas(previous, current) {
  if (!previous || previous.mode !== current.mode) return [...WEB_REVISION_FIELDS];
  if (current.mode === 'legacy') return previous.stamp === current.stamp && previous.whatsappEnabled === current.whatsappEnabled ? [] : [...WEB_REVISION_FIELDS];
  return WEB_REVISION_FIELDS.filter(key => previous.revisions[key] !== current.revisions[key]);
}
export function webRevisionProjection(areas) {
  const fields = new Set();
  if (areas.includes('catalog_revision') || areas.includes('availability_revision')) { fields.add('products'); fields.add('config'); }
  if (areas.includes('catalog_revision')) fields.add('store');
  if (areas.includes('service_revision')) { fields.add('store'); fields.add('delivery'); }
  if (areas.includes('promotions_revision')) { fields.add('promotions'); fields.add('cartRecommendations'); }
  if (areas.includes('checkout_revision')) { fields.add('config'); fields.add('payments'); }
  return [...fields].map(key => key + ':json->' + key).join(',');
}
export function createStoreWebReader({ request, url, storeId }) {
  let revisionSupported = true, flagSupported = true;
  const root = url.replace(/\/$/, '');
  const rpc = name => request(root + '/rest/v1/rpc/' + name, { method:'POST', body:JSON.stringify({p_store_id:storeId}) });
  async function result(response) {
    if (!response.ok) { const e = new Error('No se pudo consultar el estado web.'); e.status=response.status; throw e; }
    return response.json();
  }
  async function legacy() {
    const select = encodeURIComponent('updated_at,whatsapp_enabled:json->config->whatsappOrdersEnabled');
    const rows = await result(await request(root+'/rest/v1/menus?select='+select+'&store_id=eq.'+encodeURIComponent(storeId), {cache:'no-store'}));
    const row = Array.isArray(rows) && rows[0];
    if (!row || typeof row.updated_at !== 'string') throw Error('Estado web ausente.');
    return {mode:'legacy',stamp:row.updated_at,whatsappEnabled:row.whatsapp_enabled === true};
  }
  return {
    async state() {
      if (revisionSupported) {
        const r=await rpc('get_store_web_revisions');
        if (r.status===404) revisionSupported=false;
        else {
          const revisions=normalizeStoreWebRevisions(await result(r));
          if (!revisions) throw Error('Revisión de tienda ausente o inválida.');
          return {mode:'revision',revisions};
        }
      }
      return legacy();
    },
    async whatsapp() {
      if (flagSupported) {
        const r=await rpc('get_store_whatsapp_order_state');
        if (r.status===404) flagSupported=false;
        else {
          const raw=await result(r);
          return !!raw && !Array.isArray(raw) && raw.enabled === true;
        }
      }
      return (await legacy()).whatsappEnabled;
    }
  };
}
export function createOptionalWhatsAppGate({ read, now=Date.now, onChange=()=>{}, ttl=10000 }) {
  let value=false, freshAt=-Infinity, blockedUntil=0, busy=null, generation=0;
  const set=next=>{ const changed=value!==next; value=next; if(changed) onChange(next); };
  async function refresh(force=false) {
    if (now()<blockedUntil) {set(false);return false;}
    if (busy) { if(!force)return busy; await busy; if(now()<blockedUntil)return false; }
    if (!force && now()-freshAt<ttl) return value;
    busy=(async()=>{
      try{const revision=generation,enabled=(await read())===true;if(revision!==generation)return false;freshAt=now();set(enabled);return enabled;}
      catch(e){freshAt=now();blockedUntil=now()+(e?.status===402?300000:15000);set(false);return false;}
    })();
    try{return await busy;}finally{busy=null;}
  }
  return { enabled:()=>value && now()>=blockedUntil, refresh,
    invalidate(){generation++;freshAt=-Infinity;set(false); },
    restrictQuota(){generation++;freshAt=-Infinity;blockedUntil=now()+300000;set(false);}
  };
}
/** Compact approved request, never a numbered/confirmed order. Server-calculated amounts are presented as estimates. */
export function buildOptionalWhatsAppMessage(o, { symbol='$', locale='es-AR', shippingKnown=true }={}) {
  const clean=(s,n=200)=>String(s||'').trim().replace(/[\r\n]+/g,' ').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,n);
  const fmt=x=>symbol+Number(x||0).toLocaleString(locale,{maximumFractionDigits:2});
  const out=['*PEDIDO SAHTEN*','¡Hola! Armé mi pedido desde la web y quisiera confirmarlo.','','*Datos del cliente*',clean(o.customerName,100)+' · '+clean(o.customerPhone,100)];
  if(o.customerEmail)out.push('Email: '+clean(o.customerEmail,150));
  out.push('','*Mi pedido*');
  for(const item of o.items||[]){
    const qty=Number(item.qty),line=Number(item.lineTotal),unit=Number(item.unitPrice ?? line/qty);
    out.push('• '+qty+' × '+clean(item.name)+(qty>1?' ('+fmt(unit)+' c/u)':'')+' — '+fmt(line));
  }
  const discount=Number(o.discountAmount??o.discount)||0;
  if(o.source==='delivery'&&!shippingKnown){out.push('*Total productos:* '+fmt(o.subtotal)+' + envío a confirmar');}
  else {
    if(discount>0||o.source==='delivery'){
      out.push('Subtotal: '+fmt(o.subtotal));
      if(discount>0)out.push(clean(o.discountName||'Descuento')+': −'+fmt(discount));
      if(o.source==='delivery')out.push('Envío: '+(Number(o.shipping)>0?fmt(o.shipping):'sin cargo'));
    }
    out.push('*Total estimado:* '+fmt(o.total)+(o.source==='pickup'?' (sin envío)':''));
  }
  if(o.couponCode)out.push('Cupón solicitado: '+clean(o.couponCode,40)+' (a verificar)');
  if(o.source==='delivery'){
    const parts=[clean(o.address,300)];if(o.addressFloor)parts.push('Piso '+clean(o.addressFloor,30));if(o.addressApartment)parts.push('Depto '+clean(o.addressApartment,30));
    out.push('','*Delivery*',parts.join(' · '));if(o.deliveryReference)out.push('Referencia: '+clean(o.deliveryReference));
  }else out.push('','*Retiro en local*');
  out.push('','*Forma de pago:* '+(o.paymentMethod==='transferencia'?'Transferencia bancaria':'Efectivo'));
  if(o.paymentMethod==='efectivo'&&o.cashTendered!=null&&Number.isFinite(Number(o.cashTendered))){
    const change=shippingKnown&&Number.isFinite(Number(o.total))&&Number(o.cashTendered)>=Number(o.total)?'Vuelto estimado: '+fmt(Number(o.cashTendered)-Number(o.total))+' (sujeto al total final)':'Vuelto a confirmar';
    out.push('Entrego '+fmt(o.cashTendered)+' · '+change);
  }
  if(o.notes)out.push('*Observaciones:* '+clean(o.notes,500));
  out.push('','¿Me confirman disponibilidad y total? ¡Muchas gracias!');
  return out.join('\n');
}
/** Subscribe only to the tiny revision table. Re-read the getter on ACK/event, not use the event as authority. */
export function connectStoreWebRevisions({url, key, storeId, onSignal, onHealth, onClosed, WS=globalThis.WebSocket, setTime=setTimeout,clearTime=clearTimeout,setEvery=setInterval,clearEvery=clearInterval}) {
  if(!WS)return null;
  const topic='realtime:sahten-web-revision-'+storeId;
  let socket,joinTimer,heartbeat,seq=0,pending=null,joined=false,ended=false;
  function cleanup(){clearTime(joinTimer);clearEvery(heartbeat);joinTimer=null;heartbeat=null;}
  function finish(){if(ended)return;ended=true;cleanup();onHealth(false);onClosed();}
  try { socket=new WS(url.replace(/^http/,'ws').replace(/\/$/,'')+'/realtime/v1/websocket?apikey='+encodeURIComponent(key)+'&vsn=1.0.0'); } catch(e){finish();return null;}
  const send=(t,event,payload)=>{const ref=String(++seq);socket.send(JSON.stringify({topic:t,event,payload,ref}));return ref;};
  let joinRef=null;
  function close(){if(ended)return;finish();try{socket.close();}catch(e){}}
  joinTimer=setTime(close,10000);
  socket.onopen=()=>{if(ended)return;try{
    const body={config:{postgres_changes:[{event:'*',schema:'public',table:'store_web_revisions',filter:'store_id=eq.'+storeId}],private:false}};
    if(String(key).split('.').length===3)body.access_token=key;
    joinRef=send(topic,'phx_join',body);
    heartbeat=setEvery(()=>{if(ended)return;if(pending){close();return;}try{pending=send('phoenix','heartbeat',{});}catch(e){close();}},25000);
  }catch(e){close();}};
  socket.onmessage=e=>{if(ended)return;let m;try{m=JSON.parse(e.data);}catch(e){return;}
    if(m.topic==='phoenix'&&m.event==='phx_reply'&&String(m.ref)===pending){pending=null;return;}
    if(m.topic===topic&&m.event==='phx_reply'&&String(m.ref)===joinRef){if(m.payload?.status!=='ok'){close();return;}joined=true;clearTime(joinTimer);joinTimer=null;onHealth(true);onSignal();return;}
    if(m.topic===topic&&(m.event==='phx_error'||m.event==='phx_close')){close();return;}
    if(joined&&m.topic===topic&&m.event==='postgres_changes'){
      const data=m.payload?.data;if(data?.schema==='public'&&data?.table==='store_web_revisions'&&data?.record?.store_id===storeId)onSignal();
    }
  };
  socket.onerror=close;socket.onclose=finish;
  return {close};
}
export function createStoreWebFeed({readState, apply, onUnavailable=()=>{}, onHealth=()=>{}, socketFactory, visible=()=>true, now=Date.now,
  setEvery=setInterval,clearEvery=clearInterval, healthyPoll=60000,degradedPoll=10000,legacyFullPoll=120000}) {
  let last=null,lastFull=-Infinity,due=0,blockedUntil=0,mode=null,healthy=false,socket=null,retryAt=0,retryIndex=0,closed=false,inFlight=null,queued=false,timer=null;
  function stopSocket(){const old=socket;socket=null;if(old)old.close();healthy=false;onHealth(false);}
  function reconnect(){
    if(closed||!visible()||mode!=='revision'||socket||now()<blockedUntil||now()<retryAt||!socketFactory)return;
    const delays=[2000,5000,15000,30000,60000];
    let endedSynchronously=false;
    const candidate=socketFactory({onSignal:()=>{refresh(true);},onHealth:ok=>{healthy=ok;onHealth(ok);if(ok){retryIndex=0;due=now()+healthyPoll;}},
      onClosed:()=>{endedSynchronously=true;socket=null;healthy=false;retryAt=now()+delays[Math.min(retryIndex++,delays.length-1)];due=Math.min(due,now()+degradedPoll);onHealth(false);}});
    if(!endedSynchronously){socket=candidate;if(!candidate)retryAt=now()+delays[Math.min(retryIndex++,delays.length-1)];}
  }
  async function refresh(force=false){
    if(closed||!visible()||now()<blockedUntil)return false;
    if(inFlight){queued=queued||force;return inFlight;}
    if(!force&&now()<due)return false;
    inFlight=(async()=>{try{
      const next=await readState();mode=next.mode;
      if(mode!=='revision'&&socket)stopSocket();
      const changes=webRevisionAreas(last,next),legacySafety=mode==='legacy'&&now()-lastFull>=legacyFullPoll;
      if(changes.length||legacySafety){const areas=legacySafety?[...WEB_REVISION_FIELDS]:changes;const ok=await apply(next,areas);if(ok===false){due=now()+degradedPoll;return false;}if(areas.length===WEB_REVISION_FIELDS.length)lastFull=now();}
      last=next;due=now()+(healthy?healthyPoll:degradedPoll);reconnect();return true;
    }catch(e){if(e?.status===402){blockedUntil=now()+300000;stopSocket();}else blockedUntil=now()+degradedPoll;onUnavailable(e);due=blockedUntil;return false;}})();
    try{return await inFlight;}finally{inFlight=null;if(queued){queued=false;refresh(true);}}
  }
  function tick(){if(!visible()){if(socket)stopSocket();return;}reconnect();refresh();}
  return { start(){if(timer!==null)return;timer=setEvery(tick,1000);refresh(true);}, refresh, stop(){closed=true;clearEvery(timer);timer=null;stopSocket();}, onVisibility(){if(!visible())stopSocket();else refresh(true);} };
}

/** One bounded public feed per store/page, shared by SEO hours and offers scripts.
 * Receives only projections needed by subscribers. The static page remains usable
 * during outages, while conditions are never claimed to be authoritative. */
export function getStorePublicPageFeed(cfg, root=globalThis) {
  const key=String(cfg.url)+':'+String(cfg.storeId);
  const hubs=root.__sahtenPublicPageHubs ||= Object.create(null);
  if(hubs[key])return hubs[key];
  const listeners=[],rewards=new Set();
  let blockedUntil=0,rewardBusy=null,rewardQueued=false,rewardAt=-Infinity,rewardRows=[],startTimer=null,started=false;
  const visible=()=>!!root.document&&root.document.visibilityState!=='hidden';
  const headers={apikey:cfg.anonKey,Authorization:'Bearer '+cfg.anonKey,'Content-Type':'application/json'};
  async function request(url,opts={}){
    if(Date.now()<blockedUntil){const e=Error('Cuota temporal');e.status=402;throw e;}
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{const result=await root.fetch(url,{...opts,headers,cache:'no-store',signal:controller.signal});if(result.status===402){blockedUntil=Date.now()+300000;const e=Error('Cuota temporal');e.status=402;throw e;}return result;}
    finally{clearTimeout(timer);}
  }
  async function refreshRewards(force=false){
    if(!visible()||!rewards.size||Date.now()<blockedUntil||(!force&&Date.now()-rewardAt<120000))return;
    if(rewardBusy){rewardQueued=rewardQueued||force;return rewardBusy;}
    rewardBusy=(async()=>{try{const r=await request(cfg.url+'/rest/v1/rpc/get_public_loyalty_programs',{method:'POST',body:JSON.stringify({p_store_id:cfg.storeId})});rewardRows=r.ok?await r.json():[];if(!Array.isArray(rewardRows))rewardRows=[];}catch(e){rewardRows=[];}finally{rewardAt=Date.now();for(const listener of rewards)listener(rewardRows);}})();
    try{await rewardBusy;}finally{rewardBusy=null;if(rewardQueued){rewardQueued=false;refreshRewards(true);}}
  }
  const reader=createStoreWebReader({request,url:cfg.url,storeId:cfg.storeId});
  async function applyAreas(areas,targets=listeners){
    const recipients=targets.filter(l=>l.areas.some(k=>areas.includes(k)));
    const interested=areas.filter(k=>recipients.some(l=>l.areas.includes(k)));
    if(!interested.length)return true;
    const projection=webRevisionProjection(interested);
    if(!projection)return true;
    const r=await request(cfg.url+'/rest/v1/menus?select='+encodeURIComponent(projection)+'&store_id=eq.'+encodeURIComponent(cfg.storeId));
    if(!r.ok){const e=Error('Estado de carta');e.status=r.status;throw e;}
    const row=(await r.json())?.[0];if(!row)return false;
    for(const listener of recipients)listener.onData(row);
    if(interested.includes('promotions_revision'))refreshRewards(true);
    return true;
  }
  const feed=createStoreWebFeed({readState:reader.state,apply:(_state,areas)=>applyAreas(areas),visible,
    socketFactory:handlers=>connectStoreWebRevisions({url:cfg.url,key:cfg.anonKey,storeId:cfg.storeId,WS:root.WebSocket,...handlers}),
    onUnavailable:e=>{if(e?.status===402){blockedUntil=Math.max(blockedUntil,Date.now()+300000);rewardRows=[];for(const listener of rewards)listener([]);}}});
  function start(){
    if(started||!root.document)return;started=true;feed.start();refreshRewards();
    root.addEventListener('focus',()=>{feed.refresh(true);refreshRewards();});
    root.addEventListener('online',()=>feed.refresh(true));
    root.document.addEventListener('visibilitychange',()=>{feed.onVisibility();if(visible())refreshRewards();});
    setInterval(()=>{if(visible())refreshRewards();},120000);
  }
  const hub={subscribe(areas,onData){const listener={areas,onData};listeners.push(listener);if(started)applyAreas(areas,[listener]).catch(()=>{});else if(startTimer===null)startTimer=setTimeout(start,0);},
    loyalty(onData){rewards.add(onData);onData(rewardRows);if(started)refreshRewards();},
    refresh:()=>feed.refresh(true)};
  hubs[key]=hub;return hub;
}
