from pathlib import Path
import json,copy,mimetypes,re,time,os
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
BASE=Path(os.environ.get('SAHTEN_BASE',ROOT.parent/'banner-v7-work/staged-normal'))
STAGED=Path(os.environ.get('SAHTEN_STAGE',ROOT/'staged-photo'))
SOURCE=json.loads((ROOT/'live-menu.json').read_text())
FILES={a['url']:ROOT/'originals'/a['file'] for a in json.loads((ROOT/'sources.json').read_text())['sources']}
def page_for(browser,root,w,h,dpr=1):
 ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr)
 page=ctx.new_page();live=copy.deepcopy(SOURCE);requests=[];images=[];errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 def serve(route):
  u=urlparse(route.request.url);q=parse_qs(u.query)
  if u.netloc=='sahten.test':
   f=root/u.path.lstrip('/')
   if f.is_dir():f=f/'index.html'
   if not f.exists() and u.path=='/pedir/menu.json':f=root/'menu.json'
   if not f.exists():route.fulfill(status=404,body='missing');return
   data=f.read_bytes()
   if f.suffix in ('.webp','.avif','.jpg','.jpeg','.png') and '/photos/v1/' in u.path:images.append(('cdn',len(data),u.path))
   route.fulfill(status=200,body=data,content_type=mimetypes.guess_type(f.name)[0] or 'application/octet-stream');return
  if '/storage/v1/object/public/' in u.path:
   f=FILES.get(route.request.url)
   if f is None and '/fixture-new/' in u.path:f=next(iter(FILES.values()))
   if not f:route.fulfill(status=404,body='missing');return
   data=f.read_bytes();images.append(('supabase',len(data),u.path));route.fulfill(status=200,body=data,content_type=mimetypes.guess_type(f.name)[0] or 'image/jpeg');return
  if '/rest/v1/stores' in u.path:
   payload=[{'id':json.loads((root/'menu.json').read_text())['supabase']['storeId'],'menus':[{'json':live}]}]
  elif '/rest/v1/menus' in u.path:
   select=q.get('select',[''])[0]
   if select=='json':payload=[{'json':live}]
   elif 'opening:json' in select:payload=[{'opening':live['store'].get('openingHours'),'delivery':live['delivery'].get('hours'),'legacy':live['delivery'].get('deliveryV2',{}).get('hours')}]
   else:
    payload=[{k:live.get(k) for k in [x.split(':')[0] for x in select.split(',')]}]
  elif '/get_public_loyalty_programs' in u.path:payload=[]
  elif 'sahten-payments' in u.path and u.path.endswith('/config'):payload={'enabled':True}
  elif 'catalog-offers' in u.path:payload={'lines':[]}
  else:route.abort();return
  data=json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode();requests.append((u.path,q.get('select',[''])[0],len(data)))
  route.fulfill(status=200,body=data,content_type='application/json')
 page.route('**/*',serve)
 return ctx,page,live,requests,images,errors
def check_page(page,route):
 page.goto('https://sahten.test'+route,wait_until='domcontentloaded')
 if route=='/pedir/':
  page.get_by_role('button',name='Agregar Shawarma de Carne',exact=True).wait_for(state='visible',timeout=15000)
 else:page.get_by_role('link',name='Pedir online').wait_for(state='visible',timeout=15000)
 page.wait_for_timeout(1600)
def assert_layout(page,w):
 bw=page.evaluate('document.documentElement.scrollWidth')
 assert bw<=w+1,(bw,w)
if __name__=="__main__":
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('SAHTEN_CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  results=[]
  for route in ['/', '/pedir/']:
   for w,h,dpr in [(390,844,1),(390,844,2),(1280,900,1)]:
    pair=[]
    for root in [BASE,STAGED]:
     ctx,page,live,requests,images,errors=page_for(b,root,w,h,dpr)
     check_page(page,route)
     assert_layout(page,w)
     assert not errors,errors
     if root==STAGED:
      page.screenshot(path=str(ROOT/('photo-%s-%d-%d.png'%('home' if route=='/' else 'catalog',w,dpr))))
      active=page.evaluate("""()=>[...document.querySelectorAll('img')].filter(i=>i.currentSrc.includes('/photos/v1/')&&i.naturalWidth>0).map(i=>[i.alt,i.currentSrc.split('/').at(-1),i.naturalWidth]).slice(0,6)""")
      assert active, f'no optimized images {route},{w},{dpr}'
      assert not any(x[0]=='supabase' for x in images),images
     pair.append({'cdnRequests':sum(i[0]=='cdn' for i in images),'storageRequests':sum(i[0]=='supabase' for i in images),'photoBytes':sum(i[1] for i in images),'publicRequests':len(requests),'publicBytes':sum(i[2] for i in requests)})
     ctx.close()
    results.append({'page':route,'width':w,'DPR':dpr,'before':pair[0],'after':pair[1]})
    print(results[-1],flush=True)
  # Two clients with exact same menu; update one product's image URL, poll naturally/focus without new purchases.
  for route in ['/pedir/','/']:
   clients=[page_for(b,STAGED,390,844,2) for _ in range(2)]
   for ctx,page,live,requests,images,errors in clients:
    check_page(page,route)
    if route=='/pedir/':
     product=next(x for x in live['products'] if x['name']=='Shawarma de Carne')
     elem=page.locator('article[aria-label="Shawarma de Carne"] .ph img')
    else:
     # pick visible home tile by its exact product id
     card=page.locator('[data-home-product]').first
     pid=card.get_attribute('data-home-product');product=next(x for x in live['products'] if x['id']==pid);elem=card.locator('img')
    old=product['image'];assert elem.get_attribute('src')==old
    new=old.rsplit('/',1)[0]+'/fixture-new/'+old.rsplit('/',1)[1]
    product['image']=new
    page.evaluate("window.dispatchEvent(new Event('focus'))");page.wait_for_timeout(1200)
    assert elem.get_attribute('src')==new,(route,elem.get_attribute('src'),new)
    assert elem.evaluate('i=>i.currentSrc').startswith(new),elem.evaluate('i=>i.currentSrc')
    assert not elem.evaluate("i=>i.parentElement.matches('picture.sahten-photo-picture')")
    product['image']=None
    page.evaluate("window.dispatchEvent(new Event('focus'))");page.wait_for_timeout(1200)
    if route=='/pedir/':assert elem.count()==0
    else:assert elem.get_attribute('src') is None and not elem.is_visible()
    assert not errors,errors
    ctx.close()
   print('replace/delete both clients',route,'PASS',flush=True)
  (ROOT/'qa-photo-metrics.json').write_text(json.dumps(results,indent=2))
  b.close()
