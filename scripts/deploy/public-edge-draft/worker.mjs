// Optional Cloudflare Worker entrypoint. No deployment/config included; Free-safe staging only.
import {createPublicProjectionHandler} from './public-projection.mjs';
let handler=null,scope='';
export default {async fetch(request,env){
 if(!/^[0-9a-f-]{36}$/i.test(env.STORE_ID||'')||!/^https:\/\/[a-z0-9]+\.supabase\.co$/i.test(env.SB_URL||'')||!env.SB_ANON_KEY||!/^https:\/\/[a-z0-9.-]+$/i.test(env.PUBLIC_ORIGIN||''))return new Response(null,{status:503});
 const key=env.SB_ANON_KEY;
 if(!key.startsWith('sb_publishable_')){try{const claims=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(claims.role!=='anon')return new Response(null,{status:503});}catch(e){return new Response(null,{status:503});}}
 const id=env.STORE_ID,origin=env.PUBLIC_ORIGIN,base=env.SB_URL,signature=JSON.stringify([id,origin,base,key]);
 if(!handler||scope!==signature){
  const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
  const get=async(url,opts)=>{const r=await fetch(url,{...opts,headers,signal:AbortSignal.timeout(8000)});if(!r.ok)throw {status:r.status};return r.json();};
  handler=createPublicProjectionHandler({storeId:id,origin,cache:{match:k=>caches.default.match(k),put:(k,v)=>caches.default.put(k,v)},readRevision:()=>get(base+'/rest/v1/rpc/get_store_web_revisions',{method:'POST',body:JSON.stringify({p_store_id:id})}),readProjection:fields=>get(base+'/rest/v1/menus?select='+encodeURIComponent(fields.map(f=>f+':json->'+f).join(','))+'&store_id=eq.'+encodeURIComponent(id),{method:'GET'}).then(rows=>rows?.[0])});
  scope=signature;
 }
 return handler(request);
}};
