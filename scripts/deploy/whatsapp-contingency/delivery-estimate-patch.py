import pathlib,json,hashlib,shutil
root=pathlib.Path(__file__).parent
base=root/'staged-v5';out=root/'staged-v6'
assert not out.exists()
original=(root/'contingency.js').read_text()
cfg=json.loads((root/'delivery-public-20261223.json').read_text())
assert cfg['delivery']['deliveryV2']['revision']=='87f46964-d9c3-48a2-93b3-b9e5f1830f0a'
assert [z['minOrder'] for z in cfg['delivery']['deliveryV2']['zones'][2:4]]==[19000,19000]
s=original
def sub(a,b):
 global s
 assert s.count(a)==1,a[:120]
 s=s.replace(a,b,1)
sub(" var noticeDismissed=false", """ // Public verified policy snapshot; only estimate, never authorize or persist an online order.
 var deliveryPublic=__DELIVERY_PUBLIC__,waDestination=null,waCandidates=[],waSearchAbort=null,waSearchGeneration=0,waSearchState='';
 var noticeDismissed=false""")
sub(" suggest=function(){};", """ suggest=function(){};
 // The channel accepts consultations for future delivery/retirement even after closing.
 // The public hours and cost engine remain authoritative only as local estimates.
 var originalServiceLabel=serviceChoiceLabel,originalPickupNote=pickupNote;
 serviceAvailable=function(source){return !!MENU&&['delivery','pickup'].includes(source)&&MENU.config.enabled!==false;};
 serviceChoiceLabel=function(source){var label=originalServiceLabel(source);return label==='Fuera de horario'||label==='Pausado por el local'?label+' · a coordinar':label;};
 pickupNote=function(){return selectedServiceStatus().open?originalPickupNote():'<div class="note" id="pickup-hours" role="status">Retiro fuera del horario actual. Coordiná el próximo horario por WhatsApp.</div>';};
 function estimate(){
  if(type!=='delivery')return {ok:true,cost:0,total:subtotal(),status:'pickup'};
  if(deliveryPublic.delivery.enabled===false)return {ok:false,status:'service_paused'};
  var policy=deliveryPolicyWithHours(deliveryPublic.delivery),hours=deliveryHours(policy?.hours,Date.now());
  if(!hours.open)return {ok:false,status:hours.valid?'closed':'hours_invalid'};
  if(!waDestination||waDestination.label!==form.address||!validDeliveryPoint(waDestination))return {ok:false,status:'address_required'};
  var center=policy?.center;if(!validDeliveryPoint(center))return {ok:false,status:'store_unverified'};
  var route={provider:'linea-recta',profile:'straight-line',estimated:true,distanceMeters:Math.round(haversineKm(center.lat,center.lng,waDestination.lat,waDestination.lng)*1000),origin:{lat:center.lat,lng:center.lng},destination:{lat:waDestination.lat,lng:waDestination.lng}};
  var q=shippingFor(deliveryPublic.delivery,waDestination.lat,waDestination.lng,subtotal(),{route:route,now:Date.now()});
  if(!q.ok)return q;
  return Object.assign({},q,{total:Math.round((subtotal()+q.cost)*100)/100});
 }
 function estimateNote(e){
  if(e.ok)return 'Envío estimado: '+fmt(e.cost)+' · '+(e.zone?.name||'')+'. Calculado en línea recta; el local confirma el importe y recorrido por WhatsApp.';
  if(e.status==='closed'||e.status==='hours_invalid')return 'Delivery fuera del horario actual. Consultá el próximo horario y costo por WhatsApp.';
  if(e.status==='service_paused'||e.status==='paused')return 'Delivery o zona pausados. Consultá disponibilidad y costo por WhatsApp.';
  if(e.status==='below_minimum')return 'El pedido mínimo de esta zona es '+fmt(e.minOrder)+'. Consultá opciones por WhatsApp.';
  if(e.status==='out_of_coverage'||e.status==='ambiguous_zone'||e.status==='authorization_required')return 'La dirección requiere confirmación de cobertura y costo por WhatsApp.';
  if(e.status==='address_required')return 'Buscá y elegí calle, número y localidad para estimar el envío. También podés continuar sin estimación.';
  return 'No pudimos calcular el envío. Podés consultarlo por WhatsApp.';
 }
 function clearAddressSelection(){
  waDestination=null;waCandidates=[];waSearchState='';waSearchGeneration++;
  if(waSearchAbort)waSearchAbort.abort();waSearchAbort=null;
  paintAddressResults();
 }
 function paintAddressResults(){
  var host=$('wa-address-results'),button=$('wa-address-search');if(!host)return;
  if(button)button.disabled=waSearchState==='loading';
  if(waCandidates.length){
   host.innerHTML='<div class="sug">'+waCandidates.map(function(row,i){return '<button type="button" data-wa-address-index="'+i+'">'+esc(row.label)+'</button>';}).join('')+'</div><small>'+(waCandidates.some(r=>r.provider==='georef')?'Direcciones: Georef':'Direcciones: © OpenStreetMap')+' · Elegí la coincidencia exacta.</small>';
   host.querySelectorAll('[data-wa-address-index]').forEach(function(b){b.addEventListener('click',function(){var row=waCandidates[Number(b.dataset.waAddressIndex)];if(!row)return;waDestination=row;form.address=row.label;var address=$('f-addr');if(address){address.value=row.label;address.focus({preventScroll:true});}waCandidates=[];waSearchState='selected';paintAddressResults();update();});});
  }else{
   host.textContent=waSearchState==='loading'?'Buscando direcciones…':waSearchState==='none'?'No encontramos coincidencias. Revisá la dirección o consultá por WhatsApp.':waSearchState==='error'?'El buscador no está disponible. Podés enviar tu consulta sin calcular.':waSearchState==='selected'?'Dirección seleccionada.':'';
  }
 }
 async function searchAddress(){
  var query=clean(form.address,300);if(query.length<4||!/\\d/.test(query)){waSearchState='none';paintAddressResults();return;}
  clearAddressSelection();var generation=waSearchGeneration;waSearchAbort=new AbortController();waSearchState='loading';paintAddressResults();update();
  try{
   var rows=await addressSuggest(query,deliveryPublic.delivery.deliveryV2.center,{signal:waSearchAbort.signal});
   if(generation!==waSearchGeneration||query!==clean(form.address,300))return;
   waCandidates=(rows||[]).map(function(r){return {label:clean(r.display_name,300),lat:Number(r.lat),lng:Number(r.lon),provider:r.provider};}).filter(function(r){return r.label&&validDeliveryPoint(r);});
   waSearchState=waCandidates.length?'choices':'none';
  }catch(e){if(generation!==waSearchGeneration)return;waSearchState='error';}
  paintAddressResults();update();
 }""")
