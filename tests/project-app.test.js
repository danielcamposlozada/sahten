// El proyecto como archivo, con la app real (jsdom): abrir, editar, guardar solo, reabrir, respaldos.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buildTestBundle, openApp } from './app-harness.js';
import { readJSON, root } from './helpers.js';
import { createMemoryAdapter } from '../src/project/adapters/memory.js';
import { serialize, migrate, emptyFile, fileToLegacy, contentHash } from '../src/project/schema.js';
import { ago, indicatorText } from '../src/project/indicator.js';

beforeAll(async () => { await buildTestBundle(); }, 120000);

/** App con un «disco» en memoria compartido entre aperturas. */
async function app(disk) {
  const a = await openApp();
  const mem = createMemoryAdapter({ files: disk });
  Object.assign(a.window.SAHTEN.project.adapter, { ...mem, store: disk });
  a.p = a.window.SAHTEN.project; a.s = a.p.session; a.mem = mem; a.disk = disk;
  a.ev = code => a.window.eval(code);
  return a;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const prices = a => Array.from(a.ev('PRODUCTS.map(mostradorFinalPrice)'));
const bizKeys = w => Object.keys(w.localStorage).concat(Array.from({ length: w.localStorage.length }, (_, i) => w.localStorage.key(i))).filter(k => /^(sahten_orders|sahten_customers|sahten_menu_config|sahten_tienda|sahten_report_data|sahten_mostrador|sahten_proj_snapshots|sahten_v4_data|sahten-customization|sahten_notifications)/.test(k));

describe('el proyecto es un archivo', () => {
  it('arranca en blanco con la bienvenida y sin proyecto abierto', async () => {
    const a = await app({});
    expect(a.window.document.getElementById('proj-welcome')).toBeTruthy();
    expect(a.ev('PRODUCTS.length')).toBe(0);
    expect(a.s.info().status).toBe('closed');
    a.window.close();
  }, 60000);

  it('demo → guardar como → editar → se guarda solo a los 2 s → reabrir da lo mismo; nada del negocio en localStorage', async () => {
    const disk = {};
    const a = await app(disk);
    await a.p.openDemo();
    expect(a.ev('PRODUCTS.length')).toBe(6);
    expect(a.s.info()).toMatchObject({ status: 'unsaved', hasFile: false });
    a.mem.queueSaveAs('Mi local.sahten');
    await a.s.saveAs();
    expect(disk['Mi local.sahten']).toBeTruthy();

    // datos del negocio que viven en módulos viejos: pedido, cliente, imagen, personalización, menú online
    a.ev(`SAHTEN_ORDERS.push({id:'o1',num:1,items:[{productId:'pizza_napo',qty:2}],status:'done',total:5000}); _saveOrders();
          SAHTEN_CUSTOMERS.push({id:'c1',name:'Ana'}); _saveCustomers();
          window.SAHTEN_IMAGES.pizza_napo='data:image/png;base64,AAAA';
          localStorage.setItem('sahten-customization', JSON.stringify({brandName:'La Esquina'}));
          MENU_CONFIG.whatsapp='5491100000000'; _saveMenuConfig();`);
    a.ev("PRODUCTS[0].priceAdj=1.1");
    a.p.markDirty();
    expect(a.s.info().status).toBe('dirty');
    // Verificar el archivo que escribió el guardado automático, sin forzarlo.
    // El render puede reprogramar el debounce y un margen fijo de 300 ms no alcanza.
    await expect.poll(()=>({status:a.s.info().status,price:JSON.parse(disk['Mi local.sahten']).catalog.productos[0].priceAdj}),{timeout:8000}).toEqual({status:'saved',price:1.1});
    const saved = JSON.parse(disk['Mi local.sahten']);
    expect(saved.catalog.productos[0].priceAdj).toBe(1.1);
    expect(saved.sales.orders).toHaveLength(1);
    expect(saved.sales.customers[0].name).toBe('Ana');
    expect(saved.images.pizza_napo).toMatch(/^data:image/);
    expect(saved.settings.customization.brandName).toBe('La Esquina');
    expect(saved.online.menuConfig.whatsapp).toBe('5491100000000');
    expect(bizKeys(a.window)).toEqual([]);                      // sin localStorage para datos del negocio
    const before = prices(a); a.window.close();

    // otra «instalación»: abre el archivo
    const b = await app(disk);
    b.mem.queueOpen('Mi local.sahten', disk['Mi local.sahten']);
    await b.s.openFromPicker();
    expect(prices(b)).toEqual(before);
    expect(b.ev('SAHTEN_ORDERS.length')).toBe(1);
    expect(b.ev('SAHTEN_CUSTOMERS[0].name')).toBe('Ana');
    expect(b.ev('SAHTEN_IMAGES.pizza_napo')).toMatch(/^data:image/);
    expect(b.ev('MENU_CONFIG.whatsapp')).toBe('5491100000000');
    expect(JSON.parse(b.ev('localStorage.getItem("sahten-customization")')).brandName).toBe('La Esquina');
    // abrir y no tocar nada no reescribe el archivo
    const text = disk['Mi local.sahten'];
    await wait(2300); await b.s.saveNow();
    expect(disk['Mi local.sahten']).toBe(text);
    b.window.close();
  }, 60000);

  it('venta manual de retiro con Supabase inaccesible se guarda en .sahten y reabre una única vez',async()=>{
    const disk={},a=await app(disk),w=a.window;
    try {
      await a.p.openDemo();a.mem.queueSaveAs('Venta-offline.sahten');await a.s.saveAs();
      w.fetch=vi.fn(async()=>({ok:false,status:402,json:async()=>({message:'quota'})}));
      w.showPanel('mostrador');w.mostSetTab('pedido');w.document.querySelector('.most-product-add').click();
      await w.mostradorCheckout();await w.mostradorCheckout();
      expect(a.ev('SAHTEN_ORDERS.length')).toBe(1);
      const id=a.ev('SAHTEN_ORDERS[0].id');expect(id).toMatch(/^ord_/);
      await expect.poll(()=>JSON.parse(disk['Venta-offline.sahten']).sales.orders.map(o=>o.id),{timeout:8000}).toEqual([id]);
      const b=await app(disk);try{b.mem.queueOpen('Venta-offline.sahten',disk['Venta-offline.sahten']);await b.s.openFromPicker();expect(b.ev('SAHTEN_ORDERS.length')).toBe(1);expect(b.ev('SAHTEN_ORDERS[0].id')).toBe(id);}finally{b.window.close();}
    }finally{w.close();}
  },60000);

  it('agregar clientes y medios de pago por botón activa guardado y los conserva en otra apertura', async () => {
    const disk={}; const a=await app(disk),w=a.window,d=w.document;
    await a.p.openDemo(); a.mem.queueSaveAs('Persistencia.sahten'); await a.s.saveAs();
    w.showPanel('mostrador'); w.mostSetTab('clientes');
    // Sin input/change pendientes: reproduce esperar antes de pulsar Agregar.
    d.getElementById('cust-new-name').value='Cliente persistente';
    d.getElementById('cust-new-phone').value='123456';
    w.custAddNew();
    expect(a.s.info().status).toBe('dirty');
    // La carga/render puede reprogramar el debounce en equipos lentos: esperar
    // la escritura observable, sin forzar saveNow ni depender de un margen de 300 ms.
    await expect.poll(()=>JSON.parse(disk['Persistencia.sahten']).sales.customers[0]?.name,{timeout:8000}).toBe('Cliente persistente');
    w.mostSetTab('pedido'); w.openPaymentManager();
    d.getElementById('pay-new-name').value='Pago de prueba'; w.payAddNew();
    expect(a.s.info().status).toBe('dirty');
    await expect.poll(()=>JSON.parse(disk['Persistencia.sahten']).sales.payments[0]?.name,{timeout:8000}).toBe('Pago de prueba');
    const customerId=a.ev('SAHTEN_CUSTOMERS[0].id'),paymentId=a.ev('MOSTRADOR_PAYMENTS[0].id');
    w.sahtenAsk=async()=> 'Actualizado';
    await w.custEdit(customerId); await w.payEdit(paymentId);
    await expect.poll(()=>{const s=JSON.parse(disk['Persistencia.sahten']).sales;return [s.customers[0]?.name,s.payments[0]?.name];},{timeout:8000}).toEqual(['Actualizado','Actualizado']);
    w.close();
    const b=await app(disk);
    b.mem.queueOpen('Persistencia.sahten',disk['Persistencia.sahten']); await b.s.openFromPicker();
    expect(b.ev('SAHTEN_CUSTOMERS[0].name')).toBe('Actualizado');
    expect(b.ev('MOSTRADOR_PAYMENTS[0].name')).toBe('Actualizado');
    b.window.sahtenConfirm=async()=>true;
    await b.window.custDeleteClient(customerId); await b.window.payDelete(paymentId);
    await expect.poll(()=>{const s=JSON.parse(disk['Persistencia.sahten']).sales;return [s.customers.length,s.payments.length];},{timeout:8000}).toEqual([0,0]);
    const saved=JSON.parse(disk['Persistencia.sahten']);
    expect(saved.sales.customers).toHaveLength(0); expect(saved.sales.payments).toHaveLength(0);
    expect(bizKeys(b.window)).toEqual([]);
    b.window.close();
  },60000);

  it('abrir un proyecto no mezcla datos con el anterior', async () => {
    const disk = {}; const a = await app(disk);
    await a.p.openDemo();
    a.ev("SAHTEN_ORDERS.push({id:'x',num:1,items:[]}); _saveOrders();");
    const vacio = emptyFile('Vacío'); vacio.project.id = 'pv';
    a.mem.queueOpen('Vacío.sahten', serialize(vacio));
    await a.s.openFromPicker();
    expect(a.ev('PRODUCTS.length')).toBe(0);
    expect(a.ev('SAHTEN_ORDERS.length')).toBe(0);
    expect(a.ev('GASTOS_OP.length')).toBe(0);
    a.window.close();
  }, 60000);

  it('cada proyecto/tienda conserva su nombre y colores: al abrir otro, la marca cambia (no queda la anterior)', async () => {
    const disk = {}; const a = await app(disk);
    const casa = emptyFile('Casapan'); casa.project.id = 'pc'; casa.settings.customization = { brandName: 'Casapan', logoStyle: 'text', paletteId: 'wine' };
    const sah = emptyFile('Sahten'); sah.project.id = 'ps'; sah.settings.customization = { brandName: 'Sahten Store', logoStyle: 'text', paletteId: 'forest' };
    const slot = () => a.window.document.getElementById('brand-logo-slot').textContent;
    const primary = () => a.window.document.documentElement.style.getPropertyValue('--primary').trim().toLowerCase();
    a.mem.queueOpen('Casapan.sahten', serialize(casa)); await a.s.openFromPicker();
    expect(slot()).toContain('Casapan'); expect(primary()).toBe('#5c1d2e');
    a.mem.queueOpen('Sahten.sahten', serialize(sah)); await a.s.openFromPicker();
    expect(slot()).toContain('Sahten Store'); expect(slot()).not.toContain('Casapan'); expect(primary()).toBe('#1f4636');
    a.mem.queueOpen('Casapan.sahten', serialize(casa)); await a.s.openFromPicker();
    expect(slot()).toContain('Casapan'); expect(primary()).toBe('#5c1d2e');
    a.window.close();
  }, 60000);

  it('abre un collectState() de v3 (.json), lo convierte y exige guardarlo como .sahten', async () => {
    const disk = {}; const a = await app(disk);
    const legacy = readJSON('tests/fixtures/legacy/v3-pizzeria.json');
    a.mem.queueOpen('Sahten_Proyecto_principal.json', JSON.stringify(legacy));
    const r = await a.s.openFromPicker();
    expect(r.converted).toBe(true);
    expect(a.ev('PRODUCTS.length')).toBe(legacy.PRODUCTS.length);
    expect(a.s.info().status).toBe('unsaved');
    a.mem.queueSaveAs('Convertido.sahten');
    await a.s.saveNow();
    expect(migrate(disk['Convertido.sahten']).kind).toBe('project');
    expect(JSON.parse(disk['Convertido.sahten']).format).toBe('sahten');
    a.window.close();
  }, 60000);

  it('conserva los datos online de un archivo aunque esta instalación no los use', async () => {
    const disk = {}; const a = await app(disk);
    const f = emptyFile('Con online'); f.project.id = 'po';
    f.online.supabase = { url: 'https://x.supabase.co', anonKey: 'k', storeId: 'tienda-1' }; f.futuro = { a: 1 };
    f.catalog.tiers = [{ id: 'T1', name: 'A', factor: 2 }];
    a.mem.queueOpen('Online.sahten', serialize(f));
    await a.s.openFromPicker();
    a.ev("GASTOS_OP.push({id:'g1',name:'Alquiler',amount:100})");
    await a.s.saveNow();
    const saved = JSON.parse(disk['Online.sahten']);
    expect(saved.online.supabase.url).toBe('https://x.supabase.co');
    expect(saved.futuro).toEqual({ a: 1 });
    expect(saved.costs.gastosOp[0].amount).toBe(100);
    a.window.close();
  }, 60000);

  it('estrategia: respaldo previo → aplicar → deshacer deja el archivo idéntico', async () => {
    const disk = {}; const a = await app(disk);
    await a.p.openDemo(); a.mem.queueSaveAs('E.sahten'); await a.s.saveAs();
    await a.s.saveNow({ force: true });
    const before = disk['E.sahten']; const pricesBefore = prices(a);
    await a.s.backupBeforeStrategy();
    a.ev("PRODUCTS.forEach(p=>{p.priceAdj=1.15}); SAHTEN_PROJECT.lastStrategy={name:'x',at:new Date().toISOString(),changes:27}; recalcAll();");
    await a.s.saveNow();
    expect(disk['E.sahten']).not.toBe(before);
    expect(prices(a)).not.toEqual(pricesBefore);
    await a.s.restoreBackup('preStrategy');
    expect(disk['E.sahten']).toBe(before);
    const pa = prices(a); const dif = pa.map((v, i) => v !== pricesBefore[i] ? [i, a.ev(`PRODUCTS[${i}].id`), pricesBefore[i], v] : null).filter(Boolean);
    expect(dif).toEqual([]);
    expect(a.ev('SAHTEN_PROJECT.lastStrategy')).toBeUndefined();
    await a.s.saveNow();
    expect(disk['E.sahten']).toBe(before);
    a.window.close();
  }, 60000);

  it('Ajustes › Proyecto › Respaldos e importación se dibuja con los respaldos disponibles', async () => {
    const disk = {}; const a = await app(disk);
    await a.p.openDemo(); a.mem.queueSaveAs('R.sahten'); await a.s.saveAs();
    await a.s.backupBeforeStrategy();
    await a.window.SAHTEN.projectUi.renderBackupPanel();
    const html = a.window.document.getElementById('aj-tab-respaldos').innerHTML;
    expect(html).toMatch(/Restaurar respaldo de ayer/);
    expect(html).toMatch(/Deshacer última estrategia/);
    expect(html).not.toMatch(/Backup completo/);
    a.window.close();
  }, 60000);
});

describe('guardar → cargar no cambia nada (corrige combos y recetas de v3)', () => {
  it('el proyecto de ejemplo es un punto fijo: abrirlo y volver a cargarlo no mueve ni un precio', async () => {
    const a = await app({});
    await a.p.openDemo();
    const antes = prices(a); const h = contentHash(a.p.collect());
    for (let i = 0; i < 2; i++) await a.p.apply(migrate(JSON.parse(serialize(a.p.collect()))).file);
    expect(prices(a)).toEqual(antes);
    expect(contentHash(a.p.collect())).toBe(h);
    a.window.close();
  }, 60000);
  it('las filas de combo de v3 («Pizza Muzzarella x4», «Pizza Napolitana 1/2») conservan su cantidad al migrar', async () => {
    const a = await app({});
    const raw = fileToLegacy(migrate(readJSON('tests/fixtures/demo-raw-v3.sahten')).file);
    a.ev(`applyData(${JSON.stringify(raw)})`);
    const combos = JSON.parse(a.ev("JSON.stringify(PRODUCTS.find(p=>p.id==='combo_fiesta').combos)"));
    expect(combos.length).toBeGreaterThan(0);
    expect(combos.every(c => typeof c.qty === 'number' && c.qty > 0 && c.unit === 'u')).toBe(true);
    expect(combos.find(c => c.frac === '4').qty).toBe(4);
    expect(combos.find(c => c.frac === '1/2').qty).toBe(0.5);
    // ya no se pierden ni se multiplican al guardar y volver a cargar
    const c1 = prices(a);
    await a.p.apply(migrate(JSON.parse(serialize(a.p.collect()))).file);
    expect(prices(a)).toEqual(c1);
    a.window.close();
  }, 60000);
});

describe('«Nuevo proyecto» sin window.prompt (la app de escritorio no lo tiene)', () => {
  it('pide el nombre con un diálogo propio, crea el proyecto y abre el asistente', async () => {
    const a = await app({}); const w = a.window;
    w.prompt = () => null;                                         // como en el webview de Tauri
    a.p.adapter.queueSaveAs('Mi negocio.sahten');
    const run = a.window.SAHTEN.projectUi.run('new', true);
    await new Promise(r => setTimeout(r, 30));
    const input = w.document.querySelector('[role=dialog] input'); expect(input).toBeTruthy();
    input.value = 'Mi negocio';
    [...w.document.querySelectorAll('[role=dialog] button')].find(b => b.textContent === 'Aceptar').click();
    await run;
    await vi.waitFor(() => expect(a.p.session.info()).toMatchObject({ name: 'Mi negocio', status: 'saved' }), { timeout: 5000, interval: 25 });
    expect(w.document.getElementById('sw-ov')).toBeTruthy();       // asistente de configuración
    w.close();
  }, 60000);
  it('cancelar el diálogo no crea nada', async () => {
    const a = await app({}); const run = a.window.SAHTEN.projectUi.run('new', true);
    await new Promise(r => setTimeout(r, 30));
    [...a.window.document.querySelectorAll('[role=dialog] button')].find(b => b.textContent === 'Cancelar').click();
    await run; expect(a.p.session.info().status).toBe('closed');
    a.window.close();
  }, 60000);
  it('ningún archivo de la app usa prompt() (en escritorio devuelve null)', async () => {
    const fs = await import('node:fs'), path = await import('node:path'); const { root } = await import('./helpers.js');
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
    const bad = walk(path.join(root, 'src')).filter(f => f.endsWith('.js') && !f.endsWith('ask.js') && /(^|[^A-Za-z.])(window\.|w\.)?prompt\(/.test(fs.readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});

describe('abrir un .json de versiones anteriores y dónde se guarda', () => {
  it('se convierte en proyecto nuevo y pide YA dónde guardarlo (no queda «sin guardar» a medias)', async () => {
    const disk = {}; const a = await app(disk);
    const legacy = readJSON('tests/fixtures/legacy/v3-pizzeria.json');
    a.mem.queueOpen('Sahten_Proyecto_principal.json', JSON.stringify(legacy));
    a.mem.queueSaveAs('Recuperado.sahten');
    await a.p.open();
    expect(a.s.info()).toMatchObject({ status: 'saved', hasFile: true, fileName: 'Recuperado.sahten' });
    expect(JSON.parse(disk['Recuperado.sahten']).catalog.productos).toHaveLength(legacy.PRODUCTS.length);
    expect(a.ev('PRODUCTS.length')).toBe(legacy.PRODUCTS.length);
    a.window.close();
  }, 60000);
  it('el nombre propuesto sale del negocio', async () => {
    const disk = {}; const a = await app(disk); let suggested = null;
    const create = a.p.adapter.create; a.p.adapter.create = async (n, t) => { suggested = n; return create.call(a.p.adapter, n, t); };
    a.mem.queueOpen('x.json', JSON.stringify(readJSON('tests/fixtures/legacy/v3-pizzeria.json')));
    await a.p.open();
    expect(suggested).toMatch(/\.sahten$/); expect(suggested.length).toBeGreaterThan(7);
    a.window.close();
  }, 60000);
  it('reemplazar los datos del proyecto abierto con otro archivo (con confirmación y respaldo)', async () => {
    const disk = {}; const a = await app(disk);
    await a.p.openDemo(); a.mem.queueSaveAs('Mio.sahten'); await a.s.saveAs();
    a.window.showConfirm = (t, x, ok) => ok();
    const legacy = readJSON('tests/fixtures/legacy/v3-pizzeria.json');
    a.mem.queueOpen('copia.json', JSON.stringify(legacy));
    expect(await a.p.replaceFromFile()).toBe(true);
    expect(a.ev('PRODUCTS.length')).toBe(legacy.PRODUCTS.length);
    expect(a.s.info().hasFile).toBe(true); expect(a.s.info().fileName).toBe('Mio.sahten');
    expect((await a.s.backups()).preStrategy).toBeTruthy();
    await a.s.saveNow(); expect(JSON.parse(disk['Mio.sahten']).catalog.productos).toHaveLength(legacy.PRODUCTS.length);
    a.window.close();
  }, 60000);
  it('Ajustes › Proyecto: «Archivo y proyectos» muestra dónde está el archivo; «Respaldos e importación» trae importar', async () => {
    const disk = {}; const a = await app(disk);
    await a.p.openDemo(); a.mem.queueSaveAs('Mi local.sahten'); await a.s.saveAs();
    await a.window.SAHTEN.projectUi.renderBackupPanel();
    const html = a.window.document.getElementById('aj-tab-archivo').innerHTML, rsp = a.window.document.getElementById('aj-tab-respaldos').innerHTML;
    expect(html).toMatch(/Dónde está guardado/); expect(html).toMatch(/Mi local\.sahten/); expect(html).toMatch(/Cambiar ubicación/); expect(html).not.toMatch(/Importar una copia/);
    expect(rsp).toMatch(/Importar una copia de seguridad/); expect(rsp).toMatch(/Reemplazar los datos de este proyecto/);
    a.window.close();
  }, 60000);
  it('el indicador «Sin guardar» se puede tocar para guardar', async () => {
    const a = await app({}); await a.p.openDemo();
    const el = a.window.document.getElementById('autosave-badge');
    a.window.document.getElementById('workspace-switcher-btn');
    await new Promise(r => setTimeout(r, 1100));
    expect(a.s.info().status).toBe('unsaved'); expect(el.style.cursor).toBe('pointer');
    a.window.close();
  }, 60000);
});

describe('indicador de guardado', () => {
  const now = new Date(2026, 9, 5, 12, 0, 0);
  it('«Guardado hace X s»', () => {
    expect(ago(new Date(now - 2000), now)).toBe('ahora');
    expect(ago(new Date(now - 12000), now)).toBe('hace 12 s');
    expect(ago(new Date(now - 125000), now)).toBe('hace 2 min');
    expect(ago(new Date(now - 3 * 3600000), now)).toBe('hace 3 h');
    expect(indicatorText({ status: 'saved', savedAt: new Date(now - 7000) }, now)).toBe('✓ Guardado hace 7 s');
  });
  it('Guardando… / Error / sin guardar', () => {
    expect(indicatorText({ status: 'saving' })).toBe('⏳ Guardando…');
    expect(indicatorText({ status: 'error' })).toBe('⚠ Error al guardar');
    expect(indicatorText({ status: 'unsaved', canAutosave: false })).toMatch(/descargá una copia/);
    expect(indicatorText({ status: 'dirty', canAutosave: true })).toBe('● Cambios sin guardar');
  });
});

describe('demo de la pizzería y tour guiado', () => {
  it('el demo es la pizzería ficticia: pocos platos, con stock, gastos y canales listos', async () => {
    const a = await app({}); await a.p.openDemo();
    expect(a.ev('SAHTEN_PROJECT.name')).toMatch(/Pizzería/); expect(a.ev('PRODUCTS.length')).toBe(6);
    expect(a.ev('INGREDIENTES.length')).toBeGreaterThan(8); expect(a.ev('ENVASES.length')).toBeGreaterThan(2);
    expect(a.ev('totalGF()')).toBeGreaterThan(0); expect(a.ev('Object.keys(STOCK).length')).toBeGreaterThan(10);
    expect(a.ev('PRODUCTS.every(p => mostradorFinalPrice(p) > p.receta_cost && p.receta_cost > 0)')).toBe(true);
    a.window.close();
  }, 60000);
  it('el demo ya no abre el tour solo (acción 10); se inicia desde Ajustes, se puede salir, repetir y recorrer hasta el final', async () => {
    const a = await app({}); await a.p.openDemo(); const d = a.window.document;
    await new Promise(r => setTimeout(r, 600));
    expect(a.window.sahtenTour.isOpen()).toBe(false); expect(d.getElementById('st-tour')).toBeNull();
    await a.window.SAHTEN.projectUi.renderBackupPanel();
    const btn = Array.from(d.querySelectorAll('#aj-tab-ayuda button')).find(b => /Ver el tour/.test(b.textContent)); expect(btn).toBeTruthy();
    btn.click(); expect(a.window.sahtenTour.isOpen()).toBe(true); expect(d.getElementById('st-tour')).toBeTruthy();
    d.querySelector('[data-t=next]').click(); expect(d.querySelector('[role=dialog][aria-label="Tour guiado"]').textContent).toMatch(/Paso 2/);
    d.querySelector('[data-t=skip]').click(); expect(a.window.sahtenTour.isOpen()).toBe(false);
    btn.click(); expect(a.window.sahtenTour.isOpen()).toBe(true);
    for (let i = 0; i < 20 && a.window.sahtenTour.isOpen(); i++) d.querySelector('[data-t=next]').click();
    expect(a.window.sahtenTour.isOpen()).toBe(false); expect(a.window.sahtenTour.seen()).toBe(true);
    a.window.close();
  }, 60000);
  it('Ajustes › Ayuda y tour: «Volver a mostrar las guías» junto a «Ver el tour» borra las vistas y «No mostrar más», avisa y la guía vuelve', async () => {
    const a = await app({}); await a.p.openDemo(); const d = a.window.document;
    await wait(400); a.window.sahtenTour.close();
    a.window.localStorage.setItem('sahten-guide', JSON.stringify({ _off: 1, dashboard: 1, stock: 1 }));
    a.ev("_ajNavTab('ayuda')"); await a.window.SAHTEN.projectUi.renderBackupPanel(); await wait(50);
    expect(d.getElementById('sg-tip')).toBeNull();
    const buttons = Array.from(d.querySelectorAll('#aj-tab-ayuda button'));
    const tour = buttons.find(b => b.textContent === 'Ver el tour');
    const reset = buttons.find(b => b.textContent === 'Volver a mostrar las guías');
    expect(reset).toBeTruthy();
    expect(reset.parentElement).toBe(tour.parentElement);                 // en la misma fila, al lado
    const pos = []; a.window._posToast = m => pos.push(m);
    a.window.alert = () => { throw new Error('No usar alert'); };
    reset.focus(); reset.click();
    expect(JSON.parse(a.window.localStorage.getItem('sahten-guide'))).toEqual({});
    // El aviso del sistema de diseño (sahtenToast), anunciado a lectores de pantalla; no el de Mostrador.
    const host = d.getElementById('sahten-toasts');
    expect(host && host.getAttribute('role')).toBe('status');
    expect(host.getAttribute('aria-live')).toBe('polite');
    // Exactamente un aviso con ese texto (_posToast también usa la pila: el recordatorio de gastos fijos puede estar).
    const guias = [...host.querySelectorAll('.st-toast')].filter(n => n.textContent === 'Las guías vuelven a aparecer en cada sección');
    expect(guias).toHaveLength(1);
    expect(pos).toEqual([]);
    // Decisión del dueño (28/11/2026, «Que no se corra»): la guía de Ajustes NO aparece en ese momento.
    expect(d.getElementById('sg-tip')).toBeNull();
    expect(d.activeElement).toBe(reset);
    a.ev("_ajNavTab('tiers')"); await wait(50); a.ev('recalcAll()'); await wait(50);   // tampoco al cambiar de pestaña o recalcular
    expect(d.getElementById('sg-tip')).toBeNull();
    expect(JSON.parse(a.window.localStorage.getItem('sahten-guide'))).toEqual({});
    for (const sec of ['stock', 'dashboard', 'ajustes']) {                // vuelven en las secciones ya vistas y al volver a Ajustes
      a.ev(`showPanel('${sec}')`); await wait(50);
      expect(d.getElementById('sg-tip')?.parentElement?.id, sec).toBe('panel-' + sec);
    }
    a.window.close();
  }, 60000);
  it('«Volver a mostrar las guías»: el aviso es uno más de sahtenToast, sin margen propio (lo sube .st-host en el celular)', async () => {
    const a = await app({}); await a.p.openDemo(); const d = a.window.document;
    await wait(400); a.window.sahtenTour.close();
    const nav = d.getElementById('bottom-nav'); nav.style.display = 'flex';
    nav.getBoundingClientRect = () => ({ top: a.window.innerHeight - 68, bottom: a.window.innerHeight, height: 68, left: 0, right: 390, width: 390 });
    a.window.SAHTEN.projectUi.resetGuides();
    // Exactamente un aviso con ese texto (puede haber también un recordatorio de gastos fijos en la pila).
    const guias = [...d.querySelectorAll('#sahten-toasts .st-toast')].filter(n => n.textContent === 'Las guías vuelven a aparecer en cada sección');
    expect(guias).toHaveLength(1);
    const t = guias[0];
    expect(t.getAttribute('style')).toBeNull();                           // misma posición que cualquier otro aviso
    expect(t.parentElement.getAttribute('style')).toBeNull();
    a.window.close();
  }, 60000);
  it('«Volver a mostrar las guías» con una guía ya visible en Ajustes: queda la misma, sin moverse', async () => {
    const a = await app({}); await a.p.openDemo(); const d = a.window.document;
    await wait(400); a.window.sahtenTour.close();
    a.ev("_ajNavTab('ayuda')"); await a.window.SAHTEN.projectUi.renderBackupPanel(); await wait(50);
    const tip = d.getElementById('sg-tip'); expect(tip?.parentElement?.id).toBe('panel-ajustes');
    a.window.SAHTEN.projectUi.resetGuides(); await wait(0);
    expect(d.getElementById('sg-tip')).toBe(tip);
    a.window.close();
  }, 60000);
  it('la versión que se muestra sale de APP_VERSION (una sola fuente)', async () => {
    const a = await app({}); const { APP_VERSION } = await import('../src/project/schema.js');
    expect(a.window.document.getElementById('brand-name-sub').textContent).toContain('Beta v' + APP_VERSION);
    expect(a.window.document.body.innerHTML).not.toMatch(/v0\.8/); a.window.close();
  }, 60000);
});

describe('la app arranca siempre limpia', () => {
  it('sin ningún dato de negocio cargado al abrir (ni productos, ni ingredientes, ni gastos, ni stock)', async () => {
    const a = await app({});
    ['PRODUCTS', 'INGREDIENTES', 'ENVASES', 'GASTOS_OP', 'GASTOS_S', 'MOVIMIENTOS', 'SAHTEN_ORDERS'].forEach(n => expect(a.ev(`${n}.length`)).toBe(0));
    expect(a.ev('Object.keys(STOCK).length')).toBe(0); expect(a.ev('_getTiendaConfig().address')).toBe('');
    a.window.close();
  }, 60000);
  it('el programa compilado no trae productos, clientes ni contactos de ningún negocio', async () => {
    const { build } = await import('vite'); const out = path.join(root, '.tmp/dist-check');
    await build({ root, logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
    const dist = fs.readdirSync(path.join(out, 'assets')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(out, 'assets', f), 'utf8')).join('\n');
    expect(dist).not.toMatch(/Shawarma|Choukri|kibbe|2393-7295/i); // El preset público de delivery de Sahten es optativo; nunca carga catálogo, clientes o contactos.
  });
});

describe('proyectos: entrar al último, pantalla tipo perfiles y eliminar', () => {
  const doc = a => a.window.document;
  const crear = async (a, nombre) => { a.mem.queueSaveAs(nombre + '.sahten'); await a.s.newProject(nombre); };
  it('primera vez: bienvenida con login directo y opciones de proyecto, sin recientes', async () => {
    const a = await app({}); const html = doc(a).getElementById('proj-welcome').textContent;
    expect(html).toMatch(/Crear mi negocio/); expect(html).toMatch(/Explorar con un ejemplo/); expect(html).not.toMatch(/Recientes/);
    expect(doc(a).querySelectorAll('#proj-welcome .sw-card').length).toBe(3);expect(html).toMatch(/Iniciar sesión/);
    a.window.close();
  }, 60000);
  it('con proyectos: la pantalla muestra una tarjeta por negocio (Último / Abierto ahora) y «Nuevo proyecto»', async () => {
    const a = await app({}); await crear(a, 'Pizzería Norte'); await crear(a, 'Café Centro');
    a.window.SAHTEN.projectUi.showProjects();
    const cards = Array.from(doc(a).querySelectorAll('#proj-welcome .pj-card:not(.pj-new)')); expect(cards.map(c => c.querySelector('.pj-name').textContent)).toEqual(['Café Centro', 'Pizzería Norte']);
    expect(cards[0].querySelector('.pj-av').textContent).toBe('C'); expect(cards[0].textContent).toMatch(/Abierto ahora/);
    expect(doc(a).querySelector('.pj-new')).toBeTruthy(); expect(doc(a).querySelector('.pj-del')).toBeNull();   // el tacho solo en «Administrar»
    a.window.close();
  }, 60000);
  it('al abrir la app entra directo al último proyecto', async () => {
    const a = await app({}); await crear(a, 'Pizzería Norte'); a.ev("PRODUCTS.push({id:'x1',name:'Marca',tier:'T3',avgMes:1,ingredients:[],packaging:[],combos:[]}); scheduleSave()");
    await a.s.saveNow({ force: true }); const disk = a.disk, ls = JSON.stringify(Object.fromEntries(Object.entries(a.window.localStorage)));
    a.window.close();
    const b = await openApp({ storage: JSON.parse(ls) }); const mem = createMemoryAdapter({ files: disk });
    Object.assign(b.window.SAHTEN.project.adapter, { ...mem, store: disk });
    await b.window.SAHTEN.projectUi.startup();
    expect(b.window.SAHTEN.project.session.info()).toMatchObject({ status: 'saved', name: 'Pizzería Norte' });
    expect(b.window.document.getElementById('proj-welcome')).toBeNull(); b.window.close();
  }, 60000);
  it('si el último archivo no está, muestra la pantalla de proyectos en vez de fallar', async () => {
    const a = await app({}); await crear(a, 'Pizzería Norte'); const ls = JSON.stringify(Object.fromEntries(Object.entries(a.window.localStorage))); a.window.close();
    const b = await openApp({ storage: JSON.parse(ls) }); const mem = createMemoryAdapter({ files: {} });
    Object.assign(b.window.SAHTEN.project.adapter, { ...mem, store: {} });
    await b.window.SAHTEN.projectUi.startup();
    expect(b.window.SAHTEN.project.session.info().status).toBe('closed'); expect(b.window.document.querySelector('#proj-welcome .pj-card')).toBeTruthy(); b.window.close();
  }, 60000);
  it('eliminar: quitar de la lista deja el archivo; borrar el archivo lo elimina; si era el abierto, la app queda en blanco', async () => {
    const a = await app({}); await crear(a, 'Pizzería Norte'); const idNorte = a.s.id; await crear(a, 'Café Centro'); const idCafe = a.s.id;
    expect(await a.p.removeProject(idNorte)).toBe(true);
    expect(a.s.recents().map(r => r.name)).toEqual(['Café Centro']); expect(a.disk['Pizzería Norte.sahten']).toBeTruthy();       // el archivo sigue
    expect(await a.p.removeProject(idCafe, { deleteFile: true })).toBe(true);                                                     // era el abierto
    expect(a.disk['Café Centro.sahten']).toBeUndefined(); expect(a.s.recents()).toEqual([]); expect(a.s.info().status).toBe('closed'); expect(a.ev('PRODUCTS.length')).toBe(0);
    a.window.close();
  }, 60000);
  it('el menú trae «Cambiar de proyecto…» y Ajustes › Proyecto › Archivo y proyectos la opción de administrar', async () => {
    const a = await app({}); await crear(a, 'Pizzería Norte');
    expect(doc(a).getElementById('workspace-menu').textContent).toMatch(/Cambiar de proyecto/);
    await a.window.SAHTEN.projectUi.renderBackupPanel(); expect(doc(a).getElementById('aj-tab-archivo').textContent).toMatch(/Administrar/);
    a.window.SAHTEN.projectUi.showProjects({ manage: true }); expect(doc(a).querySelectorAll('.pj-del').length).toBe(1); a.window.close();
  }, 60000);
});

describe('notificaciones de la app (no del proyecto)', () => {
  it('un aviso de la app sobrevive al cambiar de proyecto, no viaja en el archivo y no se repite', async () => {
    const a = await app({}); const w = a.window;
    w.pushNotification({ type: 'update', scope: 'app', key: 'update:9.9.9', title: 'Nueva versión 9.9.9', action: { label: 'Actualizar ahora', call: 'update' } });
    w.pushNotification({ type: 'update', scope: 'app', key: 'update:9.9.9', title: 'repetida' });
    w.pushNotification({ type: 'info', title: 'Del proyecto' });
    expect(a.ev('_loadNotifications().filter(n=>n.key==="update:9.9.9").length')).toBe(1);
    await a.p.openDemo();                                                                              // al abrir otro proyecto se limpian las del proyecto…
    const titles = Array.from(a.ev('_loadNotifications().map(n=>n.title)')); expect(titles).toContain('Nueva versión 9.9.9'); expect(titles).not.toContain('Del proyecto');   // …no las de la app
    expect(JSON.stringify(a.p.collect().notifications || [])).not.toContain('9.9.9');
    a.ev('openNotifDrawer()'); expect(w.document.getElementById('notif-drawer').textContent).toMatch(/Actualizar ahora/);
    w.dropNotifications('update:'); expect(a.ev('_loadNotifications().filter(n=>n.scope==="app").length')).toBe(0); w.close();
  }, 60000);
});

describe('Ajustes: tres grupos con sus pestañas', () => {
  it('Negocio · Proyecto · Esta app; cada pestaña muestra solo lo suyo y el grupo recuerda la última pestaña', async () => {
    const a = await app({}); await a.p.openDemo(); a.window.sahtenTour && a.window.sahtenTour.close(); const d = a.window.document;
    a.ev("showPanel('ajustes')");
    const groups = () => Array.from(d.querySelectorAll('.aj-injected-tabs .aj-group')).map(b => b.textContent);
    expect(groups()).toEqual(['Negocio', 'Proyecto', 'Esta app']);
    expect(Array.from(d.querySelectorAll('.aj-injected-tabs .aj-subtabs .rep-tab')).map(b => b.textContent)).toEqual(['Marca y apariencia', 'Impresión', 'Canales de venta', 'Niveles de ganancia', 'Horarios y delivery', 'Pagos de la tienda']);   // abre en Negocio
    a.ev("_ajNavTab('respaldos')"); await wait(80);
    expect(d.querySelector('.aj-group.on').textContent).toBe('Proyecto'); expect(d.getElementById('aj-tab-respaldos').style.display).toBe(''); expect(d.getElementById('aj-tab-archivo').style.display).toBe('none');
    expect(d.getElementById('aj-tab-respaldos').textContent).toMatch(/Respaldo de ayer/);
    a.ev("_ajNavTab('app')"); await wait(80); expect(d.getElementById('aj-tab-app').textContent).toMatch(/Versión 0\.4/); expect(d.getElementById('aj-tab-app').textContent).toMatch(/AGPL/);
    a.ev("_ajNavTab('datos')"); expect(d.querySelector('#aj-tab-datos').textContent).toMatch(/Eliminar un proyecto/);
    a.ev("_ajNavTab('backup')"); await wait(80); expect(d.querySelector('.aj-group.on').textContent).toBe('Proyecto'); expect(d.getElementById('aj-tab-archivo').style.display).toBe('');                  // nombre viejo guardado → Archivo
    // al volver a un grupo vuelve a su última pestaña
    a.ev("_ajNavTab('tiers')"); a.ev("_ajNavTab('respaldos')"); const negocio = d.querySelectorAll('.aj-injected-tabs .aj-group')[0]; expect(negocio.getAttribute('onclick')).toContain("'tiers'");
    a.window.close();
  }, 60000);
});
