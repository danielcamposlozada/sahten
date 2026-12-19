// Menú de prueba para las páginas de barrio (tests y vista previa local con scripts/deploy/barrios-preview.mjs).
// Ids, nombres y descripciones son los del registro publicado (media/sahten-editorial/product-descriptions.json);
// el contenido del sitio es el conservado del 30/10/2026. Categorías y precios son DE PRUEBA: todos los precios valen
// 1000 para que nadie los confunda con la carta real, y los platos no tienen foto (antes se usaban las portadas de los
// videos y confundían). Nada de esto se publica.
// barriosMenuFromCatalog arma el mismo menú con precios y fotos reales de un catálogo «id|precio|archivo»
// (solo para la vista previa de revisión: /home/claude/informe-sahten/catalogo-real.txt, lectura del 08/12/2026).
import fs from 'node:fs';
import {buildSite} from '../src/online/site.js';
import {sahtenOpeningHours,sahtenDeliveryHours} from '../src/delivery/preset.js';

const registry=JSON.parse(fs.readFileSync(new URL('../media/sahten-editorial/product-descriptions.json',import.meta.url),'utf8')).products;
const conserved=JSON.parse(fs.readFileSync(new URL('../docs/brand/sahten/sitio-publicado-2026-10-30.json',import.meta.url),'utf8')).site;
const CATEGORY=[
 [/^bebida|cocacola|^p1793/,'Bebidas'],
 [/^tabla_|^arabe_clasico$/,'Picadas'],
 [/^p1779467294622$|^p1779997050112$|^p1779997171373$/,'Promos'],
 [/^shawarma_|^sandwich_|^p1779299917243$/,'Sandwich'],
 [/^p17862/,'Platos Principales'],
 [/^tabule|^benjameli|^falafel_mix$/,'Ensaladas'],
 [/^baklava$|^mamul_|^torta_|^p1780324945477$/,'Postres'],
];

export function barriosFixtureMenu(){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 const products=Object.entries(registry).map(([id,p])=>({id,name:p.name,category:(CATEGORY.find(([re])=>re.test(id))||[,'Entradas'])[1],price:1000}));
 return {
  store:{name:'Sahten',address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:sahtenOpeningHours(),currency:{symbol:'$',locale:'es-AR'}},
  config:{enabled:true},products,
  payments:{methods:{efectivo:true,transferencia:true,mercadopago:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
  delivery:{enabled:true,hours:sahtenDeliveryHours()},
  site,
 };
}

/** Fotos de prueba (https, no cargan) para probar imágenes sin usar archivos reales. */
export function withTestPhotos(menu){
 menu.products=menu.products.map(p=>({...p,image:'https://example.invalid/'+p.id+'.jpg'}));
 return menu;
}
const PHOTO_BASE='https://dtnbokdrxojdcvguuidk.supabase.co/storage/v1/object/public/sahten-photos/d9b05fcc-1e22-47a1-b3ae-48eacbdff3cc/';
/** Menú con los productos, precios y fotos de un catálogo «id|precio|archivo» (las líneas con # se ignoran). */
export function barriosMenuFromCatalog(text){
 const menu=barriosFixtureMenu(),byId=new Map(menu.products.map(p=>[p.id,p]));
 menu.products=String(text).split('\n').map(l=>l.trim()).filter(l=>l&&!l.startsWith('#')).map(line=>{
  const [id,price,file]=line.split('|').map(x=>x.trim()),base=byId.get(id);
  if(!base)throw new Error('Producto sin nombre en el registro de descripciones: '+id);
  if(!/^\d+$/.test(price))throw new Error('Precio inválido para '+id);
  return {...base,price:Number(price),...(file?{image:PHOTO_BASE+encodeURIComponent(file)}:{})};
 });
 return menu;
}
