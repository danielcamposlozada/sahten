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
// Una placa por cada campaña pública que corresponda anunciar (editorialHeroPromos); fondo y diagramación de cada placa
// según el orden real (editorialHeroLayout), para que dos seguidas nunca se repitan.
(function(){
 'use strict';
 var root=document.querySelector('[data-hero-rotator]');if(!root)return;
 var box=root.querySelector('.hero-slides'),dots=root.querySelector('[data-hero-dots]'),toggle=root.querySelector('[data-hero-toggle]'),toggleLabel=root.querySelector('[data-hero-toggle-label]');
 var bar=root.querySelector('.hero-progress>span');
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)'),hover=window.matchMedia('(hover: hover)'),fine=window.matchMedia('(hover: hover) and (pointer: fine)');
 var menu=JSON.parse(document.getElementById('editorial-menu').textContent);
 var list=[],current=0,userPaused=reduced.matches,hovering=false,promoKey=null;
 function slides(){return Array.prototype.slice.call(box.querySelectorAll('[data-hero-slide]'));}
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
   // El hero de siempre nunca sale del árbol de accesibilidad: su h1 es el título de la página. Sus enlaces quedan fuera
   // del foco por CSS (visibility) mientras otra placa está activa.
   if(on||s.dataset.heroSlide==='inicio'){s.removeAttribute('aria-hidden');s.removeAttribute('inert');}else{s.setAttribute('aria-hidden','true');s.setAttribute('inert','');}
  });
  Array.prototype.forEach.call(dots.children,function(b,k){if(k===current)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');});
  restart();sync();
 }
 function render(){
  var active=list[current];list=slides();
  // Fondo y diagramación de cada placa visible, en su orden real (la primera, el hero de siempre, no cambia).
  editorialHeroLayout(list.map(function(s){return /^promo-/.test(s.dataset.heroSlide)?'promo':s.dataset.heroSlide;})).forEach(function(look,k){list[k].dataset.heroLayout=look.layout;if(k)list[k].dataset.surface=look.surface;});
  // Mismo botón que arma el deploy (heroDotMarkup en scripts/deploy/editorial-hero.mjs).
  dots.innerHTML='';
  list.forEach(function(s,k){var b=document.createElement('button');b.type='button';b.className='hero-dot';b.setAttribute('aria-controls','hero-slides');b.innerHTML='<span class="hero-dot-label"></span>';b.querySelector('span').textContent=s.dataset.heroShort||names(s);b.setAttribute('aria-label','Placa '+(k+1)+' de '+list.length+': '+names(s));b.addEventListener('click',function(){show(k);});dots.appendChild(b);});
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
 // Mapa de delivery: el barrio se levanta y muestra su rótulo al pasar el mouse, tocarlo o enfocar su nombre.
 var map=root.querySelector('.hero-map'),hotSlug=null,touched=false,wasHot=false,lastTouch=0;
 function mouse(){return Date.now()-lastTouch>800;}
 function hot(slug){
  if(slug===hotSlug)return;hotSlug=slug;
  root.querySelectorAll('[data-barrio].is-hot,[data-barrio-link].is-hot').forEach(function(el){el.classList.remove('is-hot');});
  if(map)map.classList.toggle('has-hot',!!slug);
  if(slug)root.querySelectorAll('[data-barrio="'+slug+'"],[data-barrio-link="'+slug+'"]').forEach(function(el){el.classList.add('is-hot');});
 }
 root.querySelectorAll('[data-barrio-link]').forEach(function(a){
  a.addEventListener('mouseenter',function(){if(mouse())hot(a.dataset.barrioLink);});a.addEventListener('focus',function(){hot(a.dataset.barrioLink);});
  a.addEventListener('mouseleave',function(){if(mouse())hot(null);});a.addEventListener('blur',function(){if(mouse())hot(null);});
 });
 root.querySelectorAll('.hero-barrio,.hero-map-label').forEach(function(el){
  var slug=el.dataset.barrio;
  // El estado se toma al tocar: el navegador táctil dispara después un mouseenter de compatibilidad.
  el.addEventListener('pointerdown',function(e){touched=e.pointerType!=='mouse';if(touched)lastTouch=Date.now();wasHot=hotSlug===slug;});
  el.addEventListener('mouseenter',function(){if(mouse())hot(slug);});
  el.addEventListener('mouseleave',function(){if(mouse())hot(null);});
  // Al tocar: el primer toque muestra el rótulo; el segundo (o el enlace del rótulo) abre la página del barrio.
  el.addEventListener('click',function(e){if(touched&&!wasHot){e.preventDefault();hot(slug);}touched=false;});
 });
 document.addEventListener('pointerdown',function(e){if(hotSlug&&!e.target.closest('.hero-map,[data-barrio-link]'))hot(null);});
 // Inclinación leve según el puntero, solo con mouse y sin «reducir movimiento».
 var tilt=root.querySelector('.hero-map-tilt'),delivery=root.querySelector('.hero-delivery'),frame=0;
 if(tilt&&delivery){
  delivery.addEventListener('pointermove',function(e){
   if(e.pointerType!=='mouse'||!fine.matches||reduced.matches||frame)return;
   frame=requestAnimationFrame(function(){frame=0;var r=delivery.getBoundingClientRect();tilt.style.setProperty('--px',((e.clientX-r.left)/r.width*2-1).toFixed(3));tilt.style.setProperty('--py',((e.clientY-r.top)/r.height*2-1).toFixed(3));});
  });
  delivery.addEventListener('pointerleave',function(){tilt.style.setProperty('--px','0');tilt.style.setProperty('--py','0');});
 }
 // Promociones: una placa por campaña que corresponda hoy (o dentro de su anticipo). Fuera de fecha, la placa no existe.
 function evaluate(){
  var promos=[];try{promos=editorialHeroPromos(menu,new Date());}catch(e){promos=[];}
  var key=promos.map(function(p){return p.campaign.id+'|'+p.active+'|'+p.startsOn+'|'+editorialHeroPromoSlide(p);}).join('\n');
  if(key===promoKey)return;promoKey=key;
  box.querySelectorAll('[data-hero-slide^="promo-"]').forEach(function(s){s.remove();});
  promos.forEach(function(p){
   var s=document.createElement('div');s.className='hero-slide hero-promo';s.setAttribute('role','group');s.setAttribute('aria-roledescription','placa');
   s.setAttribute('aria-label',p.campaign.name);s.dataset.heroSlide='promo-'+p.campaign.id;s.dataset.heroShort=editorialHeroShortName(p.campaign.name);
   s.innerHTML=editorialHeroPromoSlide(p);box.appendChild(s);
  });
  render();
 }
 document.addEventListener('sahten:menu',function(e){if(e.detail)menu=e.detail;evaluate();});
 render();evaluate();setInterval(evaluate,60000);
 // Recién acá el carrusel funciona: el aviso en línea del armado lo comprueba al terminar de cargar la página y, si falta,
 // vuelve a la versión sin JavaScript (placas apiladas, sin controles).
 root.classList.add('is-ready');
})();
