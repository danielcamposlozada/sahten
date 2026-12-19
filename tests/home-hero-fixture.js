// Menú de prueba para el hero rotativo de la portada (tests y vista previa local con scripts/deploy/home-preview.mjs).
// Ids y nombres de productos: registro publicado (media/sahten-editorial/product-descriptions.json).
// El contenido del sitio es el conservado del 30/10/2026. Categorías, precios, fotos y campaña son DE PRUEBA:
// todos los precios valen 1000 para que nadie los confunda con la carta real. Nada de esto se publica.
// Las campañas copian la configuración real (Supabase, 08/12/2026, después de la corrección del dueño en la app):
// calendario, anticipo, mensaje, canales y productos. El texto publicado sale siempre del menú.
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
// Fotos reales de producto (800×600, las mismas del menú publicado). No están en el repositorio: la vista previa las copia
// desde la carpeta que se le indique (scripts/deploy/home-preview.mjs) a /preview/<id>.jpg. Nunca portadas de video.
export const HERO_FIXTURE_PHOTOS=['tabla_celebrar','tabla_compartir','p1779467294622','sandwich_falafel','shawarma_pollo','p1779299917243','shawarma_carne','falafel','fatay','yabra','p1779997050112'];
// Ids del registro que no están en el catálogo vivo (08/12/2026): quedan fuera del menú de prueba, aunque una campaña los nombre.
export const HERO_FIXTURE_NOT_IN_CATALOG=['p1779997171373','arabe_clasico'];
const PHOTO=Object.fromEntries(HERO_FIXTURE_PHOTOS.map(id=>[id,'/preview/'+id+'.jpg']));

export const HERO_FIXTURE_CAMPAIGN={id:'central-tables',name:'Tablas para compartir · Fines de semana centrales',kind:'public',enabled:true,
 extraPercent:5,priority:30,channels:['online','mostrador'],schedule:{type:'central_weekends'},productIds:['tabla_compartir','tabla_celebrar'],
 advertising:{enabled:true,placement:['ticket','cart'],message:'Segundo y tercer viernes y sábado · Hasta 15% en tablas seleccionadas',advanceDays:4}};

// Segunda campaña habilitada en producción. Nombre, calendario, canales, mensaje y anticipo: configuración real leída por el
// director en Supabase (solo lectura, 08/12/2026), con los productos corregidos por el dueño.
export const HERO_FIXTURE_WEEKLY={id:'weekly-meals',name:'Lunes a miércoles · Platos seleccionados',kind:'public',enabled:true,
 extraPercent:5,priority:20,channels:['online','mostrador'],schedule:{type:'weekly',weekdays:[1,2,3]},productIds:['p1779467294622','p1779997171373','sandwich_falafel','arabe_clasico','shawarma_pollo'],
 advertising:{enabled:true,placement:['ticket','cart'],message:'Hasta 15% con efectivo o transferencia en platos seleccionados',advanceDays:4}};

export function heroFixtureMenu(){
 const site=buildSite({...structuredClone(conserved),enabled:true,orderPage:true},{historia:true,familia:true});
 site.seo.url='https://sahten.online/';
 const products=Object.entries(registry).filter(([id])=>!HERO_FIXTURE_NOT_IN_CATALOG.includes(id)).map(([id,p])=>({id,name:p.name,category:(CATEGORY.find(([re])=>re.test(id))||[,'Entradas'])[1],price:1000,...(PHOTO[id]?{image:PHOTO[id]}:{})}));
 return {
  store:{name:'Sahten',address:'General Julio Argentino Roca 1489, Vicente López',whatsapp:'5491123937295',openingHours:sahtenOpeningHours(),currency:{symbol:'$',locale:'es-AR'}},
  config:{enabled:true},products,
  payments:{methods:{efectivo:true,transferencia:true,mercadopago:true},benefit:{enabled:true,percent:10,channels:{online:true}}},
  promotions:{enabled:true,version:1,campaigns:[structuredClone(HERO_FIXTURE_CAMPAIGN),structuredClone(HERO_FIXTURE_WEEKLY)]},
  delivery:{enabled:true,hours:sahtenDeliveryHours()},
  site,
 };
}
