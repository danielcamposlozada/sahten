// Editores de la app que se cerraban o se quedaban colgados solos (09/12/2026, app 0.4.59):
// 1) «Sitio web»: las secciones plegables se cerraban con cada redibujo de Menú Online.
// 2) «Horarios y delivery»: «Editar días y turnos» se cerraba con cada redibujo de Ajustes o de un horario remoto.
// 3) Promociones: la tarjeta quedaba en «Validando y guardando en el servidor…» después de guardar bien.
import {beforeAll,describe,it,expect,vi,afterEach} from 'vitest';
import {JSDOM} from 'jsdom';
import {buildTestBundle,openApp,loadRawDemo} from './app-harness.js';
import {installServiceHours} from '../src/delivery/hours.js';
import {sahtenOpeningHours,sahtenDeliveryHours} from '../src/delivery/preset.js';
import {kv} from '../src/project/kv.js';
import {installPromotionsEditor} from '../src/ui/promotions-editor.js';

const clone=v=>JSON.parse(JSON.stringify(v));
const wait=ms=>new Promise(r=>setTimeout(r,ms));

describe('Horarios y delivery: «Editar días y turnos» no se cierra solo', () => {
  function setup(){
    const dom=new JSDOM('<div id="wrap"><div id="service-hours-settings"></div></div><div id="most-opening-hours-notice"></div><button id="afuera">Afuera</button>'),w=dom.window;
    let cfg={openingHours:sahtenOpeningHours(),deliveryV2:{hours:sahtenDeliveryHours(),zones:[]},deliveryHours:sahtenDeliveryHours()};
    w.SAHTEN={project:{session:{id:'p1',readOnly:false},markDirty:vi.fn()},online:{conn:()=>({storeId:'s',url:'https://db.test'}),hoursPublisher:{info:()=>({state:'sin cambios',states:{},changes:{}})}}};
    w._getTiendaConfig=()=>clone(cfg);w._saveTiendaConfig=v=>cfg=clone(v);w.scheduleSave=vi.fn();
    const api=installServiceHours(w);w.SAHTEN.delivery={hours:api};api.mount();
    const $=s=>w.document.querySelector(s);
    // Se busca por la tarjeta de cada calendario (existe con y sin el arreglo), no por el atributo nuevo.
    const det=kind=>w.document.querySelector('[data-hours-save="'+kind+'"]').closest('.service-hours-card').querySelector('details');
    // Así redibuja Ajustes: arma un contenedor nuevo y vuelve a montar los horarios.
    const rebuild=()=>{w.document.getElementById('wrap').innerHTML='<div id="service-hours-settings"></div>';api.mount();};
    return {w,api,$,det,rebuild,cfg:()=>cfg,close:()=>dom.window.close()};
  }
  it('cada calendario recuerda si estaba abierto, por clave y no por posición, aunque se rearme el contenedor', () => {
    const s=setup();try{
      expect(s.det('opening').open).toBe(true);
      expect(s.det('delivery').open).toBe(false);
      s.det('delivery').open=true;s.det('opening').open=false;
      s.rebuild();
      expect(s.det('delivery').open).toBe(true);
      expect(s.det('opening').open).toBe(false);
      s.$('[data-service-add="delivery:w1"]').click();   // agregar un turno redibuja el formulario
      expect(s.det('delivery').open).toBe(true);
      expect(s.det('opening').open).toBe(false);
    }finally{s.close();}
  });
  it('un horario que llega de la web no redibuja mientras hay foco en un campo; al salir, se muestra', () => {
    const s=setup();try{
      s.api.applyRemote({delivery:{hours:s.cfg().deliveryHours,revision:'r1'}},s.cfg());
      s.det('delivery').open=true;
      const input=s.$('[data-service-period="delivery:w1:0:start"]');input.focus();
      const newer=sahtenDeliveryHours();newer.weekly[1][0].start='17:00';
      s.api.applyRemote({delivery:{hours:newer,revision:'r2'}},s.cfg());
      expect(input.isConnected).toBe(true);expect(s.w.document.activeElement).toBe(input);
      expect(input.value).toBe('18:00');
      // Lo que se ve es lo que se guarda: el borrador no cambió por debajo.
      s.$('[data-hours-save="delivery"]').click();
      expect(s.cfg().deliveryHours.weekly[1][0].start).toBe('18:00');
      s.api.applyRemote({delivery:{hours:newer,revision:'r2'}},s.cfg());
      s.$('#afuera').focus();
      s.api.applyRemote({delivery:{hours:newer,revision:'r2'}},s.cfg());
      expect(s.$('[data-service-period="delivery:w1:0:start"]').value).toBe('17:00');
      expect(s.det('delivery').open).toBe(true);
    }finally{s.close();}
  });
});

