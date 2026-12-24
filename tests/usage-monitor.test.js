// @vitest-environment jsdom
import { describe,expect,it,vi } from 'vitest';
import {usageProjection,usageThreshold} from '../src/usage-monitor/model.js';
import {collectUsage} from '../src/usage-monitor/providers.js';
import {usageMonitorHandler,usageCacheScope} from '../src/usage-monitor/server.js';
import {createOnlineUi} from '../src/online/ui.js';

const id='aabbccdd-0000-4000-9000-012345678901';
const foreign='aabbccdd-0000-4000-9000-012345678902';
const now=Date.parse('2026-12-11T12:00:00Z');
const body=(r)=>r.json();
const reply=(value,status=200)=>new Response(JSON.stringify(value),{status});
const cycle={start:'2026-12-01T00:00:00Z',end:'2027-01-01T00:00:00Z'};
const SB='https://example.supabase.co',SBKey='server-management-token',CFKey='server-analytics-token',roleKey='server-role-token';
const config={enabled:true,url:SB,anonKey:'public-key',serviceKey:roleKey,projectId:id,projectRef:'abcdefghijklmnopqrst',orgSlug:'my-org',managementToken:SBKey,includeLogs:true,includeOrganization:true,cloudflareToken:CFKey,cloudflareZone:'test-zone',cloudflareHost:'sahten.example'};
const result={schema:1,collectedAt:new Date(now).toISOString(),supabase:{metrics:[{id:'egress_uncached',value:500,unit:'bytes',source:'Medición fixture',scope:'project',limit:{value:1000,source:'Cuota fixture'}}]},cloudflare:{metrics:[]}};
function providerFixture({only=false,rate={},catalog={},aggregation='sum'}={}){
  return vi.fn(async (path,opts)=>{
    const u=new URL(path), name=u.pathname.split('/').at(-1);
    if(u.hostname==='api.cloudflare.com'){
      expect(opts.headers.Authorization).toBe('Bearer '+CFKey);
      const p=JSON.parse(opts.body);
      expect(p.variables.traffic.clientRequestHTTPHost).toBe('sahten.example');
      expect(p.variables.failures.edgeResponseStatus_geq).toBe(500);
      return reply({data:{viewer:{zones:[{all:[{count:42,sum:{edgeResponseBytes:12000}}],failed:[]}]}}});
    }
    expect(opts.headers.Authorization).toBe('Bearer '+SBKey);
    if(name==='subscription')return reply({data:{attributes:{billing_cycle:cycle,plan:{name:'Free'},rates:[
      {meter:'egress',variant:'uncached',included:{quantity:5000,scope:'organization'},unit:{name:'GB',base_units:1e9},effective_to:null,...rate},
      {meter:'database_size',variant:null,included:{quantity:1000,scope:'project'},effective_to:null},
    ]}}});
    if(name==='usage-meter-catalog')return reply({data:['egress','database_size','storage_size'].map(id=>({id,attributes:{unit:id==='storage_size'?'unknown':id==='database_size'?'gigabyte':'byte',...(id==='egress'?{kind:'counter',cycle_display_unit:null,cycle_aggregation:'sum',display_aggregation:'sum',display_unit:'GB',display_divisor:1e9,...catalog}:{})}}))});
    if(name==='logs'){
      expect(u.searchParams.get('sql')).toContain('countIf');
      expect(u.searchParams.get('iso_timestamp_end')).toBe('2026-12-11T12:00:00.000Z');
      return reply({result:[{requests:'100',classified:'100',errors:'5'}],error:null});
    }
    if(name==='util')return reply({timestamp:'2026-12-11T11:57:00Z',metrics:{fs_used_bytes:90,fs_size_bytes:100}});
    if(name==='storage_size')throw new Error('Meter with unknown units must not be queried');
    if(only) expect(u.searchParams.get('project_refs')).toBe(config.projectRef);
    const project=u.searchParams.has('project_refs');
    return reply({data:{id:name,attributes:{start_at:cycle.start,end_at:'2026-12-11T12:00:00Z',aggregation:name==='egress'?aggregation:'last',summary:{
      quantity:500, variants:name==='egress'?[{variant:'uncached',quantity:project?1000:3750}]:[],
    }}}});
  });
}

