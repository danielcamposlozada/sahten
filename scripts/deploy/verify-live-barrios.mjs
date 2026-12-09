#!/usr/bin/env node
// Verificación posterior a publicar de las páginas de barrio (la llama el job de deploy de sahten-promo-checkout.yml).
// Sin dependencias: el job de deploy no corre `npm ci`. Solo lee el paquete publicado y hace GET a sahten.online.
// Comprueba:
//  - las páginas de barrio del reporte responden 200 con el mismo <h1> del paquete;
//  - una ruta inexistente responde 404 (404.html real; antes devolvía la portada con 200);
//  - /delivery/ y /historia/ responden EXACTAMENTE 301 hacia su destino. Cloudflare Pages devuelve el código que dice
//    _redirects (301); un 308 u otro código significa que la regla no se aplicó (por ejemplo, la normalización de barras
//    de Pages respondió en su lugar), así que también falla;
//  - la página madre /delivery-y-retiro/ tiene el bloque «Barrios donde repartimos».
// Todas las consultas llevan un parámetro anti-caché (?verify=…), también las redirecciones.
import fs from 'node:fs';
import path from 'node:path';

export const LIVE_REDIRECTS=[['/delivery/','/delivery-y-retiro/'],['/historia/','/nuestra-historia/']];
export const MISSING_PATH='/no-existe-sahten/';

/** Lanza un Error con la lista de problemas; devuelve un resumen si todo está bien. */
export async function verifyLiveBarrios({site='https://sahten.online',exportDir='sahten-promo-export',verify=String(Date.now()),fetcher=globalThis.fetch,timeoutMs=10000}={}){
 const report=JSON.parse(fs.readFileSync(path.join(exportDir,'_deployment-report.json'),'utf8'));
 const slugs=report.barrioPages||[];
 const problems=[];
 const get=(pathname,options={})=>{const url=new URL(pathname,site);url.searchParams.set('verify',verify);return fetcher(url,{signal:AbortSignal.timeout(timeoutMs),...options});};
 if(slugs.length!==7)problems.push('el paquete informa '+slugs.length+' páginas de barrio (se esperaban 7)');
 await Promise.all(slugs.map(async slug=>{
  const pathname='/delivery-y-retiro/'+slug+'/';
  const h1=/<h1>([\s\S]*?)<\/h1>/.exec(fs.readFileSync(path.join(exportDir,'delivery-y-retiro',slug,'index.html'),'utf8'))?.[1];
  try{
   const response=await get(pathname),html=await response.text();
   if(response.status!==200)problems.push(pathname+' respondió '+response.status);
   else if(!h1||!html.includes('<h1>'+h1+'</h1>'))problems.push(pathname+' no tiene el H1 del paquete');
  }catch(err){problems.push(pathname+': '+(err?.message||err));}
 }));
 try{
  const missing=await get(MISSING_PATH,{redirect:'manual'});
  if(missing.status!==404)problems.push('una ruta inexistente respondió '+missing.status+' en lugar de 404');
 }catch(err){problems.push(MISSING_PATH+': '+(err?.message||err));}
 for(const [from,to] of LIVE_REDIRECTS){
  try{
   const response=await get(from,{redirect:'manual'}),location=response.headers.get('location')||'';
   const target=location?new URL(location,site).pathname:'';
   if(response.status!==301||target!==to)problems.push(from+' respondió '+response.status+(location?' → '+location:'')+' (se esperaba 301 → '+to+')');
  }catch(err){problems.push(from+': '+(err?.message||err));}
 }
 try{
  const mother=await get('/delivery-y-retiro/');
  if(mother.status!==200||!(await mother.text()).includes('data-barrios-madre'))problems.push('la página madre no tiene el bloque «Barrios donde repartimos»');
 }catch(err){problems.push('/delivery-y-retiro/: '+(err?.message||err));}
 if(problems.length)throw new Error('Verificación de barrios en vivo: '+problems.join('; '));
 return {barrios:slugs.length,notFound:404,redirects:LIVE_REDIRECTS.length,mother:true};
}

if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 verifyLiveBarrios({verify:process.env.GITHUB_RUN_ID||String(Date.now())})
  .then(r=>console.log('Barrios verificados en vivo: '+JSON.stringify(r)))
  .catch(err=>{console.error(String(err?.message||err));process.exitCode=1;});
}