describe('app real: Sitio web y Ajustes no se cierran ni se mueven solos', () => {
  beforeAll(()=>buildTestBundle(),120000);
  it('«Buscadores y enlaces compartidos» sigue abierta tras redibujar Menú Online y no se rearma mientras se escribe', async () => {
    const {window:w}=await openApp();try{
      loadRawDemo(w);w.sahtenTour&&w.sahtenTour.close();
      w.eval("showPanel('menuonline'); renderMenuOnline(); _moTab('site');");
      const $=s=>w.document.querySelector(s);
      const seo=()=>$('#sb-list details.sb-seo');
      expect(seo()).not.toBeNull();expect(seo().open).toBe(false);
      seo().open=true;
      w.eval('renderMenuOnline()');                          // redibujo completo (sincronización, disponibilidad)
      expect(seo().open).toBe(true);
      $('[data-sb-open=faq]').click();                       // redibujo de la lista
      expect(seo().open).toBe(true);
      const field=$('[data-sb="seo.title"]');field.focus();
      w.eval('renderMenuOnline()');
      expect(field.isConnected).toBe(true);expect(w.document.activeElement).toBe(field);
      field.blur();w.eval('renderMenuOnline()');
      expect(field.isConnected).toBe(false);expect(seo().open).toBe(true);
    }finally{w.close();}
  },60000);
  it('Horarios y delivery: volver a mostrar Ajustes no rearma la pestaña mientras se escribe en ella', async () => {
    const {window:w}=await openApp();try{
      loadRawDemo(w);w.sahtenTour&&w.sahtenTour.close();
      w.SAHTEN.libs.leaflet=async()=>{};
      w.eval("_ajNavTab('delivery')");await wait(30);
      // jsdom no resuelve igual que el navegador los id repetidos durante el rearmado; se cuenta cuántas veces se rearma.
      w.eval("window.__rearmados=0;const __render=_renderTiendaOnline;window._renderTiendaOnline=function(){window.__rearmados++;return __render.apply(this,arguments);}");
      w.eval("showPanel('ajustes')");                         // lo que hace la app al aplicar datos de la nube
      expect(w.__rearmados).toBe(1);
      const field=w.document.querySelector('#aj-tab-delivery [data-service-zone="delivery"]');field.focus();
      expect(w.document.activeElement).toBe(field);
      w.eval("showPanel('ajustes')");
      expect(w.__rearmados).toBe(1);expect(w.document.activeElement).toBe(field);
      w.eval("_ajNavTab('tienda')");                          // cambiar de pestaña sí la arma
      expect(w.__rearmados).toBe(2);
    }finally{w.close();}
  },60000);
});

