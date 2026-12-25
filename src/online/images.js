// Fotos locales en el .sahten; archivos versionados por contenido en Storage.
// Se publican las URL solo después de que terminaron TODAS las subidas.
import { SupabaseError } from './supabase.js';
import { categoryPhotoKey } from './menuJson.js';
import { optimizePhoto } from '../ui/optimize-photo.js';
import { photoETag } from './photo-etag.js';

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 5 * 1024 * 1024;
const clone = v => JSON.parse(JSON.stringify(v));
export const PHOTO_BUCKET = 'sahten-photos';

export function decodePhoto(value) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]*={0,2})$/.exec(value || '');
  if (!m || !m[2]) throw new SupabaseError('La foto no tiene un formato válido. Volvé a cargarla como JPG, PNG o WebP.');
  let bin; try { bin = atob(m[2]); } catch { throw new SupabaseError('No se pudo leer la foto. Volvé a cargarla.'); }
  if (bin.length > MAX_BYTES) throw new SupabaseError('La foto supera los 5 MB. Cargá una versión más chica.');
  return { bytes: Uint8Array.from(bin, c => c.charCodeAt(0)), type: m[1] };
}

const digest = async bytes => Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
const dataUrl = (bytes, type) => {
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return 'data:' + type + ';base64,' + btoa(bin);
};

