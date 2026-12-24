// Optional bridge invoked only after confirmed admin publication. Supabase remains CRUD/source authority.
// Read/write ports must be provided by a staged, authorized deployment (none enabled by default).
export function createPhotoReplicaAdapter({enabled=()=>false,sourceOrigin,readConfirmedMenu,readManifest,readSource,deriveAndStage,publishManifest,onState=()=>{}}){
 let generation=0,latest=null,running=null;
 const report=(state,extra={})=>{onState({state,...extra});return {state,...extra};};
 function sources(menu,storeId){
  const all=[...(menu.products||[]).map(p=>p.image),...Object.values(menu.config?.categoryImages||{}),...Object.values(menu.site?.images||{})];
  const prefix=new URL(sourceOrigin).origin+'/storage/v1/object/public/sahten-photos/'+encodeURIComponent(storeId)+'/';
  const found=new Map();
  for(const value of all){
   if(typeof value!=='string'||!value.startsWith(prefix))continue;
   const name=value.slice(prefix.length),match=/^([a-f0-9]{64})\.(?:jpeg|jpg|png|webp|avif)$/i.exec(name);
   if(match)found.set(value,match[1].toLowerCase());
  }
  return found;
 }
 async function digest(bytes){const b=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
 async function reconcile(ctx,gen){
  if(!enabled(ctx))return report('disabled');
  try{
   // Always read confirmed public state, never local draft or caller-supplied price/catalog.
   const live=await readConfirmedMenu(ctx);if(!live||!Number.isSafeInteger(live.revision)||live.revision<1||!Array.isArray(live.menu?.products))throw Error('unverified revision');
   const previous=await readManifest(ctx),mapping={},missing=[];
   for(const [url,sha] of sources(live.menu,ctx.storeId)){
    if(gen!==generation||!enabled(ctx))return report('superseded');
    const old=previous?.photos?.[url];if(old?.originalSha256===sha&&Array.isArray(old.variants)&&old.variants.length){mapping[url]=old;continue;}
    try{const bytes=await readSource(url,ctx);if(await digest(bytes)!==sha)throw Error('source digest mismatch');
     const variants=await deriveAndStage({url,sha,bytes,ctx});
     if(!Array.isArray(variants)||!variants.length)throw Error('no smaller derivatives');mapping[url]={originalSha256:sha,originalBytes:bytes.byteLength,variants};
    }catch(e){if(e?.status===402)throw e;missing.push(url);}
   }
   const current=await readConfirmedMenu(ctx);
   if(gen!==generation||!enabled(ctx)||current?.revision!==live.revision)return report('superseded');
   // Atomic compare-and-swap on manifest revision; immutable assets staged earlier are not deleted.
   // Removed/replaced URL mappings disappear only from new manifest; old deployments remain usable.
   await publishManifest(ctx,{version:1,revision:live.revision,photos:mapping},{expectedRevision:previous?.revision??null});
   return report(missing.length?'pending':'ready',{revision:live.revision,missing:missing.length});
  }catch(e){return report('pending',{reason:e?.status===402?'quota':'unverified'});}
 }
 async function drain(){let result;while(latest){const next=latest;latest=null;result=await reconcile(next.ctx,next.gen);}return result;}
 return {schedule(ctx){if(!enabled(ctx))return Promise.resolve(report('disabled'));latest={ctx,gen:++generation};if(!running)running=drain().finally(()=>{running=null;});return running;},cancel(){generation++;latest=null;}};
}