describe('Promociones: guardar una campaña publicada vuelve a «Guardado»', () => {
  afterEach(()=>kv.clear());
  function setup({slowRefresh=false}={}){
    const dom=new JSDOM('<!doctype html><body><div id="promotions-editor"></div></body>',{url:'https://app.sahten.test'});
    const w=dom.window;w.currentPanel='promociones';
    const item={id:'postres-extra-online-nov26',kind:'public',name:'Postres 12%',enabled:true,priority:35,
      extraPercent:2,maxUnits:1,schedule:null,channels:['online'],productIds:['baklava'],
      advertising:{enabled:true,message:'Baklava con 12% total',placement:['ticket']}};
    const doc={source:'published_management',published:true,campaigns:[item],products:[{id:'baklava',name:'Baklava',price:7350}],
      paymentPercent:10,ticket:{enabled:true,advertise:true}};
    const state={published:true,campaigns:[{id:item.id,enabled:true,revision:'r1'}]};
    let gate=null;
    const api={
      info:()=>({signedIn:true}),
      readPromotionCampaignStates:vi.fn(async()=>{if(gate)await gate.promise;return structuredClone(state);}),
      readPromotionTicketCampaigns:vi.fn(async()=>null),
      readPromotionCampaignDetails:vi.fn(async()=>structuredClone(doc)),
      updatePromotionCampaignDetails:vi.fn(async(id,changes)=>{Object.assign(doc.campaigns[0],changes);state.campaigns[0].revision='r2';return {saved:true};})
    };
    w.SAHTEN={project:{session:{readOnly:false}},online:{role:()=>'owner',controller:api}};
    w.sahtenConfirm=vi.fn(async()=>true);
    const editor=installPromotionsEditor(w);editor.render();
    const hold=()=>{let resolve;gate={promise:new Promise(r=>resolve=r)};return ()=>{const g=gate;gate=null;resolve();return g;};};
    return {w,api,item,doc,editor,hold,$:s=>w.document.querySelector(s),close:()=>dom.window.close()};
  }
  async function openAndEdit(s,name){
    await vi.waitFor(()=>expect(s.$('[data-open-promo="'+s.item.id+'"]')).not.toBeNull());
    s.$('[data-open-promo="'+s.item.id+'"]').click();
    const field=s.$('[data-live-field="name"]');field.value=name;
    field.dispatchEvent(new s.w.Event('input',{bubbles:true}));
  }
  it('después de un 200 la tarjeta muestra el resultado, habilita el botón y trae lo guardado', async () => {
    const s=setup();try{
      await openAndEdit(s,'Postres todos los días');
      s.$('[data-live-save]').click();
      await vi.waitFor(()=>expect(s.api.updatePromotionCampaignDetails).toHaveBeenCalled());
      await vi.waitFor(()=>expect(s.$('.promo-live-editor [role="status"]').textContent).toContain('Cambios publicados y sincronizados'));
      expect(s.$('[data-live-save]').disabled).toBe(false);
      expect(s.$('[data-live-save]').textContent).toBe('Guardar en la web y todos los equipos');
      expect(s.$('[data-live-field="name"]').value).toBe('Postres todos los días');
    }finally{s.close();}
  });
  it('si había una lectura en curso al guardar, espera que termine y vuelve a leer lo guardado', async () => {
    const s=setup();try{
      await vi.waitFor(()=>expect(s.$('[data-open-promo="'+s.item.id+'"]')).not.toBeNull());
      s.$('[data-open-promo="'+s.item.id+'"]').click();
      s.api.readPromotionCampaignStates.mockClear();
      const release=s.hold();
      s.w.dispatchEvent(new s.w.Event('focus'));          // lectura automática en curso (como la de cada 10 s)
      expect(s.api.readPromotionCampaignStates).toHaveBeenCalledTimes(1);
      const field=s.$('[data-live-field="name"]');field.value='Postres de la casa';
      field.dispatchEvent(new s.w.Event('input',{bubbles:true}));
      s.$('[data-live-save]').click();
      await vi.waitFor(()=>expect(s.api.updatePromotionCampaignDetails).toHaveBeenCalled());
      await wait(20);
      release();
      await vi.waitFor(()=>expect(s.api.readPromotionCampaignStates).toHaveBeenCalledTimes(2));
      await vi.waitFor(()=>expect(s.$('.promo-live-editor [role="status"]').textContent).toContain('Cambios publicados y sincronizados'));
      expect(s.$('[data-live-save]').disabled).toBe(false);
    }finally{s.close();}
  });
});
