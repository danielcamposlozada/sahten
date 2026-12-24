import { collectUsage } from './providers.js';
import {USAGE_DAY} from './model.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods':'GET, OPTIONS',
  'Cache-Control':'private, no-store',
  'Content-Type':'application/json; charset=utf-8',
  'X-Content-Type-Options':'nosniff',
};
const json=(code,body)=>new Response(JSON.stringify(body),{status:code,headers});
const error=(code,id,message)=>json(code,{code:id,message});
export const usageCacheScope=config=>JSON.stringify([
  1,config.projectRef??null,config.orgSlug??null,config.cloudflareZone??null,config.cloudflareHost??null,
  Boolean(config.includeOrganization),Boolean(config.includeLogs),
]);
function filterSnapshot(snapshot,config){
  const {cacheScope,...publicSnapshot}=snapshot??{};
  if(cacheScope!==usageCacheScope(config))return null;
  if(snapshot?.schema!==1 || !Array.isArray(snapshot.supabase?.metrics))return null;
  return {
    ...publicSnapshot,
    supabase:{...snapshot.supabase,metrics:snapshot.supabase.metrics.filter(m=>config.includeOrganization || m.scope!=='organization')},
  };
}
export function usageMonitorHandler(cfg,{fetchImpl=fetch,now=Date.now,collect=collectUsage}={}) {
  const base=String(cfg.url??'').replace(/\/$/,'');
  const path='/rest/v1/sahten_usage_monitor_cache';
  const send=(p,{token,key,body,method=body===undefined?'GET':'POST',prefer}={})=>
    fetchImpl(base+p,{
      method,redirect:'error',signal:AbortSignal.timeout(5000),
      headers:{Authorization:'Bearer '+token,apikey:key, 'Content-Type':'application/json', ...(prefer?{Prefer:prefer}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),
    });
  const service=(p,options={})=>send(p,{token:cfg.serviceKey,key:cfg.serviceKey,...options});
  async function cached(id) {
    const res=await service(path+'?select=last_attempt_at,collected_at,snapshot&project_id=eq.'+id+'&limit=1');
    if(!res.ok)throw new Error('cache_read');
    const value=await res.json();
    if(!Array.isArray(value))throw new Error('cache_shape');
    return value[0]??null;
  }
  function answer(entry, current, state){
    const old=filterSnapshot(entry?.snapshot,cfg);
    const at=Date.parse(entry?.collected_at);
    const lastAttempt=Date.parse(entry?.last_attempt_at);
    const expired=!old||!Number.isFinite(at)||current-at>7*USAGE_DAY;
    return json(200,{
      snapshot:expired?null:old,
      stale:expired||current-at>=USAGE_DAY||state==='source_unavailable',
      staleAfter:!expired ? new Date(at+USAGE_DAY).toISOString() : null,
      expiresAt:!expired ? new Date(at+7*USAGE_DAY).toISOString() : null,
      checkedAt:new Date(current).toISOString(),
      nextRefreshAt:Number.isFinite(lastAttempt)?new Date(lastAttempt+USAGE_DAY).toISOString():null,
      state,
    });
  }
  return async req=>{
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(req.method!=='GET')return error(405,'usage_method','Método no permitido.');
    const token=/^Bearer ([^\s]+)$/i.exec(req.headers.get('Authorization')??'')?.[1];
    if(!token||token.length>8192)return error(401,'usage_session','Iniciá sesión para consultar el consumo.');
    const id=new URL(req.url).searchParams.get('project');
    if(!cfg.enabled || !UUID.test(cfg.projectId??'') || !base || !cfg.anonKey || !cfg.serviceKey)
      return error(503,'usage_not_configured','El monitor todavía no está configurado.');
    // An account/project selection in the app never controls the upstream scope.
    if(!UUID.test(id??'') || id.toLowerCase()!==cfg.projectId.toLowerCase())
      return error(403,'usage_scope','El monitor no está habilitado para este proyecto.');
    try{
      const user=await send('/auth/v1/user',{token,key:cfg.anonKey});
      if(user.status===402)return error(402,'usage_project_restricted','Supabase restringió el acceso. No se pudo verificar la sesión.');
      if(user.status===401||user.status===403)return error(401,'usage_session','Volvé a iniciar sesión.');
      if(!user.ok)return error(503,'usage_auth_unavailable','No se pudo verificar tu sesión.');
      const identity=await user.json();
      if(!identity.id||identity.is_anonymous)return error(401,'usage_session','Volvé a iniciar sesión.');
      const role=await send('/rest/v1/rpc/project_role',{token,key:cfg.anonKey,body:{pid:id}});
      if(role.status===402)return error(402,'usage_project_restricted','Supabase restringió el acceso. No se pudo verificar el rol.');
      if(role.status===401)return error(401,'usage_session','Volvé a iniciar sesión.');
      if(role.status===403)return error(403,'usage_forbidden','Solo el dueño o un administrador puede consultar el consumo.');
      if(!role.ok)return error(503,'usage_auth_unavailable','No se pudo verificar tu rol.');
      if(!['owner','admin'].includes(await role.json()))return error(403,'usage_forbidden','Solo el dueño o un administrador puede consultar el consumo.');
      const current=now();
      let entry=await cached(id);
      const since=Date.parse(entry?.last_attempt_at);
      if(Number.isFinite(since)&&current-since<USAGE_DAY)return answer(entry,current,'cached');
      const claim=await service('/rest/v1/rpc/sahten_claim_usage_monitor',{body:{pid:id}});
      if(!claim.ok)throw new Error('cache_claim');
      const won=await claim.json();
      if(won!==true) return answer(await cached(id),current,'cached');
      entry={...entry,last_attempt_at:new Date(current).toISOString()};
      let snapshot;
      try{snapshot={...await collect(cfg,{fetchImpl,now:current}),cacheScope:usageCacheScope(cfg)};}catch{return answer(entry,current,'source_unavailable');}
      if(![...snapshot.supabase.metrics,...snapshot.cloudflare.metrics].some(m=>m.value!=null)){
        // Retain a previous measurement, not a zero or a falsely fresh copy.
        return entry.snapshot ? answer(entry,current,'source_unavailable') : answer({...entry,snapshot,collected_at:snapshot.collectedAt},current,'source_unavailable');
      }
      const store=await service(path+'?project_id=eq.'+id,{
        method:'PATCH',prefer:'return=minimal',body:{collected_at:snapshot.collectedAt,snapshot},
      });
      if(!store.ok)return answer(entry,current,'source_unavailable');
      return answer({...entry,snapshot,collected_at:snapshot.collectedAt},current,'updated');
    }catch{return error(503,'usage_unavailable','No se pudo consultar el monitor. Revisá los paneles del proveedor.');}
  };
}
