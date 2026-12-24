/** Private card state. No background requests, storage or privileged keys. */
import { USAGE_DAY, USAGE_TIERS, usageThreshold } from '../usage-monitor/model.js';

const LABELS={
  egress_uncached:'Egress sin caché',egress_cached:'Egress con caché',
  database_size:'Tamaño de la base',storage_size:'Almacenamiento de archivos',
  disk_used:'Disco usado',api_requests:'Solicitudes registradas',api_5xx:'Errores HTTP 5xx registrados',
  edge_requests:'Solicitudes web',edge_5xx:'Respuestas web HTTP 5xx',edge_response_bytes:'Transferencia a visitantes',
};
const REASONS={not_configured:'Fuente sin configurar',unavailable:'Sin medición verificable'};
const group=(provider)=>provider==='supabase'?'Supabase':'Cloudflare';
const dateFormat=new Intl.DateTimeFormat('es-AR',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'});
const when=value=>Number.isFinite(Date.parse(value))?dateFormat.format(new Date(value))+' UTC':'';
const format=(v,d=2)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:d}).format(v);
const qty=(value,unit)=>!Number.isFinite(value)?'No disponible':unit==='gigabyte'?format(value)+' GB':unit==='bytes'
  ? (value>=1e9?format(value/1e9)+' GB':value>=1e6?format(value/1e6)+' MB':value>=1000?format(value/1000)+' KB':format(value)+' B')
  : format(value,1);
const pct=(value)=>new Intl.NumberFormat('es-AR',{maximumFractionDigits:1}).format(value)+' %';
const status=(level)=>({0:'Dentro del límite',50:'Seguimiento ≥ 50 %',75:'Atención ≥ 75 %',90:'Alerta ≥ 90 %',100:'Límite alcanzado ≥ 100 %'}[level]??'');

