// Optional edge cache: exact revision key, read-only, no credentials from caller.
// Client must independently obtain fresh revision via the PR190 getter before using data.
const AREAS={catalog:['products','config','store'],availability:['products','config']};
// Overall revision includes all published changes, including availability and store settings.
const revKey={catalog:'revision',availability:'revision'};
const scalar=v=>typeof v==='string'||typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'||v===null;
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj&&scalar(obj[k])).map(k=>[k,obj[k]]));
const strings=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'):undefined;
const stringMap=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).filter(([k,x])=>typeof x==='string'&&k!=='__proto__')):undefined;
function sanitize(row,area){
 const products=row.products.map(p=>({...pick(p,['id','name','star','image','price','category','description','priceRevision','retired','upsellOnly']),tags:strings(p.tags),salesAvailability:p.salesAvailability?pick(p.salesAvailability,['paused','resumeAt']):undefined}));
 const config={...pick(row.config,['title','enabled','subtitle','showImages','showPrices','deliveryNote']),categories:strings(row.config?.categories),categoryImages:stringMap(row.config?.categoryImages)};
 // Store contact/location is public, but service hours are fetched directly when service changes.
 const store={...pick(row.store,['lat','lng','name','slug','address','whatsapp']),currency:row.store?.currency?pick(row.store.currency,['symbol','locale']):undefined};
 return area==='catalog'?{products,config,store}:{products,config};
}
export function createPublicProjectionHandler({storeId,readRevision,readProjection,cache,origin,now=Date.now}){
 const pending=new Map();
 return async request=>{
  const u=new URL(request.url),area=u.searchParams.get('area'),revision=u.searchParams.get('revision');
  const bad=(status)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
  if(request.method!=='GET'||u.origin!==origin||u.pathname!=='/public/catalog'||!Object.hasOwn(AREAS,area)||!/^\d{1,15}$/.test(revision||'')||u.searchParams.size!==2)return bad(400);
  const number=Number(revision),key=origin+'/__internal/catalog/v1/'+encodeURIComponent(storeId)+'/'+area+'/'+number;
  if(!Number.isSafeInteger(number)||number<1)return bad(409);
  if(!pending.has(key))pending.set(key,(async()=>{
   const before=await readRevision();
   if(before?.[revKey[area]]!==number)return {status:409};
   const hit=await cache.match(key);if(hit)return {status:200,body:await hit.text()};
   const row=await readProjection(AREAS[area]);
   const after=await readRevision();
   if(after?.[revKey[area]]!==number)return {status:409};
   if(!row||!Array.isArray(row.products))return {status:502};
   const data=sanitize(row,area);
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
 if(state?.mode==='legacy')return readDirect(AREAS[area]);
 if(state?.mode!=='revision'||!Number.isSafeInteger(revision)||revision<1)throw Error('unverified metadata');
 if(!origin)return readDirect(AREAS[area]);
 const url=new URL('/public/catalog',origin);url.searchParams.set('area',area);url.searchParams.set('revision',String(revision));
 const response=await request(url.href,{method:'GET',cache:'no-store'});
 if(response.status===402){const e=new Error('quota');e.status=402;throw e;}
 if(!response.ok){const e=new Error('public projection unverified');e.status=response.status;throw e;}
 const result=await response.json();
 if(result.revision!==revision||result.area!==area||!Array.isArray(result.data?.products))throw new Error('revision mismatch');
 return result.data;
}
