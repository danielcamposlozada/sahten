#!/usr/bin/env node
// Vista previa local, SIN red, de las páginas de barrio, la página madre /delivery-y-retiro/ y la 404.
// Mismo camino que el deploy (barrios-pages.mjs + cabecera y pie comunes), pero con un menú local:
//   node scripts/deploy/barrios-preview.mjs [menu.json] [carpeta-de-salida]
// Sin menu.json usa el menú de prueba de tests/barrios-fixture.js (precios ficticios de $1.000; cada página lo avisa arriba).
// Salida por defecto: <tmp>/sahten-barrios-preview. Para verla: python3 -m http.server 4173 -d <carpeta>
// y abrir http://localhost:4173/delivery-y-retiro/olivos/ (o cualquiera de los siete barrios).
// No publica nada, no descarga nada y no escribe en Supabase.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'vite';
import {accurateEditorialMenu,buildEditorialHome,correctedPreservedPage,deliveryPageDescription,editorialAssetVersion} from './editorial-home.mjs';
import {applyEditorialShell} from './editorial-shell.mjs';
import {BARRIO_SLUGS,buildBarrioPage,assertBarrioPageClean,addBarriosToDeliveryPage,buildNotFoundPage,redirectsFile,sitemapWithBarrios} from './barrios-pages.mjs';
import {parseStorefrontCart,storefrontCartKey,storefrontCartLabel} from '../../src/online/storefront.js';

const [menuFile,outArg]=process.argv.slice(2);
const output=path.resolve(outArg||path.join(os.tmpdir(),'sahten-barrios-preview'));
const fixture=!menuFile;
const NOTICE='<p style="margin:0;padding:10px 16px;background:#213326;color:#FFF4D6;font:600 14px DM,Arial,sans-serif;text-align:center">Vista previa local con catálogo de prueba: precios ficticios. No es la carta publicada.</p>';

// Sin escaneo de dependencias: la vista previa solo carga módulos de src/online.
const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const [{buildSitePages},seo,{barriosFixtureMenu}]=await Promise.all([vite.ssrLoadModule('/src/online/pages.js'),vite.ssrLoadModule('/src/online/seo.js'),vite.ssrLoadModule('/tests/barrios-fixture.js')]);
 const menu=accurateEditorialMenu(fixture?barriosFixtureMenu():JSON.parse(await fs.readFile(menuFile,'utf8')));
 const opening=seo.seoServiceHoursText(menu,'opening');
 const home=await buildEditorialHome(menu,{seoHead:seo.renderSeoHead(menu),openingHours:opening});
 const homeFooter=home.match(/<footer\b[\s\S]*?<\/footer>/)[0];
 const shell={homeFooter,version:editorialAssetVersion,cartStorageKey:storefrontCartKey(menu,'https://sahten.online/')};
 const mark=html=>fixture?html.replace(/<body([^>]*)>/,'<body$1>'+NOTICE):html;
 const files=new Map();
 files.set('index.html',applyEditorialShell(home,{...shell,page:'home'}));
 const delivery=buildSitePages(menu).find(p=>p.path==='delivery-y-retiro/index.html').data;
 const fixed=correctedPreservedPage('delivery-y-retiro',delivery,{opening,delivery:seo.seoServiceHoursText(menu,'delivery'),schema:seo.seoServiceSchema(menu),description:deliveryPageDescription(menu)});
 files.set('delivery-y-retiro/index.html',mark(applyEditorialShell(addBarriosToDeliveryPage(fixed.html,{version:editorialAssetVersion}),{...shell,page:'delivery-y-retiro'})));
 for(const slug of BARRIO_SLUGS){
  const raw=buildBarrioPage(menu,slug,{version:editorialAssetVersion});
  assertBarrioPageClean(slug,raw);
  files.set('delivery-y-retiro/'+slug+'/index.html',mark(applyEditorialShell(raw,{...shell,page:'barrio',root:'../../'})));
 }
 files.set('404.html',mark(applyEditorialShell(buildNotFoundPage(menu,{version:editorialAssetVersion}),{...shell,page:'404',root:'/'})));
 files.set('_redirects',redirectsFile());
 const sitemap=seo.discoveryFiles(menu).find(f=>f.path==='sitemap.xml').data;
 files.set('sitemap.xml',sitemapWithBarrios(sitemap,menu.site.seo.url));
 await fs.rm(output,{recursive:true,force:true});
 await fs.cp('media/sahten-editorial',path.join(output,'editorial'),{recursive:true,filter:src=>!src.endsWith('.mp4')});
 const shellRuntime=await fs.readFile('media/sahten-editorial/editorial-shell.js','utf8');
 await fs.writeFile(path.join(output,'editorial','editorial-shell.js'),[parseStorefrontCart,storefrontCartLabel].map(fn=>fn.toString()).join('\n')+'\n'+shellRuntime);
 await fs.mkdir(path.join(output,'img'),{recursive:true});
 await fs.copyFile('docs/brand/sahten/photos/sahten-sitto-marcel.jpg',path.join(output,'img','site_familia.jpg'));
 await fs.copyFile('docs/brand/sahten/photos/sahten-local-equipo.jpg',path.join(output,'img','site_historia.jpg'));
 for(const [file,content] of files){await fs.mkdir(path.dirname(path.join(output,file)),{recursive:true});await fs.writeFile(path.join(output,file),content);}
 console.log(JSON.stringify({output,menu:fixture?'tests/barrios-fixture.js (precios ficticios)':menuFile,pages:[...files.keys()]},null,1));
}finally{await vite.close();}