export const canReadUsage=(role)=>role==='owner'||role==='admin';
export function createUsageMonitorCard({online,w=window,now=Date.now}){
  const d=w.document;
  let context=null, result=null, pending=null, problem='';
  const node=(tag,text,className)=>{const n=d.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
  const slot=()=>d.getElementById('nube-usage-monitor');
  const same=(a,b)=> !!a&&!!b&&a.client===b.client&&a.url===b.url&&a.id===b.id&&a.user===b.user&&a.role===b.role;
  function scope(){
    const conn=online.conn?.(), client=online.controller?.client, role=online.role?.();
    if(!online.enabled||!online.controller?.info()?.signedIn||!online.syncInfo?.().linked||!canReadUsage(role)||!client||!conn?.projectId||!client.auth?.user?.id)return null;
    return {client,url:conn.url,id:conn.projectId,user:client.auth.user.id,role};
  }
  const isExpired=()=>Number.isFinite(Date.parse(result?.expiresAt))&&Date.parse(result.expiresAt)<=now();
  function sync(){
    const next=scope();
    if(!same(context,next)){
      context=next;result=null;pending=null;problem='';
    }
    // Expired authentication never shows an in-memory copy.
    if(result && Number(context?.client.auth.session?.expires_at)*1000<=now())result=null;
    if(isExpired())result=null;
    return next;
  }
  function metricCard(m,provider){
    const box=node('div',null,'usage-metric');
    const title=LABELS[m.id]||'Uso';
    box.append(node('dt',title+(m.scope==='organization'?' · organización':'')));
    const amount=node('dd',qty(m.value,m.unit),'usage-value');
    box.append(amount);
    if(m.value==null){
      box.append(node('dd',REASONS[m.reason]||REASONS.unavailable,'usage-meta'));
      return box;
    }
    const checked=usageThreshold(m.value,m.limit?.value);
    if(checked.percent!=null){
      const p=node('progress');
      p.value=Math.min(100,checked.percent);p.max=100;p.setAttribute('aria-label',title+' · '+pct(checked.percent));
      p.setAttribute('data-level',String(checked.level));
      const grouped=node('dd',null,'usage-quota');grouped.append(p,node('span',pct(checked.percent)+' · '+status(checked.level),'usage-percent'));
      box.append(grouped,node('dd',qty(m.limit.value,m.unit)+' · '+m.limit.source,'usage-meta'));
    }
    if(m.projection && Number.isFinite(m.projection.value)){
      const measure=usageThreshold(m.projection.value,m.limit?.value);
      box.append(node('dd','Proyección lineal al cierre: '+qty(m.projection.value,m.unit)+(measure.percent!=null?' · '+pct(measure.percent):'')+' · '+when(m.projection.end),'usage-projection'));
    }
    const timeframe=m.window ? when(m.window.start)+' → '+when(m.window.end) : m.asOf ? when(m.asOf) : '';
    const scopeName=m.scope==='hostname'?m.scopeLabel:m.scope==='organization'?'Organización':'Proyecto';
    const how=m.meaning==='latest_sample'?'Última muestra':m.meaning==='max'?'Pico de la ventana':m.aggregation==='sum'?'Acumulado':'';
    box.append(node('dd',[m.source,scopeName,how,timeframe].filter(Boolean).join(' · '),'usage-meta'));
    return box;
  }
  function render(){
    const host=slot();if(!host)return;
    const active=sync();
    host.replaceChildren();
    if(!active)return;
    const card=node('section',null,'card usage-monitor');
    const head=node('div',null,'usage-heading');
    head.append(node('h3','Monitoreo preventivo'));
    const refresh=node('button',pending?'Consultando…':result?'Volver a consultar':'Consultar consumo','btn');
    refresh.type='button';refresh.disabled=!!pending;refresh.id='usage-monitor-refresh';refresh.addEventListener('click',()=>void load());
    head.append(refresh);card.append(head);
    card.append(node('p','Supabase y Cloudflare se muestran por separado. La consulta es manual; los proveedores se vuelven a consultar como máximo una vez cada 24 horas.','usage-intro'));
    const message=node('div',null,'usage-message');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
    if(problem)message.append(node('p',problem));
    if(result){
      const fresh=result.snapshot?.collectedAt, date=when(fresh);
      const isStale=result.stale||!!problem||(Number.isFinite(Date.parse(result.staleAfter))&&Date.parse(result.staleAfter)<=now());
      if(date)message.append(node('p',(isStale?'Última lectura guardada, no actual: ':'Lectura de proveedores: ')+date));
      else if(!problem)message.append(node('p','Todavía no hay una lectura guardada.'));
      if(isStale&&result.expiresAt&&fresh)message.append(node('p','El respaldo vence '+when(result.expiresAt)+'.'));
      if(result.nextRefreshAt)message.append(node('p','Próxima consulta disponible: '+when(result.nextRefreshAt)+'.'));
      if(result.state==='source_unavailable'&&!problem)message.append(node('p','Una fuente no respondió con mediciones verificables.'));
    }
    card.append(message);
    for(const provider of ['supabase','cloudflare']){
      const block=node('section',null,'usage-provider');
      block.append(node('h4',group(provider)));
      const data=result?.snapshot?.[provider];
      if(provider==='supabase'&&data?.cycle)block.append(node('p',[data.plan,'Ciclo de facturación',when(data.cycle.start)+' → '+when(data.cycle.end)].filter(Boolean).join(' · '),'usage-meta'));
      if(data?.metrics?.length){
        const table=node('dl',null,'usage-grid');
        for(const m of data.metrics)table.append(metricCard(m,provider));
        block.append(table);
      }else{
        block.append(node('p',result?'Mediciones no disponibles.':'Sin consultar.','usage-meta'));
      }
      const link=node('a',group(provider)+' · panel oficial','usage-source-link');
      link.href=provider==='supabase'&&/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.test(active.url||'')
        ? 'https://supabase.com/dashboard/project/'+new URL(active.url).hostname.split('.')[0]+'/reports'
        : provider==='supabase'?'https://supabase.com/dashboard':'https://dash.cloudflare.com/';
      link.target='_blank';link.rel='noopener noreferrer';block.append(link);
      card.append(block);
    }
    const footer=node('p','Umbrales: '+USAGE_TIERS.join(' / ')+' %. Solo se comparan cifras con una cuota del mismo alcance y unidad. La proyección usa el ritmo medio del ciclo tras tres días como mínimo; no es un cargo ni una garantía.','usage-intro');
    card.append(footer);host.append(card);
  }
  async function load(){
    const active=sync();if(!active||pending||w.currentPanel!=='nube')return;
    problem='';
    const self={};pending=self;render();
    try{
      const token=await active.client.auth.token();
      if(!token)throw Object.assign(new Error(),{status:401});
      const r=await active.client.raw('/functions/v1/sahten-usage-monitor?project='+encodeURIComponent(active.id),{token});
      if(!same(sync(),active)||pending!==self)return;
      if(!r||!Object.hasOwn(r,'snapshot'))throw new Error();
      result=r;
    }catch(e){
      if(!same(sync(),active)||pending!==self)return;
      if([401,403].includes(e.status)){
        result=null;problem='No se pudo validar el acceso a las métricas.';
      }else if(e.status===402){
        problem='Supabase restringió el acceso por cuota. Revisá el panel oficial; no hay una lectura nueva.';
      }else if(e.status===404||e.code==='usage_not_configured'){
        result=null;problem='El monitor todavía no está configurado en este proyecto.';
      }else problem='No se pudo consultar el monitor. Revisá tu conexión o los paneles oficiales.';
    }finally{
      if(pending===self){
        pending=null;render();slot()?.querySelector('#usage-monitor-refresh')?.focus();
      }
    }
  }
  return {render,load};
}
