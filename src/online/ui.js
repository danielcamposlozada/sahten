// ═══════════════════════════════════════════════════════════
// Panel «Nube y usuarios»: conexión con Supabase, sincronización, usuarios, auditoría y vista remota.
// ═══════════════════════════════════════════════════════════
import { ROLE_LABEL, ROLE_DESC, INVITABLE, canManageUsers } from './roles.js';
import { PROJECT_ACTION, CATALOG_ACTION, PROJECT_HELP, CATALOG_HELP, FILES_HELP, cloudHelp } from './cloud-help.js';
import { publishMenuConfirmed } from './menuConfirm.js';
import { createUsageMonitorCard } from './usage-monitor.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
const ACTION = { create: 'Creó el proyecto', save: 'Guardó cambios', invite: 'Invitó a', join: 'Se unió como', role: 'Cambió un rol a', remove: 'Quitó a un usuario' };

export function createOnlineUi({ online, w = window }) {
  const d = w.document;
  const usageMonitor = createUsageMonitorCard({ online, w });
  const $ = id => d.getElementById(id);
  const root = () => $('panel-nube');
  const val = id => ($(id) ? $(id).value.trim() : '');
  const say = (id, msg, err) => { const el = $(id); if (el) el.innerHTML = msg ? `<div class="info-banner" style="margin:10px 0;${err ? 'background:rgba(192,57,43,.1);border-color:rgba(192,57,43,.35)' : ''}">${esc(msg)}</div>` : ''; };
  const run = async (slot, fn, ok) => { try { say(slot, 'Un momento…'); const r = await fn(); say(slot, ok ? (typeof ok === 'function' ? ok(r) : ok) : ''); ui.render(); return r; } catch (e) { say(slot, e.message || String(e), true); } };
  let inviting = false;
  let scope = '', scopeClient = null, membersCache = null, auditCache = null;
  const cached = async (kind, fetch, force=false) => {
    const conn=online.conn?.()||{},client=online.controller?.client;
    const next = JSON.stringify([conn.url,conn.projectId,online.controller?.info()?.email,online.role()]);
    if(next!==scope||client!==scopeClient){scope=next;scopeClient=client;membersCache=auditCache=null;}
    let entry=kind==='members'?membersCache:auditCache;
    if(!force&&entry?.promise)return entry.promise;
    if(!force&&entry&&entry.until>Date.now())return entry.rows;
    entry={promise:null,until:0,rows:null};
    if(kind==='members')membersCache=entry;else auditCache=entry;
    entry.promise=Promise.resolve().then(fetch).then(rows=>{entry.rows=rows;entry.until=Date.now()+300000;return rows;}).finally(()=>{entry.promise=null;});
    return entry.promise;
  };

  const ui = {
    renderAvailability() {
      const slot=$('nube-availability');if(!slot)return;
      const labels={'sin cambios':'Sin estados pendientes',pendiente:'Pendiente de publicar',publicando:'Publicando estados…',publicado:'Estados publicados','sin conexión':'Sin conexión: reintento automático',error:'Revisar estados pendientes'};
      slot.innerHTML=[['Visibilidad en la tienda',online.availability],['Pausa de ventas en ambos canales',online.salesPublisher],['Apertura de delivery',online.deliveryPublisher],['Zonas y autorizaciones',online.zonePublisher],['Horarios',online.hoursPublisher],['Mínimos, tarifas y cobertura',online.configurationPublisher]].filter(([,q])=>q).map(([label,q])=>{const a=q.info();return `<p><strong>${label}</strong>: ${esc(labels[a.state]||a.state)}${a.pending?' · '+a.pending+' pendiente(s)':''}${a.error?' · '+esc(a.error):''}</p>`;}).join('');
    },
    renderProgress() {
      const host = $('nube-progress'); if (!host) return;
      const p = online.progress?.info();
      host.hidden = !p;
      if (!p) return;
      const count = p.active && p.total > 0 ? ` · ${p.completed} de ${p.total} fotos` : '';
      host.innerHTML = `<div class="info-banner" style="margin-bottom:16px;padding:16px;font-size:15px" role="status" aria-live="polite" aria-atomic="true"><strong>${esc(p.title)}</strong><div style="margin:6px 0">${esc(p.detail)}${count}</div>${p.active ? `<progress aria-label="${esc(p.detail)}" style="display:block;width:100%;height:14px;accent-color:var(--accent)" ${p.total > 0 ? `max="${p.total}" value="${p.completed}"` : ''}></progress><div style="margin-top:8px;font-size:13px">Podés seguir trabajando. Esperá a que termine antes de cerrar la app.</div>` : ''}</div>`;
      root()?.querySelectorAll('[data-cloud-action]').forEach(b => { b.disabled = !!p.active; });
    },
    async render() {
      const el = root(); if (!el) return;
      if (!online.enabled) { el.innerHTML = '<div class="card" style="padding:24px;text-align:center"><div style="font-size:16px;font-weight:700;margin-bottom:6px">No disponible en esta versión</div><div style="font-size:13px;color:var(--muted)">Esta versión de Sahten se armó sin conexión online. Tus proyectos .sahten son los mismos y se pueden abrir en la versión con online sin perder nada.</div></div>'; return; }
      const c = online.controller.info(), sy = online.syncInfo(), role = online.role();
      el.innerHTML = `
        <div id="nube-progress" hidden></div>
        <div class="info-banner" style="margin-bottom:16px"><strong>Opcional · cuesta $0.</strong> Conectá el proyecto a tu cuenta gratis de Supabase para recibir pedidos en tiempo real, mantener el menú actualizado sin republicar y compartir el proyecto con tu equipo. Sin esto, todo funciona igual con el archivo .sahten. Paso a paso: docs/SUPABASE.md.</div>
        ${connectCard(c)}
        ${c.signedIn ? syncCard(sy, role) : ''}
        <div id="nube-usage-monitor"></div><div id="nube-users"></div><div id="nube-audit"></div>`;
      ui.renderProgress(); ui.renderAvailability(); usageMonitor.render();
      if (w.currentPanel==='nube' && c.signedIn && sy.linked && canManageUsers(role)) ui.renderUsers();
      if (w.currentPanel==='nube' && c.signedIn && sy.linked && ['owner', 'admin'].includes(role)) ui.renderAudit();
    },

    async connect() {
      await run('nube-msg', () => online.connect({ url: val('nb-url'), anonKey: val('nb-key'), slug: val('nb-slug'), email: val('nb-mail'), password: $('nb-pass').value, signUp: $('nb-new').checked }),
        r => r && r.pendingConfirmation ? 'Te mandamos un email para confirmar la cuenta. Confirmalo y volvé a conectar.' : 'Conectado. Los pedidos nuevos van a aparecer en Mostrador › Pedidos online.');
    },
    async signIn() { await run('nube-msg', () => online.signIn(val('nb-mail'), $('nb-pass').value), 'Sesión iniciada.'); },
    async disconnect() { if (await w.sahtenConfirm('¿Desconectar este proyecto de la nube? Los datos locales no se tocan.', { okLabel: 'Desconectar', danger: true })) { online.availability?.cancel(); online.salesPublisher?.cancel(); online.deliveryPublisher?.cancel(); online.zonePublisher?.cancel(); online.hoursPublisher?.cancel(); online.configurationPublisher?.cancel(); online.photoPublisher.cancel(); online.controller.disconnect(); ui.render(); } },
    async syncMenu() { await run('nube-msg', () => publishMenuConfirmed(online, w), n => (n == null ? 'No se cambió nada: el menú publicado sigue igual.' : `Menú actualizado en línea (${n} productos).`)); },
    async link() { await run('nube-msg', () => online.linkProject(), 'Proyecto subido a la nube.'); },
    async retryConnection(){await run('nube-msg',()=>online.controller.retryConnection(),'Conexión verificada. Los pedidos y cambios pendientes se recuperan de forma normal.');},
    async syncNow() { const r = await run('nube-msg', () => online.syncNow(), r => ({ noop: 'Todo al día.', push: 'Cambios subidos.', pull: 'Cambios de la nube descargados.', conflict: 'Hay un conflicto: elegí qué versión conservar.', offline: 'Sin conexión: queda pendiente y se reintenta solo.' }[r.action] || 'Listo.')); return r; },
    async resolve(choice) { await run('nube-msg', () => online.resolve(choice), 'Conflicto resuelto.'); },
    async openRemote(id, roleName) { await run('nube-msg', () => online.openRemote(id, roleName), 'Proyecto abierto.'); },
    /** Lista los proyectos de la nube. No usa run(): run() borra el espacio al terminar y la lista nunca se veía. */
    async listRemote() {
      const slot = $('nube-remote'); if (!slot) return;
      say('nube-remote', 'Un momento…');
      try {
        const rows = await online.listRemote();
        slot.innerHTML = rows.length ? rows.map(r => `<div class="backup-row"><div><div class="backup-row-title">${esc(r.name || 'Proyecto')}</div><div class="backup-row-desc">${esc(ROLE_LABEL[r.role] || r.role || '')} · versión ${r.version}</div></div><button class="btn" data-cloud-action data-remote="${esc(r.id)}" data-role="${esc(r.role || '')}">Abrir</button></div>`).join('') : '<div class="info-banner">No tenés proyectos en la nube todavía.</div>';
        slot.querySelectorAll('[data-remote]').forEach(btn => btn.addEventListener('click', () => ui.openRemote(btn.dataset.remote, btn.dataset.role)));
      } catch (e) { say('nube-remote', e.message || String(e), true); }
    },
    async renderUsers(force=false) {
      const host = $('nube-users'); if (!host) return;
      if (online.role() !== 'owner') { host.innerHTML = ''; return; }
      try {
        const members = await cached('members',()=>online.listMembers(),force);
        if (online.role() !== 'owner' || !host.isConnected) return;
        host.innerHTML = `<div class="card cloud-team"><h3>Equipo y permisos</h3>
          <p>Solo el dueño puede invitar personas y cambiar sus roles. Cada persona entra con su propia cuenta.</p>
          ${members.map(m => `<div class="backup-row"><div><div class="backup-row-title">${esc(m.email)}</div><div class="backup-row-desc">${esc(ROLE_DESC[m.role] || '')}</div></div>
            ${m.role === 'owner' ? '<span class="cloud-owner">Dueño</span>' : `<div class="cloud-member-actions"><select class="custom-input" aria-label="Rol de ${esc(m.email)}" onchange="SAHTEN.online.ui.setRole('${m.user_id}',this.value)">${INVITABLE.map(r => `<option value="${r}" ${r === m.role ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select><button class="btn" onclick="SAHTEN.online.ui.removeMember('${m.user_id}')">Quitar</button></div>`}</div>`).join('')}
          <div class="backup-divider"></div>
          <h4>Invitar a una persona</h4><div class="cloud-invite-fields"><div><label for="nb-inv-mail">Correo electrónico</label><input id="nb-inv-mail" class="custom-input" type="email" autocomplete="email" placeholder="email@ejemplo.com"></div><div><label for="nb-inv-role">Rol de acceso</label><select id="nb-inv-role" class="custom-input" aria-describedby="nb-inv-permissions" onchange="SAHTEN.online.ui.renderInviteRole()">${INVITABLE.map(r => `<option value="${r}" ${r === 'cajero' ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}</select></div></div>
          <div id="nb-inv-permissions" class="cloud-permissions" role="status" aria-live="polite"></div>
          <p class="cloud-invite-help">La persona deberá crear su cuenta con ese correo y abrir el proyecto de la nube. La app no envía un email de invitación.</p>
          <button id="nb-inv-send" class="btn btn-accent" onclick="SAHTEN.online.ui.invite()">Crear invitación</button><div id="nube-users-msg" role="status" aria-live="polite"></div>
          <details class="cloud-role-guide"><summary>Ver todos los roles y permisos</summary><dl>${['owner', ...INVITABLE].map(r => `<dt>${ROLE_LABEL[r]}</dt><dd>${esc(ROLE_DESC[r])}</dd>`).join('')}</dl><p>El dueño es quien creó el proyecto; no se asigna ese rol mediante una invitación.</p></details></div>`;
        ui.renderInviteRole();
      } catch (e) { host.innerHTML = '<div id="nube-users-msg" role="status"></div>'; say('nube-users-msg', 'No se pudo cargar el equipo. ' + (e.message || ''), true); }
    },
    renderInviteRole() { const el = $('nb-inv-permissions'), r = val('nb-inv-role'); if (el) el.textContent = ROLE_DESC[r] || 'Elegí un rol para ver sus permisos.'; },
    async invite() {
      if (inviting || online.role() !== 'owner') return;
      const email = val('nb-inv-mail'), r = val('nb-inv-role');
      inviting = true; const button = $('nb-inv-send'); if (button) { button.disabled = true; button.textContent = 'Creando invitación…'; }
      say('nube-users-msg', 'Creando invitación…');
      try { await online.invite(email, r); await ui.renderUsers(true); say('nube-users-msg', `Invitación creada para ${email} como ${ROLE_LABEL[r]}. Avisale a la persona que cree su cuenta con ese correo.`); ui.renderAudit(true); }
      catch (e) { say('nube-users-msg', e.message || String(e), true); }
      finally { inviting = false; const current = $('nb-inv-send'); if (current) { current.disabled = false; current.textContent = 'Crear invitación'; } }
    },
    async setRole(uid, role) { try { await online.setMemberRole(uid, role); } catch (e) { w.alert(e.message); } ui.renderUsers(true); ui.renderAudit(true); },
    async removeMember(uid) { if (!(await w.sahtenConfirm('¿Quitar a este usuario del proyecto?', { okLabel: 'Quitar', danger: true }))) return; try { await online.removeMember(uid); } catch (e) { w.alert(e.message); } ui.renderUsers(true); ui.renderAudit(true); },
    async renderAudit(force=false) {
      const host = $('nube-audit'); if (!host) return;
      try {
        const rows = await cached('audit',()=>online.audit(40),force);
        host.innerHTML = `<div class="card" style="padding:20px"><div style="font-size:15px;font-weight:700;margin-bottom:10px">Registro de auditoría</div>${rows.length ? rows.map(r => `<div style="display:flex;gap:10px;font-size:12px;padding:4px 0;border-bottom:1px solid var(--border)"><span style="color:var(--muted);font-family:'DM Mono',monospace;min-width:110px">${new Date(r.at).toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><span>${esc(ACTION[r.action] || r.action)} ${esc(r.detail && (r.detail.email || r.detail.role || (r.detail.version ? 'versión ' + r.detail.version : '')) || '')}</span></div>`).join('') : '<div style="font-size:13px;color:var(--muted)">Sin movimientos.</div>'}</div>`;
      } catch (e) { host.innerHTML = ''; }
    },
    async remoteView() { await run('nube-msg', () => online.remoteView(), 'Vista remota abierta (solo lectura). Se actualiza sola.'); },
  };

  function connectCard(c) {
    const f = (id, label, type = 'text', v = '', ph = '') => `<div class="checkout-field"><label>${label}</label><input id="${id}" type="${type}" class="custom-input" placeholder="${ph}" value="${esc(v)}" autocomplete="off"></div>`;
    const conn = online.conn();
    return `<div class="card" style="padding:20px;margin-bottom:16px"><div style="font-size:15px;font-weight:700;margin-bottom:10px">${c.configured ? 'Tu cuenta y tu negocio' : 'Accedé a Sahten'}</div>
      <div style="font-size:13px;margin-bottom:10px">Estado: <b>${esc(c.mode)}</b>${c.signedIn ? ' · ' + esc(c.email || '') : ''}${c.feed ? ' · pedidos: ' + esc(c.feed) : ''}${c.error ? `<br><span style="color:var(--red)">${esc(c.error)}</span>` : ''}</div>
      ${c.cooldown?'<div class="info-banner" role="status">Conexión en pausa hasta '+new Date(c.cooldown.until).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})+'. Tus datos locales siguen disponibles. '+(c.cooldown.status===402?'<button class="btn" onclick="SAHTEN.online.ui.retryConnection()">Reintentar conexión ahora</button> (máximo una comprobación por minuto).':'El servidor limitó temporalmente las solicitudes; esperamos el plazo indicado.')+'</div>':''}
      ${c.configured ? `<div style="font-size:12px;color:var(--muted);margin-bottom:10px">Proyecto: ${esc(conn.url)} · tienda web: <b>${esc(conn.slug || '—')}</b></div>
        ${c.signedIn ? `<button class="btn btn-accent" data-cloud-action onclick="SAHTEN.online.ui.syncMenu()">Publicar catálogo en la tienda</button>${cloudHelp(CATALOG_ACTION,CATALOG_HELP)} ` : `<div style="display:grid;gap:8px;max-width:420px;margin-bottom:10px">${f('nb-mail', 'Email', 'email')}${f('nb-pass', 'Contraseña', 'password')}</div><button class="btn btn-accent" onclick="SAHTEN.online.ui.signIn()">Iniciar sesión</button> <button class="btn" onclick="SAHTEN.online.userMenu.loginWithCode()">Ingresar con código por correo</button> <button class="btn" onclick="SAHTEN.online.userMenu.recoverPassword()">Recuperar contraseña</button> `}
        <button class="btn" onclick="SAHTEN.online.ui.disconnect()">Desconectar</button>`
      : `<div style="margin:12px 0"><p style="font-size:13px">Entrá con tu correo y contraseña, sin copiar direcciones ni claves técnicas.</p><button class="btn btn-accent" onclick="SAHTEN.online.cloudEntry.start()">Iniciar sesión con mi cuenta</button></div><details style="margin-top:14px"><summary>Configuración avanzada de Supabase</summary><div style="display:grid;gap:10px;max-width:460px;margin-top:10px">${f('nb-url', 'URL del proyecto', 'url', '', 'https://abcd1234.supabase.co')}${f('nb-key', 'Anon key (pública)', 'text', '', 'eyJ…')}${f('nb-slug', 'Nombre de tu tienda en la web', 'text', '', 'mi-local')}${f('nb-mail', 'Email', 'email')}${f('nb-pass', 'Contraseña', 'password')}
        <label style="display:flex;gap:8px;align-items:center;font-size:13px"><input id="nb-new" type="checkbox"> Crear una cuenta nueva con este email</label>
        <div style="font-size:11px;color:var(--muted)">Usá solo la <b>anon key</b>. Nunca pegues la clave <b>service_role</b>: la app la rechaza. La contraseña no se guarda.</div>
        <div><button class="btn btn-accent" onclick="SAHTEN.online.ui.connect()">Conectar proyecto</button></div></div></details>`}
      ${c.configured ? `<div class="cloud-state-summary"><strong>Estados automáticos</strong><p>Los interruptores de Tienda online cambian solo la publicación del producto. «Pausar ventas», en Productos, afecta Mostrador y web. La apertura de Delivery se envía automáticamente y conserva el retiro en local. Ninguno publica precios pendientes.</p><div id="nube-availability" role="status" aria-live="polite"></div></div>`+photoCard() : ''}
      <div id="nube-msg"></div></div>`;
  }
  function photoCard() {
    const info = online.photoPublisher.info();
    const labels = { 'sin cambios': 'Sin cambios pendientes', pendiente: 'Fotos pendientes de publicar', subiendo: 'Subiendo fotos…', 'al día': 'Fotos publicadas', 'sin conexión': 'Sin conexión: se reintentará automáticamente', error: 'No se pudieron publicar las fotos' };
    return `<div style="margin-top:16px" role="status"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" ${w.MENU_CONFIG?.autoSyncPhotos ? 'checked' : ''} onchange="SAHTEN.online.setAutoPhotos(this.checked)"> Publicar catálogo automáticamente al cambiar fotos</label>
      <div style="font-size:12px;color:var(--muted);margin-top:6px">Al cargar o quitar una foto se sincroniza el menú actual completo, incluidos sus precios y textos. Las fotos del menú son públicas. La web debe publicarse una vez con esta versión.</div>
      <div style="font-size:12px;margin-top:6px">${esc(labels[info.state] || info.state)}${info.error ? ' · ' + esc(info.error) : ''}</div>
      ${info.pending ? '<button class="btn" onclick="SAHTEN.online.photoPublisher.flush().catch(e=>sahtenAlert(e.message))">Reintentar fotos</button>' : ''}</div>`;
  }
  function syncCard(sy, role) {
    const stateTxt = { 'al día': '✓ Al día', sincronizando: '⏳ Sincronizando…', conflicto: '⚠ Conflicto', 'sin conexión': '● Sin conexión (pendiente)', error: '⚠ Error', 'sin vincular': 'Todavía no está en la nube' }[sy.state] || sy.state;
    const canPush = ['owner', 'admin'].includes(role);
    return `<div class="card" style="padding:20px;margin-bottom:16px"><div style="font-size:15px;font-weight:700;margin-bottom:8px">Proyecto compartido entre equipos</div>
      <div style="font-size:13px;margin-bottom:10px">${esc(stateTxt)}${sy.version ? ' · versión ' + sy.version : ''}${sy.lastAt ? ' · ' + new Date(sy.lastAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : ''}${role ? ' · tu rol: <b>' + esc(ROLE_LABEL[role] || role) + '</b>' : ''}</div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:12px">El archivo .sahten siempre se guarda primero en tu equipo; la nube es una copia que se actualiza por detrás (con cola si no hay internet). Las fotos se suben a la nube y se descargan al abrir el proyecto en otro equipo; el archivo local conserva una copia.</div>
      ${sy.conflict ? `<div class="info-banner" style="background:rgba(242,140,0,.12);border-color:rgba(242,140,0,.4);margin-bottom:12px"><b>Alguien cambió el proyecto en la nube</b> mientras vos también lo cambiabas. ¿Qué versión querés conservar?<div style="margin-top:8px;display:flex;gap:8px"><button class="btn btn-accent" data-cloud-action onclick="SAHTEN.online.ui.resolve('mine')">Quedarme con la mía</button><button class="btn" data-cloud-action onclick="SAHTEN.online.ui.resolve('theirs')">Usar la de la nube</button></div></div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap">${sy.linked ? '<button class="btn btn-accent" data-cloud-action onclick="SAHTEN.online.ui.syncNow()">Actualizar proyecto entre equipos</button>'+cloudHelp(PROJECT_ACTION,PROJECT_HELP)+'' : (canPush || !role ? '<button class="btn btn-accent" data-cloud-action onclick="SAHTEN.online.ui.link()">☁ Subir este proyecto a la nube</button>' : '')}
        <button class="btn" onclick="SAHTEN.online.ui.listRemote()">Abrir proyecto de la nube…</button>${role === 'owner' && sy.linked ? '<button class="btn" onclick="SAHTEN.online.ui.remoteView()">👁 Vista remota en tiempo real</button>' : ''}</div>
      <p class="cloud-secondary-help">Actualizar este proyecto no reemplaza el menú de la tienda. Publicar el catálogo no trae cambios de otros equipos.</p><details class="cloud-export-help"><summary>¿Y los archivos de Cloudflare?</summary><p>${FILES_HELP}</p></details>
      <div id="nube-remote" style="margin-top:12px"></div></div>`;
  }
  return ui;
}
