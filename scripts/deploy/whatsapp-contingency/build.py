#!/usr/bin/env python3
"""Prepare a reversible direct-upload bundle from the exact approved canonical Pages artifact.
No Cloudflare writes, database access, or deployment. Requires the 19-Dec canonical artifact and optional verified photo map.
Usage: python build-contingency.py canonical.zip staged [photo-map.json]
"""
import sys,zipfile,pathlib,hashlib,base64,json,re,shutil
ROOT=pathlib.Path(__file__).resolve().parent
EXPECTED='2e835ad347a937be78edc5d6a52c84a4bd32125b6736e3062ae4cbd8dd71023b'
BASE_ID='ca20d177-546e-48eb-bc33-77558b2b08d9'
archive=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2])
assert hashlib.sha256(archive.read_bytes()).hexdigest()==EXPECTED,'canonical ZIP SHA mismatch'
assert not out.exists(),'destination must not exist'
z=zipfile.ZipFile(archive)
assert len(z.namelist())==70
for p in z.namelist():assert not p.startswith('/') and '..' not in pathlib.PurePosixPath(p).parts
out.mkdir(parents=True);z.extractall(out)
maps=json.loads(pathlib.Path(sys.argv[3]).read_text()) if len(sys.argv)>3 else {}
for old,new in maps.items():
 assert old.startswith('https://dtnbokdrxojdcvguuidk.supabase.co/storage/v1/object/public/')
 assert new.startswith('contingencia/fotos/')
 assert (ROOT/'preview'/new).is_file()
 target=out/new;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/'preview'/new,target)
css=(ROOT/'contingency.css').read_text();js=(ROOT/'contingency.js').read_text()
def mirror(s):
 for old,new in maps.items():s=s.replace(old,'/'+new)
 return s
refresh="refresh();setInterval(refresh,10000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);"
placeholder='data:image/svg+xml;base64,'+base64.b64encode(b'<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#ece9d9"/></svg>').decode()
photo_re=r'https://dtnbokdrxojdcvguuidk\.supabase\.co/storage/v1/object/public/[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp)'
def no_remote_images(s):
 return re.sub(photo_re,lambda m:'/'+maps[m.group(0)] if m.group(0) in maps else placeholder,s)
def static_hours(s):
 assert s.count(refresh)==1,'unexpected hours polling source'
 return s.replace(refresh,'paintStatus();setInterval(paintStatus,15000);',1)
