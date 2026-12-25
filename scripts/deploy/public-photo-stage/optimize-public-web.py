"""Opt-in patch for approved stable Sahten Pages artifact. Exact anchors fail closed.
Never downloads or alters originals, menu.json, commercial state, or admin state.
"""
import argparse,base64,hashlib,json,pathlib,re,shutil,html
from urllib.parse import urlsplit
ROOT=pathlib.Path(__file__).resolve().parent
def sha(data):return hashlib.sha256(data).hexdigest()
def one(s,old,new,label):
 n=s.count(old)
 if n!=1:raise ValueError(f'{label}: expected 1 anchor, got {n}')
 return s.replace(old,new,1)
def compact_manifest(directory,menu,out):
 manifest=json.loads((directory/'manifest.json').read_text())
 assert manifest['version']==1
 urls={p.get('image') for p in menu['products']}|set(menu.get('config',{}).get('categoryImages',{}).values())|set(menu.get('site',{}).get('images',{}).values())
 prefix=menu['supabase']['url'].rstrip('/')+'/storage/v1/object/public/sahten-photos/'+menu['supabase']['storeId']+'/'
 maps={};files=0;dest=out/'photos/v1';dest.mkdir(parents=True)
 for url in sorted(x for x in urls if x and x in manifest['photos']):
  entry=manifest['photos'][url];source=entry['originalSha256']
  if not url.startswith(prefix) or not re.fullmatch(source+r'\.(?:jpg|jpeg|png|webp|avif)',url[len(prefix):]) or not re.fullmatch('[a-f0-9]{64}',source):raise ValueError('invalid source path')
  parts={'webp':[],'avif':[]}
  for v in entry['variants']:
   fmt=v['format'];name=source+'-'+str(v['width'])+'-'+v['sha256'][:16]+'.'+fmt
   if fmt not in parts or v['src']!='/photos/v1/'+name or not isinstance(v['width'],int) or not 1<=v['width']<=960 or not isinstance(v['height'],int) or v['height']<1:raise ValueError('bad derivative')
   b=(directory/name).read_bytes()
   if sha(b)!=v['sha256'] or len(b)!=v['bytes'] or len(b)>=entry['originalBytes']:raise ValueError('bad bytes')
   (dest/name).write_bytes(b);files+=1;parts[fmt].append([v['src'],v['width']])
  for values in parts.values():values.sort(key=lambda v:v[1])
  maps[url]=parts
 runtime=(ROOT/'photo-runtime.js').read_text().replace('/*__PHOTO_MAP__*/{}',json.dumps(maps,separators=(',',':')).replace('<','\\u003c'))
 name='runtime-'+sha(runtime.encode())+'.js';(dest/name).write_text(runtime)
 return maps,'/photos/v1/'+name,files
def remove_previous_photo_markup(s):
 # Informational HTML may be copied from the previously optimized canonical.
 # Strip only our explicitly marked static attributes and content-hashed runtime,
 # leaving unrelated images/scripts and the original src intact.
 s=re.sub(r'<script\b[^>]*\bsrc="/photos/v1/runtime-[a-f0-9]{64}\.js"[^>]*></script\s*>','',s,flags=re.I)
 s=s.replace('<style>.sahten-photo-picture{display:contents}</style>','')
 def clean(m):
  tag=m.group()
  if ' data-sahten-photo="1"' not in tag:return tag
  tag=re.sub(r' (?:data-sahten-photo|srcset|sizes)="[^"]*"','',tag)
  err=re.search(r' onerror="([^"]*)"',tag)
  if err:
   if not err[1].startswith('if(window.sahtenPhoto){window.sahtenPhoto.fallback(this)}else{') or 'removeAttribute' not in err[1]:raise ValueError('Unexpected previous static photo fallback')
   tag=tag.replace(err[0],'',1)
  return tag
 chunks=re.split(r'(<script\b[^>]*>[\s\S]*?</script\s*>)',s,flags=re.I)
 return ''.join(x if i%2 else re.sub(r'<img\b[^>]+>',clean,x) for i,x in enumerate(chunks))
