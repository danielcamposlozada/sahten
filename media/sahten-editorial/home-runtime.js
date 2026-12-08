(function(){
 'use strict';
 var menu=JSON.parse(document.getElementById('editorial-menu').textContent),busy=false,programs=[];
 var benefit=document.querySelector('[data-payment-benefit]'),ads=document.getElementById('live-public-promos'),lastOffers=null;
 function update(){
  if(benefit)benefit.hidden=!editorialBenefitEnabled(menu);
  if(ads){var html=editorialCampaignMarkup(menu,new Date())+editorialLoyaltyMarkup(menu,programs);if(lastOffers!==html){var open=[...ads.querySelectorAll('[data-public-promotion]')].filter(function(el){return el.querySelector('details[open]')}).map(function(el){return el.dataset.publicPromotion});ads.innerHTML=html;lastOffers=html;ads.querySelectorAll('[data-public-promotion]').forEach(function(el){if(open.includes(el.dataset.publicPromotion)&&el.querySelector('details'))el.querySelector('details').open=true;});}ads.hidden=!html;}
  document.querySelectorAll('[data-home-product]').forEach(function(a){
   var p=menu.products.find(function(p){return p.id===a.dataset.homeProduct&&!p.retired&&!p.upsellOnly});
   a.hidden=!p;if(!p)return;
   a.classList.toggle('product-paused',salesPaused(p));
   a.querySelector('h3').textContent=p.name+(salesPaused(p)?' · No disponible':'');
   var image=a.querySelector('img');if(image&&p.image&&image.getAttribute('src')!==p.image)image.src=p.image;
  });
  document.dispatchEvent(new CustomEvent('sahten:menu',{detail:menu}));
 }
 async function refresh(){
  if(busy||document.visibilityState==='hidden'||!menu.supabase?.url)return;
  busy=true;var abort=new AbortController(),timer=setTimeout(function(){abort.abort();},8000);
  try{var s=menu.supabase,r=await fetch(s.url+'/rest/v1/menus?select=json&store_id=eq.'+encodeURIComponent(s.storeId),{headers:{apikey:s.anonKey,Authorization:'Bearer '+s.anonKey},signal:abort.signal});
   if(!r.ok)throw Error('catalog');var rows=await r.json(),live=rows?.[0]?.json;
   if(Array.isArray(live?.products)){menu.products=live.products;menu.payments=live.payments;menu.promotions=live.promotions;menu.config=live.config;update();}
   try{var coupons=await fetch(s.url+'/rest/v1/rpc/get_public_loyalty_programs',{method:'POST',headers:{apikey:s.anonKey,Authorization:'Bearer '+s.anonKey,'Content-Type':'application/json'},body:JSON.stringify({p_store_id:s.storeId}),signal:abort.signal});programs=coupons.ok?await coupons.json():[];}catch(e){programs=[];}update();
  }catch(e){/* La copia publicada permanece disponible; el checkout valida al confirmar. */}
  finally{clearTimeout(timer);busy=false;}
 }
 update();refresh();setInterval(refresh,10000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
 document.querySelectorAll('video').forEach(function(video){video.addEventListener('play',function(){document.querySelectorAll('video').forEach(function(other){if(other!==video)other.pause();});});});
 var narrow=window.matchMedia('(max-width: 760px)');
 function fitReels(){document.querySelectorAll('.extra-reel').forEach(function(reel){
  reel.open=!narrow.matches;if(!reel.open)reel.querySelector('video')?.pause();
 });}
 fitReels();narrow.addEventListener?.('change',fitReels);
 document.querySelectorAll('.extra-reel').forEach(function(reel){reel.addEventListener('toggle',function(){if(!reel.open)reel.querySelector('video')?.pause();});});
 var photos=Array.from(document.querySelectorAll('.benefit-photos img')),reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches,paused=reduced,photo=0,rotation=document.querySelector('.photo-rotation');
 if(rotation){rotation.textContent=reduced?'Otra foto':'Pausar fotos';rotation.setAttribute('aria-pressed',String(paused));rotation.addEventListener('click',function(){if(reduced){photos[photo].hidden=true;photo=1-photo;photos[photo].hidden=false;return;}paused=!paused;rotation.textContent=paused?'Continuar fotos':'Pausar fotos';rotation.setAttribute('aria-pressed',String(paused));});}
 setInterval(function(){if(paused||document.visibilityState==='hidden'||benefit?.hidden||photos.length!==2)return;photos[photo].hidden=true;photo=1-photo;photos[photo].hidden=false;},7000);
 if(!reduced&&'IntersectionObserver' in window){var reveal=new IntersectionObserver(function(entries){entries.forEach(function(entry){if(!entry.isIntersecting)return;reveal.unobserve(entry.target);if(entry.target.animate)entry.target.animate([{opacity:.65,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:window.innerWidth<760?210:300,easing:'cubic-bezier(0,0,.2,1)'});});},{threshold:.12});document.querySelectorAll('.section-heading,.family-pictures,.tutorial-copy,.vida-copy').forEach(function(el){reveal.observe(el);});}
 var mapEl=document.getElementById('mapa-barrio'),message=document.querySelector('.map-message'),button=document.querySelector('.map-control'),started=false;
 async function startMap(){
  if(started)return;started=true;
  try{
   var loader=document.createElement('script');loader.src='editorial/maplibre-gl.js';
   await new Promise(function(resolve,reject){loader.onload=resolve;loader.onerror=reject;document.head.appendChild(loader);});
   var response=await fetch('editorial/map-style.json');if(!response.ok)throw Error('map style');
   var map=new maplibregl.Map({container:mapEl,style:await response.json(),center:[-58.4817855,-34.5263561],zoom:15.9,interactive:false,attributionControl:false});
   new ResizeObserver(function(){map.resize();}).observe(mapEl);
   var marker=document.createElement('div');marker.className='vida-marker';marker.innerHTML='<span aria-hidden="true"></span><strong>SAHTEN</strong>';
   new maplibregl.Marker({element:marker}).setLngLat([-58.4817855,-34.5263561]).addTo(map);
   var timeout=setTimeout(function(){if(!map.loaded())message.textContent='El mapa está demorando. Podés usar Cómo llegar para abrir Google Maps.';},12000);
   map.on('load',function(){clearTimeout(timeout);message.hidden=true;document.body.dataset.mapStatus='loaded';});
   map.on('error',function(){if(document.body.dataset.mapStatus!=='loaded')message.textContent='No pudimos cargar el mapa. Usá Cómo llegar para abrirlo.';});
   button.addEventListener('click',function(){var active=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(active));for(var h of ['dragPan','touchZoomRotate','doubleClickZoom','keyboard'])map[h][active?'enable':'disable']();map.scrollZoom.disable();button.textContent=active?'Dejar de explorar −':'Explorar el mapa ＋';});
  }catch(e){message.textContent='No pudimos cargar el mapa. Usá Cómo llegar para abrirlo.';button.hidden=true;}
 }
 if(mapEl){if('IntersectionObserver' in window){var observer=new IntersectionObserver(function(entries){if(entries.some(function(x){return x.isIntersecting;})){observer.disconnect();startMap();}},{rootMargin:'300px'});observer.observe(mapEl);}else startMap();}
})();
// Hero rotativo (08/12/2026): carrusel accesible, sin dependencias. Avanza solo, despacio, y se detiene con el mouse
// encima, con el foco del teclado, con la pestaña oculta o con «Pausar». Con «reducir movimiento» no rota solo ni anima.
(function(){
 'use strict';
 var root=document.querySelector('[data-hero-rotator]');if(!root)return;
 var box=root.querySelector('.hero-slides'),dots=root.querySelector('[data-hero-dots]'),toggle=root.querySelector('[data-hero-toggle]'),toggleLabel=root.querySelector('[data-hero-toggle-label]');
 var bar=root.querySelector('.hero-progress>span'),promo=root.querySelector('[data-hero-promo]');
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),hover=window.matchMedia('(hover: hover)');
 var menu=JSON.parse(document.getElementById('editorial-menu').textContent);
 var list=[],current=0,userPaused=reduced.matches,hovering=false,promoHtml=null;
 root.classList.add('is-ready');
 function slides(){return Array.prototype.filter.call(box.querySelectorAll('[data-hero-slide]'),function(s){return !s.hidden;});}
 function names(s){return s.dataset.heroName||(s.dataset.heroName=s.getAttribute('aria-label'));}
 function paused(){return userPaused||hovering||document.visibilityState==='hidden'||list.length<2;}
 function sync(){
  var stop=paused();
  root.classList.toggle('is-paused',stop);
  box.setAttribute('aria-live',stop?'polite':'off');
  toggle.hidden=reduced.matches&&userPaused||list.length<2;
  toggleLabel.textContent=userPaused?'Reanudar':'Pausar';
  toggle.setAttribute('aria-label',userPaused?'Reanudar la rotación de placas':'Pausar la rotación de placas');
  toggle.classList.toggle('is-play',userPaused);
 }
 function restart(){if(!bar)return;bar.style.animation='none';void bar.offsetWidth;bar.style.animation='';}
 function show(i){
  if(!list.length)return;
  current=(i+list.length)%list.length;
  list.forEach(function(s,k){
   var on=k===current;
   s.classList.toggle('is-active',on);
   s.setAttribute('aria-label',(k+1)+' de '+list.length+': '+names(s));
   if(on){s.removeAttribute('aria-hidden');s.removeAttribute('inert');}else{s.setAttribute('aria-hidden','true');s.setAttribute('inert','');}
  });
  Array.prototype.forEach.call(dots.children,function(b,k){if(k===current)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');});
  restart();sync();
 }
 function render(){
  var active=list[current];list=slides();
  dots.innerHTML='';
  // Mismo botón que arma el deploy (heroDotMarkup en scripts/deploy/editorial-hero.mjs).
  list.forEach(function(s,k){var b=document.createElement('button');b.type='button';b.className='hero-dot';b.setAttribute('aria-controls','hero-slides');b.innerHTML='<span class="hero-dot-label"></span>';b.querySelector('span').textContent=names(s);b.setAttribute('aria-label','Placa '+(k+1)+' de '+list.length+': '+names(s));b.addEventListener('click',function(){show(k);});dots.appendChild(b);});
  var k=list.indexOf(active);show(k<0?0:k);
 }
 function go(step){show(current+step);}
 root.querySelector('[data-hero-prev]').addEventListener('click',function(){go(-1);});
 root.querySelector('[data-hero-next]').addEventListener('click',function(){go(1);});
 toggle.addEventListener('click',function(){userPaused=!userPaused;if(!userPaused)restart();sync();});
 // Avanza cuando termina la barra de progreso: la pausa congela la barra y, con ella, el tiempo.
 if(bar)bar.addEventListener('animationend',function(){if(!paused())go(1);});
 root.addEventListener('mouseenter',function(){if(hover.matches){hovering=true;sync();}});
 root.addEventListener('mouseleave',function(){hovering=false;sync();});
 // El foco del teclado detiene la rotación hasta que la persona pida reanudarla (patrón de carrusel de WAI-ARIA).
 root.addEventListener('focusin',function(e){var keyboard=false;try{keyboard=e.target.matches(':focus-visible');}catch(err){keyboard=true;}if(e.target!==toggle&&keyboard&&!userPaused){userPaused=true;sync();}});
 root.querySelector('[data-hero-controls]').addEventListener('keydown',function(e){if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(e.key==='ArrowLeft'?-1:1);var b=dots.children[current];if(b&&e.target.classList.contains('hero-dot'))b.focus();}});
 document.addEventListener('visibilitychange',sync);
 reduced.addEventListener&&reduced.addEventListener('change',function(){if(reduced.matches)userPaused=true;sync();});
 // Deslizar en el celular: horizontal y de más de 45 px; el desplazamiento vertical de la página sigue igual.
 var start=null;
 box.addEventListener('pointerdown',function(e){if(e.pointerType!=='mouse')start={x:e.clientX,y:e.clientY};});
 box.addEventListener('pointerup',function(e){if(!start)return;var dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3)go(dx<0?1:-1);});
 box.addEventListener('pointercancel',function(){start=null;});
 // Barrio resaltado en el mapa al pasar por su nombre (y al revés).
 function hot(slug,on){root.querySelectorAll('[data-barrio="'+slug+'"],[data-barrio-link="'+slug+'"]').forEach(function(el){el.classList.toggle('is-hot',on);});}
 root.querySelectorAll('[data-barrio-link],.hero-barrio').forEach(function(el){var slug=el.dataset.barrioLink||el.dataset.barrio;['mouseenter','focus'].forEach(function(t){el.addEventListener(t,function(){hot(slug,true);});});['mouseleave','blur'].forEach(function(t){el.addEventListener(t,function(){hot(slug,false);});});});
 // Promoción de las tablas: solo cuando corresponde por calendario y anticipo, con el menú vivo si llegó.
 function evaluate(){
  if(!promo)return;
  var html='';try{html=editorialHeroPromoMarkup(menu,new Date());}catch(e){html='';}
  if(html===promoHtml)return;
  promoHtml=html;promo.innerHTML=html;promo.hidden=!html;render();
 }
 document.addEventListener('sahten:menu',function(e){
  if(e.detail)menu=e.detail;
  root.querySelectorAll('[data-hero-price]').forEach(function(el){var p=(menu.products||[]).find(function(x){return x.id===el.dataset.heroPrice;});if(p&&Number.isFinite(Number(p.price)))el.textContent=editorialPrice(menu,p.price);});
  evaluate();
 });
 render();evaluate();setInterval(evaluate,60000);
})();
