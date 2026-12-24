// ═══════════════════════════════════════════════════════════
// Online opcional: une el controlador (pedidos en vivo), la sincronización y los roles con la app.
// Con SAHTEN_ONLINE=false (build) todo esto queda deshabilitado y el panel dice «No disponible en esta versión».
// ═══════════════════════════════════════════════════════════
import { validDeliveryHours } from '../core/delivery.js';
import { zoneStateKey } from '../delivery/zone-operation.js';
import { createAvailabilityPublisher } from './availability.js';
import { createPhotoPublisher } from './photoPublisher.js';
import { createController } from './controller.js';
import { createSync } from './sync.js';
import { createProjectSignal } from './projectSignal.js';
import { preserveLocalSales } from './order-preservation.js';
import { SupabaseError } from './supabase.js';
import { toPublicProject, applyPublicToFile, canSeePanel, receivesFullProject, writeScope, INVITABLE } from './roles.js';
import { applyRole, installRoleGuard } from './roleView.js';
import { createOnlineUi } from './ui.js';
import { installWhatsAppOrders } from './whatsapp-orders.js';
import { createUserMenu } from './userMenu.js';
import { createCloudEntry } from './cloudEntry.js';
import { stateFromSahten } from '../core/projectFile.js';
import { channelPriceWithDisc, pricingQuoteIds } from '../core/index.js';
import { emptyFile, serialize } from '../project/schema.js';
import { onlinePublish } from './app.js';
import { createPaymentUi } from '../payments/ui.js';
import { createTransferProgress } from './progress.js';

export const ONLINE_ENABLED = typeof __SAHTEN_ONLINE__ === 'undefined' ? true : !!__SAHTEN_ONLINE__;
const clone = v => JSON.parse(JSON.stringify(v));

