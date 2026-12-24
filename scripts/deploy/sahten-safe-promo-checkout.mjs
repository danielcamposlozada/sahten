#!/usr/bin/env node
// Conserva las rutas y el catálogo público de producción al armar la edición editorial.
// Nunca descarga ni incorpora costos, claves privadas ni datos de clientes.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'vite';
import {JSDOM} from 'jsdom';
import {INDEXNOW_KEY} from './indexnow.mjs';
import {assertCatalogPreserved,catalogFingerprint} from './catalog-integrity.mjs';
import {buildEditorialHome,assertHomeStructuredData,accurateEditorialMenu,correctedPreservedPage,assertDeliveryPageClean,deliveryPageDescription,editorialAssetVersion,editorialSitemap} from './editorial-home.mjs';
import {applyEditorialShell} from './editorial-shell.mjs';
import {BARRIO_SLUGS,REDIRECTS,buildBarrioPage,assertBarrioPageClean,barrioContentHash,addBarriosToDeliveryPage,buildNotFoundPage,redirectsFile,sitemapWithBarrios} from './barrios-pages.mjs';
import {localDateParts,scheduleMatches,activeCampaigns} from '../../src/core/promotions.js';
import {salesPaused} from '../../src/core/sales-availability.js';
import {parseStorefrontCart,storefrontCartKey,storefrontCartLabel} from '../../src/online/storefront.js';
import {productionSourceFromEnv} from './production-source.mjs';
import {preparePublicPhotoAssets,writePublicPhotoAssets} from './photo-pages-assets.mjs';

