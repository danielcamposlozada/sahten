import { describe, it, expect, vi } from 'vitest';
import {createHash,randomBytes} from 'node:crypto';
import {photoETag} from '../src/online/photo-etag.js';
import { createImageStore, menuWithCloudImages, decodePhoto } from '../src/online/images.js';
import { createPhotoPublisher } from '../src/online/photoPublisher.js';
import { createClient, SupabaseError } from '../src/online/supabase.js';
import { createSync, syncHash } from '../src/online/sync.js';
import { emptyFile } from '../src/project/schema.js';

const URL = 'https://photos.supabase.co';
const PHOTO = 'data:image/png;base64,AQID';
function storage() {
  const files = new Map();
  const client = { url: URL, storage: {
    upload: vi.fn(async (path, bytes) => { files.set(path, bytes); }),
    download: vi.fn(async path => files.get(path)),
  } };
  return { client, files, images: createImageStore(client) };
}

describe('fotos en Storage', () => {
  it('sube bytes con token renovado y devuelve bytes al descargar (no JSON/base64)', async () => {
    const calls = [];
    const client = createClient({ url: URL, anonKey: 'sb_publishable_test', now: () => 100000,
      session: { access_token: 'old', refresh_token: 'refresh', expires_at: 110, user: { id: 'owner' } },
      fetchImpl: async (url, opts) => {
        calls.push({ url, ...opts });
        if (url.includes('/auth/')) return { ok: true, status: 200, json: async () => ({ access_token: 'new', refresh_token: 'r', expires_in: 3600 }) };
        return { ok: true, status: 200, json: async () => ({}), arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
      },
    });
    await client.storage.upload('store/a.png', new Uint8Array([1, 2, 3]), 'image/png');
    expect(calls[1].body).toEqual(new Uint8Array([1, 2, 3]));
    expect(calls[1].headers).toMatchObject({ Authorization: 'Bearer new', 'Content-Type': 'image/png', 'x-upsert': 'true' });
    expect(await client.storage.download('store/a.png')).toEqual(new Uint8Array([1, 2, 3]));
  });
  it('versiona el contenido, deduplica dentro de una tienda y separa tiendas', async () => {
    const s = storage();
    const a = await s.images.upload({ p: PHOTO, cat_bebidas: PHOTO }, 'store1');
    expect(a.p).toBe(a.cat_bebidas); expect(s.client.storage.upload).toHaveBeenCalledTimes(1);
    expect(a.p).toMatch(/store1\/[a-f0-9]{64}\.png$/);
    expect((await s.images.upload({ p: 'data:image/png;base64,BAUG' }, 'store1')).p).not.toBe(a.p);
    expect((await s.images.upload({ p: PHOTO }, 'store2')).p).not.toBe(a.p);
  });
  it('publica productos, categorías y secciones, sin subir fotos ocultas ni tocar el original', async () => {
    const s = storage();
    const menu = { products: [{ id: 'p', image: 'img/p.jpg' }], config: { categoryImages: { Bebidas: 'img/cat_bebidas.jpg' } }, site: { images: { hero: 'img/site_hero.jpg', historia: null } } };
    const result = await menuWithCloudImages(menu, { p: PHOTO, cat_bebidas: PHOTO, site_hero: PHOTO, hidden: 'invalid' }, s.images, 'store1');
    expect(result.products[0].image).toMatch(/^https:/);
    expect(result.config.categoryImages.Bebidas).toBe(result.products[0].image);
    expect(result.site.images.hero).toBe(result.products[0].image);
    expect(menu.products[0].image).toBe('img/p.jpg');
  });
  it('conserva una URL pública de la misma tienda aunque no haya copia local; bloquea referencias locales o ajenas', async () => {
    const s = storage();
    const remote = await s.images.upload({ p: PHOTO }, 'store1');
    const menu = { products: [{ id: 'p', image: remote.p }] };
    expect((await menuWithCloudImages(menu, {}, s.images, 'store1')).products[0].image).toBe(remote.p);
    for (const image of ['img/p.jpg', 'file:///foto.jpg', remote.p.replace('store1/', 'store2/')]) {
      await expect(menuWithCloudImages({ products: [{ id: 'p', image }] }, {}, s.images, 'store1')).rejects.toMatchObject({ code: 'missing_photo' });
    }
  });
  it('optimiza solo la copia web y sube los bytes y tipo resultantes; el respaldo conserva el original', async () => {
    const s = storage(); const optimize = vi.fn(async () => 'data:image/webp;base64,BAUG');
    const store = createImageStore(s.client, { optimize });
    const menu = { products: [{ id: 'p', image: 'img/p.jpg' }], site: { images: { hero: 'img/site_hero.jpg' } } };
    const result = await menuWithCloudImages(menu, { p: PHOTO, site_hero: PHOTO }, store, 'store1');
    expect(result.products[0].image).toMatch(/\.webp$/);
    expect(s.client.storage.upload.mock.calls[0].slice(1)).toEqual([new Uint8Array([4, 5, 6]), 'image/webp']);
    expect(optimize.mock.calls.map(c => c[1].maxDim)).toEqual([800, 1600]);
    const backup = await store.prepare({ images: { p: PHOTO } }, 'store1');
    expect((await store.restore(backup)).images.p).toBe(PHOTO);
    expect(optimize).toHaveBeenCalledTimes(2);
  });
  it('descarga fotos dentro del .sahten para usar sin red, y reutiliza las copias locales iguales', async () => {
    const s = storage(); const file = { ...emptyFile(), images: { p: PHOTO } };
    const remote = await s.images.prepare(file, 'store1');
    expect(remote.images.p).toMatch(/^https:/); expect(file.images.p).toBe(PHOTO);
    expect((await s.images.restore(remote)).images.p).toBe(PHOTO);
    expect((await s.images.restore(remote, file.images)).images.p).toBe(PHOTO);
    expect(s.client.storage.download).toHaveBeenCalledTimes(1);
    expect((await s.images.restore({ ...remote, images: {} }, file.images)).images).toEqual({}); // quitar también sincroniza
    expect((await s.images.restore(emptyFile(), file.images)).images).toEqual(file.images); // nube antigua
  });
  it('no descarga direcciones ajenas ni acepta SVG o archivos grandes; verifica integridad', async () => {
    const s = storage();
    await expect(s.images.restore({ cloudImagesVersion: 1, images: { p: 'https://otro.com/a.png' } })).rejects.toThrow(/dirección/);
    expect(s.client.storage.download).not.toHaveBeenCalled();
    expect(() => decodePhoto('data:image/svg+xml;base64,AAAA')).toThrow(/formato/);
    expect(() => decodePhoto('data:image/png;base64,' + 'AAAA'.repeat(1800000))).toThrow(/5 MB/);
    const f = await s.images.prepare({ images: { p: PHOTO } }, 'store1');
    s.client.storage.download.mockResolvedValue(new Uint8Array([9]));
    await expect(s.images.restore(f)).rejects.toThrow(/verificar/);
  });
  it('una subida fallida se puede reintentar y conserva la foto local', async () => {
    const s = storage(); s.client.storage.upload.mockRejectedValueOnce(new SupabaseError('Sin red', { offline: true }));
    const local = { images: { p: PHOTO } };
    await expect(s.images.prepare(local, 'store1')).rejects.toMatchObject({ offline: true });
    expect(local.images.p).toBe(PHOTO);
    await expect(s.images.prepare(local, 'store1')).resolves.toMatchObject({ cloudImagesVersion: 1 });
  });
});

describe('proyecto con fotos en dos equipos', () => {
  it('solo cambiar o quitar la foto dispara un push; el otro equipo la recupera sin perder la copia local', async () => {
    const s = storage(); let remote, version = 1;
    const client = { auth: { token: async () => 't' }, raw: async () => [{ version }], rpc: async (name, args) => {
      if (name === 'create_project' || name === 'save_project') { remote = structuredClone(args.p_data); if (name === 'create_project') return 'rid'; return { version: ++version }; }
      if (name === 'get_project_data') return { data: structuredClone(remote), version };
      return null;
    } };
    const device = () => {
      let file = { ...emptyFile('Local'), images: { p: PHOTO } }, id = null, last = null;
      const sync = createSync({ client, remoteId: () => id, setRemoteId: v => { id = v; }, role: () => 'owner', projectId: () => 'local',
        collect: () => structuredClone(file), apply: async f => { file = f; }, publicOf: () => ({}),
        prepareFile: f => s.images.prepare(f, 'store1'), restoreFile: (f, images) => s.images.restore(f, images),
        backupBeforeSync: async () => true,
        store: { get: () => last, set: (k, v) => { last = v; } },
      });
      return { sync, file: () => file, connect: () => { id = 'rid'; } };
    };
    const a = device(), b = device(); await a.sync.link(); b.connect();
    expect(remote.images.p).toMatch(/^https:/);
    expect((await a.sync.sync()).action).toBe('noop');
    a.file().images.p = 'data:image/png;base64,BAUG';
    expect((await a.sync.sync()).action).toBe('push');
    await b.sync.sync(); await b.sync.resolve('theirs');
    expect(b.file().images.p).toBe('data:image/png;base64,BAUG');
    expect((await b.sync.sync()).action).toBe('noop');
    delete a.file().images.p; await a.sync.sync(); await b.sync.sync();
    expect(b.file().images).toEqual({});
    expect(syncHash(a.file())).toBe(syncHash(b.file()));
  });
});

describe('publicación automática', () => {
  function queue() {
    const jobs = [], publish = vi.fn(async () => {}); let enabled = true, ctx = 'a';
    const q = createPhotoPublisher({ publish, enabled: () => enabled, context: () => ctx, timer: { set: (fn, ms) => { jobs.push({ fn, ms }); return jobs.length; }, clear: id => { if (jobs[id - 1]) jobs[id - 1].fn = null; } } });
    return { q, publish, jobs, enable: x => { enabled = x; }, context: x => { ctx = x; } };
  }
  it('llama los temporizadores globales con el contexto correcto en WebKit', () => {
    const originalSet = globalThis.setTimeout, originalClear = globalThis.clearTimeout;
    let set = false, cleared = false;
    try {
      globalThis.setTimeout = function () { if (this && this !== globalThis) throw new TypeError('Window.setTimeout'); set = true; return 1; };
      globalThis.clearTimeout = function () { if (this && this !== globalThis) throw new TypeError('Window.clearTimeout'); cleared = true; };
      const q = createPhotoPublisher({ publish: async () => {}, enabled: () => true, context: () => 'a' });
      q.schedule(); q.cancel(); expect(set && cleared).toBe(true);
    } finally { globalThis.setTimeout = originalSet; globalThis.clearTimeout = originalClear; }
  });
  it('es optativa; junta cambios, queda pendiente sin red y reintenta', async () => {
    const s = queue(); s.enable(false); s.q.schedule(); expect(s.jobs).toHaveLength(0);
    s.enable(true); s.q.schedule(); s.q.schedule(); expect(s.jobs.filter(j => j.fn)).toHaveLength(1);
    s.publish.mockRejectedValueOnce(new SupabaseError('Sin red', { offline: true }));
    await expect(s.q.flush()).rejects.toMatchObject({ offline: true });
    expect(s.q.info()).toMatchObject({ state: 'sin conexión', pending: true }); expect(s.jobs.at(-1).ms).toBe(30000);
    await s.q.flush(); expect(s.q.info()).toMatchObject({ state: 'al día', pending: false });
  });
  it('no reintenta automáticamente un menú que requiere confirmar ni continúa después de cerrar sesión', async () => {
    const s = queue(); s.publish.mockRejectedValueOnce(new SupabaseError('Menú pequeño', { code: 'menu_shrinks' }));
    await expect(s.q.flush()).rejects.toThrow(/pequeño/); expect(s.q.info().pending).toBe(true);
    expect(s.jobs).toHaveLength(0);
    let finish; s.publish.mockImplementationOnce(() => new Promise(r => { finish = r; }));
    const busy = s.q.flush(); s.q.cancel(); s.context('b'); finish(); await busy;
    expect(s.q.info()).toMatchObject({ pending: false, state: 'sin cambios' });
  });
});

describe('fresh session inventory reconciliation',()=>{
 const makePhoto=i=>'data:image/png;base64,'+Buffer.from([0,i%256,Math.floor(i/256),1]).toString('base64');
 const rowsOf=files=>[...files.entries()].map(([path,bytes])=>({id:path,name:path.split('/').at(-1),metadata:{size:bytes.length,mimetype:'image/png',eTag:'"'+createHash('md5').update(bytes).digest('hex')+'"'}}));
 it('53 existing photos on reconnect: 0 POST uploads, two pages for 161 objects; one new and one missing each uploaded',async()=>{
   const s=storage(),photos=Object.fromEntries(Array.from({length:53},(_,i)=>['p'+i,makePhoto(i)]));
   const other=Object.fromEntries(Array.from({length:108},(_,i)=>['p'+i,makePhoto(i+53)]));
   await s.images.prepare({images:{...photos,...Object.fromEntries(Object.entries(other).map(([k,v])=>['other'+k,v]))}},'store1');
   const seeded=s.client.storage.upload.mock.calls.length;expect(seeded).toBe(161);
   s.client.storage.upload.mockClear();
   s.client.auth={user:{id:'owner'}};
   s.client.storage.list=vi.fn(async(store,{limit,offset})=>rowsOf(new Map([...s.files].filter(([k])=>k.startsWith(store+'/')))).slice(offset,offset+limit));
   let time=0;const next=createImageStore(s.client,{now:()=>time,ttlMs:100});
   const remote=await next.prepare({images:photos},'store1');
   expect(Object.keys(remote.images)).toHaveLength(53);
   expect(s.client.storage.upload).toHaveBeenCalledTimes(0);expect(s.client.storage.list).toHaveBeenCalledTimes(2);
   const missing=remote.images.p0.split('/sahten-photos/')[1];s.files.delete(missing);time=101;
   const changed={...photos,p1:makePhoto(240)};delete changed.p2;
   const result=await next.prepare({images:changed},'store1');
   expect(s.client.storage.upload).toHaveBeenCalledTimes(2);
   expect(result.images.p0).toBe(remote.images.p0);expect(result.images.p1).not.toBe(remote.images.p1);expect(result.images.p2).toBeUndefined();
   expect(s.client.storage.list).toHaveBeenCalledTimes(4);
 });
 it('metadata mismatch repairs canonical path; same-size corruption detected on restore invalidates inventory',async()=>{
   const s=storage();const file=await s.images.prepare({images:{p:PHOTO}},'store1'),path=file.images.p.split('/sahten-photos/')[1];
   s.client.storage.upload.mockClear();s.client.auth={user:{id:'u'}};
   s.client.storage.list=vi.fn(async()=>rowsOf(s.files));s.files.set(path,new Uint8Array([1]));
   const next=createImageStore(s.client);await next.prepare({images:{p:PHOTO}},'store1');expect(s.client.storage.upload).toHaveBeenCalledTimes(1);
   s.files.set(path,new Uint8Array([9,9,9]));await expect(next.restore(file)).rejects.toThrow(/verificar/);
   // The invalidated cache checks the changed same-size ETag and repairs on next prepare.
   expect(s.client.storage.download).toHaveBeenCalled();await next.prepare({images:{p:PHOTO}},'store1');expect(s.client.storage.upload).toHaveBeenCalledTimes(2);
 });
 it.each([402,429,403])('inventory error %s never falls back to mass uploads',async(status)=>{
   const s=storage();s.client.storage.list=vi.fn(async()=>{throw new SupabaseError('no inventory',{status});});
   const next=createImageStore(s.client);
   await expect(next.prepare({images:{a:PHOTO,b:makePhoto(5)}},'store1')).rejects.toMatchObject({status});
   expect(s.client.storage.upload).not.toHaveBeenCalled();
 });
 it('session and store isolation, and concurrent preparation shares listing and upload',async()=>{
   const s=storage();s.client.auth={user:{id:'a'}};
   s.client.storage.list=vi.fn(async()=>[]);const next=createImageStore(s.client);
   await Promise.all([next.upload({p:PHOTO},'store1'),next.upload({p:PHOTO},'store1')]);
   expect(s.client.storage.list).toHaveBeenCalledTimes(1);expect(s.client.storage.upload).toHaveBeenCalledTimes(1);
   await next.upload({p:PHOTO},'store2');expect(s.client.storage.list).toHaveBeenCalledTimes(2);
   s.client.auth.user={id:'b'};await next.upload({p:PHOTO},'store1');expect(s.client.storage.list).toHaveBeenCalledTimes(3);
 });
 it('authenticated list API sends only exact folder, bounded pagination and public key',async()=>{
   const calls=[],client=createClient({url:URL,anonKey:'sb_publishable_fixture',session:{access_token:'owner',refresh_token:'refresh',expires_at:9e9,user:{id:'u'}},fetchImpl:async(url,opts)=>{calls.push({url,opts});return {ok:true,status:200,json:async()=>[]};}});
   await client.storage.list('store-1',{offset:100});expect(calls[0].url).toBe(URL+'/storage/v1/object/list/sahten-photos');expect(JSON.parse(calls[0].opts.body)).toEqual({prefix:'store-1',limit:100,offset:100,sortBy:{column:'name',order:'asc'}});expect(calls[0].opts.headers.Authorization).toBe('Bearer owner');
 });
});

it('transport ETag MD5 matches Node crypto over RFC vectors, block boundaries and random image bytes',()=>{
 for(const bytes of [Buffer.from(''),Buffer.from('abc'),Buffer.from('message digest'),...([1,55,56,63,64,65,127,128,129,1024,131072].map(n=>randomBytes(n)))])
  expect(photoETag(bytes)).toBe(createHash('md5').update(bytes).digest('hex'));
});