export function createImageStore(client, { optimize = optimizePhoto, now = () => Date.now(), ttlMs = 300000 } = {}) {
  const uploaded = new Map(), inventories = new Map(), webCopies = new Map();
  let identity=client.auth?.user?.id||'';
  const checkIdentity=()=>{
    const user=client.auth?.user?.id||'';
    if(user!==identity){identity=user;uploaded.clear();inventories.clear();webCopies.clear();}
    return user;
  };
  const checkSame=user=>{if(checkIdentity()!==user)throw new SupabaseError('Cambió la sesión al verificar fotos.',{code:'project_changed'});};
  async function inventory(storeId,user){
    if(typeof client.storage.list!=='function')return null; // injected legacy adapters
    const old=inventories.get(storeId);
    if(old&&old.until>now())return old.promise;
    const entry={until:Infinity,promise:null};
    entry.promise=(async()=>{
      const result=new Map(),names=new Set();
      for(let offset=0;offset<1000;offset+=100){
        const page=await client.storage.list(storeId,{limit:100,offset});checkSame(user);
        if(!Array.isArray(page)||page.length>100)throw new SupabaseError('Inventario de fotos inválido. Reintentá la sincronización.');
        for(const item of page){
          const name=item?.name;
          if(typeof name!=='string'||names.has(name))throw new SupabaseError('Cambió el inventario de fotos durante la consulta. Reintentá.');
          names.add(name);
          if(!item.id||! /^[a-f0-9]{64}\.(jpg|png|webp)$/.test(name))continue;
          const size=item.metadata?.size,type=String(item.metadata?.mimetype||'').split(';')[0].trim().toLowerCase();
          const etag=String(item.metadata?.eTag||'').trim().replace(/^"|"$/g,'').toLowerCase();
          if(Number.isSafeInteger(size)&&size>0&&TYPES[type]&&/^[a-f0-9]{32}$/.test(etag))result.set(storeId+'/'+name,{size,type,etag});
        }
        if(page.length<100){entry.until=now()+ttlMs;return result;}
      }
      throw new SupabaseError('El inventario de fotos es demasiado grande para verificarlo en una sola sincronización.');
    })().catch(e=>{if(inventories.get(storeId)===entry)inventories.delete(storeId);throw e;});
    inventories.set(storeId,entry);return entry.promise;
  }
  async function ensureUploaded(path,bytes,type,storeId,user){
    const before=uploaded.get(path);
    if(before&&before.until>now()){await before.promise;checkSame(user);return;}
    const entry={until:Infinity,promise:null};
    entry.promise=(async()=>{
      const known=await inventory(storeId,user);checkSame(user);
      const item=known?.get(path),etag=known?photoETag(bytes):null;
      // SHA path + exact size/MIME + observed single-part MD5 ETag. ETag
      // is not security integrity; actual download still verifies SHA-256.
      if(item?.size!==bytes.length||item?.type!==type||item?.etag!==etag){
        await client.storage.upload(path,bytes,type);checkSame(user);
        known?.set(path,{size:bytes.length,type,etag});
      }
      entry.until=now()+ttlMs;
    })().catch(e=>{if(uploaded.get(path)===entry)uploaded.delete(path);throw e;});
    uploaded.set(path,entry);await entry.promise;
  }
  function invalidate(path){uploaded.delete(path);inventories.delete(path.split('/')[0]);for(const [key,entry] of webCopies)if(entry.url.endsWith('/'+path)||key.startsWith(prefix+path+':'))webCopies.delete(key);}

  const prefix = client.url + '/storage/v1/object/public/' + PHOTO_BUCKET + '/';
  function parse(value) {
    if (typeof value !== 'string' || !value.startsWith(prefix)) return null;
    const path = value.slice(prefix.length);
    const m = /^([a-zA-Z0-9_-]+)\/([a-f0-9]{64})\.(jpg|png|webp)$/.exec(path);
    return m ? { path, hash: m[2], type: Object.keys(TYPES).find(t => TYPES[t] === m[3]) } : null;
  }
  async function upload(images, storeId, { web = false, onProgress = () => {} } = {}) {
    if (!/^[a-zA-Z0-9_-]+$/.test(storeId || '')) throw new SupabaseError('Conectá la tienda antes de subir fotos.');
    const user=checkIdentity();
    const result = {};
    const entries = Object.entries(images || {}).filter(([, value]) => value);
    let completed = 0;
    const report = () => onProgress({ detail: web ? 'Optimizando y subiendo fotos' : 'Subiendo fotos', completed, total: entries.length });
    for (const [key, value] of entries) {
      report();checkSame(user);
      if (!value) continue;
      const remote = parse(value);
      const sameStore = remote && remote.path.startsWith(storeId + '/');
      if (sameStore && !web) {
        // A remote-only reference cannot be recreated from local bytes. Do
        // not silently publish a missing/corrupt object after a cache expiry.
        const entry=uploaded.get(remote.path);
        if(entry&&entry.until>now())await entry.promise;
        else {try{const bytes=await client.storage.download(remote.path);checkSame(user);if(bytes.length>MAX_BYTES||await digest(bytes)!==remote.hash)throw new SupabaseError('No se pudo verificar la foto antes de publicarla.');uploaded.set(remote.path,{until:now()+ttlMs,promise:Promise.resolve()});}catch(e){invalidate(remote.path);throw e;}}
        result[key]=value;completed++;report();continue;
      }
      let local = value;
      if (sameStore) {
        const cached=webCopies.get(value+':'+/^site_/.test(key));if(cached&&cached.until>now()){result[key]=cached.url;completed++;report();continue;}
        let bytes;try{bytes=await client.storage.download(remote.path);checkSame(user);if(bytes.length>MAX_BYTES||await digest(bytes)!==remote.hash)throw new SupabaseError('No se pudo verificar la foto antes de publicarla. Reintentá la sincronización.');}catch(e){invalidate(remote.path);throw e;}
        local = dataUrl(bytes, remote.type);
      }
      decodePhoto(local);
      const optimized = web ? await optimize(local, /^site_/.test(key) ? { maxDim: 1600, maxBytes: 350 * 1024 } : { maxDim: 800, maxBytes: 180 * 1024 }) : local;
      const { bytes, type } = decodePhoto(optimized);
      const path = storeId + '/' + await digest(bytes) + '.' + TYPES[type];
      try{await ensureUploaded(path,bytes,type,storeId,user);}catch(e){
        if(!e.offline&&e.status!==402&&e.status!==429)e.message='No se pudo subir o verificar la foto. Revisá los permisos y la configuración de fotos en Supabase. '+e.message;
        throw e;
      }
      result[key]=prefix+path;
      if(sameStore&&web)webCopies.set(value+':'+/^site_/.test(key),{url:result[key],until:now()+ttlMs});
      completed++; report();
    }
    return result;
  }
  async function restore(file, localImages = {}, onProgress = () => {}) {
    if (!file.cloudImagesVersion) return { ...file, images: clone(localImages) }; // archivos anteriores: nunca borrar fotos locales
    const user=checkIdentity(),images = {};
    const entries = Object.entries(file.images || {}); let completed = 0;
    const report = () => onProgress({ detail: 'Descargando fotos', completed, total: entries.length });
    for (const [key, value] of entries) {
      report();
      const ref = parse(value);
      if (!ref) throw new SupabaseError('La dirección de una foto de la nube no es válida.');
      if (localImages[key]) {
        const local = decodePhoto(localImages[key]);
        if (local.type === ref.type && await digest(local.bytes) === ref.hash) { images[key] = localImages[key]; completed++; report(); continue; }
      }
      let bytes;try{bytes=await client.storage.download(ref.path);checkSame(user);if(bytes.length>MAX_BYTES||await digest(bytes)!==ref.hash)throw new SupabaseError('No se pudo verificar la foto descargada. Reintentá la sincronización.');}
      catch(e){invalidate(ref.path);throw e;}
      uploaded.set(ref.path,{until:now()+ttlMs,promise:Promise.resolve()});
      images[key] = dataUrl(bytes, ref.type);
      completed++; report();
    }
    return { ...file, images };
  }
  return { upload, restore, isPublicPhoto(value, storeId) { return !!parse(value)?.path.startsWith(storeId + '/'); }, async prepare(file, storeId, onProgress) { return { ...file, cloudImagesVersion: 1, images: await upload(file.images, storeId, { onProgress }) }; } };
}

/** Cambia solo las referencias a fotos que el menú efectivamente muestra. */
export async function menuWithCloudImages(menu, images, imageStore, storeId, onProgress) {
  const m = clone(menu), needed = {};
  const refs = [];
  for (const p of m.products) if (p.image) refs.push([p, 'image', p.id]);
  for (const cat of Object.keys(m.config?.categoryImages || {})) refs.push([m.config.categoryImages, cat, categoryPhotoKey(cat)]);
  for (const k of ['hero', 'historia']) if (m.site?.images?.[k]) refs.push([m.site.images, k, 'site_' + k]);
  for (const [obj, field, key] of refs) {
    if (images[key]) needed[key] = images[key];
    else if (imageStore.isPublicPhoto(obj[field], storeId)) needed[key] = obj[field];
    else throw new SupabaseError('Falta una foto del menú en este equipo. Abrí el proyecto desde la nube o volvé a cargarla antes de publicar. El menú publicado se conserva.', { code: 'missing_photo' });
  }
  const urls = await imageStore.upload(needed, storeId, { web: true, onProgress });
  for (const [obj, field, key] of refs) obj[field] = urls[key] || null;
  return m;
}
