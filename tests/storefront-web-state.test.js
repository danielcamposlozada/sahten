import {describe,it,expect,vi} from 'vitest';
import {createStoreWebReader,createOptionalWhatsAppGate,createStoreWebFeed,webRevisionAreas,webRevisionProjection,buildOptionalWhatsAppMessage} from '../src/online/web-state.js';
const response=(body,status=200)=>({ok:status===200,status,json:async()=>body});
const revision=(n=1)=>({mode:'revision',revisions:{revision:n,catalog_revision:n,availability_revision:n,service_revision:n,promotions_revision:n,checkout_revision:n}});
describe('public storefront signal',()=>{
 it('uses scalar fallback only if migration is absent, not if quota or auth is unavailable',async()=>{
  const request=vi.fn().mockResolvedValueOnce(response({},404)).mockResolvedValueOnce(response([{updated_at:'2026-12-23',whatsapp_enabled:true}])).mockResolvedValueOnce(response({},402));
  const reader=createStoreWebReader({request,url:'https://test.example',storeId:'abc'});
  expect(await reader.state()).toMatchObject({mode:'legacy',whatsappEnabled:true});
  expect(decodeURIComponent(request.mock.calls[1][0])).toContain('select=updated_at,whatsapp_enabled:json->config->whatsappOrdersEnabled');
  await expect(reader.state()).rejects.toMatchObject({status:402});expect(request).toHaveBeenCalledTimes(3);
 });
 it('keeps missing/invalid flag off',async()=>{
  const request=vi.fn().mockResolvedValue(response({enabled:'true'}));
  expect(await createStoreWebReader({request,url:'https://test.example',storeId:'abc'}).whatsapp()).toBe(false);
 });
 it('fails closed on 402 and suppresses reads for five minutes',async()=>{
  let now=0;const read=vi.fn().mockResolvedValueOnce(true).mockRejectedValueOnce({status:402});
  const gate=createOptionalWhatsAppGate({read,now:()=>now});
  expect(gate.enabled()).toBe(false);expect(await gate.refresh()).toBe(true);
  expect(await gate.refresh(true)).toBe(false);now=120000;expect(await gate.refresh(true)).toBe(false);expect(read).toHaveBeenCalledTimes(2);
 });
 it('does not accept a pending stale flag following a live invalidation',async()=>{
  let resolve;const gate=createOptionalWhatsAppGate({read:()=>new Promise(r=>resolve=r)});
  const p=gate.refresh();gate.invalidate();resolve(true);expect(await p).toBe(false);expect(gate.enabled()).toBe(false);
 });
 it('projects only the changed area',()=>{
  const previous=revision(),next=revision();next.revisions.service_revision=2;
  expect(webRevisionAreas(previous,next)).toEqual(['service_revision']);
  expect(webRevisionProjection(['service_revision'])).toBe('store:json->store,delivery:json->delivery');
 });
 it('does not fetch catalog on unchanged revisions and applies changed area',async()=>{
  let state=revision();const apply=vi.fn().mockResolvedValue(true),readState=vi.fn(async()=>state);
  const feed=createStoreWebFeed({readState,apply,visible:()=>true});
  await feed.refresh(true);await feed.refresh(true);expect(apply).toHaveBeenCalledTimes(1);
  state={mode:'revision',revisions:{...state.revisions,checkout_revision:2}};await feed.refresh(true);
  expect(apply.mock.calls[1][1]).toEqual(['checkout_revision']);feed.stop();
 });
 it('keeps full details in an unconfirmed WhatsApp request',()=>{
  const msg=buildOptionalWhatsAppMessage({customerName:'Cliente',customerPhone:'111',items:[{name:'Kibbe',qty:2,unitPrice:1000,lineTotal:2000}],subtotal:2000,shipping:1500,total:3500,source:'delivery',address:'Calle 123',addressFloor:'1',addressApartment:'B',deliveryReference:'Timbre',paymentMethod:'efectivo',cashTendered:5000,notes:'Sin cebolla'});
  expect(msg).toContain('2 × Kibbe ($1.000 c/u)');expect(msg).toContain('Piso 1 · Depto B');expect(msg).toContain('Vuelto estimado: $1.500');expect(msg).toContain('Total estimado');expect(msg).not.toContain('#');
 });
});
