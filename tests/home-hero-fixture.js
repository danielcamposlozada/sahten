// Menú de prueba para el hero rotativo de la portada (tests y vista previa local con scripts/deploy/home-preview.mjs).
// Ids y nombres de productos: registro publicado (media/sahten-editorial/product-descriptions.json).
// El contenido del sitio es el conservado del 30/10/2026. Categorías, precios, fotos y campaña son DE PRUEBA:
// todos los precios valen 1000 para que nadie los confunda con la carta real. Nada de esto se publica.
// La campaña `central-tables` copia la forma que describe el brief del 08/12/2026 (calendario central_weekends,
// anticipo 4 días, tabla_celebrar y p1779997050112); el texto real sale siempre del menú publicado.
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
 [/^baklava$|^mamul_|^torta_|^p1780324945477$/,'Postres'],
];
// Las únicas fotos de platos del repositorio son las portadas de los videos (verticales). La vista previa las recorta a 4:3
// en /preview/<id>.svg (scripts/deploy/home-preview.mjs), para que el hero tenga la proporción de una foto de producto.
export const HERO_FIXTURE_PHOTOS={tabla_celebrar:'celebrar.jpg',tabla_compartir:'compartir.jpg',p1779997050112:'compartir.jpg',p1779299917243:'supermix.jpg'};
const PHOTO=Object.fromEntries(Object.keys(HERO_FIXTURE_PHOTOS).map(id=>[id,'/preview/'+id+'.svg']));

export const HERO_FIXTURE_CAMPAIGN={id:'central-tables',name:'Tablas para compartir · Fines de semana centrales',kind:'public',enabled:true,
 extraPercent:5,priority:30,channels:['online','mostrador'],schedule:{type:'central_weekends'},productIds:['tabla_celebrar','p1779997050112'],
 advertising:{enabled:true,placement:['ticket','cart'],message:'Segundo y tercer viernes y sábado · Hasta 15% en tablas seleccionadas',advanceDays:4}};

export function heroFixtureMenu(){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 const products=Object.entries(registry).map(([id,p])=>({id,name:p.name,category:(CATEGORY.find(([re])=>re.test(id))||[,'Entradas'])[1],price:1000,...(PHOTO[id]?{image:PHOTO[id]}:{})}));
 return {
  store:{name:'Sahten',address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:sahtenOpeningHours(),currency:{symbol:'$',locale:'es-AR'}},
  config:{enabled:true},products,
  payments:{methods:{efectivo:true,transferencia:true,mercadopago:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
  promotions:{enabled:true,version:1,campaigns:[structuredClone(HERO_FIXTURE_CAMPAIGN)]},
  delivery:{enabled:true,hours:sahtenDeliveryHours()},
  site,
 };
}
