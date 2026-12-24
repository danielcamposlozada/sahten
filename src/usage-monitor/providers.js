import { metricIds, positiveNumber, usageProjection, usageThreshold, USAGE_DAY } from './model.js';
const SB = 'https://api.supabase.com';
const CF = 'https://api.cloudflare.com/client/v4/graphql';
const LOG_SQL = "select count() as requests, countIf(toInt32OrZero(log_attributes['response.status_code']) between 500 and 599) as errors, countIf(toInt32OrZero(log_attributes['response.status_code']) between 100 and 599) as classified from logs where source = 'edge_logs' limit 1";
const CF_QUERY = `query SahtenUsage($zone: string!, $traffic: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject, $failures: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject) {
  viewer { zones(filter: {zoneTag: $zone}) {
    all: httpRequestsAdaptiveGroups(limit: 1, filter: $traffic) { count sum { edgeResponseBytes } }
    failed: httpRequestsAdaptiveGroups(limit: 1, filter: $failures) { count }
  } }
}`;
const METER_SPECS = {
  egress_uncached: ['egress', 'uncached'],
  egress_cached: ['egress', 'cached'],
  database_size: ['database_size', null],
  storage_size: ['storage_size', null],
};
const dateRange = (start, end) => Number.isFinite(Date.parse(start)) && Date.parse(end) > Date.parse(start) ? { start, end } : null;
const asISO = t => new Date(t).toISOString();
const noRecord = (id, reason) => ({ id, value: null, reason });
const unavailable = (group, reason) => metricIds[group].map(id => noRecord(id,reason));
function vendorTime(value, latest) {
  return Number.isFinite(Date.parse(value)) && Date.parse(value) <= latest ? value : null;
}
function safeFetch(fetchImpl, url, key, options={}) {
  const headers = { Accept: 'application/json', ...(key ? { Authorization: 'Bearer '+key } : {}), ...options.headers };
  return fetchImpl(url, { ...options, headers, redirect: 'error', signal: AbortSignal.timeout(6000) }).then(async r => {
    if (!r.ok) return null;
    const payload = await r.json();
    return payload && !payload.error && !payload.errors?.length ? payload : null;
  }).catch(()=>null);
}
function billingContract(billing, now) {
  const a=billing?.data?.attributes;
  const cycle=dateRange(a?.billing_cycle?.start,a?.billing_cycle?.end);
  return cycle && Date.parse(cycle.start)<=now && now<Date.parse(cycle.end) && Date.parse(cycle.end)-Date.parse(cycle.start)<=60*USAGE_DAY
    ? { cycle, plan: typeof a?.plan?.name==='string'? a.plan.name.slice(0,32):null, rates: Array.isArray(a.rates)?a.rates:[] }
    : {cycle:null,plan:null,rates:[]};
}
function includedRate(rates,meter,variant,cycle,catalog) {
  // Unit-hour rates and instantaneous sizes aren't a like-for-like billing comparison.
  if(meter!=='egress' || catalog?.kind!=='counter' || catalog.cycle_aggregation!=='sum' ||
     catalog.display_aggregation!=='sum' || catalog.cycle_display_unit!==null ||
     !['byte','gigabyte'].includes(catalog.unit)) return null;
  const candidates=rates.filter(r=>r?.meter===meter && (r.variant??null)===variant && ['organization','project'].includes(r.included?.scope)
    && (r.effective_to===null || Date.parse(r.effective_to)>Date.parse(cycle.start)));
  // An overlapping or mid-cycle rate must not be used for the whole cycle.

  if(candidates.length!==1) return null;
  const r=candidates[0], value=positiveNumber(r.included.quantity);
  if((r.effective_from!=null && !(Date.parse(r.effective_from)<=Date.parse(cycle.start))) ||
     (r.effective_to!==null && !(Date.parse(r.effective_to)>=Date.parse(cycle.end)))) return null;
  const divisor=catalog.unit==='byte'?{B:1,GB:1e9}[catalog.display_unit]:{GB:1}[catalog.display_unit];
  if(!divisor || catalog.display_divisor!==divisor || r.unit?.name!==catalog.display_unit ||
     r.unit?.base_units!==divisor) return null;
  // Contract quantities are already in base units; never multiply by base_units.
  return value>0 ? { value, scope:r.included.scope, source:'Supabase · cuota incluida del plan' } : null;
}
function meterReading(result, meter, variant) {
  if (result?.data?.id!==meter) return null;
  const a=result.data.attributes;
  const window=dateRange(a?.start_at,a?.end_at);
  if(!a || !window || !['sum','max','last'].includes(a.aggregation)) return null;
  const value=positiveNumber(variant ? a.summary?.variants?.find(v=>v.variant===variant)?.quantity : a.summary?.quantity);
  // An omitted variant is unknown, not zero.
  return value===null ? null : {value, window, aggregation:a.aggregation};
}
const withLimit=(record,limit,cycle)=> {
  const { percent, level }=usageThreshold(record.value, limit?.value);
  const projection = record.id.startsWith('egress_') && record.aggregation==='sum' ? usageProjection(record.value,record.window,cycle) : null;
  const projectionLevel=usageThreshold(projection?.value,limit?.value).level;
  return {...record, ...(limit ? {limit, percent, level} : {}), ...(projection ? {projection:{...projection,level:projectionLevel}} : {})};
};
function logReading(result) {
  if(!Array.isArray(result?.result)||result.result.length!==1)return null;
  const n=x=>typeof x==='string'&&/^\d+$/.test(x) && Number.isSafeInteger(Number(x))?Number(x):positiveNumber(x);
  let {requests,errors,classified}=result.result[0]??{};
  requests=n(requests); errors=n(errors); classified=n(classified);
  return requests!==null?{requests, errors: requests>0 && classified===requests && errors!==null && errors<=requests ? errors:null}:null;
}
async function collectSupabase(config, now, get) {
  const ref=config.projectRef, org=config.orgSlug, key=config.managementToken;
  if(!ref || !key) return { metrics:unavailable('supabase','not_configured'),cycle:null,plan:null };
  const at=Math.floor(now / 3600000)*3600000;
  const recent={start:asISO(at-USAGE_DAY),end:asISO(at)};
  const base=SB+'/v1/projects/'+encodeURIComponent(ref);
  const qs=new URLSearchParams({sql:LOG_SQL,iso_timestamp_start:recent.start,iso_timestamp_end:recent.end});
  const orgBase=org ? SB+'/v2/organizations/'+encodeURIComponent(org) : null;
  const [subscription,catalog,logs,disk]=await Promise.all([
    orgBase ? get(orgBase+'/billing/subscription',key) : null,
    orgBase ? get(SB+'/v2/public/usage-meter-catalog',key) : null,
    config.includeLogs ? get(base+'/analytics/endpoints/logs?'+qs,key) : null,
    get(base+'/config/disk/util',key),
  ]);
  const {cycle,plan,rates}=billingContract(subscription,now);
  const meterLookup=new Map((Array.isArray(catalog?.data)?catalog.data:[]).map(x=>[x.id,x.attributes]));
  const start=cycle?.start ?? asISO(at-7*USAGE_DAY);
  const end=asISO(at);
  const commonWindow=dateRange(start,end);
  const readMeter=(meter,organization)=> {
    if(!orgBase||!commonWindow||!/^(byte|gigabyte)$/i.test(meterLookup.get(meter)?.unit??''))return null;
    const params=new URLSearchParams({start_at:start,end_at:end});
    if(!organization) params.set('project_refs',ref);
    return get(orgBase+'/usage/meters/'+meter+'?'+params,key);
  };
  const ids=[...new Set(Object.values(METER_SPECS).map(([meter])=>meter))];
  const pairs=await Promise.all(ids.map(async m=>[m, await Promise.all([readMeter(m,false), config.includeOrganization && cycle ? readMeter(m,true):null])]));
  const answers=Object.fromEntries(pairs);
  const metrics=[];
  for(const [id,[meter,variant]] of Object.entries(METER_SPECS)) {
    const [own,across]=answers[meter];
    const record=(reading,scope)=>({id,...reading,scope,unit:meterLookup.get(meter)?.unit==='gigabyte'?'gigabyte':'bytes',source:'Supabase · Management API',meaning:reading.aggregation==='last'?'latest_sample':reading.aggregation});
    const project=meterReading(own,meter,variant);
    const validBillingWindow=cycle && commonWindow && Date.parse(commonWindow.start)%3600000===0;
    const comparable=r=>validBillingWindow && r?.aggregation==='sum' && Date.parse(r?.window?.start)===Date.parse(commonWindow.start) && Date.parse(r?.window?.end)===Date.parse(commonWindow.end);
    const limit=validBillingWindow ? includedRate(rates,meter,variant,cycle,meterLookup.get(meter)) : null;
    if(project) metrics.push(withLimit(record(project,'project'),limit?.scope==='project' && comparable(project)?limit:null,comparable(project)&&limit?.scope==='project'?cycle:null));
    else metrics.push(noRecord(id,orgBase?'unavailable':'not_configured'));
    const whole=meterReading(across,meter,variant);
    if(whole && config.includeOrganization && limit?.scope==='organization' && comparable(whole)){
      metrics.push(withLimit(record(whole,'organization'),limit,cycle));
    }
  }
  const diskAt=vendorTime(disk?.timestamp,now);
  const used=positiveNumber(disk?.metrics?.fs_used_bytes), size=positiveNumber(disk?.metrics?.fs_size_bytes);
  // Provisioned disk is different from database logical size / plan quota.
  if(diskAt&&used!==null&&size>0) metrics.push(withLimit({id:'disk_used',value:used,scope:'project',unit:'bytes',asOf:diskAt,source:'Supabase · utilización del disco'}, { value:size,scope:'project',source:'Capacidad del disco asignado' },null));
  else metrics.push(noRecord('disk_used','unavailable'));
  const counts=logReading(logs);
  for(const [id,field] of [['api_requests','requests'],['api_5xx','errors']]){
    if(counts?.[field]!=null) metrics.push({id,value:counts[field],unit:'count',scope:'project',window:recent,source:'Supabase · eventos del API Gateway registrados'});
    else metrics.push(noRecord(id,config.includeLogs?'unavailable':'not_configured'));
  }
  return {metrics,cycle,plan};
}
async function collectCloudflare(config, now, get) {
  if(!config.cloudflareToken||!config.cloudflareZone||!config.cloudflareHost) return {metrics:unavailable('cloudflare','not_configured')};
  const at=Math.floor(now/60000)*60000;
  const window={start:asISO(at-USAGE_DAY),end:asISO(at)};
  const traffic={datetime_geq:window.start,datetime_lt:window.end,requestSource:'eyeball',clientRequestHTTPHost:config.cloudflareHost};
  const query=JSON.stringify({query:CF_QUERY,variables:{zone:config.cloudflareZone,traffic,failures:{...traffic,edgeResponseStatus_geq:500,edgeResponseStatus_lt:600}}});
  const payload=await get(CF, config.cloudflareToken,{method:'POST',headers:{'Content-Type':'application/json'},body:query});
  const zone=payload?.data?.viewer?.zones;
  if(!Array.isArray(zone)||zone.length!==1)return {metrics:unavailable('cloudflare','unavailable')};
  const all=zone[0]?.all, failed=zone[0]?.failed;
  const requestCount=all?.length===1?positiveNumber(all[0]?.count):null;
  // Don't mistake inaccessible datasets or no traffic returned as verified zero.
  const values=[requestCount, requestCount !== null && failed?.length===0?0:failed?.length===1?positiveNumber(failed[0]?.count):null, all?.length===1?positiveNumber(all[0]?.sum?.edgeResponseBytes):null];
  return {metrics:metricIds.cloudflare.map((id,i)=>values[i]===null?noRecord(id,'unavailable'):({
    id,value:values[i],unit:i===2?'bytes':'count',scope:'hostname',scopeLabel:config.cloudflareHost,window,
    source:'Cloudflare · HTTP Analytics (muestreo adaptativo)',sampled:true,
  }))};
}
export async function collectUsage(config, {fetchImpl=fetch,now=Date.now()}={}) {
  const get=(...args)=>safeFetch(fetchImpl,...args);
  const [supabase,cloudflare]=await Promise.all([collectSupabase(config,now,get),collectCloudflare(config,now,get)]);
  return {schema:1,collectedAt:asISO(now),supabase,cloudflare};
}
export const providerInternals={billingContract,includedRate,meterReading,logReading};
