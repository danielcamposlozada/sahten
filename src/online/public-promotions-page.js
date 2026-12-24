import editorialStateSource from './editorial-state.js?raw';
import webStateSrc from './web-state.js?raw';
import {editorialEscape,editorialCampaignMarkup,editorialLoyaltyMarkup} from './editorial-state.js';
import {localDateParts,scheduleMatches,activeCampaigns} from '../core/promotions.js';
import {salesPaused} from '../core/sales-availability.js';
// Pages remain useful without JS; this narrow script adds current public benefit facts.
export function publicPromotionsPageScript(menu,shopHref='../pedir/'){
 if(!menu.supabase?.url||!menu.supabase?.storeId)return '';
 const source={config:menu.config,promotions:menu.promotions,payments:{methods:menu.payments?.methods,benefit:menu.payments?.benefit},products:(menu.products||[]).map(({id,name,retired,upsellOnly,salesAvailability})=>({id,name,retired,upsellOnly,salesAvailability})),supabase:menu.supabase};
 const safe=o=>JSON.stringify(o).replace(/</g,()=>String.fromCharCode(92)+'u003c');
 const helpers="const PROMOTIONS_TZ='America/Argentina/Buenos_Aires';\n"+[localDateParts,scheduleMatches,activeCampaigns,salesPaused].map(fn=>fn.toString()).join('\n')+'\n'+[editorialStateSource,webStateSrc].map(s=>s.replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'').replace(/<\/script/gi,'<\\/script')).join('\n');
 return '<script>(function(){'+helpers+'\nvar menu='+safe(source)+',href='+safe(shopHref)+',programs=[],busy=false,host=document.getElementById("page-promotions");if(!host)return;function draw(){var html=editorialCampaignMarkup(menu,new Date(),href)+editorialLoyaltyMarkup(menu,programs,href);if(host.innerHTML!==html)host.innerHTML=html;host.hidden=!html;}function apply(live){for(var key of ["products","config","payments","promotions"])if(Object.hasOwn(live,key))menu[key]=live[key];draw();}draw();var hub=getStorePublicPageFeed(menu.supabase);hub.subscribe(["catalog_revision","availability_revision","promotions_revision","checkout_revision"],apply);hub.loyalty(function(rows){programs=rows;draw();});setInterval(draw,15000);})();</script>';
}
