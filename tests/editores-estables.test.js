// Editores de la app que se cerraban o se quedaban colgados solos (09/12/2026, app 0.4.59):
// 1) «Sitio web»: las secciones plegables se cerraban con cada redibujo de Menú Online.
// 2) «Horarios y delivery»: «Editar días y turnos» se cerraba con cada redibujo de Ajustes o de un horario remoto.
// 3) Promociones: la tarjeta quedaba en «Validando y guardando en el servidor…» después de guardar bien.
import {beforeAll,describe,it,expect,vi,afterEach} from 'vitest';
import {JSDOM} from 'jsdom';
import {buildTestBundle,openApp,loadRawDemo} from './app-harness.js';
import {installServiceHours} from '../src/delivery/hours.js';
import {sahtenOpeningHours,sahtenDeliveryHours,sahtenDeliveryPolicy,SAHTEN_CENTER} from '../src/delivery/preset.js';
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
  it('un horario que llega con foco en un campo no redibuja, bloquea Guardar con aviso y al salir del campo muestra el de la web', async () => {
    const s=setup();try{
      const events=[];s.w.addEventListener('sahten:service-hours',e=>events.push(e.detail));
      s.api.applyRemote({delivery:{hours:s.cfg().deliveryHours,revision:'r1'}},s.cfg());
      s.det('delivery').open=true;
      const input=s.$('[data-service-period="delivery:w1:0:start"]');input.focus();
      const newer=sahtenDeliveryHours();newer.weekly[1][0].start='17:00';
      s.api.applyRemote({delivery:{hours:newer,revision:'r2'}},s.cfg());
      // No se mueve nada mientras se escribe…
      expect(input.isConnected).toBe(true);expect(s.w.document.activeElement).toBe(input);expect(input.value).toBe('18:00');
      // …pero no se puede guardar el horario viejo encima del nuevo, y se avisa.
      const save=s.$('[data-hours-save="delivery"]');
      expect(save.disabled).toBe(true);
      expect(s.$('[data-hours-status="delivery"]').textContent).toContain('otro equipo');
      expect(s.$('[data-hours-reload="delivery"]').hidden).toBe(false);
      save.click();
      expect(events).toHaveLength(0);expect(s.cfg().deliveryHours.weekly[1][0].start).toBe('17:00');
      // Al salir del campo se redibuja con lo de la web y se puede volver a guardar.
      s.$('#afuera').focus();await wait(10);
      expect(s.$('[data-service-period="delivery:w1:0:start"]').value).toBe('17:00');
      expect(s.det('delivery').open).toBe(true);
      expect(s.$('[data-hours-save="delivery"]').disabled).toBe(false);
      expect(s.$('[data-hours-status="delivery"]').textContent).not.toContain('otro equipo');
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

describe('app real: redibujos diferidos al salir del campo', () => {
  beforeAll(()=>buildTestBundle(),120000);
  const leaflet=w=>{const layer=()=>({addTo(){return this;},bindPopup(){return this;},bindTooltip(){return this;},on(){return this;},setLatLngs(){return this;},getLatLngs(){return [[]];},remove(){}});w.L={map:()=>({setView(){return this;},on(){return this;},remove(){},removeLayer(){},fitBounds(){return this;},invalidateSize(){}}),tileLayer:layer,marker:layer,polygon:layer,polyline:layer,circle:layer,circleMarker:layer,divIcon:()=>({}),latLngBounds:()=>({extend(){return this;},isValid:()=>false}),DomEvent:{stopPropagation(){}}};w.SAHTEN.libs.leaflet=async()=>{};};
  it('Pagos de la tienda: con foco en el porcentaje, un beneficio remoto se muestra al salir del campo y no se pisa al guardar', async () => {
    const {window:w}=await openApp();try{
      loadRawDemo(w);w.sahtenTour&&w.sahtenTour.close();leaflet(w);
      w.eval("_ajNavTab('tienda')");await wait(20);
      const $=s=>w.document.querySelector(s);
      expect($('#tienda-benefit-enabled').checked).toBe(false);
      const percent=$('#tienda-benefit-percent');percent.focus();
      const cfg=w._getTiendaConfig();cfg.paymentBenefit={enabled:true,percent:15,channels:{online:true,mostrador:false},revision:'remota'};w._saveTiendaConfig(cfg);
      w.eval("showPanel('ajustes')");                         // lo que hace la app al aplicar datos de la nube
      expect(percent.isConnected).toBe(true);expect(w.document.activeElement).toBe(percent);
      percent.blur();await wait(20);
      expect($('#tienda-benefit-enabled').checked).toBe(true);
      expect($('#tienda-benefit-pos').checked).toBe(false);
      expect($('#tienda-benefit-percent').value).toBe('15');
      [...w.document.querySelectorAll('#aj-tab-tienda button')].find(b=>b.textContent.includes('Guardar beneficio')).click();
      expect(w._getTiendaConfig().paymentBenefit).toMatchObject({enabled:true,percent:15,channels:{online:true,mostrador:false}});
    }finally{w.close();}
  },60000);
  it('Sitio web: una lista que cambió por debajo no se escribe por índice y se muestra al salir del campo', async () => {
    const {window:w}=await openApp();try{
      loadRawDemo(w);w.sahtenTour&&w.sahtenTour.close();
      w.eval("showPanel('menuonline'); renderMenuOnline(); _moTab('site');");
      const $=s=>w.document.querySelector(s);
      $('[data-sb-open=resenas]').click();
      if(!$('[data-sb-l="resenas.items"][data-i="0"][data-k=text]'))$('[data-sb-add="resenas.items"]').click();
      const field=$('[data-sb-l="resenas.items"][data-i="0"][data-k=text]');field.focus();
      w.eval("_moSite().resenas.items.unshift({text:'Reseña de otro equipo',author:'Ana',source:'Google'})");
      w.eval('renderMenuOnline()');                          // sincronización mientras se escribe
      expect(field.isConnected).toBe(true);
      field.value='Lo que escribo';field.dispatchEvent(new w.Event('input',{bubbles:true}));
      expect(w.eval('_moSite().resenas.items[0].text')).toBe('Reseña de otro equipo');
      field.blur();await wait(20);
      expect(field.isConnected).toBe(false);
      expect($('[data-sb-l="resenas.items"][data-i="0"][data-k=text]').value).toBe('Reseña de otro equipo');
    }finally{w.close();}
  },60000);
  it('«Ajustes del menú» y las secciones plegables de delivery geográfico recuerdan si estaban abiertas', async () => {
    const {window:w}=await openApp();try{
      loadRawDemo(w);w.sahtenTour&&w.sahtenTour.close();leaflet(w);
      w.eval("showPanel('menuonline'); renderMenuOnline();");
      w.document.getElementById('mo-settings').open=true;
      w.eval('renderMenuOnline()');
      expect(w.document.getElementById('mo-settings').open).toBe(true);
      w._saveTiendaConfig({...w._getTiendaConfig(),address:SAHTEN_CENTER.address,deliveryV2:sahtenDeliveryPolicy()});
      w.eval("_ajNavTab('delivery')");await wait(20);
      const section=title=>[...w.document.querySelectorAll('#delivery-admin details')].find(d=>d.querySelector('summary').textContent.includes(title));
      expect(section('Ubicación y protección operativa').open).toBe(false);
      section('Ubicación y protección operativa').open=true;section('Servicio de rutas por calles').open=true;
      w.SAHTEN.delivery.admin.mount();await wait(20);
      expect(section('Ubicación y protección operativa').open).toBe(true);
      expect(section('Servicio de rutas por calles').open).toBe(true);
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
    let gate=null,updateGate=null;
    const api={
      info:()=>({signedIn:true}),
      readPromotionCampaignStates:vi.fn(async()=>{if(gate)await gate.promise;return structuredClone(state);}),
      readPromotionTicketCampaigns:vi.fn(async()=>null),
      readPromotionCampaignDetails:vi.fn(async()=>structuredClone(doc)),
      updatePromotionCampaignDetails:vi.fn(async(id,changes)=>{if(updateGate)await updateGate.promise;Object.assign(doc.campaigns[0],changes);state.campaigns[0].revision='r2';return {saved:true};})
    };
    w.SAHTEN={project:{session:{readOnly:false}},online:{role:()=>'owner',controller:api}};
    w.sahtenConfirm=vi.fn(async()=>true);
    const editor=installPromotionsEditor(w);editor.render();
    const hold=()=>{let resolve;gate={promise:new Promise(r=>resolve=r)};return ()=>{const g=gate;gate=null;resolve();return g;};};
    const holdUpdate=()=>{let resolve;updateGate={promise:new Promise(r=>resolve=r)};return ()=>{updateGate=null;resolve();};};
    return {w,api,item,doc,editor,hold,holdUpdate,$:s=>w.document.querySelector(s),close:()=>dom.window.close()};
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
  it('lo que se escribe mientras se guarda no se pierde: queda marcado como cambio sin guardar', async () => {
    const s=setup();try{
      await openAndEdit(s,'Postres todos los días');
      const release=s.holdUpdate();
      s.$('[data-live-save]').click();
      await vi.waitFor(()=>expect(s.api.updatePromotionCampaignDetails).toHaveBeenCalled());
      const field=s.$('[data-live-field="name"]');field.value='Postres de la semana';
      field.dispatchEvent(new s.w.Event('input',{bubbles:true}));
      release();
      await vi.waitFor(()=>expect(s.$('.promo-live-editor [role="status"]').textContent).toContain('cambios nuevos sin guardar'));
      expect(s.$('[data-live-field="name"]')).toBe(field);expect(field.value).toBe('Postres de la semana');
      expect(s.$('[data-live-save]').disabled).toBe(false);
      // El siguiente guardado manda lo nuevo con la revisión que dejó el primero.
      s.$('[data-live-save]').click();
      await vi.waitFor(()=>expect(s.api.updatePromotionCampaignDetails).toHaveBeenCalledTimes(2));
      expect(s.api.updatePromotionCampaignDetails.mock.calls[1][1].name).toBe('Postres de la semana');
      expect(s.api.updatePromotionCampaignDetails.mock.calls[1][2]).toBe('r2');
    }finally{s.close();}
  });
  it('después de guardar se dibuja una sola vez', async () => {
    const s=setup();try{
      await openAndEdit(s,'Postres todos los días');
      const root=s.$('#promotions-editor');let draws=0;
      new s.w.MutationObserver(list=>{draws+=list.filter(m=>m.target===root&&m.addedNodes.length).length;}).observe(root,{childList:true});
      s.$('[data-live-save]').click();
      await vi.waitFor(()=>expect(s.$('.promo-live-editor [role="status"]').textContent).toContain('Cambios publicados y sincronizados'));
      await wait(30);
      expect(draws).toBe(1);
    }finally{s.close();}
  });
});