sub(" function orderTotals(){return '<div class=\"checkout-totals\"><div class=\"row\"><span>Subtotal de productos</span><span>'+fmt(subtotal())+'</span></div><div class=\"row\"><span>'+ (type==='delivery'?'Envío':'Retiro en local')+'</span><span>'+(type==='delivery'?'A confirmar':'Sin envío')+'</span></div><div class=\"row t\"><span>'+(type==='delivery'?'Total parcial':'Total estimado')+'</span><span data-order-total>'+fmt(subtotal())+'</span></div><p class=\"cart-help\">Confirmamos el importe final y los beneficios por WhatsApp.</p></div>';}", """ function orderTotals(){var e=estimate();return '<div class="checkout-totals"><div class="row"><span>Subtotal de productos</span><span>'+fmt(subtotal())+'</span></div><div class="row"><span>'+(type==='delivery'?'Envío estimado':'Retiro en local')+'</span><span>'+(type==='delivery'?(e.ok?fmt(e.cost):'A confirmar'):'Sin envío')+'</span></div><div class="row t"><span>'+(e.ok?'Total estimado':'Total parcial')+'</span><span data-order-total>'+fmt(e.ok?e.total:subtotal())+'</span></div><p class="cart-help">Confirmamos el importe final y los beneficios por WhatsApp.</p></div>';}""")
sub("if(!serviceAvailable(type))return 'El servicio seleccionado está fuera de horario o no disponible.';","")
sub("return 'Se abre WhatsApp con tu solicitud lista para enviar. No se realiza ningún cobro en la web.';", "return (type==='delivery'&&!estimate().ok?'Podés consultar el envío por WhatsApp. ':'')+'Se abre WhatsApp con tu solicitud lista para enviar. No se realiza ningún cobro en la web.';")
sub("  if(type==='delivery')out.push('*Total productos:* '+fmt(subtotal())+' + envío a confirmar');\n  else out.push('*Total estimado:* '+fmt(subtotal())+' (sin envío)');", """  var e=estimate();
  if(type==='delivery'&&e.ok)out.push('Productos: '+fmt(subtotal()),'Envío estimado: '+fmt(e.cost)+' (línea recta)','*Total estimado:* '+fmt(e.total));
  else if(type==='delivery')out.push('*Total productos:* '+fmt(subtotal())+' + envío a confirmar');
  else out.push('*Total estimado:* '+fmt(subtotal())+' (sin envío)');""")
