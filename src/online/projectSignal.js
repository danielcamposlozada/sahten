// Metadata-only realtime transport. Never sends/receives the project JSON.
export function subscribeProjectSignal(client,id,onSignal,{WS=globalThis.WebSocket,set=setTimeout,clear=clearTimeout}={}){
  let socket=null, timer=null, heartbeat=null, deadline=null, stopped=false, attempt=0, ref=0;
  const topic='realtime:project-sync-'+id;
  const retry=()=>{if(stopped||timer||!WS)return;timer=set(()=>{timer=null;connect();},client.quotaBlocked?.()?60000:[5000,15000,30000,60000,120000][Math.min(attempt++,4)]);};
  const drop=s=>{if(socket!==s)return;socket=null;clear(heartbeat);clear(deadline);try{s.close();}catch{}retry();};
  function connect(){
    if(stopped||!WS||socket)return;
    if(client.quotaBlocked?.()){retry();return;}
    const user=client.auth.user?.id;
    if(!user)return;
    let s;try{s=new WS(client.url.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(client.anonKey)+'&vsn=1.0.0');}catch{retry();return;}
    socket=s;
    const current=()=>!stopped&&socket===s&&client.auth.user?.id===user;
    const send=(target,event,payload)=>{const r=String(++ref);s.send(JSON.stringify({topic:target,event,payload,ref:r}));return r;};
    let join=null,hb=null,token=null,joined=false;
    deadline=set(()=>drop(s),10000);
    const beat=()=>{heartbeat=set(async()=>{
      if(!current()||hb||client.quotaBlocked?.()){drop(s);return;}
      try{const next=await client.auth.token();if(!current()||!next){drop(s);return;}
        if(next!==token){send(topic,'access_token',{access_token:next});token=next;}
        hb=send('phoenix','heartbeat',{});beat();
      }catch{drop(s);}
    },25000);};
    s.onopen=async()=>{try{token=await client.auth.token();if(!current()||!token){drop(s);return;}
      join=send(topic,'phx_join',{config:{postgres_changes:['INSERT','UPDATE'].map(event=>({event,schema:'public',table:'project_sync_signal',filter:'project_id=eq.'+id}))},access_token:token});
      beat();
    }catch{drop(s);}};
    s.onmessage=e=>{
      if(!current())return;
      let m;try{m=JSON.parse(e.data);}catch{return;}
      if(m.topic==='phoenix'&&m.event==='phx_reply'&&String(m.ref)===hb){hb=null;return;}
      if(m.topic!==topic)return;
      if(m.event==='phx_reply'&&String(m.ref)===join&&!joined){
        if(m.payload?.status!=='ok'){drop(s);return;}
        joined=true;attempt=0;clear(deadline);onSignal(null); // reconcile once after reconnect
      }else if(['phx_error','phx_close'].includes(m.event))drop(s);
      else if(joined&&m.event==='postgres_changes'){
        const d=m.payload?.data, row=d?.record;
        if(!['INSERT','UPDATE'].includes(d?.type)||row?.project_id!==id||!Number.isSafeInteger(Number(row.project_version))||Number(row.project_version)<1)return;
        onSignal(Number(row.project_version));
      }
    };
    s.onclose=s.onerror=()=>drop(s);
  }
  connect();
  return ()=>{stopped=true;clear(timer);clear(heartbeat);clear(deadline);const s=socket;socket=null;try{s?.close();}catch{}};
}

// Coalesce bursts, retain the highest version, don't discard local edit/conflict state.
export function createProjectSignal({context,reconcile,subscribe=subscribeProjectSignal,set=setTimeout,clear=clearTimeout}){
  let active=null,close=null,timer=null,busy=false,pending=false,highest=0,generation=0;
  const same=(a,b)=>a&&b&&a.client===b.client&&a.id===b.id&&a.localId===b.localId&&a.user===b.user&&a.role===b.role;
  function stop(){generation++;close?.();close=null;active=null;clear(timer);timer=null;pending=false;highest=0;}
  const schedule=()=>{if(!active||!pending||busy||timer)return;timer=set(run,350);};
  async function run(){
    timer=null;const ctx=context();if(!same(active,ctx)){refresh();return;}
    if(!ctx.ready)return; // save/session change wakes us; legacy timer also remains
    if(ctx.version>=highest&&highest>0){pending=false;highest=0;return;}
    pending=false;highest=0;busy=true;const gen=generation;
    try{const result=await reconcile();if(gen===generation&&result?.state==='ocupado')pending=true;}
    catch{/* existing sync emits error, polling recovers */}
    finally{busy=false;schedule();}
  }
  function refresh(){
    const ctx=context();
    if(!same(active,ctx)){
      stop();if(!ctx)return;
      active=ctx;const gen=generation;
      close=subscribe(ctx.client,ctx.id,v=>{if(gen!==generation||!same(active,context()))return;
        if(v!==null&&v<=Number(context()?.version||0))return;
        highest=Math.max(highest,v||0);pending=true;schedule();
      });
    }
    schedule();
  }
  return {refresh,stop};
}
