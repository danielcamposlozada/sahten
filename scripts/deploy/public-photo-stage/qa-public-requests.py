from qa_public_photo import *
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('SAHTEN_CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 clients=[]
 for root in [BASE,STAGED]:
  for route in ['/','/pedir/']:
   c,page,live,requests,images,errors=page_for(b,root,390,844,2)
   check_page(page,route);clients.append((root,route,c,page,live,requests,images,errors))
 # same window, natural poll cycles, no orders; clear initial counters after both active
 for _,_,_,_,_,requests,_,_ in clients:requests.clear()
 clients[0][3].wait_for_timeout(32000)
 records=[]
 for root,route,c,page,live,requests,images,errors in clients:
  assert not errors,errors
  result={'build':root.name,'route':route,'seconds':32,'requests':len(requests),'bodyBytes':sum(r[2] for r in requests),'hours':sum('opening:' in r[1] for r in requests),'catalog':sum('/menus' in r[0] and 'opening:' not in r[1] for r in requests)}
  print(result,flush=True);records.append(result);c.close()
 (ROOT/'qa-public-poll-metrics.json').write_text(json.dumps(records,indent=2))
 # Actual fallback if chosen CDN file fails, original exact Storage bytes used.
 c,page,live,requests,images,errors=page_for(b,STAGED,390,844,2)
 product=next(p for p in live['products'] if p['name']=='Shawarma de Carne');sha=product['image'].rsplit('/',1)[-1].split('.')[0]
 page.route(re.compile('/photos/v1/'+sha+'-'),lambda r:r.fulfill(status=404,body='missing derivative'))
 check_page(page,'/pedir/')
 image=page.locator('article[aria-label="Shawarma de Carne"] .ph img')
 image.wait_for(state='visible')
 page.wait_for_timeout(1500)
 assert image.evaluate('i=>i.complete&&i.naturalWidth>0'),image.evaluate('i=>[i.currentSrc,i.complete,i.naturalWidth]')
 assert image.evaluate('i=>i.currentSrc')==product['image']
 assert not image.evaluate("i=>i.parentElement.matches('picture.sahten-photo-picture')")
 assert not errors,errors
 print('failed derivative falls back exact original PASS',flush=True)
 # Current UI payment selections remain unchanged.
 page.get_by_role('button',name='Agregar Shawarma de Carne',exact=True).click()
 page.get_by_role('button',name=re.compile('Mi pedido')).click()
 for x in page.get_by_role('button',name=re.compile('Continuar con entrega y pago')).all():
  if x.is_visible() and x.is_enabled():x.click();break
 page.get_by_role('button',name=re.compile('Retiro en local')).click()
 page.get_by_role('radio',name=re.compile('Mercado Pago')).check()
 assert page.get_by_role('button',name=re.compile('Ir a Mercado Pago')).is_disabled()
 page.get_by_role('radio',name=re.compile('Transferencia')).check()
 assert page.get_by_role('button',name=re.compile('Enviar pedido')).is_disabled()
 print('payment UI preserved; no submission PASS',flush=True)
 c.close()
 # Public 402: repeated focus/poll does not issue repeated catalogue requests.
 c,page,live,requests,images,errors=page_for(b,STAGED,390,844,1)
 count=[0]
 def deny(route):
  count[0]+=1;route.fulfill(status=402,json={'message':'quota'})
 page.route(re.compile(r'/rest/v1/menus\?select=products'),deny)
 check_page(page,'/pedir/')
 for _ in range(3):
  page.evaluate("window.dispatchEvent(new Event('focus'))");page.wait_for_timeout(1100)
 page.wait_for_timeout(11000)
 assert count[0]==1,count
 print('402 cooldown prevents repeated requests PASS',flush=True);c.close();b.close()
