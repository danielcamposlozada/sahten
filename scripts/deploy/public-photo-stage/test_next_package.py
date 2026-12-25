import hashlib, importlib.util, io, json, pathlib, tempfile, unittest
from PIL import Image
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('prepare',HERE/'prepare-next-package.py')
p=importlib.util.module_from_spec(spec);spec.loader.exec_module(p)
DEPLOY='12345678-0000-0000-0000-000000000001'
PAGES='https://12345678.sahten-menu.pages.dev'
ORIGIN='https://testabc.supabase.co'
STORE='d9b05fcc-1e22-47a1-b3ae-48eacbdff3cc'
PREFIX=ORIGIN+'/storage/v1/object/public/sahten-photos/'+STORE+'/'
def fixture(color):
 im=Image.new('RGB',(800,600))
 # Deterministic detail to make real JPEG and derivatives.
 im.putdata([((x+color)%256,(x//5+color*2)%256,(x//17+color*3)%256) for x in range(800*600)])
 a=io.BytesIO();im.save(a,'JPEG',quality=98);raw=a.getvalue();digest=p.sha(raw)
 b=io.BytesIO();im.resize((320,240)).save(b,'WEBP',quality=82);deriv=b.getvalue()
 dd=p.sha(deriv);src='/photos/v1/'+digest+'-320-'+dd[:16]+'.webp'
 assert len(raw)>len(deriv)
 return PREFIX+digest+'.jpg',raw,{'originalSha256':digest,'originalBytes':len(raw),'variants':[{'src':src,'width':320,'height':240,'bytes':len(deriv),'format':'webp','sha256':dd}]},deriv
def menu(urls):
 return {'products':[{'id':str(i),'image':url} for i,url in enumerate(urls)],'config':{},'site':{},'supabase':{'url':ORIGIN,'storeId':STORE}}
def descriptor(entries):
 return json.dumps({'version':1,'profile':p.PROFILE,'photos':dict(entries)}).encode()
class Reader:
 def __init__(self,files):self.files=files;self.calls=[]
 def __call__(self,url,limit):
  self.calls.append(url)
  if url not in self.files:raise p.Missing(url)
  a=self.files[url]
  if len(a)>limit:raise ValueError('asset size')
  return a
class NextPackageTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.a=fixture(3);cls.b=fixture(19);cls.c=fixture(41)
 def run_prepare(self,urls,reader,bootstrap=None):
  with tempfile.TemporaryDirectory() as temp:
   root=pathlib.Path(temp);d,stats,m=p.prepare(menu(urls),PAGES,DEPLOY,root,reader,bootstrap or root/'no-bootstrap')
   files={f.name:p.sha(f.read_bytes()) for f in d.iterdir() if f.name!='manifest.json'}
   return stats,m,files
 def test_unchanged_reuses_exact_cdn_no_storage(self):
  u,data,e,v=self.a;src=PAGES+e['variants'][0]['src']
  reader=Reader({PAGES+p.INDEX:descriptor([(u,e)]),src:v})
  s,m,files=self.run_prepare([u],reader)
  self.assertEqual(s['sourceDownloads'],0);self.assertEqual(s['reusedSources'],1);self.assertEqual(s['cdnDownloads'],1)
  self.assertEqual(m['photos'][u],e);self.assertEqual(list(files.values()),[p.sha(v)])
  self.assertNotIn(u,reader.calls)
 def test_replace_remove_only_new_source_read(self):
  au,a,ae,av=self.a;bu,b,be,bv=self.b;cu,c,ce,cv=self.c
  reader=Reader({PAGES+p.INDEX:descriptor([(au,ae),(bu,be)]),PAGES+ae['variants'][0]['src']:av,cu:c})
  s,m,_=self.run_prepare([au,cu],reader)
  self.assertEqual(s['reusedSources'],1);self.assertEqual(s['sourceDownloads'],1);self.assertEqual(s['removedMappings'],1)
  self.assertIn(au,m['photos']);self.assertIn(cu,m['photos']);self.assertNotIn(bu,m['photos'])
  self.assertEqual(reader.calls.count(cu),1);self.assertNotIn(PAGES+be['variants'][0]['src'],reader.calls)
  self.assertNotIn(au,reader.calls);self.assertNotIn(bu,reader.calls)
 def test_missing_cdn_file_regenerates_only_affected(self):
  au,a,ae,av=self.a;bu,b,be,bv=self.b
  reader=Reader({PAGES+p.INDEX:descriptor([(au,ae),(bu,be)]),PAGES+be['variants'][0]['src']:bv,au:a})
  s,m,_=self.run_prepare([au,bu],reader)
  self.assertEqual(s['sourceDownloads'],1);self.assertEqual(s['reusedSources'],1);self.assertEqual(s['cdnDownloads'],2)
  self.assertEqual(reader.calls.count(au),1);self.assertNotIn(bu,reader.calls)
 def test_bad_original_hash_refuses_package(self):
  au,a,ae,av=self.a;reader=Reader({au:b'bad'})
  with self.assertRaisesRegex(ValueError,'source content hash mismatch'):self.run_prepare([au],reader)
 def test_bad_derivative_hash_refuses_without_source_download(self):
  au,a,ae,av=self.a;reader=Reader({PAGES+p.INDEX:descriptor([(au,ae)]),PAGES+ae['variants'][0]['src']:b'x'*len(av),au:a})
  with self.assertRaisesRegex(ValueError,'derivative checksum mismatch'):self.run_prepare([au],reader)
  self.assertNotIn(au,reader.calls)
 def test_noncontent_url_never_downloaded(self):
  au,a,ae,av=self.a;unsafe=PREFIX+'mutable.jpeg';reader=Reader({PAGES+p.INDEX:descriptor([(au,ae)]),PAGES+ae['variants'][0]['src']:av})
  s,m,_=self.run_prepare([au,unsafe,'https://outside.invalid/photo.jpg'],reader)
  self.assertEqual(s['unoptimizedUrls'],2);self.assertNotIn(unsafe,reader.calls);self.assertEqual(set(m['photos']),{au})
 def test_descriptor_malformed_does_not_fallback(self):
  reader=Reader({PAGES+p.INDEX:b'<html>bad</html>'})
  with self.assertRaises(json.JSONDecodeError):self.run_prepare([self.a[0]],reader)
 def test_bootstrap_only_exact_pinned_deploy(self):
  reader=Reader({})
  d,mode=p.descriptor('https://bd989480.sahten-menu.pages.dev','bd989480-c007-4f8c-a696-5c51955391c8',reader)
  self.assertEqual(mode,'bootstrap');self.assertEqual(len(d['photos']),40)
  d,mode=p.descriptor(PAGES,DEPLOY,reader)
  self.assertEqual(mode,'first_build');self.assertFalse(d['photos'])
 def test_preserved_editorial_site_url_is_not_a_live_product_source(self):
  au,_,_,_=self.a;bu,_,_,_=self.b
  m=menu([au]);m['site']['images']={'hero':bu}
  _,eligible,_=p.approved_sources(m)
  self.assertIn(au,eligible);self.assertNotIn(bu,eligible)
 def test_previous_static_photo_cleanup_keeps_original_and_unrelated(self):
  opt=p.import_file('opt',HERE/'optimize-public-web.py')
  u,_,entry,_=self.a
  tag='<img src="'+u+'" alt="original">'
  wrapped=opt.static_img(tag,{u:{'webp':[[entry['variants'][0]['src'],320]]}})
  old=opt.add_runtime('<head></head>'+wrapped+'<img src="other.jpg" srcset="other-320.jpg 320w">','/photos/v1/runtime-'+'a'*64+'.js')
  clean=opt.remove_previous_photo_markup(old)
  self.assertIn(tag,clean);self.assertNotIn('data-sahten-photo',clean);self.assertNotIn('runtime-',clean)
  self.assertIn('srcset="other-320.jpg 320w"',clean)
 def test_pinned_source_rejects_other_host_and_mismatch(self):
  with self.assertRaises(ValueError):p.pinned_pages_source('https://attacker.invalid',DEPLOY)
  with self.assertRaises(ValueError):p.pinned_pages_source('https://87654321.sahten-menu.pages.dev',DEPLOY)
if __name__=='__main__':unittest.main()
