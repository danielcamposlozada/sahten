import {it,expect} from 'vitest';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';import {preparePublicPhotoAssets,writePublicPhotoAssets} from '../scripts/deploy/photo-pages-assets.mjs';
it('build accepts only derivative attached to exact current public URL, preserves source, and removes replaced/deleted mapping',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sahten-photo-build-')),out=path.join(dir,'out');
 try{
 const sha='a'.repeat(64),bytes=Buffer.from('fixture-derivative'),h=createHash('sha256').update(bytes).digest('hex'),name=sha+'-320-'+h.slice(0,16)+'.webp',url='https://test.invalid/'+sha+'.jpg';
 await fs.writeFile(path.join(dir,name),bytes);await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify({version:1,photos:{[url]:{originalSha256:sha,originalBytes:100,variants:[{src:'/photos/v1/'+name,width:320,height:200,bytes:bytes.length,format:'webp',sha256:h}]}}}));
 const menu={products:[{id:'a',image:url},{id:'b',image:url}]};expect(await preparePublicPhotoAssets(null,menu)).toBeNull();
 const prepared=await preparePublicPhotoAssets(dir,menu);expect(prepared.matched).toBe(1);expect(prepared.files.size).toBe(2);await writePublicPhotoAssets(prepared,out);expect(await fs.readFile(path.join(out,'photos/v1',name))).toEqual(bytes);
 expect(menu.products[0].image).toBe(url);expect((await preparePublicPhotoAssets(dir,{products:[{id:'a',image:'https://test.invalid/'+'b'.repeat(64)+'.jpg'}]})).matched).toBe(0);
 await fs.writeFile(path.join(dir,name),'corrupt');await expect(preparePublicPhotoAssets(dir,menu)).rejects.toThrow(/checksum/);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
