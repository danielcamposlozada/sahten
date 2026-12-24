import tempfile,pathlib,hashlib,importlib.util
from PIL import Image
p=pathlib.Path(__file__).resolve().parent/'photo-pipeline.py'
spec=importlib.util.spec_from_file_location('pipeline',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
with tempfile.TemporaryDirectory() as d:
 root=pathlib.Path(d);img=Image.effect_noise((1400,1000),47).convert('RGB');img.save(root/'fixture.jpg',quality=96);original=(root/'fixture.jpg').read_bytes();sha=hashlib.sha256(original).hexdigest()
 url='https://fixture.test/'+sha+'.jpg';manifest=m.make({'sourceOrigin':'https://fixture.test','sources':[{'url':url,'file':'fixture.jpg','sha256':sha}]},root,root/'out');rows=manifest['photos'][url]['variants'];assert rows and {v['format'] for v in rows}=={'webp','avif'};assert (root/'fixture.jpg').read_bytes()==original;assert all(v['bytes']<len(original) for v in rows);assert max(v['width'] for v in rows)<=960
 try:m.make({'sourceOrigin':'https://fixture.test','sources':[{'url':url,'file':'fixture.jpg','sha256':'0'*64}]},root,root/'wrong')
 except ValueError:pass
 else:raise AssertionError('wrong identity accepted')
 print('PASS: exact source digest and originals, WebP+AVIF, no upscale; bytes',len(original),[(v['width'],v['format'],v['bytes']) for v in rows])