export function createOnline({ w = window, project, events, photoReplica = null }) {
  const session = project.session, config = project.config;
  const conn = () => w.SAHTEN_SUPABASE;
  const roleKey = () => 'online-role:' + (session.id || 'x');
  let sync = null, viewTimer = null, remoteViewing = false, signalSuspended=false;
  const progress = createTransferProgress();

  const host = {
    // Explicit injection only; default app never configures or activates an external photo replica.
    photoReplica,
    progress,
    conn: new Proxy({}, { get: (_, k) => conn()[k], set: (_, k, v) => { conn()[k] = v; return true; }, ownKeys: () => Reflect.ownKeys(conn()), getOwnPropertyDescriptor: (_, k) => Object.getOwnPropertyDescriptor(conn(), k), deleteProperty: (_, k) => delete conn()[k] }),
    images: () => w.SAHTEN_IMAGES || {},
    projectId: () => session.id, markDirty: () => project.markDirty(), menuJson: () => onlinePublish.currentMenu(),
    orders: { list: () => w.sahtenOrders(), save: () => { if (typeof w._saveOrders === 'function') w._saveOrders(); }, add: (o, { initial = false } = {}) => { w.SAHTEN.pricing?.capture(o, { basis: 'from-quote' }); w.sahtenOrders().unshift(o); if (typeof w._saveOrders === 'function') w._saveOrders(); w.SAHTEN.receipts?.enqueue(o, {origin:'online', initial, timing:'arrival'}); }, arrived: o => w.SAHTEN.receipts?.enqueue(o, {origin:'online', timing:'arrival'}) },
    notify: n => { try { w.pushNotification({ type: 'order', source: 'menu-online', sound: n.sound === true, title: n.title, body: n.body }); } catch (e) { /* sin notificaciones */ } },
    refresh: () => { try { if (w.currentPanel === 'mostrador') w.renderMostrador(); } catch (e) { /* */ } },
    storage: config, browserStorage: (()=>{try{return w.localStorage;}catch{return null;}})(),
  };
  const controller = createController(host);

  const role = () => config.get(roleKey(), null);
  const setRole = r => { config.set(roleKey(), r); applyRole(r, w); projectSignal.refresh(); };

  const priceMap = S => p => Object.fromEntries(S.channels.filter(c => c.enabled).map(c => [c.id, channelPriceWithDisc(S, p, c.id)]));
  const publicOf = file => { const S = stateFromSahten(file); return toPublicProject(file, priceMap(S), p => pricingQuoteIds(S, p)); };

  function ensureSync() {
    const cl = controller.client; if (!cl) { sync = null; return null; }
    if (sync && sync.__client === cl) return sync;
    if (sync) sync.cancel();
    sync = createSync({
      progress,
      client: cl, remoteId: () => conn().projectId || null, setRemoteId: id => { conn().projectId = id; project.markDirty(); }, role: () => role() || 'owner', projectId: () => session.id,
      collect: () => project.collect(), publicOf,
      prepareFile: (f, report) => controller.prepareFile(f, report), restoreFile: (f, images, report) => controller.restoreFile(f, images, report),
      apply: async f => { await project.apply(f); session.markDirty(); w.SAHTEN.promotionsEditor?.render(); },
      backupBefore:()=>session.backupBeforeStrategy(),
      backupBeforeSync:()=>session.backupBeforeSync(),
      hasLocalFile:()=>session.info().hasFile,
      saveLocal:()=>session.info().hasFile?session.saveNow({force:true}):false,
      store: config,
    });
    sync.__client = cl; sync.onChange(() => {ui.render && ui.render();projectSignal.refresh();}); projectSignal.refresh(); return sync;
  }

  const projectSignal=createProjectSignal({
    context:()=>{
      const client=controller.client, localId=session.id, id=conn()?.projectId, user=client?.auth?.user?.id;
      if(!ONLINE_ENABLED||!session.isOpen||session.readOnly||remoteViewing||signalSuspended||viewTimer||!sync||sync.__client!==client||!user||!id||!controller.info().signedIn||!role())return null;
      const info=sync.info();
      return {client,id,localId,user,role:role(),version:info.version,ready:!client.quotaBlocked?.()&&!['dirty','saving'].includes(session.info().status)&&!['conflicto','sincronizando'].includes(info.state)};
    },
    reconcile:()=>sync.sync(),
  });
  // cada guardado local programa una sincronización (local primero, nube por detrás)
  session.onChange(i => { if (i.status === 'saved' && sync && !session.readOnly) sync.schedule(); projectSignal.refresh(); });
  w.addEventListener && w.addEventListener('online', () => { if (sync) sync.sync().catch(() => {}); if (photoPublisher.info().pending) photoPublisher.flush().catch(() => {}); });
  // Los pedidos web tienen su canal independiente; el proyecto se revisa cada 120 s,
  // también cuando el equipo queda abierto sin nuevas ventas.
  let syncTickBusy=false;
  const syncTimer=w.setInterval(async()=>{
    if(syncTickBusy||!ONLINE_ENABLED||remoteViewing||!session.isOpen||session.readOnly
       ||!controller.info().signedIn||!conn()?.projectId||controller.client?.quotaBlocked?.())return;
    syncTickBusy=true;
    try {
      // Realtime owns its single REST fallback; avoid duplicate order polling here.
      projectSignal.refresh();
      if(sync) await sync.sync();
      await session.backupHourly();
    }catch(e){/* estado de sync y reconexión conservan el pedido local */}
    finally{syncTickBusy=false;}
  },120000);
  w.addEventListener('beforeunload',()=>{w.clearInterval(syncTimer);projectSignal.stop();});

  const need = () => { if (!controller.client || !controller.info().signedIn) throw new SupabaseError('Iniciá sesión en la conexión con Supabase primero.', { code: 'no_session' }); return controller.client; };
  const rid = () => { const id = conn().projectId; if (!id) throw new SupabaseError('El proyecto todavía no está en la nube.'); return id; };

  const photoPublisher = createPhotoPublisher({
    publish: async () => {
      const id = session.id;
      if (session.info().hasFile) await session.saveNow();
      if (id !== session.id || !w.MENU_CONFIG?.autoSyncPhotos) throw new SupabaseError('Cambió el proyecto o se desactivó la publicación automática.');
      return controller.syncMenu({ allowed: () => id === session.id && !!w.MENU_CONFIG?.autoSyncPhotos });
    },
    enabled: () => ONLINE_ENABLED && session.isOpen && !!w.MENU_CONFIG?.autoSyncPhotos && controller.info().signedIn && !session.readOnly && !remoteViewing && writeScope(role()) === 'project',
    context: () => session.id + ':' + conn().url + ':' + conn().storeId,
  });
  w.addEventListener && w.addEventListener('sahten:photo', () => photoPublisher.schedule());
  photoPublisher.onChange(() => ui.render());

  const availability = createAvailabilityPublisher({
    publish: (id, available, resumeAt) => controller.setAvailability(id, available, resumeAt),
    context: () => conn()?.storeId && session.id ? JSON.stringify([session.id, conn().url, conn().storeId]) : '',
    enabled: () => !!w.document && ONLINE_ENABLED && session.isOpen && controller.info().signedIn && !session.readOnly && !remoteViewing && writeScope(role()) === 'project',
    store: config,
  });
  const salesPublisher=createAvailabilityPublisher({
    namespace:'sales',publish:(id,available,resumeAt)=>controller.setSalesAvailability(id,available,resumeAt),
    context:()=>conn()?.storeId&&session.id?JSON.stringify([session.id,conn().url,conn().storeId]):'',
    enabled:()=>!!w.document&&ONLINE_ENABLED&&session.isOpen&&controller.info().signedIn&&!session.readOnly&&!remoteViewing&&writeScope(role())==='project',store:config,
  });
  const deliveryPublisher=createAvailabilityPublisher({
    namespace:'delivery-service',publish:(_id,enabled)=>controller.setDeliveryAvailability(enabled),
    context:()=>conn()?.storeId&&session.id?JSON.stringify([session.id,conn().url,conn().storeId]):'',
    enabled:()=>!!w.document&&ONLINE_ENABLED&&session.isOpen&&controller.info().signedIn&&!session.readOnly&&!remoteViewing&&writeScope(role())==='project',store:config,
  });
  const zonePublisher=createAvailabilityPublisher({
    namespace:'delivery-zones',publish:(key,value)=>{const [id,flag]=JSON.parse(key);return controller.setDeliveryZoneState(id,flag,value);},
    context:()=>conn()?.storeId&&session.id?JSON.stringify([session.id,conn().url,conn().storeId]):'',
    enabled:()=>!!w.document&&ONLINE_ENABLED&&session.isOpen&&controller.info().signedIn&&!session.readOnly&&!remoteViewing&&writeScope(role())==='project',store:config,
  });
  const configurationPublisher=createAvailabilityPublisher({
    namespace:'delivery-configuration',accepts:value=>!!value&&value.configuration?.version===1&&typeof value.requestId==='string',
    publish:async(_id,value)=>{const row=await controller.setDeliveryConfiguration(value);w.SAHTEN.delivery?.configuration?.ack(value,row);return row;},
    context:()=>conn()?.storeId&&session.id?JSON.stringify([session.id,conn().url,conn().storeId]):'',
    enabled:()=>!!w.document&&ONLINE_ENABLED&&session.isOpen&&controller.info().signedIn&&!session.readOnly&&!remoteViewing&&writeScope(role())==='project',store:config,
  });
  configurationPublisher.onChange(info=>{if(info.state==='publicado')readStates();if(w.document){w.SAHTEN.delivery?.configuration?.refreshStatus();ui.renderAvailability();}});
  w.addEventListener('sahten:delivery-configuration',e=>{if(!conn()?.storeId||session.readOnly||writeScope(role())!=='project')return;const value=e.detail?.value;if(value)configurationPublisher.set('configuration',clone(value));});
  const hoursPublisher=createAvailabilityPublisher({
    namespace:'service-hours',
    accepts:value=>!!value&&validDeliveryHours(value.hours)&&(value.revision==null||typeof value.revision==='string'),
    publish:async(kind,value)=>{const row=await controller.setServiceHours(kind,value);w.SAHTEN.delivery?.hours?.ack(kind,row);return row;},
    context:()=>conn()?.storeId&&session.id?JSON.stringify([session.id,conn().url,conn().storeId]):'',
    enabled:()=>!!w.document&&ONLINE_ENABLED&&session.isOpen&&controller.info().signedIn&&!session.readOnly&&!remoteViewing&&writeScope(role())==='project',store:config,
  });
  hoursPublisher.onChange(info=>{if(info.state==='publicado')readStates();if(w.document)w.SAHTEN.delivery?.hours?.refreshStatus();});
  w.addEventListener('sahten:service-hours',e=>{if(!conn()?.storeId||session.readOnly||writeScope(role())!=='project')return;const {kind,value}=e.detail||{};if(['opening','delivery'].includes(kind)&&value)hoursPublisher.set(kind,clone(value));});
  zonePublisher.onChange(info=>{if(info.state==='publicado')readStates();if(w.document){w.SAHTEN.delivery?.admin?.refreshOperational();ui.renderAvailability();}});
  w.addEventListener('sahten:delivery-zone-state',e=>{if(!conn()?.storeId||session.readOnly||writeScope(role())!=='project')return;const {id,flag,value}=e.detail||{};zonePublisher.set(zoneStateKey(id,flag),value);});
  deliveryPublisher.onChange(info=>{if(info.state==='publicado')readStates();if(w.document){w.SAHTEN.delivery?.operation?.render();ui.renderAvailability();}});
  w.addEventListener('sahten:delivery-state',e=>{if(!conn()?.storeId||session.readOnly||writeScope(role())!=='project')return;deliveryPublisher.set('delivery',e.detail.enabled);});
  salesPublisher.onChange(info=>{if(info.state==='publicado')readStates();if(w.document){w.SAHTEN.salesAvailability?.renderStatus();ui.renderAvailability();w._moAvailabilityStatus?.();}});
  w.addEventListener('sahten:sales-availability',e=>{if(!conn()?.storeId||session.readOnly||writeScope(role())!=='project')return;const {id,available,resumeAt}=e.detail||{};salesPublisher.set(id,available,resumeAt);});
  let readingStates=false,lastStatesAt=0,lastStatesScope='',lastStatesClient=null;
  async function readStates(force=true){
    if(readingStates||!w.document||!controller.info().signedIn||!conn()?.storeId||remoteViewing||controller.client?.quotaBlocked?.())return;
    const scope=JSON.stringify([session.id,conn().url,conn().storeId]);const readClient=controller.client;if(!force&&scope===lastStatesScope&&readClient===lastStatesClient&&Date.now()-lastStatesAt<120000)return;lastStatesScope=scope;lastStatesClient=readClient;lastStatesAt=Date.now();
    readingStates=true;const id=session.id,storeId=conn().storeId,url=conn().url,deliveryBefore=w._getTiendaConfig?.().deliveryEnabled,zoneBefore=clone(w._getTiendaConfig?.().deliveryV2||null),hoursBefore=clone(w._getTiendaConfig?.()||{});
    try{const [remote,delivery,zones,hours,configuration]=await Promise.all([controller.readAvailability(),controller.readDeliveryAvailability().catch(()=>null),controller.readDeliveryZoneState().catch(()=>null),controller.readServiceHours().catch(()=>null),controller.readDeliveryConfiguration().catch(()=>null)]);if(!w.document||readClient!==controller.client||id!==session.id||storeId!==conn()?.storeId||url!==conn()?.url)return;let changed=false;
      if(delivery&&!deliveryPublisher.info().changes.delivery&&deliveryBefore===w._getTiendaConfig?.().deliveryEnabled)w.SAHTEN.delivery?.operation?.applyRemote(delivery);
      if(zones)w.SAHTEN.delivery?.zoneOperation?.applyRemote(zones,zoneBefore);
      if(hours)w.SAHTEN.delivery?.hours?.applyRemote(hours,hoursBefore);
      if(configuration)w.SAHTEN.delivery?.configuration?.applyRemote(configuration,hoursBefore);
      for(const row of remote.sales||[]){const p=w.PRODUCTS?.find(p=>p.id===row.id);if(!p||salesPublisher.info().changes[row.id])continue;if(JSON.stringify(row.salesAvailability)!==JSON.stringify(p.salesAvailability)){p.salesAvailability=row.salesAvailability;changed=true;}}
      for(const row of remote.visibility||[]){const p=w.PRODUCTS?.find(p=>p.id===row.id);if(!p||p.recetaOnly||availability.info().changes[row.id]||!w.MENU_CONFIG)continue;const hidden=w.MENU_CONFIG.hiddenProducts||[];if(hidden.includes(row.id)===row.visible){w.MENU_CONFIG.hiddenProducts=row.visible?hidden.filter(x=>x!==row.id):[...hidden,row.id];changed=true;}}
      if(changed){w._saveMenuConfig?.();if(!session.readOnly)project.markDirty();w._moAvailabilityStatus?.();if(w.currentPanel==='mostrador')w.renderMostrador();if(w.currentPanel==='menuonline')w.renderMenuOnline?.();if(w.currentPanel==='productos')w.renderProductos();}
    }catch{/* servidor anterior o desconectado: no cambia el proyecto ni publica datos */}finally{readingStates=false;}
  }
  const stateTimer=w.setInterval(()=>{if(w.document?.visibilityState!=='hidden')readStates(false);},120000);
  w.addEventListener('beforeunload',()=>{w.clearInterval(stateTimer);availability.cancel();salesPublisher.cancel(); deliveryPublisher.cancel(); zonePublisher.cancel(); hoursPublisher.cancel(); configurationPublisher.cancel();});
  w.addEventListener('focus',()=>readStates(false));
  availability.onChange(() => { if (!w.document) return; ui.renderAvailability(); w._moAvailabilityStatus?.(); });
  w.addEventListener('sahten:availability', e => {
    if (!conn().storeId || session.readOnly || writeScope(role()) !== 'project') return;
    const { id, available, resumeAt } = e.detail || {}; availability.set(id, available, resumeAt);
  });
  w.addEventListener('online', () => {availability.flush().catch(() => {});salesPublisher.flush().catch(() => {});deliveryPublisher.flush().catch(() => {});zonePublisher.flush().catch(() => {});hoursPublisher.flush().catch(() => {});configurationPublisher.flush().catch(() => {});readStates();});

  const api = {
    enabled: ONLINE_ENABLED, controller, role, setRole, conn, photoPublisher, availability, salesPublisher, deliveryPublisher, zonePublisher, hoursPublisher, configurationPublisher, readStates, progress,
    setAutoPhotos(on) { w.MENU_CONFIG.autoSyncPhotos = !!on; w._saveMenuConfig(); project.markDirty(); if (on) photoPublisher.schedule(); else photoPublisher.cancel(); },
    syncInfo: () => (sync ? sync.info() : { state: 'sin vincular', linked: !!conn().projectId, pending: false, conflict: null, version: null, role: role() }),

    /** Iniciar sesión en una tienda ya configurada (solo email y contraseña) y retomar la sincronización. */
    async signIn(email, password) {
      await controller.signIn(email, password); ensureSync(); availability.resume(); salesPublisher.resume(); deliveryPublisher.resume(); zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); readStates();
      if (conn().projectId) sync.sync().catch(() => { /* queda en cola */ });
    },
    /** Login sin contraseña: código enviado a la cuenta existente. */
    async sendLoginCode(email) { return controller.sendLoginCode(email); },
    async signInWithCode(email, code) {
      await controller.signInWithCode(email, code);
      ensureSync(); availability.resume(); salesPublisher.resume(); deliveryPublisher.resume();
      zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); readStates();
    },
    async signInWithLink(link) {
      await controller.signInWithLink(link);
      ensureSync(); availability.resume(); salesPublisher.resume(); deliveryPublisher.resume();
      zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); readStates();
    },
    async requestPasswordReset(email) { return controller.recover(email); },
    async resetPassword(email, code, password) { return controller.resetPassword(email, code, password); },
    async resetPasswordWithLink(link, password) { return controller.resetPasswordWithLink(link, password); },
    /** Cerrar sesión: la conexión de la tienda queda guardada en el proyecto. */
    signOut() { projectSignal.stop(); availability.cancel(); salesPublisher.cancel(); deliveryPublisher.cancel(); zonePublisher.cancel(); hoursPublisher.cancel(); configurationPublisher.cancel(); photoPublisher.cancel(); controller.signOut(); if (sync) { sync.cancel(); sync = null; } },

    async connect(opts) { const r = await controller.connect({ ...opts, projectId: conn().projectId || null }); ensureSync(); availability.resume(); salesPublisher.resume(); deliveryPublisher.resume(); zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); readStates(); return r; },

    /** Subir el proyecto: lo crea en la nube y lo vincula con la tienda (para que el personal vea sus pedidos). */
    async linkProject() {
      const cl = need(); const s = ensureSync();
      const id = await s.link();
      if (conn().storeId) await cl.raw('/rest/v1/stores?id=eq.' + conn().storeId, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { project_id: id }, token: await cl.auth.token() });
      setRole('owner'); projectSignal.refresh(); return id;
    },
    async syncNow() { need(); const result=await ensureSync().sync();await readStates();return result; },
    async pullPromotionsFromCloud() { need(); const result=await ensureSync().pullPromotionsFromCloud(); w.SAHTEN.promotionsEditor?.render(); return result; },
    async resolve(choice) { return ensureSync().resolve(choice); },

    async listRemote() {
      const cl = need(); const tok = await cl.auth.token();
      const [ps, ms] = await Promise.all([cl.raw('/rest/v1/projects?select=id,name,version&order=updated_at.desc', { token: tok }), cl.raw('/rest/v1/project_members?select=project_id,role&user_id=eq.' + cl.auth.user.id, { token: tok })]);
      const roles = Object.fromEntries((ms || []).map(m => [m.project_id, m.role]));
      return (ps || []).map(p => ({ ...p, role: roles[p.id] }));
    },

    /** Abrir un proyecto de la nube según el rol: completo (dueño, admin, lectura) o sin costos (encargado, cajero). */
    async openRemote(id, roleName) {
      const cl = need(); // no suspension if authorization fails before opening
      signalSuspended=true;let task;
      try {
      projectSignal.stop(); availability.cancel(); salesPublisher.cancel(); deliveryPublisher.cancel(); zonePublisher.cancel(); hoursPublisher.cancel(); configurationPublisher.cancel(); photoPublisher.cancel(); if (sync) sync.cancel(); stopView();
      task = progress.start('Abriendo proyecto de la nube');
      task.update({ detail: 'Descargando base de datos…' });
      let file;
      if (receivesFullProject(roleName)) { const r = await cl.rpc('get_project_data', { pid: id }); file = clone(r.data); }
      else { const r = await cl.rpc('get_project_public', { pid: id }); file = applyPublicToFile(emptyFile(r.name || 'Proyecto'), r.public); file.project.name = r.name || file.project.name; file.project.id = (r.public.project && r.public.project.id) || undefined; }
      file = await controller.restoreFile(file, {}, task.update); file.online = { ...file.online, supabase: { ...conn(), projectId: id } };
      // Mismo proyecto abierto en este equipo: no se reemplazan sus pedidos, clientes ni costos (igual que al descargar).
      if (session.isOpen && session.id && session.id === file.project?.id) file = preserveLocalSales(project.collect(), file, { saleCosts: receivesFullProject(roleName) });
      task.update({ detail: 'Abriendo y guardando el proyecto…' });
      remoteViewing = true;
      try { await session.openText(serialize(file), null, (file.project.name || 'Proyecto') + '.sahten'); } finally { remoteViewing = false; }
      Object.assign(conn(), file.online.supabase);
      setRole(roleName); session.setReadOnly(roleName === 'lectura');
      await controller.resume(); ensureSync();
      if (writeScope(roleName) !== 'none') { try { await sync.sync(); } catch (e) { /* queda en cola */ } }
      availability.resume(); salesPublisher.resume(); deliveryPublisher.resume(); zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); readStates(); task.finish(); return true;
      } catch (e) { task?.fail(e); throw e; } finally {signalSuspended=false;projectSignal.refresh();}
    },

    async listMembers() { return need().rpc('list_members', { pid: rid() }); },
    async invite(email, r) { if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new SupabaseError('Escribí un email válido.'); if (!INVITABLE.includes(r)) throw new SupabaseError('Elegí un rol válido para la invitación.'); return need().rpc('invite_member', { pid: rid(), p_email: email, p_role: r }); },
    async setMemberRole(uid, r) { return need().rpc('set_member_role', { pid: rid(), uid, p_role: r }); },
    async removeMember(uid) { return need().rpc('remove_member', { pid: rid(), uid }); },
    async audit(n = 50) { return need().rpc('list_audit', { pid: rid(), lim: n }); },

    /** Vista remota (dueño): una copia de solo lectura que se refresca sola cuando cambia la versión en la nube. */
    async remoteView() {
      signalSuspended=true;projectSignal.stop();
      try {
      const cl = need(); availability.cancel(); salesPublisher.cancel(); deliveryPublisher.cancel(); zonePublisher.cancel(); hoursPublisher.cancel(); configurationPublisher.cancel(); photoPublisher.cancel(); if (sync) sync.cancel(); const id = rid(); let version = -1;
      const load = async () => {
        if(version!==-1){const rows=await cl.raw('/rest/v1/projects?select=version&id=eq.'+encodeURIComponent(id),{token:await cl.auth.token()});if(rows?.[0]?.version===version)return;}
        const r = await cl.rpc('get_project_data', { pid: id }); if (r.version === version) return;
        const file = await controller.restoreFile(clone(r.data), w.SAHTEN_IMAGES || {}); file.online = { ...file.online, supabase: { ...conn(), projectId: id } };
        remoteViewing = true;
        try { await session.openText(serialize(file), null, (file.project.name || 'Proyecto') + ' (remoto).sahten'); } finally { remoteViewing = false; }
        version = r.version;
        session.setReadOnly(true); viewBanner(true);
      };
      await load(); stopView();
      viewTimer = setInterval(() => load().catch(() => {}), 10000);
      } finally {signalSuspended=false;projectSignal.refresh();}
    },
    /** Sale de la vista remota: corta el refresco, cierra la copia y vuelve a la lista de proyectos. */
    exitRemoteView() {
      stopView(); remoteViewing = false; viewBanner(false);
      try { session.close(); } catch (e) { /* */ }
      try { w.SAHTEN.projectUi.showProjects(); } catch (e) { /* */ }
    },
    stopRemoteView() { api.exitRemoteView(); },

    /** Al abrir un proyecto: retoma la conexión y el rol que tenía. */
    async onProjectOpened() {
      projectSignal.stop();
      api.payments.clear(); availability.cancel(); salesPublisher.cancel(); deliveryPublisher.cancel(); zonePublisher.cancel(); hoursPublisher.cancel(); configurationPublisher.cancel();
      if (!ONLINE_ENABLED || remoteViewing) return;
      photoPublisher.cancel(); if (sync) { sync.cancel(); sync = null; }
      stopView(); applyRole(role(), w);
      try { await controller.resume(); if (controller.info().signedIn && conn().projectId) { ensureSync(); sync.sync().catch(() => {}); } availability.resume(); salesPublisher.resume(); deliveryPublisher.resume(); zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); readStates(); } catch (e) { availability.resume(); salesPublisher.resume(); deliveryPublisher.resume(); zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); /* sin conexión: sigue local */ }
    },
  };
  function stopView() { if (viewTimer) { clearInterval(viewTimer); viewTimer = null; } }
  /** Aviso fijo arriba mientras se mira la copia remota, con la salida a mano. */
  function viewBanner(on) {
    const d = w.document; let b = d.getElementById('remote-view-banner');
    if (!on) { if (b) b.remove(); return; }
    if (b) return;
    const main = d.querySelector('.main'); if (!main) return;
    b = d.createElement('div'); b.id = 'remote-view-banner'; b.className = 'rv-banner'; b.setAttribute('role', 'status');
    b.innerHTML = '<span>Vista remota en vivo · solo lectura · se actualiza sola</span><button type="button" class="rv-exit">Salir de la vista remota</button>';
    b.querySelector('.rv-exit').addEventListener('click', () => api.exitRemoteView());
    main.insertBefore(b, main.firstChild);
  }

  api.whatsappOrders = installWhatsAppOrders({online:api,w});
  const ui = createOnlineUi({ online: api, w });
  api.payments = createPaymentUi({ online: api, w });
  api.ui = ui;
  if (ONLINE_ENABLED) {
    api.cloudEntry = createCloudEntry({ w, project, online: api });
    api.userMenu = createUserMenu({ online: api, project, w });
  }
  installRoleGuard(role, events);
  let catalogPublishedAt = null;
  controller.onChange(() => { projectSignal.refresh(); ui.render(); const at = controller.info().lastSync; if (at && at !== catalogPublishedAt) { catalogPublishedAt = at; availability.resume(); salesPublisher.resume(); deliveryPublisher.resume(); zonePublisher.resume(); hoursPublisher.resume(); configurationPublisher.resume(); } });
  progress.onChange(() => ui.renderProgress());

  // el estado de un pedido importado se avisa a la nube
  events.afterRender('orderSetStatus', id => { const o = (w.sahtenOrders() || []).find(x => x.id === id); if (o && o.remoteId) controller.pushStatus(o).then(ok => { if (!ok && w.document && w.sahtenOrders().includes(o)) w.sahtenToast('Estado guardado en este equipo. Falta sincronizarlo con la tienda; revisá la conexión.', {kind:'error'}); }); });
  return api;
}
