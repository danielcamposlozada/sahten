// Lo online dentro de la app real (jsdom): publicar, panel, roles, pedidos en vivo, build sin online.
import { webcrypto,createHash } from 'node:crypto';
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { buildTestBundle, openApp } from './app-harness.js';
import { createMemoryAdapter } from '../src/project/adapters/memory.js';

beforeAll(async () => { await buildTestBundle(); await buildTestBundle({ online: false }); }, 180000);

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const ANON = `${b64({ alg: 'HS256' })}.${b64({ role: 'anon' })}.x`;
const URL_OK = 'https://abcd1234.supabase.co';
const wait = ms => new Promise(r => setTimeout(r, ms));

async function app(opts) {
  const a = await openApp(opts); const w = a.window;
  Object.assign(w.SAHTEN.project.adapter, createMemoryAdapter({ files: {} }));
  a.ev = c => w.eval(c); a.p = w.SAHTEN.project; a.on = w.SAHTEN.online;
  return a;
}
class FakeWS { static last; constructor() { FakeWS.last = this; this.sent = []; } send(s) { this.sent.push(JSON.parse(s)); } close() {} }
function backend(w, routes) {
  const calls = [];
  w.fetch = async (url, o = {}) => { calls.push({ url, method: o.method || 'GET', body: o.body ? (typeof o.body === 'string' ? JSON.parse(o.body) : o.body) : undefined }); const k = Object.keys(routes).find(x => url.includes(x)); const r = k ? (typeof routes[k] === 'function' ? routes[k](calls.at(-1)) : routes[k]) : { status: 404, body: { message: 'no route ' + url } }; return { ok: (r.status || 200) < 400, status: r.status || 200, json: async () => r.body }; };
  w.WebSocket = FakeWS; return calls;
}

