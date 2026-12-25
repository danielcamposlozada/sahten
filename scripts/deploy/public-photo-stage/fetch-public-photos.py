import json,pathlib,hashlib,re,urllib.request,concurrent.futures,os
from urllib.parse import urlsplit
root=pathlib.Path(__file__).resolve().parent
base=json.load(open(pathlib.Path(os.environ.get('SAHTEN_BASE','banner-v7-work/staged-normal'))/'menu.json')); sb=base['supabase'];origin=sb['url'].rstrip('/')
req=urllib.request.Request(origin+'/rest/v1/stores?select=id,menus(json)&id=eq.'+sb['storeId'],headers={'apikey':sb['anonKey'],'Authorization':'Bearer '+sb['anonKey']})
with urllib.request.urlopen(req,timeout=25) as r: d=json.load(r)[0]; assert d['id']==sb['storeId']; menu=d['menus'][0]['json'] if isinstance(d['menus'],list) else d['menus']['json']
(root/'live-menu.json').write_text(json.dumps(menu,ensure_ascii=False))
purls={p['image'] for p in menu['products'] if p.get('image')}
urls=purls|{x for x in menu.get('config',{}).get('categoryImages',{}).values() if x}|{x for x in menu.get('site',{}).get('images',{}).values() if x}
prefix=origin+'/storage/v1/object/public/sahten-photos/'+sb['storeId']+'/'
def fetch(url):
 if not url.startswith(prefix):return ('not-approved-origin',url,None)
 name=url[len(prefix):]; m=re.fullmatch(r'([a-f0-9]{64})\.(?:jpeg|jpg|png|webp|avif)',name)
 if not m:return ('mutable-url',url,None)
 file=root/'originals'/name
 try:
  if file.exists(): data=file.read_bytes()
  else:
   with urllib.request.urlopen(urllib.request.Request(url,headers={'Accept':'image/*'}),timeout=25) as r:
    if r.geturl()!=url:return ('redirect',url,None)
    if not r.headers.get('Content-Type','').startswith('image/'):return ('wrong-type',url,None)
    data=r.read(5*1024*1024+1)
   if len(data)>5*1024*1024:return ('too-large',url,None)
  sha=hashlib.sha256(data).hexdigest()
  if sha!=m[1]:return ('hash-mismatch',url,None)
  file.write_bytes(data)
  return ('ok',url,{'url':url,'file':name,'sha256':sha,'bytes':len(data)})
 except Exception as e:return (type(e).__name__,url,None)
print('live product photos',len(purls),'all distinct approved candidates',len(urls),flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:rs=list(ex.map(fetch,sorted(urls)))
from collections import Counter
print('results',Counter(x[0] for x in rs),flush=True)
ok=[x[2] for x in rs if x[0]=='ok']; (root/'sources.json').write_text(json.dumps({'sourceOrigin':origin,'sources':ok},separators=(',',':')))
(root/'source-results.json').write_text(json.dumps([{'status':a,'url':b,'source':c} for a,b,c in rs],separators=(',',':')))
print('matched product photos',sum(x['url'] in purls for x in ok), 'all exact source bytes',sum(x['bytes'] for x in ok), 'total product source bytes',sum(x['bytes'] for x in ok if x['url'] in purls),flush=True)
