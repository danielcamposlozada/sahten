import assert from 'node:assert/strict';import {createHash,webcrypto} from 'node:crypto';import {createPhotoReplicaAdapter} from './replica-adapter.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const ctx={storeId:'store1',projectId:'project1'},origin='https://fixture.supabase.co',originals=new Map(),hash=b=>createHash('sha256').update(b).digest('hex');
function photo(n){const bytes=Uint8Array.of(n,n+1,n+2);const sha=hash(bytes),url=origin+'/storage/v1/object/public/sahten-photos/store1/'+sha+'.jpg';originals.set(url,bytes);return url;}
const a=photo(10),b=photo(20),c=photo(30);let live={revision:1,menu:{products:[{id:'p',image:a},{id:'duplicate',image:a}]}},manifest=null,reads=0,writes=0,derives=0,on=false,quota=false;
const adapter=createPhotoReplicaAdapter({enabled:()=>on,sourceOrigin:origin,readConfirmedMenu:async()=>{if(quota)throw {status:402};return live;},readManifest:async()=>manifest,readSource:async u=>{reads++;return originals.get(u);},deriveAndStage:async ({sha})=>{derives++;return [{src:'/photos/v1/'+sha+'-320-'+'a'.repeat(16)+'.webp',width:320,height:200,format:'webp'}];},publishManifest:async(_ctx,m,{expectedRevision})=>{assert.equal(expectedRevision,manifest?.revision??null);writes++;manifest=m;}});
assert.equal((await adapter.schedule(ctx)).state,'disabled');assert.equal(reads,0);assert.equal(writes,0);on=true;
assert.equal((await adapter.schedule(ctx)).state,'ready');assert.deepEqual(Object.keys(manifest.photos),[a]);assert.equal(reads,1);assert.equal(derives,1);
live={revision:2,menu:{products:[{id:'p',image:b},{id:'new',image:c}]}};await adapter.schedule(ctx);assert.deepEqual(Object.keys(manifest.photos),[b,c]);assert.equal(reads,3);assert.equal(derives,3);
live={revision:3,menu:{products:[{id:'p',image:b}]}};await adapter.schedule(ctx);assert.deepEqual(Object.keys(manifest.photos),[b]);assert.equal(reads,3);assert.equal(originals.size,3);
quota=true;live={revision:4,menu:{products:[]}};assert.equal((await adapter.schedule(ctx)).state,'pending');assert.equal(manifest.revision,3);assert.equal(writes,3);
quota=false;const wrong=photo(40);originals.set(wrong,Uint8Array.of(99));live={revision:4,menu:{products:[{id:'p',image:wrong}]}};const r=await adapter.schedule(ctx);assert.equal(r.state,'pending');assert.equal(r.missing,1);assert.deepEqual(Object.keys(manifest.photos),[]);assert.equal(derives,3);
console.log('PASS explicit opt-in, dedupe, upload/replace/delete manifest, no original writes/deletes, 402 keeps previous verified manifest, wrong hash never substitutes.');