describe('publicar menú desde la app', () => {
  it('menu.json del proyecto abierto: precios de la app, WhatsApp y avisos de lo que falta', async () => {
    const a = await app(); await a.p.openDemo();
    const m = a.on.publish.currentMenu();
    expect(m.products.length).toBeGreaterThan(4);
    expect(m.products[0].price).toBe(a.ev('mostradorFinalPrice(PRODUCTS.find(p=>p.id===SAHTEN.online.publish.currentMenu().products[0].id))'));
    expect(m.theme.primary).toMatch(/^#/);
    expect(JSON.stringify(m)).not.toMatch(/receta_cost|precioPkg/);
    expect(a.on.publish.publishProblems(m).some(t => /WhatsApp/.test(t))).toBe(false);   // el demo ya trae su número
    a.ev("MENU_CONFIG.whatsappNumber=''");
    expect(a.on.publish.publishProblems(a.on.publish.currentMenu()).some(t => /WhatsApp/.test(t))).toBe(true);
    a.ev("MENU_CONFIG.whatsappNumber='+54 9 11 5555-0123'");
    expect(a.on.publish.publishProblems(a.on.publish.currentMenu()).some(t => /WhatsApp/.test(t))).toBe(false);
    a.window.close();
  }, 60000);
  it('Menú Online trae el botón «Publicar menú» y la vista previa', async () => {
    const a = await app(); await a.p.openDemo(); a.ev("showPanel('menuonline'); renderMenuOnline();"); await wait(30);
    const html = a.window.document.getElementById('panel-menuonline').innerHTML;
    expect(html).toMatch(/Exportar archivos de la web/); expect(html).toMatch(/Vista previa/); expect(html).not.toMatch(/Sahten Menu v2/);
    a.window.close();
  }, 60000);
});

describe('roles en pantalla', () => {
  const visibleNav = a => [...a.window.document.querySelectorAll('.nav-item')].filter(e => e.style.display !== 'none').map(e => e.dataset.panel);
  it('cajero: solo Mostrador (y no puede navegar a otra sección)', async () => {
    const a = await app(); await a.p.openDemo(); a.on.setRole('cajero');
    expect(visibleNav(a).filter(p => p !== 'nube')).toEqual(['mostrador']);
    a.ev("showPanel('gastos')"); expect(a.ev('currentPanel')).toBe('mostrador');
    expect(a.window.document.body.classList.contains('role-no-costs')).toBe(true);
    expect(a.window.document.getElementById('role-banner').textContent).toMatch(/Vendedor \/ Caja/);
    a.window.close();
  }, 60000);
  it('encargado: Mostrador y Stock, sin costos; lectura: Reportes, Gastos y Proyección en solo lectura; admin: todo', async () => {
    const a = await app(); await a.p.openDemo();
    a.on.setRole('encargado'); expect(visibleNav(a).filter(p => p !== 'nube').sort()).toEqual(['mostrador', 'stock']);
    a.on.setRole('lectura'); expect(visibleNav(a).filter(p => p !== 'nube').sort()).toEqual(['gastos', 'proyeccion', 'reportes']);
    expect(a.window.document.body.classList.contains('role-readonly')).toBe(true);
    expect(a.window.document.body.classList.contains('role-no-costs')).toBe(false);
    a.ev("showPanel('productos')"); expect(['reportes', 'gastos', 'proyeccion']).toContain(a.ev('currentPanel'));
    a.on.setRole('admin'); expect(visibleNav(a).length).toBeGreaterThan(12);
    expect(a.window.document.getElementById('role-banner')).toBeNull();
    a.window.close();
  }, 60000);
});

describe('pedidos en tiempo real y conexión', () => {
  it('conectar → sincronizar menú → entra un pedido de la web (con aviso) → su estado vuelve a la nube', async () => {
    const a = await app(); await a.p.openDemo(); const w = a.window;
    const calls = backend(w, {
      '/auth/v1/token': { body: { access_token: 'T', refresh_token: 'R', expires_in: 3600, user: { id: 'u1', email: 'dueña@x.com' } } },
      '/rest/v1/stores?select': { body: [] }, '/rest/v1/stores': { status: 201, body: [{ id: 'st-1', slug: 'mi-local' }] },
      '/rest/v1/orders': { body: [] }, '/rest/v1/menus': { status: 204 },
    });
    a.ev("MENU_CONFIG.whatsappNumber='5491155550123'");
    await a.on.connect({ url: URL_OK, anonKey: ANON, slug: 'mi-local', email: 'dueña@x.com', password: 'secreta' });
    expect(a.ev('SAHTEN_SUPABASE.storeId')).toBe('st-1'); expect(a.ev('SAHTEN_SUPABASE.url')).toBe(URL_OK);
    expect(a.p.collect().online.supabase).toMatchObject({ url: URL_OK, storeId: 'st-1', slug: 'mi-local' });    // viaja en el archivo .sahten
    expect(JSON.stringify(a.p.collect())).not.toMatch(/secreta/);
    await a.on.controller.syncMenu();
    const up = calls.find(c => c.url.includes('/rest/v1/menus') && c.body); expect(up.body.json.products.length).toBeGreaterThan(4);
    // llega un pedido por Realtime
    const ws = FakeWS.last; await ws.onopen();
    ws.onmessage({ data: JSON.stringify({ topic: ws.sent[0].topic, event: 'postgres_changes', payload: { data: { type: 'INSERT', record: { id: 'web-9', status: 'pendiente', created_at: new Date().toISOString(),
      payload: { num: 4321, source: 'delivery', customerName: 'Ana', address: 'Siempreviva 750', zoneName: 'Zona A', paymentMethod: 'efectivo', items: [{ id: 'pizza_napo', name: 'Pizza Muzzarella', qty: 2, unitPrice: 13500, lineTotal: 27000 }], subtotal: 27000, shipping: 1500, total: 28500 } } } } }) });
    const o = a.ev("SAHTEN_ORDERS.find(o=>o.remoteId==='web-9')"); expect(o).toBeTruthy();
    expect(a.ev("SAHTEN_ORDERS.find(o=>o.remoteId==='web-9').customerName")).toBe('Ana');
    expect(a.ev("_loadNotifications()[0].title")).toMatch(/Nuevo pedido online/);
    a.ev("showPanel('mostrador'); mostSetTab('delivery')"); await wait(60);
    expect(w.document.getElementById('most-tab-content').textContent).toMatch(/Ana/);
    // cambia el estado en el Mostrador → PATCH a la nube
    a.ev("orderSetStatus(SAHTEN_ORDERS.find(o=>o.remoteId==='web-9').id,'en_preparacion')"); await wait(20);
    const patch = calls.find(c => c.method === 'PATCH' && c.url.includes('id=eq.web-9')); expect(patch.body).toEqual({ status: 'preparando' });
    w.close();
  }, 60000);
  it('desde Ajustes, un pedido detectado por REST suena e imprime directamente al recibirlo una sola vez',async()=>{
    const a=await app(); const w=a.window; await a.p.openDemo();
    try {
      const rows=[];
      backend(w,{
        '/auth/v1/token':{body:{access_token:'T',refresh_token:'R',expires_in:3600,user:{id:'u1',email:'prueba@example.com'}}},
        '/rest/v1/stores?select':{body:[]},'/rest/v1/stores':{status:201,body:[{id:'st-1',slug:'mi-local'}]},
        '/rest/v1/orders':c=>c.method==='PATCH'?{status:204}:{body:rows},
      });
      await a.on.connect({url:URL_OK,anonKey:ANON,slug:'mi-local',email:'prueba@example.com',password:'secreta'});
      const sound=vi.spyOn(w.SAHTEN.notificationSound,'play').mockResolvedValue(true);
      const direct=vi.spyOn(w.SAHTEN.directPrinting,'print').mockResolvedValue({status:'sent',printer:'IT01'});
      // Simulates existing native printer preference while running in jsdom.
      w.document.getElementById('receipt-auto-online').checked=true;
      w.document.getElementById('receipt-online-timing').value='arrival';
      w.document.getElementById('receipt-direct-online').checked=true;
      w.SAHTEN.directPrinting.save();
      expect(w.SAHTEN.receipts.options()).toMatchObject({autoOnline:true,directOnline:true,onlineTiming:'arrival'});
      rows.push({id:'REST-new',status:'pendiente',created_at:new Date().toISOString(),payload:{source:'pickup',customerName:'Prueba',total:1000,items:[]}});
      await a.on.controller.refreshOrders();await vi.waitFor(()=>expect(direct).toHaveBeenCalledOnce());
      expect(sound).toHaveBeenCalledOnce();
      expect(direct.mock.calls[0][0]).toContain('Prueba');
      const o=w.sahtenOrders().find(o=>o.remoteId==='REST-new');
      expect(o.status).toBe('pendiente');
      w.orderSetStatus(o.id,'en_preparacion');
      await a.on.controller.refreshOrders();
      await wait(20);
      expect(direct).toHaveBeenCalledOnce();expect(sound).toHaveBeenCalledOnce();
    }finally{w.close();}
  },60000);
  it('«Abrir proyecto de la nube…» muestra la lista y «Abrir» carga el proyecto elegido', async () => {
    const a = await app(); await a.p.openDemo(); const w = a.window;
    backend(w, {
      '/auth/v1/token': { body: { access_token: 'T', refresh_token: 'R', expires_in: 3600, user: { id: 'u1', email: 'dueña@x.com' } } },
      '/rest/v1/stores?select': { body: [] }, '/rest/v1/stores': { status: 201, body: [{ id: 'st-1', slug: 'mi-local' }] },
      '/rest/v1/orders': { body: [] }, '/rest/v1/menus': { status: 204 },
      '/rest/v1/project_members': { body: [{ project_id: 'pr-1', role: 'owner' }] },
      '/rest/v1/projects': { body: [{ id: 'pr-1', name: 'SAHTEN Gastronomia Arabe', version: 2 }] },
    });
    await a.on.connect({ url: URL_OK, anonKey: ANON, slug: 'mi-local', email: 'dueña@x.com', password: 'secreta' });
    a.ev("showPanel('nube')"); await wait(30);
    await a.on.ui.listRemote(); await wait(20);
    const slot = w.document.getElementById('nube-remote');
    expect(slot.textContent).toMatch(/SAHTEN Gastronomia Arabe/); expect(slot.textContent).toMatch(/versión 2/);
    const btn = slot.querySelector('button[data-remote="pr-1"]'); expect(btn).toBeTruthy(); expect(btn.dataset.role).toBe('owner');
    w.close();
  }, 60000);
  it('vista remota: muestra un aviso fijo con «Salir», que corta el refresco, cierra la copia y vuelve a la lista de proyectos', async () => {
    const a = await app(); await a.p.openDemo(); const w = a.window;
    const data = a.p.collect();
    backend(w, {
      '/auth/v1/token': { body: { access_token: 'T', refresh_token: 'R', expires_in: 3600, user: { id: 'u1', email: 'dueña@x.com' } } },
      '/rest/v1/stores?select': { body: [] }, '/rest/v1/stores': { status: 201, body: [{ id: 'st-1', slug: 'mi-local' }] },
      '/rest/v1/orders': { body: [] }, '/rest/v1/menus': { status: 204 },
      '/rest/v1/rpc/get_project_data': { body: { data, version: 3 } },
    });
    await a.on.connect({ url: URL_OK, anonKey: ANON, slug: 'mi-local', email: 'dueña@x.com', password: 'secreta' });
    a.ev("SAHTEN_SUPABASE.projectId='pr-1'");
    let shown = 0; w.SAHTEN.projectUi = { ...(w.SAHTEN.projectUi || {}), showProjects: () => { shown++; } };
    await a.on.remoteView(); await wait(30);
    const banner = w.document.getElementById('remote-view-banner'); expect(banner).toBeTruthy();
    expect(banner.textContent).toMatch(/solo lectura/); const exit = banner.querySelector('.rv-exit'); expect(exit.textContent).toBe('Salir de la vista remota');
    exit.click(); await wait(30);
    expect(w.document.getElementById('remote-view-banner')).toBeNull(); expect(shown).toBe(1); expect(a.p.session.isOpen).toBe(false);
    w.close();
  }, 60000);
  it('el panel «Nube y usuarios» muestra la conexión y rechaza la service_role', async () => {
    const a = await app(); await a.p.openDemo(); a.ev("showPanel('nube')"); await wait(30);
    const html = a.window.document.getElementById('panel-nube').innerHTML;
    expect(html).toMatch(/Accedé a Sahten/);expect(html).toMatch(/Iniciar sesión con mi cuenta/); expect(html).toMatch(/anon key/i); expect(html).toMatch(/service_role/);
    const svc = `${b64({ alg: 'HS256' })}.${b64({ role: 'service_role' })}.x`;
    a.window.document.getElementById('nb-url').value = URL_OK; a.window.document.getElementById('nb-key').value = svc;
    a.window.document.getElementById('nb-slug').value = 'mi-local'; a.window.document.getElementById('nb-mail').value = 'a@x.com'; a.window.document.getElementById('nb-pass').value = 'x';
    await a.on.ui.connect();
    expect(a.window.document.getElementById('nube-msg').textContent).toMatch(/service_role/);
    expect(a.ev('SAHTEN_SUPABASE.url')).toBe('');
    a.window.close();
  }, 60000);
});

describe('abrir proyectos no rompe ninguna pantalla', () => {
  it('un proyecto nuevo y vacío: se recorren todos los paneles (menú online y reportes con sus valores de fábrica)', async () => {
    const a = await app(); const w = a.window; const errors = []; w.addEventListener('error', e => errors.push(e.message));
    a.p.adapter.queueSaveAs('Nuevo.sahten'); await a.p.session.newProject('Nuevo');
    w.document.getElementById('sw-ov') && w.document.getElementById('sw-ov').remove();
    for (const p of a.ev('PANELS')) { a.ev(`showPanel('${p}')`); await wait(30); }
    a.ev("showPanel('menuonline'); renderMenuOnline();");
    expect(errors).toEqual([]);
    expect(a.ev('MENU_CONFIG.hiddenProducts')).toEqual([]); expect(a.ev('REP.ventasRaw')).toEqual([]);
    w.close();
  }, 60000);
});

describe('build sin online (SAHTEN_ONLINE=false)', () => {
  it('la UI de conexión queda deshabilitada: «No disponible en esta versión»; el formato y el resto siguen igual', async () => {
    const a = await app({ online: false }); await a.p.openDemo();
    expect(a.on.enabled).toBe(false);
    a.ev("showPanel('nube')"); await wait(30);
    expect(a.window.document.getElementById('panel-nube').textContent).toMatch(/No disponible en esta versión/);
    expect(a.window.document.getElementById('nb-url')).toBeNull();
    // publicar el menú (sin backend) y guardar el proyecto siguen funcionando
    expect(a.on.publish.currentMenu().products.length).toBeGreaterThan(4);
    expect(a.p.collect().format).toBe('sahten');
    a.window.close();
  }, 60000);
  it('abre un archivo con datos online y los conserva al guardar', async () => {
    const a = await app({ online: false }); const w = a.window;
    const { emptyFile, serialize } = await import('../src/project/schema.js');
    const f = emptyFile('Con online'); f.project.id = 'po'; f.catalog.tiers = [{ id: 'T1', name: 'A', factor: 2 }];
    f.online.supabase = { url: URL_OK, anonKey: ANON, storeId: 'st-7', slug: 'mi-local', projectId: 'pr-1' }; f.futuro = { x: 1 };
    const disk = {}; Object.assign(a.p.adapter, createMemoryAdapter({ files: disk }));
    a.p.adapter.queueOpen('Online.sahten', serialize(f)); await a.p.session.openFromPicker();
    a.ev("GASTOS_OP.push({id:'g1',name:'Alquiler',amount:5})"); await a.p.session.saveNow();
    const saved = JSON.parse(disk['Online.sahten']);
    expect(saved.online.supabase).toMatchObject({ url: URL_OK, storeId: 'st-7', projectId: 'pr-1' });
    expect(saved.futuro).toEqual({ x: 1 }); expect(saved.costs.gastosOp[0].name).toBe('Alquiler');
    w.close();
  }, 60000);
});

describe('Menú Online (admin): una sola pantalla con estado, lista por categoría y vista previa', () => {
  const open = async () => { const a = await app(); await a.p.openDemo(); a.window.sahtenTour && a.window.sahtenTour.close(); a.ev("showPanel('menuonline'); renderMenuOnline();"); return a; };
  const $$ = (a, sel) => Array.from(a.window.document.querySelectorAll(sel));
  it('la columna Precio es la del menú publicado y «visibles» cuenta lo que realmente sale', async () => {
    const a = await open();
    const rows = $$(a, '.mo-prod .mo-price').map(e => e.textContent.replace(/\D/g, ''));
    expect(rows.slice().sort()).toEqual(a.on.publish.currentMenu().products.map(p => String(p.price)).sort());
    expect(rows.every(c => +c > 0)).toBe(true);
    const cat = a.ev('PRODUCTS[0].category'); const n = a.ev(`PRODUCTS.filter(p=>!p.recetaOnly && p.category==='${cat}').length`);
    a.ev(`_moCatToggle('${cat}', false)`);
    expect(a.on.publish.currentMenu().products.length).toBe(a.ev('PRODUCTS.filter(p=>!p.recetaOnly).length') - n);
    expect($$(a, '.mo-st-sub')[0].textContent).toContain(a.on.publish.currentMenu().products.length + ' producto');
    a.window.close();
  }, 60000);
  it('estado de publicación: sin publicar → publicado al día → cambios sin publicar; avisos por producto', async () => {
    const a = await open(); const st = () => a.window.document.querySelector('.mo-status').dataset.s;
    expect(st()).toBe('dirty'); expect($$(a, '.mo-st-title')[0].textContent).toMatch(/Todavía no publicaste/);
    expect($$(a, '.mo-warn').some(e => /Sin foto/.test(e.textContent))).toBe(true);           // el demo no trae fotos
    a.on.publish.publish = async () => ({ files: 3, mode: 'zip' });                           // sin abrir selectores de carpeta
    await a.window._moPublish(); expect(st()).toBe('ok'); expect($$(a, '.mo-st-title')[0].textContent).toMatch(/al día/);
    a.ev("_moToggleProduct(PRODUCTS[0].id, false)"); expect(st()).toBe('dirty'); expect($$(a, '.mo-st-title')[0].textContent).toMatch(/cambios sin publicar/);
    a.ev("MENU_CONFIG.whatsappNumber=''; _moRefresh()"); expect(st()).toBe('problem'); expect($$(a, '.mo-problem')[0].textContent).toMatch(/WhatsApp/);
    a.window.close();
  }, 60000);
  // Acción 14 (decisión del dueño 29/11/2026): etiqueta Borrador/Publicado delante del texto y un solo botón destacado por estado.
  it('tarjeta de estado: etiqueta Borrador o Publicado, un solo botón destacado y los tres botones de siempre', async () => {
    const a = await open(); const doc = a.window.document;
    const card = () => doc.querySelector('.mo-status');
    const tag = () => card().querySelector('.mo-st-tag');
    const accents = () => $$(a, '.mo-status .btn-accent').map(b => b.dataset.mo);
    const row = () => $$(a, '.mo-status .mo-st-actions button').map(b => b.dataset.mo);
    const names = () => $$(a, '.mo-status .mo-st-actions button').map(b => b.textContent.trim()).sort();
    const same = ['Editar el sitio web', 'Exportar archivos de la web', 'Ver vista previa'];   // el demo trae sitio armado
    const label = n => (n === 'Publicado' ? /^Publicado: / : /^Borrador: /);
    // nunca publicado
    expect(card().dataset.s).toBe('dirty');
    expect(tag().textContent).toBe('Borrador'); expect(tag().dataset.tag).toBe('draft');
    expect(card().querySelector('.mo-st-title').textContent).toMatch(label('Borrador'));
    expect(card().querySelector('.mo-st-title').textContent).toMatch(/Todavía no publicaste este menú$/);   // el texto de siempre, después de la etiqueta
    expect(accents()).toEqual(['publish']); expect(row()[0]).toBe('publish'); expect(names()).toEqual(same);
    // publicado y al día
    a.on.publish.publish = vi.fn(async () => ({ files: 3, mode: 'zip' }));
    await a.window._moPublish(); expect(a.on.publish.publish).toHaveBeenCalledTimes(1);
    expect(card().dataset.s).toBe('ok'); expect(tag().textContent).toBe('Publicado'); expect(tag().dataset.tag).toBe('live');
    expect(card().querySelector('.mo-st-title').textContent).toMatch(/^Publicado: Menú publicado y al día$/);
    expect(accents()).toEqual(['preview']); expect(row()[0]).toBe('preview'); expect(names()).toEqual(same);
    // «Exportar archivos de la web» queda como secundario y sigue llamando a lo mismo
    const exp = doc.querySelector('.mo-status [data-mo="publish"]');
    expect(exp.className).toBe('btn'); expect(exp.disabled).toBe(false);
    exp.click(); await wait(10); expect(a.on.publish.publish).toHaveBeenCalledTimes(2);
    // «Ver vista previa» abre la misma vista previa
    a.on.publish.previewHtml = vi.fn(() => '<html><body>ok</body></html>');
    doc.querySelector('.mo-status [data-mo="preview"]').click(); expect(a.on.publish.previewHtml).toHaveBeenCalledTimes(1);
    a.ev('_moClosePreview()');
    // cambios desde la última carpeta
    a.ev("_moToggleProduct(PRODUCTS[0].id, false)");
    expect(card().dataset.s).toBe('dirty'); expect(tag().textContent).toBe('Borrador');
    expect(card().querySelector('.mo-st-title').textContent).toMatch(/^Borrador: Hay cambios sin publicar$/);
    expect(accents()).toEqual(['publish']); expect(row()[0]).toBe('publish'); expect(names()).toEqual(same);
    // falta completar: se destaca «Cargar número» y ningún botón de la fila
    a.ev("MENU_CONFIG.whatsappNumber=''; _moRefresh()");
    expect(card().dataset.s).toBe('problem'); expect(tag().textContent).toBe('Borrador');
    expect(card().querySelector('.mo-st-title').textContent).toMatch(/^Borrador: Falta completar para publicar$/);
    expect(accents()).toEqual(['open-settings']); expect(names()).toEqual(same);
    expect(doc.querySelector('.mo-status [data-mo="open-settings"]').textContent).toBe('Cargar número');
    // el aviso con su botón va antes que la fila de botones (orden del documento = orden visual)
    const order = $$(a, '.mo-status > *').map(e => e.className);
    expect(order.indexOf('mo-problems')).toBeLessThan(order.indexOf('mo-st-actions'));
    a.window.HTMLElement.prototype.scrollIntoView = () => {};   // jsdom no lo trae
    doc.querySelector('.mo-status [data-mo="open-settings"]').click();
    expect(doc.getElementById('mo-settings').open).toBe(true);
    expect(doc.activeElement && doc.activeElement.dataset.moSet).toBe('whatsappNumber');
    a.window.close();
  }, 60000);
  it('cada texto va con su acción y su destacado, en cada estado; el clic llama a lo de siempre', async () => {
    const a = await open(); const doc = a.window.document; const w = a.window;
    const pairs = () => $$(a, '.mo-status button').map(b => [b.textContent.trim(), b.dataset.mo, b.classList.contains('btn-accent')]);
    const SITE = ['Editar el sitio web', 'open-site', false];
    // nunca publicado
    expect(pairs()).toEqual([['Exportar archivos de la web', 'publish', true], SITE, ['Ver vista previa', 'preview', false]]);
    // publicado y al día
    a.on.publish.publish = async () => ({ files: 3, mode: 'zip' }); await w._moPublish();
    expect(pairs()).toEqual([['Ver vista previa', 'preview', true], SITE, ['Exportar archivos de la web', 'publish', false]]);
    // el clic en cada texto llama a su función de siempre
    const calls = []; const pub = w._moPublish, prev = w._moPreview, tab = w._moTab;
    w._moPublish = () => calls.push('publish'); w._moPreview = () => calls.push('preview'); w._moTab = t => calls.push('tab:' + t);
    const byText = t => $$(a, '.mo-status button').find(b => b.textContent.trim() === t);
    byText('Exportar archivos de la web').click(); byText('Ver vista previa').click(); byText('Editar el sitio web').click();
    expect(calls).toEqual(['publish', 'preview', 'tab:site']);
    w._moPublish = pub; w._moPreview = prev; w._moTab = tab;
    // cambios desde la última carpeta
    a.ev("_moToggleProduct(PRODUCTS[0].id, false)");
    expect(pairs()).toEqual([['Exportar archivos de la web', 'publish', true], SITE, ['Ver vista previa', 'preview', false]]);
    calls.length = 0; w._moPublish = () => calls.push('publish'); w._moPreview = () => calls.push('preview');
    byText('Exportar archivos de la web').click(); byText('Ver vista previa').click();
    expect(calls).toEqual(['publish', 'preview']);
    w._moPublish = pub; w._moPreview = prev;
    // falta el WhatsApp
    a.ev("MENU_CONFIG.whatsappNumber=''; _moRefresh()");
    expect(pairs()).toEqual([['Cargar número', 'open-settings', true], SITE, ['Ver vista previa', 'preview', false], ['Exportar archivos de la web', 'publish', false]]);
    a.window.close();
  }, 60000);
  it('falta completar algo sin botón propio: se destaca exportar; sin productos, ninguno', async () => {
    const a = await open(); const doc = a.window.document;
    const accents = () => $$(a, '.mo-status .btn-accent').map(b => b.dataset.mo);
    const zonas = 'No hay zonas de delivery cargadas: el menú solo va a permitir retiro en el local (Ajustes › Negocio › Horarios y delivery).';
    a.on.publish.publishProblems = () => [zonas]; a.ev('_moRefresh()');
    expect(doc.querySelector('.mo-status').dataset.s).toBe('problem');
    expect(doc.querySelector('.mo-st-tag').textContent).toBe('Borrador');
    expect(accents()).toEqual(['publish']);
    a.ev('_moToggleAll(false)');
    expect(doc.querySelector('.mo-status [data-mo="publish"]').disabled).toBe(true);
    expect(accents()).toEqual([]);
    a.window.close();
  }, 60000);
  it('la fecha no deja doble punto cuando la hora termina en «a. m.»', async () => {
    const a = await open(); const doc = a.window.document;
    a.window._moWhen = () => '29 nov 10:30 a. m.';
    a.on.publish.publish = async () => ({ files: 3, mode: 'zip' });
    await a.window._moPublish();
    const sub = () => doc.querySelector('.mo-st-sub').textContent;
    expect(sub()).toContain('Última publicación: 29 nov 10:30 a. m. · '); expect(sub()).not.toMatch(/\.\./);
    a.ev("_moToggleProduct(PRODUCTS[0].id, false)");
    expect(sub()).toContain('Última carpeta generada: 29 nov 10:30 a. m. Publicá el catálogo'); expect(sub()).not.toMatch(/\.\./);
    a.window._moWhen = () => '29 nov 10:30';
    a.ev('_moRefresh()'); expect(sub()).toContain('Última carpeta generada: 29 nov 10:30. Publicá el catálogo');
    a.window.close();
  }, 60000);
  it('filtros, búsqueda, orden de categorías y vista previa en vivo', async () => {
    const a = await open(); const doc = a.window.document;
    const total = $$(a, '.mo-prod').length; expect(total).toBe(a.ev('PRODUCTS.filter(p=>!p.recetaOnly).length'));
    a.ev("_moUi.q='napo'; _moRenderList()"); expect($$(a, '.mo-prod').length).toBe(1); a.ev("_moUi.q=''; _moRenderList()");
    a.ev("_moToggleProduct(PRODUCTS[1].id, false)"); a.ev("_moUi.filter='hidden'; _moRefresh()"); expect($$(a, '.mo-prod').length).toBe(1);
    a.ev("_moUi.filter='all'; _moRefresh()");
    const cats = () => $$(a, '.mo-cat-name').map(e => e.textContent);
    const before = cats(); a.ev(`_moCatMove('${before[0]}', 1)`); expect(cats()[1]).toBe(before[0]);
    // la vista previa es el menú publicado: mismo orden de categorías, sin el producto oculto
    const prev = $$(a, '.mo-ph-cat').map(e => e.textContent); expect(prev).toEqual(a.on.publish.currentMenu().config.categories);
    expect(doc.getElementById('mo-side').textContent).not.toContain(a.ev('PRODUCTS[1].name'));
    // ajustes: el título se refleja en la vista previa sin perder el foco
    const input = doc.querySelector('[data-mo-set=title]'); input.value = 'Mi pizzería'; input.dispatchEvent(new a.window.Event('input', { bubbles: true }));
    expect(doc.querySelector('.mo-ph-head b').textContent).toBe('Mi pizzería'); expect(doc.querySelector('[data-mo-set=title]')).toBe(input);
    a.window.close();
  }, 60000);
});

describe('Fotos: una sola forma de cargarlas (SAHTEN.photos)', () => {
  const open = async () => { const a = await app(); await a.p.openDemo(); a.window.sahtenTour && a.window.sahtenTour.close(); a.ev("showPanel('menuonline'); renderMenuOnline();"); return a; };
  const $$ = (a, sel) => Array.from(a.window.document.querySelectorAll(sel));
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  it('Menú Online: cada producto y cada categoría tienen su miniatura de foto, y de ahí se salta a la receta y al Menú', async () => {
    const a = await open();
    const pid = a.ev('PRODUCTS.find(p=>!p.recetaOnly).id'); const cat = a.ev('PRODUCTS.find(p=>!p.recetaOnly).category');
    expect(a.window.document.querySelector(`[data-photo="${pid}"]`)).toBeTruthy();
    expect(a.window.document.querySelector(`[data-photo="${a.window.SAHTEN.photos.categoryKey(cat)}"]`)).toBeTruthy();
    expect(a.window.document.querySelector(`[data-photo="${pid}"]`).getAttribute('aria-label')).toMatch(/^Agregar foto a /);
    a.ev(`SAHTEN_IMAGES['${pid}']='${PNG}'; SAHTEN.photos.refresh('${pid}')`);                             // al llegar una foto, todo se actualiza solo
    expect(a.window.document.querySelector(`[data-photo="${pid}"] img`)).toBeTruthy();
    expect(a.window.document.querySelector(`[data-photo-del="${pid}"]`).hidden).toBe(false);
    $$(a, `[data-mo-recipe="${pid}"]`)[0].click();                                                          // 🍳 abre la receta de ese producto
    expect(a.window.document.getElementById('recipe-overlay').classList.contains('open')).toBe(true);
    expect(a.window.document.querySelector(`#recipe-body [data-photo="${pid}"] img`)).toBeTruthy();          // y ahí está la misma foto
    a.ev('closeRecipe()');
    $$(a, `[data-mo-menu="${pid}"]`)[0].click();                                                            // 💲 abre el Menú filtrado por ese producto
    expect(a.ev('currentPanel')).toBe('productos'); expect(a.window.document.getElementById('prod-search').value).toBe(a.ev(`PRODUCTS.find(p=>p.id==='${pid}').name`));
    expect(a.window.document.querySelector(`#prod-grid-container [data-photo="${pid}"]`)).toBeTruthy();               // el Menú también tiene la miniatura
    a.window.close();
  }, 60000);
  it('la foto de una categoría se publica: menu.json la referencia, se genera su archivo y la vista previa la lleva incrustada', async () => {
    const a = await open();
    const cat = a.ev('PRODUCTS.find(p=>!p.recetaOnly).category'); const key = a.window.SAHTEN.photos.categoryKey(cat);
    expect(key).toMatch(/^cat_[a-z0-9_]+$/);
    expect(a.on.publish.currentMenu().config.categoryImages).toEqual({});
    a.ev(`SAHTEN_IMAGES['${key}']='${PNG}'`);
    expect(a.on.publish.currentMenu().config.categoryImages[cat]).toBe('img/' + key + '.jpg');
    expect(a.on.publish.previewHtml()).toContain(PNG);
    a.window.close();
  }, 60000);
  it('quitar la foto (con confirmación) la borra en todas las miniaturas', async () => {
    const a = await open(); const pid = a.ev('PRODUCTS.find(p=>!p.recetaOnly).id');
    a.ev(`SAHTEN_IMAGES['${pid}']='${PNG}'; SAHTEN.photos.refresh('${pid}')`);
    const done = a.window.SAHTEN.photos.remove(pid, 'Test'); await wait(20);
    const ok = a.window.document.querySelector('.sd-actions .primary, .sd-actions button:last-child'); ok.click(); expect(await done).toBe(true);
    expect(a.ev(`SAHTEN_IMAGES['${pid}']`)).toBeUndefined(); expect(a.window.document.querySelector(`[data-photo="${pid}"] img`)).toBeNull();
    a.window.close();
  }, 60000);
});

describe('Menú Online (admin): constructor modular del sitio web', () => {
  let A;
  const open = async () => { A = await app(); await A.p.openDemo(); A.window.sahtenTour && A.window.sahtenTour.close(); A.ev("showPanel('menuonline'); renderMenuOnline(); _moTab('site');"); return A; };
  const $ = sel => A.window.document.querySelector(sel); const $$ = (a, sel) => Array.from(A.window.document.querySelectorAll(sel));
  const type = (a, sel, v) => { const el = $(sel); el.value = v; el.dispatchEvent(new A.window.Event('input', { bubbles: true })); };
  it('hay una tarjeta por sección; el demo las trae encendidas y se puede apagar, mover y abrir', async () => {
    const a = await open();
    expect($$(a, '.sb-mod').map(m => m.dataset.mod)).toEqual(a.ev('SAHTEN_SITE.normalizeSite(MENU_CONFIG.site).order'));
    expect($('#mo-tab-menu').hidden).toBe(true); expect($('[data-sb-enabled]').checked).toBe(true);
    expect($('[data-mod=menu] [data-sb-on]')).toBeNull();                                             // el menú no se apaga
    $('[data-sb-on=banda]').click(); $('[data-sb-on=banda]').dispatchEvent(new a.window.Event('change', { bubbles: true }));
    const off = a.ev('MENU_CONFIG.site.banda.on'); a.ev("_moSite().banda.on = true");
    const first = $$(a, '.sb-mod')[0].dataset.mod; $(`[data-sb-move=${first}][data-d="1"]`).click(); expect($$(a, '.sb-mod')[1].dataset.mod).toBe(first);
    $('[data-sb-open=faq]').click(); expect($('[data-mod=faq] .sb-edit')).toBeTruthy(); expect($('[data-mod=hero] .sb-edit')).toBeNull(); expect(off).toBeDefined();
    a.window.close();
  }, 60000);
  it('editar un campo cambia el menú publicado y la vista previa; agregar y quitar reseñas; todo se guarda en el proyecto', async () => {
    const a = await open(); const win = a.window;
    expect($('[data-mod=hero]').classList.contains('open')).toBe(true); type(a, '[data-sb="hero.title"]', 'Mi portada nueva');   // la portada viene abierta
    $('[data-sb-open=resenas]').click(); const n0 = $$(a, '[data-sb-l="resenas.items"][data-k=text]').length; $('[data-sb-add="resenas.items"]').click();
    type(a, `[data-sb-l="resenas.items"][data-i="${n0}"][data-k=text]`, 'Excelente');
    const m = a.on.publish.currentMenu(); expect(m.site.hero.title).toBe('Mi portada nueva'); expect(m.site.resenas.items.at(-1).text).toBe('Excelente');
    $(`[data-sb-del="resenas.items"][data-i="${n0}"]`).click(); expect(a.on.publish.currentMenu().site.resenas.items).toHaveLength(n0);
    expect(a.on.publish.previewHtml()).toContain('Mi portada nueva');                                  // la vista previa es la página real
    expect(a.ev('SAHTEN.project.collect().online.menuConfig.site.hero.title')).toBe('Mi portada nueva');
    // la descripción de producto se edita en la pestaña Menú y también se guarda
    a.ev("_moTab('menu')"); $('[data-mo-desc]').click(); const pid = $('[data-mo-pdesc]').dataset.moPdesc; type(a, '[data-mo-pdesc]', 'Descripción nueva');
    expect(a.ev('SAHTEN.project.collect().catalog.productos.find(p=>p.id===' + JSON.stringify(pid) + ').description')).toBe('Descripción nueva');
    win.close();
  }, 60000);
  it('con el sitio apagado, el editor igual muestra en la vista previa lo que se escribe (y avisa que no se publica)', async () => {
    const a = await open(); const win = a.window;
    $('[data-sb-enabled]').checked = false; $('[data-sb-enabled]').dispatchEvent(new win.Event('change', { bubbles: true }));
    type(a, '[data-sb="hero.title"]', 'Portada con sitio apagado');
    expect(a.on.publish.currentMenu().site).toBeNull();                                                  // lo publicado: solo el menú
    expect(a.on.publish.previewHtml()).not.toContain('Portada con sitio apagado');
    expect(a.on.publish.previewHtml({ forceSite: true })).toContain('Portada con sitio apagado');        // la vista previa del editor sí
    expect($('.sb-offnote')).toBeTruthy();
    // con la nube conectada, la vista previa NO baja el menú publicado (pisaría lo que se escribe) ni puede enviar pedidos
    a.ev("SAHTEN_SUPABASE.url='https://x.supabase.co';SAHTEN_SUPABASE.anonKey='k';SAHTEN_SUPABASE.storeId='s1'");
    expect(a.on.publish.currentMenu().supabase).toBeTruthy();
    expect(a.on.publish.previewHtml({ forceSite: true })).not.toContain('x.supabase.co'); win.close();
  }, 60000);
  it('cargar un logo lo muestra en la vista previa, lo guarda con el proyecto y se puede quitar sin cambiar la marca de la app', async () => {
    const a = await open(); const w = a.window;
    w.TextEncoder = TextEncoder;
    const before = a.ev('custLoad().appLogo');
    const input = $('[data-sb-logo]');
    Object.defineProperty(input, 'files', { value: [{ name: 'logo.svg', type: 'image/svg+xml', size: 150, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><path d="M0 0L20 0L10 10Z" fill="#fff"/></svg>' }] });
    input.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(50);
    const logo = a.on.publish.currentMenu().site.logo;
    expect(logo).toMatch(/^data:image\/svg\+xml;base64,/);
    expect($('img[alt="Logo de la tienda"]').src).toBe(logo);
    $('[data-sb-logo-color]').checked = true; $('[data-sb-logo-color]').dispatchEvent(new w.Event('change', { bubbles: true }));
    expect(a.on.publish.currentMenu().site.logoUseTextColor).toBe(true);
    expect(a.on.publish.previewHtml()).toContain(logo);
    expect(a.p.collect().online.menuConfig.site.logo).toBe(logo);
    expect(a.ev('custLoad().appLogo')).toBe(before);
    $('[data-sb-logo-remove]').click();
    expect(a.on.publish.currentMenu().site.logo).toBeUndefined();
    expect($('img[alt="Logo de la tienda"]')).toBeNull();
    w.close();
  }, 60000);
  it('apagar el sitio publica solo el menú; la foto de la portada viaja a la carpeta', async () => {
    const a = await open();
    a.ev("SAHTEN_IMAGES.site_hero='data:image/png;base64,iVBORw0KGgo='"); expect(a.on.publish.currentMenu().site.images.hero).toBe('img/site_hero.jpg');
    expect(a.on.publish.previewHtml()).toContain('data:image/png;base64,iVBORw0KGgo=');                 // en la vista previa la foto va incrustada
    $('[data-sb-enabled]').checked = false; $('[data-sb-enabled]').dispatchEvent(new a.window.Event('change', { bubbles: true }));
    expect(a.on.publish.currentMenu().site).toBeNull(); a.window.close();
  }, 60000);
});

describe('Menú Online (admin): reseñas de Google e importar/exportar contenido', () => {
  let A; const $ = sel => A.window.document.querySelector(sel);
  const open = async () => { A = await app(); await A.p.openDemo(); A.window.sahtenTour && A.window.sahtenTour.close(); A.ev("showPanel('menuonline'); renderMenuOnline(); _moTab('site'); _sbUi.open='resenas'; _sbRenderList();"); return A; };
  it('trae las reseñas de Google con el ID y la clave del equipo, y quedan editables; los errores se explican', async () => {
    await open(); const calls = [];
    A.window.fetch = async (url, o) => { calls.push({ url, o }); return calls.length === 1 ? { ok: false, status: 403, json: async () => ({}) } : { ok: true, status: 200, json: async () => ({ rating: 4.7, userRatingCount: 88, reviews: [{ text: { text: 'Excelente' }, authorAttribution: { displayName: 'Ana' } }, { text: { text: 'Muy rico' }, authorAttribution: { displayName: 'Beto' } }] }) }; };
    await A.window._sbGoogle(); expect($('#sb-google-msg').textContent).toMatch(/Completá/);                                  // sin ID ni clave
    const set = (sel, v) => { const el = $(sel); el.value = v; el.dispatchEvent(new A.window.Event('input', { bubbles: true })); };
    set('[data-sb="resenas.placeId"]', 'places/ChIJ-test'); set('[data-sb-gkey]', 'KEY123');
    await A.window._sbGoogle(); expect($('#sb-google-msg').textContent).toMatch(/Google rechazó la clave/);
    await A.window._sbGoogle(); expect(calls[1].url).toContain('/places/ChIJ-test'); expect(calls[1].o.headers['X-Goog-Api-Key']).toBe('KEY123');
    const m = A.on.publish.currentMenu().site.resenas; expect(m.items.map(i => i.author)).toEqual(['Ana', 'Beto']); expect(m.lead).toBe('★ 4,7 · 88 reseñas en Google');
    expect(A.ev('JSON.stringify(SAHTEN.project.collect())')).not.toContain('KEY123');                                          // la clave no viaja en el proyecto
    expect(A.window.localStorage.getItem('sahten-google-key')).toBe('KEY123');
    A.window.close();
  }, 60000);
  it('exportar e importar contenido entre proyectos', async () => {
    await open(); const txt = A.window.SAHTEN_SITE.exportSiteContent(A.ev('MENU_CONFIG.site'));
    A.ev("showConfirm = (t, x, cb) => cb();"); const file = new A.window.File([JSON.stringify({ format: 'sahten-sitio', version: 1, site: { faq: { on: true, title: 'FAQ nueva', items: [{ q: '¿P?', a: 'R' }] } } })], 'sitio.json');
    A.window._sbImport(file); await wait(80);
    expect(A.ev('MENU_CONFIG.site.faq.title')).toBe('FAQ nueva'); expect(A.ev('MENU_CONFIG.site.historia.title')).toBeTruthy();   // lo demás sigue
    expect(JSON.parse(txt).format).toBe('sahten-sitio'); A.window.close();
  }, 60000);
});


describe('fotos en la nube desde la app real', () => {
  it('conserva las fotos locales y publica fotos nuevas y eliminadas con la opción automática', async () => {
    const a = await app(); await a.p.openDemo(); const w = a.window;
    Object.defineProperty(w.crypto, 'subtle', { value: webcrypto.subtle });
    let inventory=[];
    const calls = backend(w, {
      '/auth/v1/token': { body: { access_token: 'T', refresh_token: 'R', expires_in: 3600, user: { id: 'u1' } } },
      '/rest/v1/stores?select': { body: [{ id: 'st-1', slug: 'mi-local' }] }, '/rest/v1/stores': { status: 204 },
      '/rest/v1/orders': { body: [] }, '/rest/v1/menus': { status: 204 }, '/storage/v1/object/list/sahten-photos': () => ({body:inventory}), '/storage/v1/object/sahten-photos/': { body: {} },
    });
    await a.on.connect({ url: URL_OK, anonKey: ANON, slug: 'mi-local', email: 'owner@test.com', password: 'password' });
    const id = a.on.publish.currentMenu().products[0].id;
    w.SAHTEN_IMAGES[id] = 'data:image/png;base64,AQID'; w.SAHTEN.photos.refresh(id);
    expect(a.on.photoPublisher.info().pending).toBe(false); // desactivado por defecto
    a.on.setAutoPhotos(true); await a.on.photoPublisher.flush();
    const uploads = calls.filter(c => c.url.includes('/storage/v1/object/sahten-photos/') && c.method === 'POST');
    expect(uploads).toHaveLength(1); expect([...uploads[0].body]).toEqual([1,2,3]);
    let menu = calls.filter(c => c.url.includes('/rest/v1/menus') && c.method === 'POST').at(-1).body.json;
    expect(menu.products.find(p => p.id === id).image).toMatch(/storage.*st-1\/[a-f0-9]{64}\.png/);
    expect(a.p.collect().images[id]).toBe('data:image/png;base64,AQID');
    expect(a.p.collect().online.menuConfig.autoSyncPhotos).toBe(true);
    a.ev("showPanel('nube')"); await a.on.ui.render();
    expect(w.document.getElementById('panel-nube').textContent).toMatch(/Fotos publicadas/);
    // A new authenticated client resets the in-memory upload map. Inventory
    // still recognises exact bytes and does not POST the same photo again.
    inventory=[{id:'photo-fixture',name:uploads[0].url.split('/').at(-1),metadata:{size:3,mimetype:'image/png',eTag:'"'+createHash('md5').update(Buffer.from([1,2,3])).digest('hex')+'"'}}];
    a.on.signOut();await a.on.signIn('owner@test.com','password');
    await a.on.controller.syncMenu();
    expect(calls.filter(c=>c.url.includes('/storage/v1/object/sahten-photos/')&&c.method==='POST')).toHaveLength(1);
    expect(calls.filter(c=>c.url.includes('/storage/v1/object/list/sahten-photos'))).toHaveLength(2);
    delete w.SAHTEN_IMAGES[id]; w.SAHTEN.photos.refresh(id); await a.on.photoPublisher.flush();
    menu = calls.filter(c => c.url.includes('/rest/v1/menus') && c.method === 'POST').at(-1).body.json;
    expect(menu.products.find(p => p.id === id).image).toBeNull();
    expect(calls.filter(c => c.url.includes('/storage/v1/object/sahten-photos/') && c.method === 'POST')).toHaveLength(1);
    a.on.signOut(); w.close();
  }, 60000);
});

it('guardar horario usa solo su RPC, confirma en web y conserva el borrador de tarifas',async()=>{
 const a=await app();try{await a.p.openDemo();const w=a.window;
 const hours={enabled:true,timeZone:'America/Argentina/Buenos_Aires',weekly:Array.from({length:7},()=>[]),exceptions:[]};
 let remote={opening:{hours,revision:'r1'},delivery:{hours,revision:'d1'}};
 const calls=backend(w,{
  '/auth/v1/token':{body:{access_token:'T',refresh_token:'R',expires_in:3600,user:{id:'u1',email:'owner@test.invalid'}}},
  '/rest/v1/stores?select':{body:[]},'/rest/v1/stores':{status:201,body:[{id:'st-1',slug:'mi-local'}]},'/rest/v1/orders':{body:[]},
  '/rpc/get_product_sales_availability':{body:{sales:[],visibility:[]}},'/rpc/get_delivery_service_state':{body:{enabled:true}},'/rpc/get_delivery_zone_states':{body:{revision:'none',zones:[]}},
  '/rpc/get_store_service_hours':()=>({body:remote}),'/rpc/set_store_service_hours':c=>{remote={...remote,[c.body.p_kind]:{hours:c.body.p_hours,revision:'r2'}};return {body:remote[c.body.p_kind]};},
 });
 await a.on.connect({url:URL_OK,anonKey:ANON,slug:'mi-local',email:'owner@test.invalid',password:'fixture'});
 await vi.waitFor(()=>expect(w._getTiendaConfig().openingHours).toEqual(hours));
 w.eval("_ajNavTab('delivery')");const d=w.document;expect(d.getElementById('service-hours-settings').textContent).toContain('Apertura y retiro en local');
 const price=d.createElement('input');price.id='tariff-draft';price.value='7777';d.body.append(price);price.focus();
 const changed={...hours,weekly:hours.weekly.map((v,i)=>i===1?[{start:'12:00',end:'15:30'}]:v)};
 expect(w.SAHTEN.delivery.hours.save('opening',changed,'r1')).toBe(true);await a.on.hoursPublisher.flush();
 expect(a.on.hoursPublisher.info().pending).toBe(0);expect(d.querySelector('[data-hours-status=opening]').textContent).toContain('confirmado');
 const write=calls.find(c=>c.url.includes('/rpc/set_store_service_hours'));expect(write.body).toEqual({p_store_id:'st-1',p_kind:'opening',p_hours:changed,p_expected_revision:'r1'});await vi.waitFor(()=>expect(calls.slice(calls.indexOf(write)+1).some(c=>c.url.includes('/rpc/get_store_service_hours'))).toBe(true));expect(calls.slice(calls.indexOf(write)+1).filter(c=>c.url.includes('/rpc/get_')).map(c=>c.url.split('/rpc/')[1]).sort()).toEqual(['get_store_delivery_configuration','get_store_service_hours']);expect(calls.some(c=>c.url.includes('/rest/v1/menus'))).toBe(false);expect(d.activeElement).toBe(price);expect(price.value).toBe('7777');
 }finally{a.window.close();}
},60000);

it('Guardar delivery aplica mínimos en su RPC y confirma sin publicar catálogo, pagos ni horarios',async()=>{
 const a=await app();try{await a.p.openDemo();const w=a.window;
 const {sahtenDeliveryPolicy}=await import('../src/delivery/preset.js');
 const policy={...sahtenDeliveryPolicy(),active:true};w._saveTiendaConfig({...w._getTiendaConfig(),deliveryV2:policy,deliveryHours:policy.hours});
 w.SAHTEN.delivery.client.provider=async()=>({configured:true});w.SAHTEN.libs.leaflet=async()=>{};
 let remote=null;
 const calls=backend(w,{
  '/auth/v1/token':{body:{access_token:'T',refresh_token:'R',expires_in:3600,user:{id:'u1',email:'owner@test.invalid'}}},
  '/rest/v1/stores?select':{body:[]},'/rest/v1/stores':{status:201,body:[{id:'st-1',slug:'mi-local'}]},'/rest/v1/orders':{body:[]},
  '/rpc/get_product_sales_availability':{body:{sales:[],visibility:[]}},'/rpc/get_delivery_service_state':{body:{enabled:true}},'/rpc/get_delivery_zone_states':{body:{revision:policy.revision,zones:[]}},
  '/rpc/get_store_service_hours':{body:{}},'/rpc/get_store_delivery_configuration':()=>({body:remote}),
  '/rpc/set_store_delivery_configuration':c=>{remote={configuration:c.body.p_configuration,revision:c.body.p_request_id,updatedAt:'2026-10-30T23:00:00Z'};return {body:remote};},
 });
 await a.on.connect({url:URL_OK,anonKey:ANON,slug:'mi-local',email:'owner@test.invalid',password:'fixture'});await a.on.readStates();
 w.eval("_ajNavTab('delivery')");const d=w.document,minimum=d.querySelector('[data-df="minOrder"]');expect(minimum).not.toBeNull();minimum.value='12000';minimum.dispatchEvent(new w.Event('change',{bubbles:true}));
 d.querySelector('[data-action="save"]').click();await wait(50);await a.on.configurationPublisher.flush();
 expect(w._getTiendaConfig().deliveryV2.zones[0].minOrder).toBe(12000);expect(d.querySelector('[data-delivery-config-status]').textContent).toContain('confirmada');
 const writes=calls.filter(c=>c.url.includes('/rpc/set_store_delivery_configuration'));expect(writes).toHaveLength(1);expect(writes[0].body.p_configuration.policy.zones[0].minOrder).toBe(12000);
 expect(JSON.stringify(writes[0].body)).not.toMatch(/products|paymentMethods|openingHours|"hours"/);expect(calls.some(c=>c.url.includes('/rest/v1/menus'))).toBe(false);expect(w._getTiendaConfig().deliveryConfigurationRevision).toBe(remote.revision);
 }finally{a.window.close();}
},60000);
