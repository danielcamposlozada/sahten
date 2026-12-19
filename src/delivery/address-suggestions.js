import { haversineKm, validDeliveryPoint } from '../core/delivery.js';

/** Sugerencias de calle/altura argentinas. Caché solo en memoria, sin nombres ni teléfonos. */
export function createAddressSuggestions({fetchImpl=fetch,now=()=>Date.now(),wait=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
  const base='https://apis.datos.gob.ar/georef/api/v2.0/',regions=new Map(),cache=new Map();let departments;
  // Respaldo cuando Georef no responde: OpenStreetMap (Nominatim), acotado a la zona del local y solo con altura.
  // Nominatim pide como mucho una consulta por segundo; Georef caído se saltea 5 minutos para no esperar cada vez.
  let georefDownUntil=0,lastBackup=0;
  const cancelled=()=>new DOMException('Búsqueda reemplazada','AbortError');
  async function backup(query,center,signal){
    const gap=lastBackup+1100-now();if(gap>0)await wait(gap);if(signal?.aborted)throw cancelled();lastBackup=now();
    const u=new URL('https://nominatim.openstreetmap.org/search');
    Object.entries({format:'json',addressdetails:'1',limit:'10',countrycodes:'ar','accept-language':'es',viewbox:[center.lng-0.4,center.lat+0.4,center.lng+0.4,center.lat-0.4].join(','),bounded:'1',q:query}).forEach(([k,v])=>u.searchParams.set(k,v));
    const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,8000);if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
    let j;
    try{const r=await fetchImpl(u.href,{signal:controller.signal});if(!r.ok)throw new Error(r.status===429?'El buscador está ocupado. Esperá un momento.':'No pudimos consultar las sugerencias. Probá Buscar de otra forma.');j=await r.json();}
    catch(e){if(signal?.aborted)throw cancelled();throw e.name==='AbortError'||e instanceof TypeError?new Error('No pudimos consultar las sugerencias. Probá Buscar de otra forma.'):e;}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
    return (Array.isArray(j)?j:[]).map(d=>({d,lat:Number(d.lat),lng:Number(d.lon)})).filter(({d,lat,lng})=>d?.address?.house_number&&typeof d.display_name==='string'&&validDeliveryPoint({lat,lng})).map(x=>({...x,km:haversineKm(center.lat,center.lng,x.lat,x.lng)})).filter(x=>x.km<=35).sort((a,b)=>a.km-b.km).slice(0,5).map(({d,lat,lng})=>({display_name:d.display_name,lat:String(lat),lon:String(lng),provider:'osm'}));
  }
  const normalized=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  async function get(path,signal){
    const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,6000);if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
    try{const r=await fetchImpl(base+path,{signal:controller.signal});if(!r.ok)throw new Error(r.status===429?'El buscador está ocupado. Esperá un momento.':'No pudimos consultar las sugerencias. Probá Buscar de otra forma.');return await r.json();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  async function region(center){
    const id=center.lat+':'+center.lng;if(regions.has(id))return regions.get(id);
    const task=(async()=>{
      departments??=get('departamentos?max=1000&campos=id,centroide').then(j=>j.departamentos||[]).catch(e=>{departments=null;throw e;});
      const [location,all]=await Promise.all([get('ubicacion?lat='+center.lat+'&lon='+center.lng),departments]);
      const home=location.ubicacion?.departamento?.id;if(!home)return [];
      const nearby=all.filter(d=>validDeliveryPoint({lat:d.centroide?.lat,lng:d.centroide?.lon})).map(d=>({id:d.id,km:haversineKm(center.lat,center.lng,d.centroide.lat,d.centroide.lon)})).filter(d=>d.km<=35).sort((a,b)=>a.km-b.km).slice(0,15);
      return [...new Set([home,...nearby.map(d=>d.id)])];
    })();if(regions.size>30)regions.clear();regions.set(id,task);task.catch(()=>regions.delete(id));return task;
  }
  return async function suggest(query,center,{signal}={}){
    query=String(query||'').trim();if(query.length<4||!/[a-záéíóúñ]{2}/i.test(query)||!/\d/.test(query)||!validDeliveryPoint(center))return [];
    const k=center.lat+':'+center.lng+':'+normalized(query),old=cache.get(k);if(old&&old.until>now())return old.rows;
    if(now()<georefDownUntil){const rows=await backup(query,center,signal);if(cache.size>=150)cache.clear();cache.set(k,{until:now()+5*60000,rows});return rows;}
    try{return await fromGeoref(query,center,signal,k);}
    catch(e){if(signal?.aborted)throw cancelled();georefDownUntil=now()+5*60000;const rows=await backup(query,center,signal);if(cache.size>=150)cache.clear();cache.set(k,{until:now()+5*60000,rows});return rows;}
  };
  async function fromGeoref(query,center,signal,k){
    const ids=await region(center);if(signal?.aborted)throw cancelled();if(!ids.length)return [];
    const parts=query.split(','),street=parts.shift().trim(),u=new URL(base+'direcciones');u.searchParams.set('direccion',street);u.searchParams.set('departamento',ids.join(','));u.searchParams.set('max','30');if(parts[0]?.trim())u.searchParams.set('localidad',parts[0].trim());
    const j=await get(u.href.slice(base.length),signal),terms=normalized(street.replace(/\d+/g,' ')).split(' ').filter(t=>t.length>2);
    const rows=(j.direcciones||[]).filter(d=>Number(d.altura?.valor)>0&&typeof d.ubicacion?.lat==='number'&&typeof d.ubicacion?.lon==='number'&&validDeliveryPoint({lat:d.ubicacion.lat,lng:d.ubicacion.lon})&&typeof d.nomenclatura==='string').map(d=>({display_name:d.nomenclatura,lat:String(d.ubicacion.lat),lon:String(d.ubicacion.lon),provider:'georef',score:terms.filter(t=>normalized(d.calle?.nombre).includes(t)).length,km:haversineKm(center.lat,center.lng,d.ubicacion.lat,d.ubicacion.lon)})).sort((a,b)=>b.score-a.score||a.km-b.km).slice(0,5).map(({score,km,...row})=>row);
    if(cache.size>=150)cache.clear();cache.set(k,{until:now()+5*60000,rows});return rows;
  }
}
