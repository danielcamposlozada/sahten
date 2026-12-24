// Public projection cache is an explicit per-published-site opt-in. No payment/checkout/service state.
export async function readPublicCacheProjection({enabled,state,areas,origin,request,direct}){
 const revision=state?.mode==='revision'?state.revisions?.revision:0;
 if(enabled!==true||areas.length!==1||!['catalog_revision','availability_revision'].includes(areas[0]))return direct();
 if(state?.mode==='legacy')return direct();
 if(state?.mode!=='revision'||!Number.isSafeInteger(revision)||revision<1)throw Error('unverified public revision');
 const area=areas[0]==='catalog_revision'?'catalog':'availability';
 const url=new URL('/public/catalog',origin);url.searchParams.set('area',area);url.searchParams.set('revision',String(revision));
 const r=await request(url.href,{method:'GET',cache:'no-store'});
 if(!r.ok){const e=Error('public projection unverified');e.status=r.status;throw e;}
 const o=await r.json();if(o.revision!==revision||o.area!==area||!Array.isArray(o.data?.products))throw Error('revision mismatch');
 return [o.data];
}
