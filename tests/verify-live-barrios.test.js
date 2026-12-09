// Verificación posterior a publicar de las páginas de barrio (scripts/deploy/verify-live-barrios.mjs), contra un
// Cloudflare Pages simulado: sirve los archivos del paquete, aplica _redirects con el código que dice cada línea y
// responde 404.html con 404 en rutas inexistentes. Cada modo rompe una pieza y la verificación tiene que fallar.
import {it,expect,describe,beforeAll,afterAll} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {verifyLiveBarrios,LIVE_REDIRECTS,MISSING_PATH} from '../scripts/deploy/verify-live-barrios.mjs';
import {BARRIO_SLUGS,redirectsFile} from '../scripts/deploy/barrios-pages.mjs';

let dir;
beforeAll(()=>{
 dir=fs.mkdtempSync(path.join(os.tmpdir(),'sahten-verify-'));
 const write=(rel,content)=>{fs.mkdirSync(path.dirname(path.join(dir,rel)),{recursive:true});fs.writeFileSync(path.join(dir,rel),content);};
 write('_deployment-report.json',JSON.stringify({barrioPages:BARRIO_SLUGS}));
 for(const slug of BARRIO_SLUGS)write('delivery-y-retiro/'+slug+'/index.html','<html><body><main><h1>Comida árabe en '+slug+'</h1></main></body></html>');
 write('delivery-y-retiro/index.html','<main><section data-barrios-madre></section></main>');
 write('index.html','<main>Portada</main>');
 write('404.html','<main><h1>No encontramos esta página</h1></main>');
 write('_redirects',redirectsFile());
});
afterAll(()=>fs.rmSync(dir,{recursive:true,force:true}));

/** Cloudflare Pages simulado sobre la carpeta del paquete. `mode` rompe una pieza; `seen` guarda las URLs pedidas. */
function cloudflare(mode='ok',seen=[]){
 const rules=mode==='sin-redirects'?[]:fs.readFileSync(path.join(dir,'_redirects'),'utf8').split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split(' '));
 return async(url,opts={})=>{
  const u=new URL(String(url));seen.push(u);
  if(u.hostname!=='sahten.online')throw new Error('red bloqueada: '+u.href);
  const rule=rules.find(([from])=>from===u.pathname);
  if(rule)return new Response(null,{status:mode==='308'?308:Number(rule[2]),headers:{location:rule[1]+u.search}});
  let file=path.join(dir,u.pathname,u.pathname.endsWith('/')?'index.html':'');
  if(mode==='falta-barrio'&&u.pathname==='/delivery-y-retiro/olivos/')file='/no-existe';
  if(fs.existsSync(file)&&fs.statSync(file).isFile()){
   let body=fs.readFileSync(file,'utf8');
   if(mode==='h1-distinto'&&u.pathname.includes('/belgrano/'))body=body.replace(/<h1>[^<]*/,'<h1>Otra página');
   if(mode==='sin-madre'&&u.pathname==='/delivery-y-retiro/')body='<main></main>';
   return new Response(body,{status:200});
  }
  // Sin 404.html Cloudflare Pages se comporta como aplicación de una sola página: devuelve la portada con 200.
  if(mode==='sin-404')return new Response(fs.readFileSync(path.join(dir,'index.html')),{status:200});
  return new Response(fs.readFileSync(path.join(dir,'404.html')),{status:404});
 };
}
const run=(mode,seen)=>verifyLiveBarrios({exportDir:dir,verify:'run-1',fetcher:cloudflare(mode,seen)});

describe('verificación en vivo de barrios, 404 y redirecciones',()=>{
 it('pasa con el paquete servido como lo hace Cloudflare Pages, y pide todo con anti-caché (también las redirecciones)',async()=>{
  const seen=[];
  await expect(run('ok',seen)).resolves.toEqual({barrios:7,notFound:404,redirects:2,mother:true});
  expect(seen.every(u=>u.searchParams.get('verify')==='run-1')).toBe(true);
  for(const [from] of LIVE_REDIRECTS)expect(seen.some(u=>u.pathname===from)).toBe(true);
  expect(seen.some(u=>u.pathname===MISSING_PATH)).toBe(true);
  expect(seen.filter(u=>u.pathname.startsWith('/delivery-y-retiro/')&&u.pathname!=='/delivery-y-retiro/')).toHaveLength(7);
 });
 it('falla sin un 404 real (la ruta inexistente devuelve la portada con 200)',async()=>{
  await expect(run('sin-404')).rejects.toThrow('respondió 200 en lugar de 404');
 });
 it('falla sin _redirects',async()=>{
  await expect(run('sin-redirects')).rejects.toThrow('/delivery/ respondió 404');
 });
 it('falla si falta una página de barrio o si su H1 no es el del paquete',async()=>{
  await expect(run('falta-barrio')).rejects.toThrow('/delivery-y-retiro/olivos/ respondió 404');
  await expect(run('h1-distinto')).rejects.toThrow('/delivery-y-retiro/belgrano/ no tiene el H1 del paquete');
 });
 it('decisión: exige 301 exacto; un 308 significa que no se aplicó la regla de _redirects (Cloudflare devuelve su código)',async()=>{
  await expect(run('308')).rejects.toThrow('respondió 308');
  expect(redirectsFile()).toMatch(/^\/delivery\/ \/delivery-y-retiro\/ 301$/m);
 });
 it('falla si la página madre no tiene el bloque de barrios',async()=>{
  await expect(run('sin-madre')).rejects.toThrow('bloque «Barrios donde repartimos»');
 });
 it('el workflow la llama después de publicar y el script no importa dependencias (el job de deploy no corre npm ci)',()=>{
  const workflow=fs.readFileSync('.github/workflows/sahten-promo-checkout.yml','utf8');
  expect(workflow).toContain("await import('./scripts/deploy/verify-live-barrios.mjs')");
  expect(workflow).toContain('scripts/deploy/verify-live-barrios.mjs"');
  const code=fs.readFileSync('scripts/deploy/verify-live-barrios.mjs','utf8');
  expect([...code.matchAll(/^import .* from '([^']+)';$/gm)].map(m=>m[1]).every(x=>x.startsWith('node:'))).toBe(true);
 });
});