# The order page keeps its source catalog exactly. Product photos are omitted only at runtime by mirrorImages().
order=out/'pedir/index.html';s=mirror(order.read_text())
marker='load().then(function(){applyTheme();render();route();'
assert s.count(marker)==1,'unexpected storefront source'
s=static_hours(s).replace(marker,'\n'+js+'\n'+marker).replace('</head>','<style>'+css+'</style></head>',1)
order.write_text(s)
# Home notice and mode-specific copy of the existing hero/catalog script; original home.js is retained for rollback.
home=out/'index.html';h=mirror(home.read_text())
notice='<div class="home-contingency"><div class="contingency-note" role="region" aria-label="Pedidos por WhatsApp"><span class="contingency-icon" aria-hidden="true"><svg class="wa-icon" width="22" height="22" fill="currentColor" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512"><!--! Font Awesome Free 6.7.2 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License) Copyright 2024 Fonticons, Inc. --><path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/></svg></span><div class="contingency-copy" role="status"><div class="contingency-heading"><strong>¡Seguimos tomando tus pedidos!</strong><span id="contingency-home-date" class="contingency-date">Hasta el 15 de enero</span></div><p>Armá tu pedido online y envialo por WhatsApp. Te confirmamos disponibilidad, entrega y forma de pago por chat.</p></div><button class="contingency-dismiss" type="button" aria-label="Cerrar aviso temporal">×</button></div></div>'
assert h.count('<main>')==1
h=static_hours(h).replace('<main>','<main>'+notice,1).replace('</head>','<style>'+css+'</style></head>',1)
h=h.replace('</body>','<script>(function(){var key="sahten-whatsapp-contingency-dismissed-v1",notice=document.querySelector(".home-contingency");if(Date.now()>=Date.parse("2027-01-16T03:00:00Z"))document.getElementById("contingency-home-date").hidden=true;try{if(sessionStorage.getItem(key)==="1")notice.hidden=true;}catch(e){}notice.querySelector(".contingency-dismiss").addEventListener("click",function(){notice.hidden=true;try{sessionStorage.setItem(key,"1");}catch(e){}document.querySelector(".sahten-shell-action")?.focus({preventScroll:true});});})();</script></body>',1)
h=h.replace('https://dtnbokdrxojdcvguuidk.supabase.co/storage/v1/object/public/sahten-photos/d9b05fcc-1e22-47a1-b3ae-48eacbdff3cc/d98654411bbb15d30b9fee6f7ddad94dfe3e318fdd971024eb17bfbb412e16f7.jpg" alt="Tabla para Celebrar"','editorial/celebrar.jpg" alt="Tabla para Celebrar · imagen editorial"',1)
h=h.replace('Al pedir ponés tu dirección y ves el envío y el mínimo antes de confirmar.','Al pedir ponés tu dirección y te confirmamos costo de envío y disponibilidad por WhatsApp.',1)
h=no_remote_images(h).replace('editorial/home.js?','editorial/home-contingency.js?',1)
home.write_text(h)
home_js=(out/'editorial/home.js').read_text()
assert home_js.count('update();'+refresh)==1
home_js=home_js.replace('update();'+refresh,'menu.promotions={enabled:false};update();',1)
# Product campaigns must not display stale server-discount data in the carousel.
home_js=home_js.replace("var menu=JSON.parse(document.getElementById('editorial-menu').textContent);","var menu=JSON.parse(document.getElementById('editorial-menu').textContent);menu.promotions={enabled:false};",1)
(out/'editorial/home-contingency.js').write_text(home_js)
# Other editorial/SEO pages do not request live hours in the temporary mode; preserve content/link routes.
# The one SKU is hidden through midnight ART when viewed in the other public menu surfaces.
hide_kibbe='<script>(function(){var until=Date.parse("2026-12-24T03:00:00Z");if(Date.now()>=until)return;var elems=[];document.querySelectorAll(".n,.plato-nombre").forEach(function(el){if(el.textContent.trim().startsWith("Kibbe Pequeño")){var item=el.closest("li,.plato-card,a");if(item){item.hidden=true;elems.push(item);}}});setTimeout(function(){elems.forEach(function(el){el.hidden=false;});},until-Date.now()+100);})();</script>'
for f in out.rglob('*.html'):
 if f in (home,order):continue
 t=static_hours(mirror(f.read_text()));t=no_remote_images(t)
 if f.relative_to(out).as_posix()=='menu/index.html':
  promo_refresh='draw();refresh();setInterval(refresh,10000);window.addEventListener("focus",refresh);'
  assert t.count(promo_refresh)==1,'unexpected public menu promo polling'
  t=t.replace(promo_refresh,'menu.promotions={enabled:false};draw();',1)
 # keep status/prices/schema exactly; only hide the specified SKU in visible list until expiry
 if 'Kibbe Pequeño' in t:t=t.replace('</body>',hide_kibbe+'</body>',1)
 f.write_text(t)
# No menu values, payment configuration, SKU IDs, prices or order endpoint changed.
assert (out/'menu.json').read_bytes()==z.read('menu.json')
assert (out/'_redirects').read_bytes()==z.read('_redirects')
orig=set(z.namelist())
new={str(f.relative_to(out)) for f in out.rglob('*') if f.is_file()}
assert orig<=new and new-orig=={'editorial/home-contingency.js'}|set(maps.values())
changes=sorted(f for f in orig if (out/f).read_bytes()!=z.read(f))
assert set(changes)=={f for f in orig if f.endswith('.html')}
report={'original_deployment':BASE_ID,'artifact_sha256':EXPECTED,'files_original':len(orig),'files_staged':len(new),'changed_html_files':changes,'added':sorted(new-orig),'menu_bytes_unchanged':True,'redirects_unchanged':True,'automatic_expiry':'2027-01-16T03:00:00Z (copy date expires only; keep manual mode until production backend verified and original deployment restored)'}
print(json.dumps(report,indent=2))