def static_img(s,maps):
 def apply(m):
  tag=m.group();found=re.search(r'\bsrc="([^"]+)"',tag)
  if not found or found[1] not in maps or 'srcset=' in tag:return tag
  webp=maps[found[1]]['webp'];srcset=', '.join(v[0]+' '+str(v[1])+'w' for v in webp)
  if not srcset:return tag
  sizes='(max-width: 760px) 94vw, 48vw' if 'fetchpriority="high"' in tag else '(max-width: 760px) 92vw, 34vw'
  if ' onerror=' in tag:raise ValueError('unexpected static image error handler')
  return tag.replace('<img ','<img data-sahten-photo="1" srcset="'+html.escape(srcset,quote=True)+'" sizes="'+sizes+'" onerror="if(window.sahtenPhoto){window.sahtenPhoto.fallback(this)}else{this.removeAttribute(\'srcset\')}" ',1)
 chunks=re.split(r'(<script\b[^>]*>[\s\S]*?</script\s*>)',s,flags=re.I)
 return ''.join(x if i%2 else re.sub(r'<img\b[^>]+>',apply,x) for i,x in enumerate(chunks))
def add_runtime(s,url):
 return one(s,'</head>','<script src="'+url+'"></script><style>.sahten-photo-picture{display:contents}</style></head>','runtime head')
def promo_images(s):
 old='''+'<img src="'+editorialEscape(p.image)+'" width="800" height="600" loading="lazy" decoding="async" alt=""><span>'+editorialEscape(p.name)'''
 new='''+(typeof window!=='undefined'&&window.sahtenPhoto?window.sahtenPhoto.html(p.image,'<img src="'+editorialEscape(p.image)+'" width="800" height="600" loading="lazy" decoding="async" alt="">','(max-width: 760px) 30vw, 16vw'):'<img src="'+editorialEscape(p.image)+'" width="800" height="600" loading="lazy" decoding="async" alt="">')+'<span>'+editorialEscape(p.name)'''
 return one(s,old,new,'promotion images')
def checkout(s):
 s=one(s,'  return \'<article aria-label="\'+esc(p.name)', '''  if(p.image&&MENU.config.showImages!==false&&window.sahtenPhoto)img=window.sahtenPhoto.html(p.image,img,'(max-width: 760px) 46vw, 30vw');
  return '<article aria-label="'+esc(p.name)''','catalog image')
 old='''  return '<span class="checkout-thumbnail" aria-hidden="true">'+(p&&p.image?'<img src="'+esc(p.image)+'" alt="" width="56" height="56" loading="lazy" decoding="async" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span hidden>'+esc(name.charAt(0))+'</span>':esc(name.charAt(0)))+'</span>';'''
 new='''  var thumb=p&&p.image?'<img src="'+esc(p.image)+'" alt="" width="56" height="56" loading="lazy" decoding="async" onerror="this.hidden=true;this.nextElementSibling.hidden=false">':'';
  if(thumb&&window.sahtenPhoto)thumb=window.sahtenPhoto.html(p.image,thumb,'56px');
  return '<span class="checkout-thumbnail" aria-hidden="true">'+(thumb?thumb+'<span hidden>'+esc(name.charAt(0))+'</span>':esc(name.charAt(0)))+'</span>';'''
 s=one(s,old,new,'cart photo')
 old='''p.id,p.salesAvailability,p.retired,p.description]'''
 if s.count(old)!=2:raise ValueError('photo fingerprint anchors')
 s=s.replace(old,'''p.id,p.salesAvailability,p.retired,p.description,p.image]''')
 old="retired:false,description:typeof p.description==='string'?p.description:existing.description}"
 new="retired:false,image:typeof p.image==='string'&&(/^https:\\/\\//.test(p.image)||p.image===existing.image)?p.image:null,description:typeof p.description==='string'?p.description:existing.description}"
 s=one(s,old,new,'replace/delete photo')
 s=one(s,"Object.assign({},p,{retired:true,salesAvailability:{paused:true,resumeAt:null}})","Object.assign({},p,{retired:true,image:null,salesAvailability:{paused:true,resumeAt:null}})",'retired photo')
 # Projection is identical in the real public API; preserve stable commercial logic, including original cart prices.
 select="products:json->products,config:json->config,payments:json->payments,promotions:json->promotions,delivery:json->delivery,store:json->store,cartRecommendations:json->cartRecommendations"
 old="cfg.url+'/rest/v1/menus?select=json&store_id=eq.'+encodeURIComponent(cfg.storeId)"
 s=one(s,old,"cfg.url+'/rest/v1/menus?select='+encodeURIComponent('"+select+"')+'&store_id=eq.'+encodeURIComponent(cfg.storeId)",'catalog projection')
 s=one(s,"var live=rows&&rows[0]&&rows[0].json;if(!live||!Array.isArray(live.products))return;","var live=rows&&rows[0];if(!live||!Array.isArray(live.products))return;availabilityBlockedUntil=0;document.dispatchEvent(new CustomEvent('sahten:public-hours',{detail:live}));",'projection response')
 s=one(s,"var availabilityRefreshing=false,availabilityFingerprint='';","var availabilityRefreshing=false,availabilityFingerprint='',availabilityBlockedUntil=0,availabilityLastStarted=0;",'catalog guard')
 s=one(s,"if(!MENU||!sb()||sending||document.visibilityState==='hidden'||availabilityRefreshing)return;\n availabilityRefreshing=true;var cfg=sb();","if(!MENU||!sb()||sending||document.visibilityState==='hidden'||availabilityRefreshing||Date.now()<availabilityBlockedUntil||Date.now()-availabilityLastStarted<1000)return;\n availabilityRefreshing=true;availabilityLastStarted=Date.now();var cfg=sb();",'catalog dedupe')
 s=one(s,"if(!r.ok)throw new Error('availability');return r.json();","if(!r.ok){availabilityBlockedUntil=Date.now()+(r.status===402?300000:r.status===429?60000:r.status>=500?30000:10000);throw new Error('availability');}return r.json();",'catalog backoff')
 # Update image settings from the same public snapshot, without touching commerce flags.
 s=one(s,"MENU.products=next;MENU.config.categories=live.config?.categories||MENU.config.categories;","var imagesBefore=JSON.stringify([MENU.config.showImages,MENU.config.categoryImages]);MENU.products=next;MENU.config.categories=live.config?.categories||MENU.config.categories;if(live.config){MENU.config.showImages=live.config.showImages;MENU.config.categoryImages=live.config.categoryImages||{};}var imagesChanged=imagesBefore!==JSON.stringify([MENU.config.showImages,MENU.config.categoryImages]);",'category imagery')
 s=one(s,"if(deliveryChanged||promoChanged||recBefore!==","if(imagesChanged||deliveryChanged||promoChanged||recBefore!==",'refresh condition')
 return s
