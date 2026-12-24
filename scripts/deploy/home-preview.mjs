#!/usr/bin/env node
// Vista previa local, SIN red, de la portada editorial (hero rotativo incluido).
// Mismo camino que el deploy (scripts/deploy/sahten-safe-promo-checkout.mjs): buildEditorialHome con renderSeoHead,
// cabecera y pie comunes, y editorial/home.js armado con los mismos ayudantes; pero con un menú local:
//   SAHTEN_PREVIEW_FOTOS=<carpeta con fotos <id>.jpg> node scripts/deploy/home-preview.mjs [menu.json] [carpeta-de-salida]
// Sin menu.json usa el menú de prueba de tests/home-hero-fixture.js (precios ficticios de $1.000; lo avisa al pie).
// Salida por defecto: <tmp>/sahten-home-preview. Para verla: python3 -m http.server 4174 -d <carpeta>
// y abrir http://localhost:4174/ . La placa de promoción se evalúa con el reloj del navegador (hora de Buenos Aires):
// para fijar una fecha en las capturas, usar el reloj simulado de Playwright (page.clock.set_fixed_time).
// No publica nada, no descarga nada y no escribe en Supabase (el menú de prueba no trae configuración de Supabase).
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createServer} from 'vite';
import {accurateEditorialMenu,buildEditorialHome,editorialAssetVersion} from './editorial-home.mjs';
import {applyEditorialShell} from './editorial-shell.mjs';
import {localDateParts,scheduleMatches,activeCampaigns} from '../../src/core/promotions.js';
import {salesPaused} from '../../src/core/sales-availability.js';
import {parseStorefrontCart,storefrontCartKey,storefrontCartLabel} from '../../src/online/storefront.js';

const [menuFile,outArg]=process.argv.slice(2);
const output=path.resolve(outArg||path.join(os.tmpdir(),'sahten-home-preview'));
const fixture=!menuFile;
const NOTICE='<p style="margin:0;padding:10px 16px;background:#213326;color:#FFF4D6;font:600 14px DM,Arial,sans-serif;text-align:center">Vista previa local con catálogo de prueba: precios y campañas de prueba. No es la carta publicada.</p>';

const vite=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]}});
try{
 const [seo,{serviceHoursPageScript},{heroFixtureMenu,HERO_FIXTURE_PHOTOS}]=await Promise.all([vite.ssrLoadModule('/src/online/seo.js'),vite.ssrLoadModule('/src/online/serviceHoursPage.js'),vite.ssrLoadModule('/tests/home-hero-fixture.js')]);
 const menu=accurateEditorialMenu(fixture?heroFixtureMenu():JSON.parse(await fs.readFile(menuFile,'utf8')));
 const hoursScript=serviceHoursPageScript(menu);
 let home=await buildEditorialHome(menu,{seoHead:seo.renderSeoHead(menu),hoursScript,openingHours:seo.seoServiceHoursText(menu,'opening')});
 const homeFooter=home.match(/<footer\b[\s\S]*?<\/footer>/)[0];
 home=applyEditorialShell(home,{page:'home',homeFooter,version:editorialAssetVersion,cartStorageKey:storefrontCartKey(menu,'https://sahten.online/')});
 // El aviso va al final del <body> para no mover el hero en las capturas.
 if(fixture)home=home.replace('</body>',NOTICE+'</body>');
 await fs.rm(output,{recursive:true,force:true});
 await fs.cp('media/sahten-editorial',path.join(output,'editorial'),{recursive:true,filter:src=>!src.endsWith('.mp4')});
 await fs.rm(path.join(output,'editorial','home-approved.html'));
 await fs.rm(path.join(output,'editorial','home-runtime.js'));
 const shellRuntime=await fs.readFile('media/sahten-editorial/editorial-shell.js','utf8');
 await fs.writeFile(path.join(output,'editorial','editorial-shell.js'),[parseStorefrontCart,storefrontCartLabel].map(fn=>fn.toString()).join('\n')+'\n'+shellRuntime);
 // Igual que el deploy: ayudantes del motor de promociones + editorial-state.js sin import/export + runtime.
 const state=await fs.readFile('src/online/editorial-state.js','utf8');
 const runtime=await fs.readFile('media/sahten-editorial/home-runtime.js','utf8');
 const webState=await fs.readFile('src/online/web-state.js','utf8');
 const helpers="const PROMOTIONS_TZ='America/Argentina/Buenos_Aires';\n"+[localDateParts,scheduleMatches,activeCampaigns,salesPaused].map(f=>f.toString()).join('\n');
 await fs.writeFile(path.join(output,'editorial','home.js'),helpers+'\n'+[state,webState].map(s=>s.replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'')).join('\n')+'\n'+runtime);
 await fs.mkdir(path.join(output,'img'),{recursive:true});
 await fs.copyFile('docs/brand/sahten/photos/sahten-sitto-marcel.jpg',path.join(output,'img','site_familia.jpg'));
 await fs.copyFile('docs/brand/sahten/photos/sahten-local-equipo.jpg',path.join(output,'img','site_historia.jpg'));
 // Fotos reales de producto (800×600) desde SAHTEN_PREVIEW_FOTOS (carpeta con <id>.jpg). Sin esa carpeta las fotos no se
 // ven: la vista previa nunca reemplaza un producto por una portada de video.
 const fotos=process.env.SAHTEN_PREVIEW_FOTOS;
 await fs.mkdir(path.join(output,'preview'),{recursive:true});
 const copied=[];
 if(fotos)for(const id of HERO_FIXTURE_PHOTOS){try{await fs.copyFile(path.join(fotos,id+'.jpg'),path.join(output,'preview',id+'.jpg'));copied.push(id);}catch{/* falta esa foto: queda sin imagen */}}
 if(!copied.length)console.warn('Vista previa sin fotos de producto: indicá SAHTEN_PREVIEW_FOTOS=<carpeta con <id>.jpg>.');
 await fs.writeFile(path.join(output,'index.html'),home);
 console.log(JSON.stringify({output,menu:fixture?'tests/home-hero-fixture.js (precios y campañas de prueba)':menuFile,photos:copied,serve:'python3 -m http.server 4174 -d '+output},null,1));
}finally{await vite.close();}