describe('usage standardization',()=>{
  it.each([[49,0],[50,50],[74.999,50],[75,75],[90,90],[100,100],[110,100]])('triggers threshold for %s', (v,expected)=>expect(usageThreshold(v,100).level).toBe(expected));
  it('does not guess missing limits or extrapolate incomplete or short windows',()=>{
    expect(usageThreshold(0,0).percent).toBeNull();
    expect(usageProjection(80,{start:cycle.start,end:'2026-12-03T00:00:00Z'},cycle)).toBeNull();
    expect(usageProjection(80,{start:'2026-12-03T00:00:00Z',end:'2026-12-10T00:00:00Z'},cycle)).toBeNull();
    expect(usageProjection(80,{start:cycle.start,end:'2026-12-11T00:00:00Z'},cycle)).toMatchObject({value:248,end:cycle.end});
  });
  it('uses actual limits in base units, never mixes scopes, separates cache and providers',async()=>{
    const value=await collectUsage(config,{now,fetchImpl:providerFixture()});
    const metrics=value.supabase.metrics;
    expect(metrics.find(m=>m.id==='egress_uncached'&&m.scope==='project')).not.toHaveProperty('limit');
    expect(metrics.find(m=>m.id==='egress_uncached'&&m.scope==='organization')).toMatchObject({value:3750,limit:{value:5000},level:75,projection:{level:100}});
    expect(metrics.find(m=>m.id==='egress_cached').value).toBeNull();
    expect(metrics.find(m=>m.id==='storage_size').value).toBeNull();
    expect(metrics.find(m=>m.id==='database_size')).toMatchObject({value:500,unit:'gigabyte'});
    expect(metrics.find(m=>m.id==='database_size')).not.toHaveProperty('projection');
    expect(metrics.find(m=>m.id==='database_size')).not.toHaveProperty('limit');
    expect(metrics.find(m=>m.id==='disk_used')).toMatchObject({value:90,level:90});
    expect(metrics.find(m=>m.id==='api_5xx')).toMatchObject({value:5});
    expect(value.cloudflare.metrics).toEqual(expect.arrayContaining([expect.objectContaining({id:'edge_5xx',value:0,sampled:true})]));
  });
  it.each([
    {rate:{effective_from:'2026-12-03T00:00:00Z'}}, {rate:{effective_to:'2026-12-20T00:00:00Z'}},
    {rate:{unit:{name:'GB-hours',base_units:1e9}}}, {catalog:{cycle_aggregation:'max'}},
    {catalog:{cycle_display_unit:'GB-hours'}}, {catalog:{display_aggregation:'last'}},
    {aggregation:'last'},
  ])('suppresses thresholds for incompatible provider contracts: %j',async(opts)=>{
    const value=await collectUsage(config,{now,fetchImpl:providerFixture(opts)});
    const egress=value.supabase.metrics.filter(m=>m.id==='egress_uncached');
    expect(egress[0].value).toBe(1000);
    expect(egress).toHaveLength(1);
    expect(egress[0]).not.toHaveProperty('limit');
    expect(egress[0]).not.toHaveProperty('projection');
  });
  it('does not request or expose org-scoped usage by default',async()=>{
    const value=await collectUsage({...config,includeOrganization:false},{now,fetchImpl:providerFixture({only:true})});
    expect(value.supabase.metrics.some(m=>m.scope==='organization')).toBe(false);
  });
  it('provider exceptions are not reported as zero/successful usage',async()=>{
    const value=await collectUsage(config,{now,fetchImpl:vi.fn(async()=>reply({},403))});
    expect([...value.supabase.metrics,...value.cloudflare.metrics].every(m=>m.value===null)).toBe(true);
  });
});
function backend({role='admin',row=null,quota=false, claim=true, roleStatus=200}={}){
  let entry=row;
  return vi.fn(async(path,opts)=>{
    const u=new URL(path);
    if(u.pathname==='/auth/v1/user')return reply({id:'signed-user'},quota?402:200);
    if(u.pathname.endsWith('/project_role')){
      expect(opts.headers.Authorization).toBe('Bearer test-user-jwt');
      expect(opts.headers.apikey).toBe('public-key');
      return reply(role,roleStatus);
    }
    expect(opts.headers.Authorization).toBe('Bearer '+roleKey);
    if(u.pathname.endsWith('/sahten_claim_usage_monitor'))return reply(claim);
    if(opts.method==='PATCH'){
      entry={...entry,...JSON.parse(opts.body),last_attempt_at:new Date(now).toISOString()};
      return reply([]);
    }
    return reply(entry?[entry]:[]);
  });
}
const request=(project=id,auth=true)=>new Request('https://example.test/sahten-usage-monitor?project='+project,{headers:auth?{Authorization:'Bearer test-user-jwt'}:{}});
describe('usage server endpoint',()=>{
  it.each(['encargado','cajero','lectura',null])('blocks role %s from cache and upstream',async(role)=>{
    const f=backend({role}), collect=vi.fn();
    const r=await usageMonitorHandler(config,{fetchImpl:f,collect})(request());
    expect(r.status).toBe(403);expect(f).toHaveBeenCalledTimes(2);expect(collect).not.toHaveBeenCalled();
  });
  it('rejects unsigned and cross-project reads before privileged requests',async()=>{
    const f=backend(), handler=usageMonitorHandler(config,{fetchImpl:f});
    expect((await handler(request(id,false))).status).toBe(401);
    expect((await handler(request(foreign))).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });
  it('does not serve server cache if gateway cannot verify role',async()=>{
    const f=backend({quota:true});
    expect((await usageMonitorHandler(config,{fetchImpl:f})(request())).status).toBe(402);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it.each([401,403])('preserves authoritative role endpoint rejection status %s',async(roleStatus)=>{
    const f=backend({roleStatus}),collect=vi.fn();
    expect((await usageMonitorHandler(config,{fetchImpl:f,collect})(request())).status).toBe(roleStatus);
    expect(f).toHaveBeenCalledTimes(2);
    expect(collect).not.toHaveBeenCalled();
  });
  it('refreshes once then reads private cache, no credentials in result',async()=>{
    const f=backend(), collect=vi.fn(async()=>result),handler=usageMonitorHandler(config,{fetchImpl:f,collect,now:()=>now});
    const response=await handler(request());
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await body(response)).toMatchObject({snapshot:result,state:'updated',stale:false});
    const payload=await body(await handler(request()));
    expect(payload.state).toBe('cached');
    expect(JSON.stringify(payload)).not.toMatch(/server-.*-token|cacheScope|test-zone/);
    expect(collect).toHaveBeenCalledTimes(1);
  });
  it('keeps stale measurement with timestamps on temporary source error and honours claim loss',async()=>{
    const old=new Date(now-2*86400000).toISOString(), row={snapshot:{...result,cacheScope:usageCacheScope(config),collectedAt:old},collected_at:old,last_attempt_at:old};
    const f=backend({row}),collect=vi.fn(async()=>{throw new Error('Vendor timeout');});
    const view=await body(await usageMonitorHandler(config,{fetchImpl:f,collect,now:()=>now})(request()));
    expect(view).toMatchObject({snapshot:{collectedAt:old},stale:true,state:'source_unavailable'});
    expect(collect).toHaveBeenCalledOnce();
    collect.mockClear();
    await usageMonitorHandler(config,{fetchImpl:backend({row,claim:false}),collect,now:()=>now})(request());
    expect(collect).not.toHaveBeenCalled();
  });
  it.each([{orgSlug:'other'},{projectRef:'other'},{cloudflareZone:'other'},{cloudflareHost:'other.example'}])('does not expose a snapshot from different providers %j',async(changed)=>{
    const at=new Date(now-1000).toISOString();
    const row={snapshot:{...result,cacheScope:usageCacheScope(config)},collected_at:at,last_attempt_at:at};
    const out=await body(await usageMonitorHandler({...config,...changed},{fetchImpl:backend({row}),now:()=>now})(request()));
    expect(out).toMatchObject({snapshot:null,stale:true,expiresAt:null});
  });
  it('strips opt-out org values from an existing server cache and expires old readings',async()=>{
    const snapshot={...result,cacheScope:usageCacheScope({...config,includeOrganization:false}),supabase:{metrics:[...result.supabase.metrics,{id:'egress_uncached',scope:'organization',value:99}]}};
    const fresh=new Date(now-1000).toISOString(), old=new Date(now-8*86400000).toISOString();
    for(const at of [fresh,old]){
      const f=backend({row:{snapshot,collected_at:at,last_attempt_at:fresh}});
      const out=await body(await usageMonitorHandler({...config,includeOrganization:false},{fetchImpl:f,now:()=>now})(request()));
      if(at===fresh)expect(out.snapshot.supabase.metrics).toHaveLength(1);
      else expect(out.snapshot).toBeNull();
    }
  });
});
describe('real Nube y usuarios entry point',()=>{
  it.each([401,403])('clears metrics on status %s and renders privately, never polls, clears data on role change and retains same-session cached values for quota errors',async(deniedStatus)=>{
    vi.useFakeTimers();vi.setSystemTime(now);
    try{
      const w=window;
      w.document.body.innerHTML='<main id="panel-nube"></main>';
      w.currentPanel='nube';
      let role='admin';
      const client={auth:{user:{id:'app-user'},session:{expires_at:now/1000+1800},token:vi.fn(async()=>'test-user-jwt')},
        raw:vi.fn(async()=>({snapshot:result,expiresAt:new Date(now+86400000).toISOString(),stale:false}))};
      const online={enabled:true,controller:{client,info:()=>({signedIn:true,configured:true})},
        syncInfo:()=>({linked:true}),role:()=>role,conn:()=>({projectId:id,url:SB}),
        photoPublisher:{info:()=>({})},audit:async()=>[]};
      const ui=createOnlineUi({online,w});
      await ui.render();await vi.advanceTimersByTimeAsync(120000);
      expect(client.raw).not.toHaveBeenCalled();
      w.document.querySelector('#usage-monitor-refresh').click();await vi.advanceTimersByTimeAsync(0);
      expect(client.raw).toHaveBeenCalledTimes(1);
      expect(w.document.querySelector('#nube-usage-monitor').textContent).toContain('Egress sin caché');
      client.raw.mockRejectedValueOnce({status:402});
      w.document.querySelector('#usage-monitor-refresh').click();await vi.advanceTimersByTimeAsync(0);
      expect(w.document.querySelector('#nube-usage-monitor').textContent).toContain('Última lectura guardada, no actual');
      client.raw.mockRejectedValueOnce({status:deniedStatus});
      w.document.querySelector('#usage-monitor-refresh').click();await vi.advanceTimersByTimeAsync(0);
      const denied=w.document.querySelector('#nube-usage-monitor').textContent;
      expect(denied).toContain('No se pudo validar el acceso');
      expect(denied).not.toContain('Egress sin caché');
      expect(denied).not.toContain('Última lectura guardada');
      for(const banned of ['cajero','encargado','lectura',null]){
        role=banned;await ui.render();
        expect(w.document.querySelector('#usage-monitor-refresh')).toBeNull();
        expect(w.document.querySelector('#nube-usage-monitor').textContent).toBe('');
      }
      expect(client.raw).toHaveBeenCalledTimes(3);
    }finally{vi.useRealTimers();}
  });
});
