import {beforeAll,it,expect,vi} from 'vitest';
import {buildTestBundle,openApp,loadRawDemo} from './app-harness.js';
beforeAll(()=>buildTestBundle(),120000);
it('Ajustes del menú: switch solo confirma después de escribir y leer, 402 no muestra éxito',async()=>{
 const {window:w}=await openApp();try{
  loadRawDemo(w);const online=w.SAHTEN.online;const c=online.controller;
  // The legacy app owns this UI; synthetic controller and state isolate production.
  let state={enabled:false,revision:0};const client={};
  Object.defineProperty(c,'client',{get:()=>client});
  vi.spyOn(c,'info').mockReturnValue({signedIn:true,configured:true,mode:'conectado',storeId:'test'});
  w.eval("SAHTEN_SUPABASE.storeId='test'");online.setRole('owner');
  vi.spyOn(c,'readWhatsAppOrderState').mockImplementation(async()=>state);
  let release;const setter=vi.spyOn(c,'setWhatsAppOrderState').mockImplementation(async(on,revision)=>{expect(revision).toBe(state.revision);await new Promise(r=>release=r);state={enabled:on,revision:revision+1};return state;});
  w.showPanel('menuonline');w.renderMenuOnline();
  const input=()=>w.document.getElementById('mo-whatsapp-orders-enabled'),status=()=>w.document.getElementById('mo-whatsapp-orders-status');
  await vi.waitFor(()=>expect(input().disabled).toBe(false));expect(input().checked).toBe(false);
  input().click();await vi.waitFor(()=>expect(setter).toHaveBeenCalledOnce());expect(status().textContent).toContain('Guardando');expect(input().disabled).toBe(true);expect(input().checked).toBe(false);
  release();await vi.waitFor(()=>expect(input().checked).toBe(true));expect(status().textContent).toContain('Activado');
  expect(w.SAHTEN.online.publish.currentMenu().config.whatsappOrdersEnabled).toBe(true);
  setter.mockRejectedValueOnce(Error('HTTP 402'));input().click();await vi.waitFor(()=>expect(status().textContent).toContain('sin confirmar'));expect(input().disabled).toBe(true);expect(input().indeterminate).toBe(true);
  expect(w.SAHTEN.online.publish.currentMenu().config.whatsappOrdersEnabled).toBe(true);
  online.setRole('cajero');await online.whatsappOrders.set(false);expect(setter).toHaveBeenCalledTimes(2);
 }finally{w.close();}
},60000);
