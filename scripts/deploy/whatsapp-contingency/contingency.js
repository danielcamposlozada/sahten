/* SAHTEN_CONTINGENCY_2027_01_15: activate only in explicitly prepared temporary deployment.
   Restoration must follow a successful normal backend health check; date alone is not proof.
   Existing catalog, cart, class names and layout are preserved. */
(function installWhatsAppContingency(){
 var ends=Date.parse('2027-01-16T03:00:00Z'),kibbePauseEnds=Date.parse('2026-12-24T03:00:00Z');
 var normalSheet=sheet,normalRender=render,normalRefresh=refreshSend,normalTotals=refreshTotals,normalSummary=renderOrderSummary;
 var noticeDismissed=false,noticeKey='sahten-whatsapp-contingency-dismissed-v1';
 try{noticeDismissed=sessionStorage.getItem(noticeKey)==='1';}catch(e){}
 function noteHtml(){var date=Date.now()<ends?'<span class="contingency-date">Hasta el 15 de enero</span>':'';return '<div class="contingency-note" role="region" aria-label="Pedidos por WhatsApp"><div class="contingency-icon">'+waIcon()+'</div><div class="contingency-copy" role="status"><div class="contingency-heading"><strong>¡Seguimos tomando tus pedidos!</strong>'+date+'</div><p>Armá tu pedido online y envialo por WhatsApp. Te confirmamos disponibilidad, entrega y forma de pago por chat.</p></div><button class="contingency-dismiss" type="button" aria-label="Cerrar aviso temporal">×</button></div>';}
 function dismissNotice(){noticeDismissed=true;try{sessionStorage.setItem(noticeKey,'1');}catch(e){}var n=$('contingency-notice');if(n)n.hidden=true;var title=$('catalog-title');if(title)title.focus({preventScroll:true});}
 function mirrorImages(m){var maps=window.__sahtenPhotoMirror||{};m.products.forEach(function(p){if(typeof p.image==='string'&&maps[p.image])p.image=maps[p.image];if(typeof p.image==='string'&&p.image.includes('supabase.co/storage/'))p.image=null;});return m;}
 var temporarilyHidden=null;
 function applyTemporaryPause(){
  var p=MENU.products.find(function(p){return p.id==='kibbe_peq';});
  if(p&&Date.now()<kibbePauseEnds){temporarilyHidden=p;temporarilyHidden.retired=true;delete cart[p.id];setTimeout(function(){if(temporarilyHidden===p){delete p.retired;temporarilyHidden=null;render();if($('ov').classList.contains('on'))sheet();}},Math.max(0,kibbePauseEnds-Date.now()+100));}
 }
 // Guard ALL existing client functions that rely on sb() without changing the persisted configuration.
 sb=function(){return null;};
 modernDelivery=function(){return false;};
 recalcDelivery=function(){ship=null;};
 shippingForMethod=function(){return null;};
 cartBenefit=function(){return {amount:0,label:'',paymentDiscount:null,promotionQuote:null};};
 payMethods=function(){var m=MENU.payments?.methods||{};return ['efectivo','transferencia'].filter(function(k){return m[k]===true;});};
 renderPublicBenefits=function(){var host=$('catalog-benefit');if(host)host.innerHTML='<div class="catalog-benefit"><strong>Beneficios y promos</strong> <span class="catalog-benefit-terms">Te confirmamos los descuentos vigentes por WhatsApp.</span></div>';};
 selectedPublicPromotion=function(){return null;};
 refreshCatalogOffers=function(){};
 refreshPublicPrograms=function(){};
 refreshCartQuote=function(){};
 autoApplyWelcome=function(){};
 compareManualWithAutomatic=function(){};
 lookupPhoneBenefit=function(){};
 scheduleWelcomeLookup=function(){};
 suggest=function(){};
 mpConfig=function(){return Promise.resolve();};
 mpReturn=function(){if(q.has('mp_checkout')){step='cart';var el=$('msg');if(el)el.insertAdjacentHTML('beforeend','<div class="note" role="status">Si ya realizaste un pago, escribinos por WhatsApp para verificarlo. No vuelvas a pagarlo.</div>');}};
 function orderTotals(){return '<div class="checkout-totals"><div class="row"><span>Subtotal de productos</span><span>'+fmt(subtotal())+'</span></div><div class="row"><span>'+ (type==='delivery'?'Envío':'Retiro en local')+'</span><span>'+(type==='delivery'?'A confirmar':'Sin envío')+'</span></div><div class="row t"><span>'+(type==='delivery'?'Total parcial':'Total estimado')+'</span><span data-order-total>'+fmt(subtotal())+'</span></div><p class="cart-help">Confirmamos el importe final y los beneficios por WhatsApp.</p></div>';}
 orderTotalsHtml=orderTotals;
 function clean(s,max){return String(s||'').trim().replace(/[\r\n]+/g,' ').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max||200);}
 function cashTender(){var v=String(form.cashTendered||'').trim();if(!v)return null;var n=Number(v);return Number.isFinite(n)&&n>0&&n<=100000000?n:NaN;}
 function valid(){return MENU.config.enabled!==false&&lines().length>0&&!unavailableItems()&&payMethods().includes(pay)&&serviceAvailable(type)&&clean(form.name)&&clean(form.phone)&&(type==='pickup'||clean(form.address))&&(pay!=='efectivo'||!Number.isNaN(cashTender()))&&!!waHref();}
 function status(){if(!lines().length||unavailableItems())return 'Revisá los productos de tu pedido.';if(!serviceAvailable(type))return 'El servicio seleccionado está fuera de horario o no disponible.';if(!clean(form.name))return 'Completá tu nombre para continuar.';if(!clean(form.phone))return 'Completá tu teléfono para continuar.';if(type==='delivery'&&!clean(form.address))return 'Completá calle, número y localidad.';if(pay==='efectivo'&&Number.isNaN(cashTender()))return 'Revisá el importe de efectivo.';if(!payMethods().includes(pay))return 'Elegí el medio de pago.';return 'Se abre WhatsApp con tu solicitud lista para enviar. No se realiza ningún cobro en la web.';}
 function message(){
  var out=['*PEDIDO SAHTEN*','¡Hola! Armé mi pedido desde la web y quisiera confirmarlo.','','*Datos del cliente*',clean(form.name,100)+' · '+clean(form.phone,100)];
  if(form.email)out.push('Email: '+clean(form.email,150));
  out.push('','*Mi pedido*');
  lines().forEach(function(l){out.push('• '+l.qty+' × '+clean(l.name,200)+(l.qty>1?' ('+fmt(l.unitPrice)+' c/u)':'')+' — '+fmt(l.lineTotal));});
  if(type==='delivery')out.push('*Total productos:* '+fmt(subtotal())+' + envío a confirmar');
  else out.push('*Total estimado:* '+fmt(subtotal())+' (sin envío)');
  if(couponCode&&String(couponCode).trim())out.push('Cupón solicitado: '+clean(couponCode,40)+' (a verificar)');
  if(type==='delivery'){
   var address=[clean(form.address,300)];if(form.addressFloor)address.push('Piso '+clean(form.addressFloor,30));if(form.addressApartment)address.push('Depto '+clean(form.addressApartment,30));
   out.push('','*Delivery*',address.join(' · '));if(form.deliveryReference)out.push('Referencia: '+clean(form.deliveryReference,200));
  }else out.push('','*Retiro en local*');
  out.push('','*Forma de pago:* '+(pay==='transferencia'?'Transferencia bancaria':'Efectivo'));
  if(pay==='efectivo'&&cashTender()!=null&&!Number.isNaN(cashTender())){var change=type==='pickup'&&cashTender()>=subtotal()?'Vuelto estimado: '+fmt(cashTender()-subtotal())+' (sujeto al total final)':'Vuelto a confirmar';out.push('Entrego '+fmt(cashTender())+' · '+change);}
  if(form.notes)out.push('*Observaciones:* '+clean(form.notes,500));
  out.push('','¿Me confirman disponibilidad y total? ¡Muchas gracias!');
  return out.join('\n');
 }
 function update(){
  var button=$('wa-contingency-send'),st=$('send-status'),cash=$('cash-status');
  if(!button)return;
  var allowed=!!valid();button.setAttribute('aria-disabled',String(!allowed));button.classList.toggle('is-disabled',!allowed);button.tabIndex=allowed?0:-1;if(allowed)button.href=waHref(message());else button.removeAttribute('href');
  if(st)st.textContent=status();
  if(cash){var t=cashTender();cash.textContent=t===null?'Avisanos para preparar el vuelto.':Number.isNaN(t)?'Ingresá un importe válido.':type==='delivery'?'El vuelto se confirma con el costo de envío.':t>=subtotal()?'Vuelto estimado: '+fmt(t-subtotal())+' (sujeto al total final).':'El local te confirma si el importe alcanza con el total final.';}
 }
 function formField(id,label,key,attributes,kind){return '<label for="'+id+'">'+label+'</label>'+(kind==='textarea'?'<textarea id="'+id+'" rows="2" '+attributes+'>'+esc(form[key])+'</textarea>':'<input id="'+id+'" '+attributes+' value="'+esc(form[key])+'">');}
 renderOrderSummary=function(){normalSummary();var el=$('order-summary')?.querySelector('.cart-help:last-of-type');if(el&&el.textContent.includes('envío y los descuentos'))el.textContent='Te confirmamos envío y beneficios por WhatsApp.';};
 function details(){
  var ls=lines();if(!ls.length){step='cart';normalSheet();return;}
  syncServiceChoice(false);if(!payMethods().includes(pay))pay=payMethods()[0]||'';
  var readyD=serviceAvailable('delivery'),readyP=serviceAvailable('pickup');
  var body=checkoutSteps()+'<div class="checkout-mobile-summary"><div class="checkout-summary"><strong>'+count()+(count()===1?' producto':' productos')+'</strong><button type="button" class="checkout-edit" data-checkout-step="cart">Editar pedido</button></div><details class="checkout-review"><summary>Ver productos</summary>'+cartItemsHtml(ls,'review-mobile')+orderTotals()+'</details></div>'+
  '<section class="checkout-group" aria-labelledby="checkout-delivery-heading"><h3 id="checkout-delivery-heading">¿Cómo querés recibirlo?</h3><div class="seg" role="group" aria-label="Tipo de entrega"><button type="button" data-type="delivery" aria-pressed="'+(readyD&&type==='delivery')+'" class="'+(type==='delivery'?'on':'')+'"'+(readyD?'':' disabled')+'>'+deliveryIcon(false)+'<span>Delivery<small data-service-label="delivery">'+esc(serviceChoiceLabel('delivery'))+'</small></span></button><button type="button" data-type="pickup" aria-pressed="'+(readyP&&type==='pickup')+'" class="'+(type==='pickup'?'on':'')+'"'+(readyP?'':' disabled')+'>'+deliveryIcon(true)+'<span>Retiro en local<small data-service-label="pickup">'+esc(serviceChoiceLabel('pickup'))+'</small></span></button></div>'+
  (type==='delivery'?'<div class="note">Confirmamos el costo y horario de entrega por WhatsApp.</div>'+formField('f-addr','Dirección de entrega','address','aria-required="true" autocomplete="street-address" maxlength="300" placeholder="Calle, número y localidad"')+'<details class="optional-fields" '+(form.addressFloor||form.addressApartment||form.deliveryReference?'open':'')+'><summary>Agregar piso, departamento o referencia</summary><div class="checkout-field-pair"><div>'+formField('f-floor','Piso (opcional)','addressFloor','maxlength="30"')+'</div><div>'+formField('f-apartment','Departamento (opcional)','addressApartment','maxlength="30"')+'</div></div>'+formField('f-reference','Referencia (opcional)','deliveryReference','maxlength="200" placeholder="Timbre, entrada, entre calles…"')+'</details>':pickupNote())+'</section>'+
  '<section class="checkout-group" aria-labelledby="checkout-contact-heading"><h3 id="checkout-contact-heading">Tus datos</h3>'+formField('f-name','Nombre','name','aria-required="true" autocomplete="name" maxlength="100"')+formField('f-phone','Teléfono','phone','aria-required="true" type="tel" autocomplete="tel" maxlength="100"')+'<p class="cart-help">Para coordinar tu pedido.</p></section>'+
  '<section class="checkout-group" aria-label="Pago y notas">'+paymentChoiceHtml({methods:payMethods(),selected:pay,percent:0,amounts:Object.fromEntries(payMethods().map(function(k){return [k,fmt(subtotal())]}))})+'<p class="cart-help">Coordinamos el pago al confirmar tu pedido por WhatsApp. No pagues antes de recibir la confirmación.</p>'+
  (pay==='efectivo'?formField('f-cash','¿Con cuánto vas a pagar? (opcional)','cashTendered','type="number" inputmode="decimal" min="0" max="100000000" step="0.01" placeholder="Por ejemplo, 50000"')+'<p id="cash-status" role="status"></p>':'')+
  '<details class="optional-fields" '+(form.notes?'open':'')+'><summary>Agregar una nota al pedido</summary>'+formField('f-notes','Notas (opcional)','notes','maxlength="500"','textarea')+'</details></section>';
  var footer='<h3 class="checkout-total-heading">Tu pedido</h3><div class="checkout-footer-products">'+cartItemsHtml(ls,'review')+'</div>'+orderTotals()+'<div id="send-status" class="sheet-status" role="status"></div><a class="cta contingency-cta is-disabled" id="wa-contingency-send" target="_blank" rel="noopener" aria-disabled="true" tabindex="-1">'+waIcon()+'<span>Enviar pedido por WhatsApp</span></a><button class="checkout-back" data-checkout-step="cart">Volver al pedido</button>';
  setSheetContent(body,footer);
  var refs={'f-name':'name','f-phone':'phone','f-addr':'address','f-floor':'addressFloor','f-apartment':'addressApartment','f-reference':'deliveryReference','f-cash':'cashTendered','f-notes':'notes'};
  Object.keys(refs).forEach(function(id){var el=$(id);if(el)el.addEventListener('input',function(){form[refs[id]]=el.value;update();});});
  $('sheet').querySelectorAll('[data-payment-choice]').forEach(function(el){el.addEventListener('click',function(){pay=el.dataset.paymentChoice;sheet();$('sheet').querySelector('[data-payment-choice="'+pay+'"]')?.focus({preventScroll:true});});});
  $('wa-contingency-send').addEventListener('click',function(e){if(!valid()){e.preventDefault();return;}window.sahtenAnalytics?.whatsapp('checkout_contingency');$('send-status').textContent='Enviá el mensaje desde WhatsApp. El local te confirma el pedido; todavía no se registró ninguna venta.';});
  update();
 }
 sheet=function(){if(step==='details'||step==='mp'||step==='done'){step='details';details();}else{normalSheet();var el=$('sheet')?.querySelector('.cart-help:last-of-type');if(el&&el.textContent.includes('envío y los descuentos'))el.textContent='Podés sumar o quitar productos; confirmamos envío y beneficios por WhatsApp.';}};
 send=function(){/* no normal order/payment submission in contingency */};
 refreshSend=function(){if(step==='details'){update();return;}normalRefresh();};
 refreshTotals=function(){if(step==='details'){update();return;}normalTotals();};
 render=function(){normalRender();var title=$('catalog-benefit');if(title){var old=$('contingency-notice');if(!old){old=document.createElement('div');old.id='contingency-notice';title.parentNode.insertBefore(old,title);}old.hidden=noticeDismissed;if(!noticeDismissed){old.innerHTML=noteHtml();old.querySelector('.contingency-dismiss').addEventListener('click',dismissNotice);}}document.body.classList.add('whatsapp-contingency');};
 load=function(){return fetch('menu.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw Error('menu');return r.json();}).catch(function(){return JSON.parse($('menu-fallback').textContent.replace(/^\/\*.*?\*\//,''));}).then(function(base){if(!base||!Array.isArray(base.products))throw Error('No pudimos cargar el menú.');MENU=mirrorImages(base);restoreCart();applyTemporaryPause();activePromo='';applyTheme();render();route();});};
})();