def home_runtime(s):
 s=one(s,"var image=a.querySelector('img');if(image&&p.image&&image.getAttribute('src')!==p.image)image.src=p.image;","var image=a.querySelector('img');if(image){if(window.sahtenPhoto)window.sahtenPhoto.setImage(image,p.image,'(max-width: 760px) 90vw, 34vw');else if(p.image){image.hidden=false;image.src=p.image;}else{image.removeAttribute('src');image.hidden=true;}}",'home photo update')
 old="var s=menu.supabase,r=await fetch(s.url+'/rest/v1/menus?select=json&store_id=eq.'+encodeURIComponent(s.storeId)"
 select="products:json->products,config:json->config,payments:json->payments,promotions:json->promotions,store:json->store,delivery:json->delivery"
 s=one(s,old,"var s=menu.supabase,r=await fetch(s.url+'/rest/v1/menus?select='+encodeURIComponent('"+select+"')+'&store_id=eq.'+encodeURIComponent(s.storeId)",'home projection')
 s=one(s,"if(!r.ok)throw Error('catalog');var rows=await r.json(),live=rows?.[0]?.json;","if(!r.ok){blockedUntil=Date.now()+(r.status===402?300000:r.status===429?60000:r.status>=500?30000:10000);throw Error('catalog');}var rows=await r.json(),live=rows?.[0];blockedUntil=0;",'home response')
 s=one(s,"menu.config=live.config;update();","menu.config=live.config;document.dispatchEvent(new CustomEvent('sahten:public-hours',{detail:live}));update();",'home share hours')
 s=one(s,"busy=false,programs=[];","busy=false,programs=[],blockedUntil=0,lastStarted=0;",'home guard')
 s=one(s,"if(busy||document.visibilityState==='hidden'||!menu.supabase?.url)return;\n  busy=true;","if(busy||document.visibilityState==='hidden'||!menu.supabase?.url||Date.now()<blockedUntil||Date.now()-lastStarted<1000)return;\n  busy=true;lastStarted=Date.now();",'home dedupe')
 # Hero image and mirrored mini photo reflect current visible product; no stale source if it disappears.
 s=one(s,"document.dispatchEvent(new CustomEvent('sahten:menu',{detail:menu}));","""var hero=menu.products.find(p=>p.id==='tabla_celebrar'&&p.image&&!p.retired&&!p.upsellOnly)||menu.products.find(p=>p.image&&!p.retired&&!p.upsellOnly);
  if(window.sahtenPhoto)document.querySelectorAll('.hero-image>img,.vida-mini-photo img').forEach(img=>{window.sahtenPhoto.setImage(img,hero?.image||null,'(max-width: 760px) 94vw, 48vw');if(hero?.name)img.alt=hero.name;});
  document.dispatchEvent(new CustomEvent('sahten:menu',{detail:menu}));""",'home hero refresh')
 return s
