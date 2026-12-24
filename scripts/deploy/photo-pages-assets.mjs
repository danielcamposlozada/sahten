// Authoritative live catalog determines which exact approved photo identities may be published.
// This is an optional local build adapter, no R2/paid setup and no external writes.
import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export async function preparePublicPhotoAssets(directory,menu){
 if(!directory)return null;
 const manifest=JSON.parse(await fs.readFile(path.join(directory,'manifest.json'),'utf8'));
 if(manifest.version!==1||!manifest.photos)throw Error('invalid manifest');
 const urls=new Set([...(menu.products||[]).map(p=>p.image),...Object.values(menu.config?.categoryImages||{}),...Object.values(menu.site?.images||{})].filter(Boolean));
 const photos={},files=new Map();
 for(const url of urls){
  const p=manifest.photos[url];if(!p)continue;
  const m=/\/([a-f0-9]{64})\.(?:jpg|jpeg|png|webp|avif)$/.exec(new URL(url,'https://fixture.invalid').pathname);
  if(!m||m[1]!==p.originalSha256)throw Error('mismatched public source identity');
  const variants=[];
  for(const v of p.variants||[]){
   const name=v.src?.split('/').at(-1);
   if(!name||v.src!=='/photos/v1/'+name||!new RegExp('^'+p.originalSha256+'-\\d+-[a-f0-9]{16}\\.(webp|avif)$').test(name))throw Error('invalid derivative path');
   const bytes=await fs.readFile(path.join(directory,name));if(hash(bytes)!==v.sha256||bytes.length!==v.bytes||name!==p.originalSha256+'-'+v.width+'-'+v.sha256.slice(0,16)+'.'+v.format)throw Error('derivative checksum mismatch');
   if(v.bytes>=p.originalBytes||!Number.isInteger(v.width)||!Number.isInteger(v.height)||v.width>960||v.width<1||v.height<1||!['webp','avif'].includes(v.format))throw Error('invalid derivative dimensions or format');
   files.set(name,bytes);variants.push(v);
  }
  if(variants.length)photos[url]={originalSha256:p.originalSha256,originalBytes:p.originalBytes,variants};
 }
 const body=JSON.stringify({version:1,photos}),name='manifest-'+hash(body)+'.json';
 files.set(name,Buffer.from(body));return {manifestPath:'/photos/v1/'+name,files,matched:Object.keys(photos).length};
}
export async function writePublicPhotoAssets(prepared,output){
 if(!prepared)return;
 const dir=path.join(output,'photos/v1');await fs.mkdir(dir,{recursive:true});
 for(const [name,bytes] of prepared.files)await fs.writeFile(path.join(dir,name),bytes);
}