sub("var change=type==='pickup'&&cashTender()>=subtotal()?'Vuelto estimado: '+fmt(cashTender()-subtotal())+' (sujeto al total final)':'Vuelto a confirmar';","var change=e.ok&&cashTender()>=e.total?'Vuelto estimado: '+fmt(cashTender()-e.total):'Vuelto a confirmar';")
sub("  if(st)st.textContent=status();", """  var e=estimate(),note=$('wa-delivery-estimate');if(note)note.textContent=estimateNote(e);
  document.querySelectorAll('.checkout-totals').forEach(function(el){el.outerHTML=orderTotals();});
  document.querySelectorAll('.payment-choice-amount').forEach(function(el){el.textContent=fmt(e.ok?e.total:subtotal());});
  if(st)st.textContent=status();""")
sub("type==='delivery'?'El vuelto se confirma con el costo de envío.':t>=subtotal()?'Vuelto estimado: '+fmt(t-subtotal())+' (sujeto al total final).':'El local te confirma si el importe alcanza con el total final.'","!e.ok?'El vuelto se confirma con el costo de envío.':t>=e.total?'Vuelto estimado: '+fmt(t-e.total)+' (sujeto al total final).':'El local te confirma si el importe alcanza con el total final.'")
sub("'<div class=\"note\">Confirmamos el costo y horario de entrega por WhatsApp.</div>'+formField('f-addr','Dirección de entrega','address','aria-required=\"true\" autocomplete=\"street-address\" maxlength=\"300\" placeholder=\"Calle, número y localidad\"')+'<details", "'<div class=\"note\" id=\"wa-delivery-estimate\" role=\"status\"></div>'+formField('f-addr','Dirección de entrega','address','aria-required=\"true\" autocomplete=\"street-address\" maxlength=\"300\" placeholder=\"Calle, número y localidad\"')+'<button class=\"checkout-edit\" type=\"button\" id=\"wa-address-search\">Buscar dirección y estimar envío</button><div id=\"wa-address-results\" aria-live=\"polite\"></div><details")
sub("form[refs[id]]=el.value;update();", "form[refs[id]]=el.value;if(id==='f-addr')clearAddressSelection();update();")
sub("  $('sheet').querySelectorAll('[data-payment-choice]')", "  $('wa-address-search')?.addEventListener('click',searchAddress);paintAddressResults();\n  $('sheet').querySelectorAll('[data-payment-choice]')")
sub("MENU=mirrorImages(base);restoreCart();", "MENU=mirrorImages(base);MENU.delivery=deliveryPublic.delivery;MENU.store.openingHours=deliveryPublic.openingHours;restoreCart();")
s=s.replace('__DELIVERY_PUBLIC__',json.dumps(cfg,ensure_ascii=False,separators=(',',':')))
(root/'contingency-v6.js').write_text(s)
shutil.copytree(base,out)
p=out/'pedir/index.html';source=p.read_text()
assert source.count(original)==1
p.write_text(source.replace(original,s,1))
files=lambda d:sorted(str(p.relative_to(d)) for p in d.rglob('*') if p.is_file())
assert files(base)==files(out)
changed=[p for p in files(base) if (base/p).read_bytes()!=(out/p).read_bytes()]
assert changed==['pedir/index.html']
assert (base/'menu.json').read_bytes()==(out/'menu.json').read_bytes()
assert (base/'_redirects').read_bytes()==(out/'_redirects').read_bytes()
print(json.dumps({'source_deploy':'386c5f83-9a65-4acb-bc7a-005917546794','config_revision':cfg['delivery']['configurationRevision'],'changed':changed,'files':len(files(out)),'previous_sha256':hashlib.sha256((base/changed[0]).read_bytes()).hexdigest(),'new_sha256':hashlib.sha256((out/changed[0]).read_bytes()).hexdigest()},indent=2))
