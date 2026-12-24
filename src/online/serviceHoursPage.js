import { seoServiceSchedule, seoValidServiceWeek, seoServiceHoursText, seoServiceSchema } from './seo.js';
import deliverySrc from '../core/delivery.js?raw';
import serviceHoursSrc from '../core/service-hours.js?raw';
import webStateSrc from './web-state.js?raw';

const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
// El indicador de horario reutiliza el mismo cálculo que la tienda. Se incrusta el fuente (no toString)
// para que los nombres sobrevivan a la minificación del build de la app.
const plain = src => src.replace(/^import[^\n]*\n/gm, '').replace(/^export\s+/gm, '').replace(/<\/script/gi, '<\\/script');
/** Las páginas informativas solo descargan los calendarios públicos, nunca el catálogo completo. */
export function serviceHoursPageScript(menu) {
  const s = menu.supabase;
  if (!s?.url || !s?.storeId || !s?.anonKey) return '';
  const config = {url:s.url,storeId:s.storeId,anonKey:s.anonKey};
  const snapshot = {store:{openingHours:menu.store?.openingHours},delivery:{hours:menu.delivery?.hours??menu.delivery?.deliveryV2?.hours},site:{delivery:{hours:menu.site?.delivery?.hours}}};
  const helpers = [seoServiceSchedule,seoValidServiceWeek,seoServiceHoursText,seoServiceSchema].map(fn=>fn.toString()).join('\n')+'\n'+plain(deliverySrc)+'\n'+plain(serviceHoursSrc)+'\n'+plain(webStateSrc);
  return `<script data-sahten-live-hours>\n(function(){\n${helpers}\nvar cfg=${json(config)}, menu=${json(snapshot)}, busy=false;
// Estado del local en el encabezado: solo con calendario de apertura válido; nunca «abierto» por defecto.
function paintStatus(){
 var item=null;try{item=serviceHoursIndicator(menu,Date.now()).opening;}catch(e){item=null;}
 document.querySelectorAll('[data-service-status]').forEach(function(el){var text=item?item.text:'';if(el.textContent!==text)el.textContent=text;el.dataset.state=item?item.state:'';el.hidden=!text;});
}
function applyHours(row){
 if(row.store&&Object.hasOwn(row.store,'openingHours'))menu.store.openingHours=row.store.openingHours;
 if(row.delivery)menu.delivery.hours=row.delivery.hours??row.delivery.deliveryV2?.hours;
 document.querySelectorAll('[data-service-hours]').forEach(function(el){var text=seoServiceHoursText(menu,el.dataset.serviceHours);el.textContent=text;var block=el.closest('[data-service-hours-block]');if(block)block.hidden=!text;});
 var tag=document.getElementById('restaurant-schema');if(tag){var data=JSON.parse(tag.textContent);delete data.openingHours;delete data.specialOpeningHoursSpecification;Object.assign(data,seoServiceSchema(menu));tag.textContent=JSON.stringify(data);}
 paintStatus();
}
if(document.getElementById('catalog-service-status')||!document.querySelector('[data-service-status],[data-service-hours],#restaurant-schema'))return;
paintStatus();getStorePublicPageFeed(cfg).subscribe(['service_revision'],applyHours);
setInterval(paintStatus,15000);window.addEventListener('focus',paintStatus);document.addEventListener('visibilitychange',paintStatus);
})();\n</script>`;
}
