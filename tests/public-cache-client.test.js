import {it,expect,vi} from 'vitest';
import {readPublicCacheProjection} from '../src/online/public-cache-client.js';
import {photoAttributes,renderPublicPhoto} from '../src/online/public-photo-variants.js';
const state={mode:'revision',revisions:{revision:7}},direct=vi.fn(async()=>[{products:[]}]),request=vi.fn(async()=>Response.json({revision:7,area:'availability',data:{products:[]}}));
it('only explicitly opts into public catalog area after a verified revision; never caches checkout state',async()=>{
 const a={state,areas:['availability_revision'],origin:'https://fixture.test',request,direct};
 await readPublicCacheProjection({...a,enabled:false});expect(direct).toHaveBeenCalledTimes(1);expect(request).not.toHaveBeenCalled();
 await readPublicCacheProjection({...a,enabled:true});expect(request).toHaveBeenCalledWith('https://fixture.test/public/catalog?area=availability&revision=7',{method:'GET',cache:'no-store'});
 await readPublicCacheProjection({...a,enabled:true,areas:['checkout_revision']});expect(direct).toHaveBeenCalledTimes(2);
 const failed=vi.fn(async()=>Response.json({},{status:402}));await expect(readPublicCacheProjection({...a,enabled:true,request:failed})).rejects.toMatchObject({status:402});expect(direct).toHaveBeenCalledTimes(2);
});
it('a stale URL never renders a derivative of its old image; alt and responsive sizes are safe',()=>{
 const sha='a'.repeat(64),url='https://fixture.test/'+sha+'.jpg',manifest={version:1,photos:{[url]:{originalSha256:sha,variants:[{src:'/photos/v1/'+sha+'-320-'+'b'.repeat(16)+'.webp',width:320,height:200,format:'webp'}]}}};
 expect(photoAttributes(url+'new',manifest,{offline:true})).toBeNull();expect(renderPublicPhoto(url,manifest,{alt:'Plato <&>'})).toContain('Plato &lt;&amp;&gt;');expect(renderPublicPhoto(url,manifest)).toContain('loading="lazy"');expect(renderPublicPhoto(url+'new',manifest,{offline:true})).toBe('');
});

it('generated checkout opts into versioned manifest, cached change and source replacement without stale derivative',async()=>{
 const {JSDOM}=await import('jsdom');const {createHash,webcrypto}=await import('node:crypto');const {buildIndexHtml}=await import('../src/online/publish.js');
 const sha='a'.repeat(64),source='https://fixture.test/'+sha+'.jpg',replacement='https://fixture.test/'+'b'.repeat(64)+'.jpg';
 const manifest={version:1,photos:{[source]:{originalSha256:sha,variants:[{src:'/photos/v1/'+sha+'-320-'+'c'.repeat(16)+'.webp',width:320,height:200,format:'webp'}]}}},body=JSON.stringify(manifest),manifestPath='/photos/v1/manifest-'+createHash('sha256').update(body).digest('hex')+'.json';
 const m={version:1,config:{enabled:true,showPrices:true,showImages:true,categories:['Platos']},store:{name:'Prueba',currency:{symbol:'$',locale:'es-AR'}},products:[{id:'p',name:'Plato',price:100,category:'Platos',image:source}],payments:{methods:{efectivo:true}},delivery:{enabled:false},promotions:{enabled:false},supabase:{url:'https://fixture-db.test',storeId:'store',anonKey:'anon',publicPhotoVariants:true,publicProjectionCache:true},publicPhotoManifestPath:manifestPath};
 let revision=1,live=structuredClone(m),edgeReads=0;
 const dom=new JSDOM(buildIndexHtml(m),{url:'https://fixture.test/',pretendToBeVisual:true,runScripts:'dangerously',beforeParse(w){w.scrollTo=()=>{};w.WebSocket=undefined;w.TextEncoder=TextEncoder;Object.defineProperty(w,'crypto',{value:webcrypto});w.fetch=async url=>{
 if(url==='menu.json')return Response.json(m);
 if(url===manifestPath)return new Response(body);
 if(String(url).includes('/rest/v1/stores'))return Response.json([{id:'store',menus:{json:live}}]);
 if(String(url).includes('/rpc/get_store_web_revisions'))return Response.json({revision,catalog_revision:revision,availability_revision:0,service_revision:0,promotions_revision:0,checkout_revision:0});
 if(String(url).includes('/menus?'))return Response.json([live]);
 if(String(url).includes('/public/catalog?')){edgeReads++;return Response.json({revision,area:'catalog',data:live});}
 return Response.json({},{status:404});};}});
 try{const w=dom.window;await vi.waitFor(()=>expect(w.document.querySelector('#grid img')?.getAttribute('src')).toContain('/photos/v1/'));
 live.products[0].image=replacement;revision++;w.dispatchEvent(new w.Event('focus'));await vi.waitFor(()=>expect(w.document.querySelector('#grid img').getAttribute('src')).toBe(replacement));expect(edgeReads).toBe(1);
 live.products[0].image=null;revision++;w.dispatchEvent(new w.Event('focus'));await vi.waitFor(()=>expect(w.document.querySelector('#grid img')).toBeNull());expect(edgeReads).toBe(2);
 }finally{dom.window.close();}
});
