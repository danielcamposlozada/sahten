import {it,expect,vi} from 'vitest';
import {sahtenDeliveryPolicy,SAHTEN_CENTER} from '../src/delivery/preset.js';
import {deliveryQuote,deliverySnapshot,haversineKm} from '../src/core/delivery.js';
import {circlePoints} from '../src/delivery/geometry.js';
import {routeOrStraightLine,straightLineRoute} from '../src/delivery/routing.js';
import {createDeliveryRepository} from '../src/delivery/repository.js';
const policy=()=>({...sahtenDeliveryPolicy(),hours:{...sahtenDeliveryPolicy().hours,enabled:false},active:true,promotionsEnabled:true});
const point=km=>({lat:circlePoints(SAHTEN_CENTER,km)[0][0],lng:circlePoints(SAHTEN_CENTER,km)[0][1]});
const origin={lat:SAHTEN_CENTER.lat,lng:SAHTEN_CENTER.lng};
const orsOk=(d,meters)=>vi.fn(async()=>Response.json({features:[{properties:{summary:{distance:meters,duration:300}},geometry:{coordinates:[[origin.lng,origin.lat],[d.lng,d.lat]]}}]}));

it('si el recorrido por calle responde, se usa ese y no la línea recta',async()=>{
 const d=point(3);const r=await routeOrStraightLine(origin,d,{key:'k'.repeat(30),fetchImpl:orsOk(d,4200)});
 expect(r.provider).toBe('openrouteservice');expect(r.distanceMeters).toBe(4200);
});
it('si el servicio de recorridos falla (red, 503, cuota o sin clave), cotiza por línea recta con la zona que corresponde',async()=>{
 const d=point(3);
 for(const fetchImpl of [vi.fn(async()=>{throw new TypeError('Failed to fetch');}),vi.fn(async()=>new Response('',{status:503})),vi.fn(async()=>new Response('',{status:429}))]){
  const r=await routeOrStraightLine(origin,d,{key:'k'.repeat(30),fetchImpl});
  expect(r).toMatchObject({provider:'linea-recta',estimated:true});
  expect(Math.abs(r.distanceMeters/1000-haversineKm(origin.lat,origin.lng,d.lat,d.lng))).toBeLessThan(.002);
  const q=deliveryQuote(policy(),d,50000,{route:r});
  expect(q.status).not.toBe('route_unverified');expect(q.ok).toBe(true);expect(q.zone.name).toBe('Zona 2');
  expect(deliverySnapshot(q,r).provider).toBe('linea-recta');
 }
 const sinClave=await routeOrStraightLine(origin,d,{key:null,fetchImpl:vi.fn()});expect(sinClave.provider).toBe('linea-recta');
});
it('la línea recta no salva un destino fuera de cobertura',async()=>{
 const d=point(9);const r=straightLineRoute(origin,d);
 expect(deliveryQuote(policy(),d,50000,{route:r}).status).toBe('out_of_coverage');
});
it('el recorrido por calle espera como mucho 5 segundos antes de pasar a línea recta',async()=>{
 const d=point(3);let signal;const fetchImpl=vi.fn(async(u,o)=>{signal=o.signal;return new Promise((_,rej)=>o.signal.addEventListener('abort',()=>rej(o.signal.reason)));});
 vi.useFakeTimers();try{const p=routeOrStraightLine(origin,d,{key:'k'.repeat(30),fetchImpl});await vi.advanceTimersByTimeAsync(5100);const r=await p;expect(r.provider).toBe('linea-recta');expect(signal.aborted).toBe(true);}finally{vi.useRealTimers();}
});
it('el servidor no guarda en caché la línea recta: la siguiente consulta vuelve a probar el recorrido',async()=>{
 const d=point(3);let ors=0;
 const fetchImpl=vi.fn(async(url,o)=>{url=String(url);
  if(url.includes('sahten_delivery_backend')){const {action}=JSON.parse(o.body);return Response.json(action==='provider'?{key:'k'.repeat(30),updated_at:'x'}:true);}
  if(url.includes('openrouteservice')){ors++;return new Response('',{status:503});}
  throw Error('Sin red: '+url);});
 const repo=createDeliveryRepository({url:'https://db.test',serviceKey:'s',anonKey:'a',fetchImpl});
 expect((await repo.resolveRoute('sid',origin,d)).provider).toBe('linea-recta');
 expect((await repo.resolveRoute('sid',origin,d)).provider).toBe('linea-recta');expect(ors).toBe(2);
 await expect(repo.resolveRoute('sid',origin,point(9))).rejects.toThrow('routing_invalid_coordinates');
});
