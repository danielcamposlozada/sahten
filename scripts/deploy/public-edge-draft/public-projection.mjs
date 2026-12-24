// Optional edge cache: exact revision key, read-only, no credentials from caller.
// Client must independently obtain fresh revision via the PR190 getter before using data.
const AREAS={catalog:['products','config','store'],availability:['products','config']};
// Overall revision includes all published changes, including availability and store settings.
const revKey={catalog:'revision',availability:'revision'};
export function createPublicProjectionHandler({storeId,readRevision,readProjection,cache,origin,now=Date.now}){
 const pending=new Map();
 return async request=>{
  const u=new URL(request.url),area=u.searchParams.get('area'),revision=u.searchParams.get('revision');
  const bad=(status)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
  if(request.method!=='GET'||u.origin!==origin||u.pathname!=='/public/catalog'||!Object.hasOwn(AREAS,area)||!/^\d{1,15}$/.test(revision||'')||u.searchParams.size!==2)return bad(400);
  const number=Number(revision),key=origin+'/__internal/catalog/v1/'+encodeURIComponent(storeId)+'/'+area+'/'+number;
  if(!Number.isSafeInteger(number)||number<1)return bad(409);
  const hit=await cache.match(key);
  if(hit)return new Response(await hit.text(),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Public-Revision':revision}});
  if(!pending.has(key))pending.set(key,(async()=>{
   const before=await readRevision();
   if(before?.[revKey[area]]!==number)return {status:409};
   const row=await readProjection(AREAS[area]);
   const after=await readRevision();
   if(after?.[revKey[area]]!==number)return {status:409};
   if(!row||!Array.isArray(row.products))return {status:502};
   const data=Object.fromEntries(AREAS[area].filter(f=>Object.hasOwn(row,f)).map(f=>[f,row[f]]));
   const body=JSON.stringify({revision:number,area,data,createdAt:now()});
   await cache.put(key,new Response(body,{headers:{'Cache-Control':'public, max-age=600','Content-Type':'application/json'}}));
   return {status:200,body};
  })().catch(e=>({status:e?.status===402?402:502})).finally(()=>pending.delete(key)));
  const result=await pending.get(key);if(result.status!==200)return bad(result.status);
  return new Response(result.body,{headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Public-Revision':revision}});
 };
}

// Opt-in client wrapper. A cache is a bandwidth optimization, not purchase authority.
// A failed or unavailable fresh state read never enables a cached sale. Caller owns 402 backoff.
export async function readVersionedPublicProjection({freshState,area,request,origin,readDirect}){
 if(!Object.hasOwn(AREAS,area))throw new Error('not a cacheable public area');
 const state=await freshState();
 const revision=state?.mode==='revision'?state.revisions?.revision:0;
 if(!Number.isSafeInteger(revision)||revision<1||!origin)return readDirect(AREAS[area]);
 const url=new URL('/public/catalog',origin);url.searchParams.set('area',area);url.searchParams.set('revision',String(revision));
 const response=await request(url.href,{method:'GET',cache:'no-store'});
 if(response.status===402){const e=new Error('quota');e.status=402;throw e;}
 if(!response.ok){const e=new Error('public projection unverified');e.status=response.status;throw e;}
 const result=await response.json();
 if(result.revision!==revision||result.area!==area||!Array.isArray(result.data?.products))throw new Error('revision mismatch');
 return result.data;
}