def hours(s):
 # Reuse the live catalogue response in home/pedir while healthy; independent 10s fallback on info pages or errors.
 old="busy=false;\n// Estado del local en el encabezado"
 if old not in s:return s
 s=one(s,old,"busy=false,lastShared=0,lastStarted=0,blockedUntil=0;\n// Estado del local en el encabezado",'hours guard')
 old="function refresh(){\n paintStatus();\n if(busy||document.visibilityState==='hidden')return;\n busy=true;"
 new="""function applyHours(row){
  if(row.opening!=null)menu.store.openingHours=row.opening;
  if(row.delivery||row.legacy)menu.delivery.hours=row.delivery||row.legacy;
  document.querySelectorAll('[data-service-hours]').forEach(function(el){var text=seoServiceHoursText(menu,el.dataset.serviceHours);el.textContent=text;var block=el.closest('[data-service-hours-block]');if(block)block.hidden=!text;});
  var tag=document.getElementById('restaurant-schema');if(tag&&menu.store.openingHours){var data=JSON.parse(tag.textContent);delete data.openingHours;delete data.specialOpeningHoursSpecification;Object.assign(data,seoServiceSchema(menu));tag.textContent=JSON.stringify(data);}
  paintStatus();
}
document.addEventListener('sahten:public-hours',function(e){var d=e.detail;if(!d?.store||!d?.delivery)return;lastShared=Date.now();applyHours({opening:d.store.openingHours,delivery:d.delivery.hours,legacy:d.delivery.deliveryV2?.hours});});
function refresh(){
 paintStatus();
 if(busy||document.visibilityState==='hidden'||Date.now()<blockedUntil||Date.now()-lastShared<15000||Date.now()-lastStarted<1000)return;
 busy=true;lastStarted=Date.now();"""
 s=one(s,old,new,'shared hours')
 old="""if(!r.ok)throw Error('hours');return r.json();}).then(function(rows){
  var row=rows&&rows[0];if(!row)return;
  if(row.opening!=null)menu.store.openingHours=row.opening;
  if(row.delivery||row.legacy)menu.delivery.hours=row.delivery||row.legacy;
  document.querySelectorAll('[data-service-hours]').forEach(function(el){var text=seoServiceHoursText(menu,el.dataset.serviceHours);el.textContent=text;var block=el.closest('[data-service-hours-block]');if(block)block.hidden=!text;});
  var tag=document.getElementById('restaurant-schema');if(tag&&menu.store.openingHours){var data=JSON.parse(tag.textContent);delete data.openingHours;delete data.specialOpeningHoursSpecification;Object.assign(data,seoServiceSchema(menu));tag.textContent=JSON.stringify(data);}"""
 new="""if(!r.ok){blockedUntil=Date.now()+(r.status===402?300000:r.status===429?60000:r.status>=500?30000:10000);throw Error('hours');}return r.json();}).then(function(rows){
  var row=rows&&rows[0];if(!row)return;blockedUntil=0;if(Date.now()-lastShared>=15000)applyHours(row);"""
 return one(s,old,new,'hours response')
def build(src,derivatives,out):
 if out.exists():raise ValueError('output exists')
 shutil.copytree(src,out)
 m=json.loads((out/'menu.json').read_text())
 maps,runtime,n=compact_manifest(derivatives,m,out)
 for p in out.rglob('*.html'):
  s=remove_previous_photo_markup(p.read_text())
  if p.relative_to(out).as_posix()=='pedir/index.html':s=promo_images(checkout(s))
  before=s;s=static_img(s,maps)
  if s!=before or p.relative_to(out).as_posix() in ('index.html','pedir/index.html'):s=add_runtime(s,runtime)
  s=hours(s);p.write_text(s)
 home=out/'editorial/home.js';home.write_text(promo_images(home_runtime(home.read_text())))
 headers=out/'_headers'
 if headers.exists():raise ValueError('unexpected headers; reconcile first')
 headers.write_text('/photos/v1/*\n  Cache-Control: public, max-age=31536000, immutable\n')
 assert sha((src/'menu.json').read_bytes())==sha((out/'menu.json').read_bytes())
 print(json.dumps({'photos':len(maps),'derivativeFiles':n,'runtime':runtime,'commercialMenuSha256':sha((out/'menu.json').read_bytes())}))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('derivatives',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);a=p.parse_args();build(a.source,a.derivatives,a.output)
