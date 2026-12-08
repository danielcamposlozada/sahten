// Menú de prueba para las páginas de barrio (tests y vista previa local con scripts/deploy/barrios-preview.mjs).
// Ids, nombres y descripciones son los del registro publicado (media/sahten-editorial/product-descriptions.json);
// el contenido del sitio es el conservado del 30/10/2026. Categorías, precios y fotos son DE PRUEBA:
// todos los precios valen 1000 para que nadie los confunda con la carta real. Nada de esto se publica.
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
// Las únicas fotos de platos que hay en el repositorio (portadas de los videos de la portada).
const PHOTO={tabla_celebrar:'/editorial/celebrar.jpg',tabla_compartir:'/editorial/compartir.jpg',p1779299917243:'/editorial/supermix.jpg'};

export function barriosFixtureMenu(){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 const products=Object.entries(registry).map(([id,p])=>({id,name:p.name,category:(CATEGORY.find(([re])=>re.test(id))||[,'Entradas'])[1],price:1000,...(PHOTO[id]?{image:PHOTO[id]}:{})}));
 return {
  store:{name:'Sahten',address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:sahtenOpeningHours(),currency:{symbol:'$',locale:'es-AR'}},
  config:{enabled:true},products,
  payments:{methods:{efectivo:true,transferencia:true,mercadopago:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
  delivery:{enabled:true,hours:sahtenDeliveryHours()},
  site,
 };
}