// Producción de origen: la lee el workflow de Cloudflare (canonical_deployment) antes de armar; ver production-source.mjs.
const {id:SOURCE_DEPLOYMENT_ID,url:PINNED_URL}=productionSourceFromEnv();
const FILES=[
 '/apple-touch-icon.png','/brand/sahten-comida-arabe-og-1200x630.png',
 '/brand/sahten-icon-192.png','/brand/sahten-icon-512.png',
 '/brand/sahten-icon-maskable-512.png','/catering/index.html',
 '/delivery-y-retiro/index.html','/favicon.ico','/favicon.svg',
 '/img/site_familia.jpg','/img/site_historia.jpg','/index.html',
 '/menu.json','/menu/index.html','/nuestra-historia/index.html',
 '/pedir/index.html','/robots.txt','/site.webmanifest','/sitemap.xml'
];
const output=path.resolve(process.env.SAHTEN_DEPLOY_OUTPUT||'sahten-promo-export');
// Archivos que arma el deploy sin estar en el deploy fijado: páginas de barrio, 404 real y redirecciones.
const barrioFile=slug=>'delivery-y-retiro/'+slug+'/index.html';
const measurementId='G-FD337Z2743';
async function get(url,options){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(25000)});
 if(!r.ok)throw new Error('Unable to download approved asset: '+new URL(url).pathname+' ('+r.status+')');
 return r;
}
const snapshot=async file=>Buffer.from(await (await get(PINNED_URL+file)).arrayBuffer());
async function liveMenu(base){
 const sb=base.supabase;
 if(!sb?.url||!sb?.anonKey||!sb?.storeId)throw new Error('Missing pinned public Supabase config');
 const url=sb.url.replace(/\/$/,'')+'/rest/v1/stores?select=id,menus(json)&slug=eq.'+encodeURIComponent(sb.slug||'sahten');
 const rows=await (await get(url,{headers:{apikey:sb.anonKey,Authorization:'Bearer '+sb.anonKey,Accept:'application/json'}})).json();
 const first=rows?.[0],row=Array.isArray(first?.menus)?first.menus[0]:first?.menus;
 if(!first?.id||first.id!==sb.storeId||!row?.json?.products)throw new Error('Wrong store/menu live response');
 return row.json;
}
function check(menu,base,live){
 if(base.site?.enabled!==true||base.site?.orderPage!==true)throw new Error('Pinned storefront structure missing');
 assertCatalogPreserved(menu,live);
 if(base.supabase?.storeId!==menu.supabase?.storeId)throw new Error('Unexpected public Supabase store identity');
 if(menu.products.some(p=>p.image&&!/^https:\/\//.test(p.image)))throw new Error('Unexpected local image reference');
 if(!menu.payments?.methods||menu.delivery?.enabled===undefined)throw new Error('Missing live checkout configuration');
}
async function run(){
 const assets=new Map();
 for(const rel of FILES){const buf=await snapshot(rel);if(!buf.length)throw Error('Empty asset '+rel);assets.set(rel,buf);}
 const base=JSON.parse(assets.get('/menu.json').toString('utf8'));
 const live=await liveMenu(base);
 const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'});
 let storefront,menu,homepage,descriptions,deliveryPage,photoAssets=null;
 const infoPages=new Map();
 const barrioPages=new Map(),barrioHashes={};
 let notFoundPage;
 try{
  const [{buildIndexHtml},{publishedMenuWithLiveCatalog},seo,{serviceHoursPageScript},{buildSitePages}]=await Promise.all([
   vite.ssrLoadModule('/src/online/publish.js'),
   vite.ssrLoadModule('/src/online/storefront.js'),
   vite.ssrLoadModule('/src/online/seo.js'),vite.ssrLoadModule('/src/online/serviceHoursPage.js'),vite.ssrLoadModule('/src/online/pages.js')
  ]);
  menu=accurateEditorialMenu(publishedMenuWithLiveCatalog(base,live));
  menu.supabase={...base.supabase,storeId:base.supabase.storeId};
  check(menu,base,live);
  // Explicit build-time opt-in; default production packaging stays unchanged.
  if(process.env.SAHTEN_APPROVED_PHOTO_DERIVATIVES){photoAssets=await preparePublicPhotoAssets(process.env.SAHTEN_APPROVED_PHOTO_DERIVATIVES,menu);menu.publicPhotoManifestPath=photoAssets.manifestPath;menu.supabase.publicPhotoVariants=true;}
  if(process.env.SAHTEN_ENABLE_PUBLIC_CACHE==='true')menu.supabase.publicProjectionCache=true;
  const hoursScript=serviceHoursPageScript(menu);
  const pinnedHome=new JSDOM(assets.get('/index.html').toString('utf8'));
  const videoDates=Object.fromEntries([...pinnedHome.window.document.querySelectorAll('script[type="application/ld+json"]')].map(el=>JSON.parse(el.textContent)).filter(x=>x['@type']==='VideoObject'&&x.contentUrl&&x.uploadDate).map(x=>[x.contentUrl.split('/').at(-1).replace(/\.mp4$/,''),x.uploadDate]));
  pinnedHome.window.close();
  const homeSeoHead=seo.renderSeoHead(menu);
  homepage=await buildEditorialHome(menu,{seoHead:homeSeoHead,hoursScript,openingHours:seo.seoServiceHoursText(menu,'opening'),videoDates});
  const homeFooter=homepage.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
  if(!homeFooter)throw Error('Missing editorial footer');
  const canonical=seo.buildSeo(menu).canonical;
  const siteBase=canonical.endsWith('/')?canonical:canonical+'/';
  const shell={homeFooter,version:editorialAssetVersion,cartStorageKey:storefrontCartKey(menu,siteBase),measurementId};
  homepage=applyEditorialShell(homepage,{...shell,page:'home'});
  // La portada que se escribe a disco: una sola ficha Restaurant (id="restaurant-schema") y a lo sumo un FAQPage.
  assertHomeStructuredData(homeSeoHead,homepage);
  storefront=applyEditorialShell(buildIndexHtml(menu,{storefront:true}).replace('</head>','<link rel="stylesheet" href="editorial/checkout.css?v='+encodeURIComponent(editorialAssetVersion)+'"></head>'),{...shell,page:'pedir',hoursScript});
  const indexableMenu=buildSitePages(menu).find(p=>p.path==='menu/index.html')?.data;
  if(!indexableMenu)throw Error('Missing indexable menu');
  const deliveryOptions={opening:seo.seoServiceHoursText(menu,'opening'),delivery:seo.seoServiceHoursText(menu,'delivery'),schema:seo.seoServiceSchema(menu),description:deliveryPageDescription(menu)};
  for(const page of ['menu','delivery-y-retiro','catering','nuestra-historia']){
   let raw=page==='menu'?indexableMenu:assets.get('/'+page+'/index.html').toString('utf8');
   // Delivery: horarios del calendario vigente y zona sin cifras (cobertura, costo y mínimo dependen de la dirección).
   if(page!=='menu'){
    const fixed=correctedPreservedPage(page,raw,deliveryOptions);
    raw=fixed.html;
    if(fixed.report){
     deliveryPage=fixed.report;
     if(deliveryPage.warnings.length)console.warn('Revisar /delivery-y-retiro/: '+deliveryPage.warnings.join('; '));
     // La página sale de un deploy fijado: si quedan cifras o se perdió la zona del dueño, el paquete no se arma y producción no cambia.
     assertDeliveryPageClean(deliveryPage);
     // Página madre: bloque «Barrios donde repartimos» con el mapa de conjunto y los siete enlaces.
     raw=addBarriosToDeliveryPage(raw,{version:editorialAssetVersion});
    }
   }
   infoPages.set(page+'/index.html',applyEditorialShell(raw,{...shell,page,hoursScript}));
  }
  // Páginas de zona de servicio por barrio: platos, precios y horarios del menú vigente; sin cifras de envío.
  for(const slug of BARRIO_SLUGS){
   const raw=buildBarrioPage(menu,slug,{version:editorialAssetVersion});
   assertBarrioPageClean(slug,raw);
   barrioHashes[slug]=barrioContentHash(raw);
   barrioPages.set(barrioFile(slug),applyEditorialShell(raw,{...shell,page:'barrio',root:'../../',hoursScript}));
  }
  notFoundPage=applyEditorialShell(buildNotFoundPage(menu,{version:editorialAssetVersion}),{...shell,page:'404',root:'/',hoursScript});
  descriptions=menu.products.filter(p=>seo.publicProductDescription(menu,p)).length;
  if(descriptions!==menu.products.length)throw Error('A published product has no description');
  for(const required of ['function fatayUpgradePanel()','function couponSection()',
      'function serviceAvailable(','function cartBenefit(','function applyCoupon()',
      'createStorefrontUpsells','data-upsell-consult','upsell-offer']){
   if(!storefront.includes(required))throw new Error('Missing checkout logic '+required);
  }
  if(storefront.includes('/*__SHARED__*/')||storefront.includes('/*__MENU_JSON__*/null'))
   throw new Error('Unexpanded build marker');
 }finally{await vite.close();}
 // Una edición del catálogo durante el armado exige generar otra vez el paquete.
 if(catalogFingerprint(await liveMenu(base))!==catalogFingerprint(live))throw new Error('Live catalog changed during packaging; retry with the new revision');
 await fs.rm(output,{recursive:true,force:true});
 for(const [rel,content] of assets){
  const target=path.join(output,rel.slice(1));
  await fs.mkdir(path.dirname(target),{recursive:true});
  await fs.writeFile(target,content);
 }
 // La portada aprobada reemplaza la maqueta y usa solo el catálogo vigente.
 await fs.cp('media/sahten-editorial',path.join(output,'editorial'),{recursive:true});
 await fs.rm(path.join(output,'editorial','home-approved.html'));
 await fs.rm(path.join(output,'editorial','home-runtime.js'));
 const shellRuntime=await fs.readFile('media/sahten-editorial/editorial-shell.js','utf8');
 const cartHelpers=[parseStorefrontCart,storefrontCartLabel].map(fn=>fn.toString()).join('\n');
 await fs.writeFile(path.join(output,'editorial','editorial-shell.js'),cartHelpers+'\n'+shellRuntime);
 const state=await fs.readFile('src/online/editorial-state.js','utf8');
 const runtime=await fs.readFile('media/sahten-editorial/home-runtime.js','utf8');
 const webState=await fs.readFile('src/online/web-state.js','utf8');
 const helpers="const PROMOTIONS_TZ='America/Argentina/Buenos_Aires';\n"+[localDateParts,scheduleMatches,activeCampaigns,salesPaused].map(f=>f.toString()).join('\n');
 await fs.writeFile(path.join(output,'editorial','home.js'),helpers+'\n'+[state,webState].map(s=>s.replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'')).join('\n')+'\n'+runtime);
 await fs.writeFile(path.join(output,INDEXNOW_KEY+'.txt'),INDEXNOW_KEY);
 await fs.writeFile(path.join(output,'index.html'),homepage);
 await fs.writeFile(path.join(output,'sitemap.xml'),sitemapWithBarrios(editorialSitemap(assets.get('/sitemap.xml').toString('utf8'),menu.site.seo.url),menu.site.seo.url,new Date(),barrioHashes));
 await fs.writeFile(path.join(output,'pedir/index.html'),storefront);
 for(const [file,html] of infoPages)await fs.writeFile(path.join(output,file),html);
 for(const [file,html] of barrioPages){await fs.mkdir(path.dirname(path.join(output,file)),{recursive:true});await fs.writeFile(path.join(output,file),html);}
 // 404 real: con este archivo, Cloudflare Pages deja de servir la portada con 200 en rutas inexistentes.
 await fs.writeFile(path.join(output,'404.html'),notFoundPage);
 await fs.writeFile(path.join(output,'_redirects'),redirectsFile());
 await fs.writeFile(path.join(output,'menu.json'),JSON.stringify(menu,null,1));
 await writePublicPhotoAssets(photoAssets,output);
 const generated=['/index.html','/pedir/index.html','/menu.json',...[...infoPages.keys()].map(p=>'/'+p),'/sitemap.xml',...[...barrioPages.keys()].map(p=>'/'+p),'/404.html','/_redirects'];
 const report={
  status:'ready-for-safe-checkout-review',sourceDeploymentId:SOURCE_DEPLOYMENT_ID,
  analyticsMeasurementId:measurementId,
  preserved:FILES.filter(f=>!generated.includes(f)),
  generated,descriptions,seoPreserved:true,
  products:menu.products.length,remotePhotos:menu.products.filter(p=>p.image?.startsWith('https://')).length,
  beverages:menu.products.filter(p=>p.category==='Bebidas').length,
  campaigns:(menu.promotions?.campaigns||[]).map(p=>({id:p.id,enabled:p.enabled===true})),
  commercialFingerprint:catalogFingerprint(menu),sourceCatalogFingerprint:catalogFingerprint(live),
  catalogPreserved:true,reviewedUpsellClient:true,
  hiddenFourIncluded:menu.products.some(p=>p.id==='p1779570052552'),
  fullPriceRecommendations:menu.cartRecommendations?.enabled===true,
  defaultCashBenefit:menu.payments.benefit.percent,
  homepageLayoutPreserved:false,approvedEditorialDesign:true,
  homepageCatalogGuarded:true,editorialAssets:'editorial/',videos:4,
  // seoPreserved describe la cabecera común; en /delivery-y-retiro/ la descripción y los horarios del schema se actualizan a propósito (metadataUpdated).
  deliveryPage:{...deliveryPage,status:deliveryPage.warnings.length?'revisar':'ok'},
  barrioPages:BARRIO_SLUGS,notFoundPage:true,redirects:REDIRECTS.map(([from,to])=>from+' → '+to)
 };
 await fs.writeFile(path.join(output,'_deployment-report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report,null,2));
}
run().catch(err=>{console.error(err.stack||String(err));process.exitCode=1;});
