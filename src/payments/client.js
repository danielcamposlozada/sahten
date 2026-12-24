import { SupabaseError } from '../online/supabase.js';

export function createPaymentClient({ online, now=()=>Date.now() }) {
  let cache=null;
  const scope=()=>[online.controller.client,online.conn().storeId,online.conn().projectId,online.role?.(),online.controller.info().signedIn];
  const same=(a,b)=>a&&b&&a.every((v,i)=>v===b[i]);
  async function call(method, body) {
    const client = online.controller.client, storeId = online.conn().storeId;
    if (!client || !online.controller.info().signedIn || !storeId) throw new SupabaseError('Conectá este negocio e iniciá sesión en Nube y usuarios.');
    const result = await client.raw('/functions/v1/sahten-payments/account' + (method === 'GET' ? '?store_id=' + encodeURIComponent(storeId) : ''), {
      method, token: await client.auth.token(), body: method === 'GET' ? undefined : { ...body, storeId },
    });
    return result;
  }
  const load=()=>{
    const current=scope();
    if(!current[4]||current[0]?.quotaBlocked?.()){cache=null;return call('GET');}
    if(cache&&same(cache.scope,current)){
      if(cache.pending)return cache.pending;
      if(cache.until>now())return Promise.resolve(cache.value);
    }
    const entry={scope:current,pending:null,until:0,value:null};cache=entry;
    entry.pending=call('GET').then(value=>{if(cache===entry){entry.value=value;entry.until=now()+60000;}return value;}).finally(()=>{entry.pending=null;});
    return entry.pending;
  };
  const mutate=async(method,fields)=>{cache=null;try{return await call(method,fields);}finally{cache=null;}};
  return {load,clear:()=>{cache=null;},save:fields=>mutate('PUT',fields),disable:()=>mutate('DELETE')};
}
