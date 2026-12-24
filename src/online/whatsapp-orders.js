// Estado publicado y verificado. Nunca activa un modo de contingencia ni publica catálogo.
export function installWhatsAppOrders({online,w}) {
  let ctx=null, state=null, busy=false, message='', generation=0,lastRead=0;
  const context=()=>({client:online.controller.client,store:online.conn()?.storeId,project:w.SAHTEN.project.session.id,role:online.role()});
  const same=(a,b)=>a&&b&&a.client===b.client&&a.store===b.store&&a.project===b.project&&a.role===b.role;
  const permitted=c=>!!c.store&&!!c.client&&online.controller.info().signedIn&&!w.SAHTEN.project.session.readOnly&&(!c.role||['owner','admin'].includes(c.role));
  const valid=s=>typeof s?.enabled==='boolean'&&Number.isSafeInteger(s.revision)&&s.revision>=0;
  function refreshContext(){const next=context();if(!same(ctx,next)){ctx=next;state=null;busy=false;message='';generation++;lastRead=0;}}
  const current=(c,g)=>!!w.document&&same(c,context())&&generation===g;
  function render(){
    const el=w.document?.getElementById('mo-whatsapp-orders-control');if(!el)return;
    const input=el.querySelector('input'),status=el.querySelector('[role=status]'),reload=el.querySelector('button');
    const allowed=permitted(context());el.hidden=!!context().role&&!['owner','admin'].includes(context().role);
    input.disabled=!allowed||busy||!state;input.checked=state?.enabled===true;input.indeterminate=!state;
    reload.disabled=!allowed||busy;
    status.textContent=message||(!allowed?'Conectá la tienda con permisos de dueño o administrador.':busy?'Consultando estado publicado…':state?(state.enabled?'Activado en la web: opción secundaria.':'Desactivado en la web. El checkout normal no cambia.'):'Estado publicado sin verificar.');
  }
  function mirror(s){if(w.MENU_CONFIG&&w.MENU_CONFIG.whatsappOrdersEnabled!==s.enabled){w.MENU_CONFIG.whatsappOrdersEnabled=s.enabled;w._saveMenuConfig?.();}}
  async function read(){refreshContext();const c=ctx;if(!permitted(c)||busy){render();return;}const g=++generation;busy=true;message='Consultando estado publicado…';render();
    try{const s=await online.controller.readWhatsAppOrderState();if(!current(c,g))return;if(!valid(s))throw Error('Estado no publicado o servidor sin actualizar.');state=s;lastRead=Date.now();mirror(s);message='';}
    catch(e){if(current(c,g)){state=null;message='No se pudo verificar el estado: '+(e.message||e)+'. Reintentá al recuperar conexión.';}}
    finally{if(current(c,g)){busy=false;render();}}
  }
  async function set(enabled){refreshContext();const c=ctx;if(!permitted(c)||busy||!state){render();return;}const revision=state.revision,g=++generation;busy=true;message='Guardando en la web…';render();
    try{await online.controller.setWhatsAppOrderState(enabled,revision);if(!current(c,g))return;
      const s=await online.controller.readWhatsAppOrderState();if(!current(c,g))return;
      if(!valid(s)||s.enabled!==enabled)throw Error('No se confirmó el nuevo estado.');
      state=s;lastRead=Date.now();mirror(s);message='';}
    catch(e){if(current(c,g)){state=null;message='Cambio sin confirmar en la web: '+(e.message||e)+'. Consultá el estado para reintentar.';}}
    finally{if(current(c,g)){busy=false;render();}}
  }
  return {mount(){refreshContext();const el=w.document?.getElementById('mo-whatsapp-orders-control');if(!el)return;
    el.querySelector('input').onchange=e=>{void set(e.target.checked);};el.querySelector('button').onclick=()=>{void read();};render();
    if((!state||Date.now()-lastRead>=60000)&&!busy&&!message&&permitted(ctx))void read();},read,set,info:()=>({state,busy,message})};
}
