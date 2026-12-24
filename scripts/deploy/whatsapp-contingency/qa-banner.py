from playwright.sync_api import sync_playwright
from pathlib import Path
import mimetypes, json
ROOT=Path(__file__).resolve().parent
def page_open(browser,version,path,w,h):
 c=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1)
 page=c.new_page()
 req=[]
 def serve(route):
  from urllib.parse import urlparse
  u=urlparse(route.request.url)
  if u.netloc!='sahten.test': 
   req.append(u.netloc);route.abort();return
  root=ROOT/version
  f=root/u.path.lstrip('/')
  if f.is_dir():f=f/'index.html'
  if not f.exists() and u.path=='/pedir/menu.json':f=root/'menu.json'
  if not f.exists(): route.fulfill(status=404,body='not found');return
  route.fulfill(status=200,body=f.read_bytes(),content_type=mimetypes.guess_type(f.name)[0] or 'application/octet-stream')
 page.route('**/*',serve);page.goto('https://sahten.test'+path,wait_until='domcontentloaded');page.wait_for_timeout(700)
 return c,page,req
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 for w,h in [(390,844),(320,700),(1280,900)]:
  for path,sel in [('/','.home-contingency'),('/pedir/','#contingency-notice')]:
   c,page,req=page_open(b,'staged-v7',path,w,h)
   n=page.locator(sel);n.wait_for(state='visible',timeout=15000)
   assert n.evaluate("el=>getComputedStyle(el).position")=='fixed'
   assert 'Mercado Pago' in n.inner_text() and '15 de enero' in n.inner_text()
   box=n.bounding_box(); print(w,path,box,req[:4])
   assert box['x']>=0 and box['x']+box['width']<=w and box['y']>=0 and box['y']+box['height']<=h
   print('controls overlapping',page.evaluate("""el=>{const r=el.getBoundingClientRect();return [...document.querySelectorAll('a,button')].filter(x=>!el.contains(x)).filter(x=>{const b=x.getBoundingClientRect(),s=getComputedStyle(x);return s.display!=='none'&&s.visibility!=='hidden'&&b.width>5&&b.height>5&&b.top<r.bottom&&b.bottom>r.top&&b.left<r.right&&b.right>r.left}).map(x=>[x.innerText.slice(0,60),x.className]).slice(0,20)}""",n.element_handle()))
   anchor=page.locator('.hero-rotator' if path=='/' else '#catalog-benefit')
   y=anchor.bounding_box()['y']
   page.screenshot(path=str(ROOT/f'v7-{w}-'+Path('home.png' if path=='/' else 'pedido.png')) if False else str(ROOT/('v7-%d-%s.png'%(w,'home' if path=='/' else 'pedido'))))
   page.evaluate("window.scrollTo(0,220)");page.wait_for_timeout(250);assert not n.is_visible()
   page.evaluate("window.scrollTo(0,0)");page.wait_for_timeout(250);assert n.is_visible()
   n.locator('.contingency-dismiss').click(); assert not n.is_visible(); assert abs(anchor.bounding_box()['y']-y)<1
   page.reload(); assert not n.is_visible()
   c.close()
 b.close()
