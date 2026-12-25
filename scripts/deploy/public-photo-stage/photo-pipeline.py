"""Opt-in offline build of immutable derivatives from explicitly approved originals.
Never downloads or changes originals. No placeholder substitution.
Input JSON: {"sources":[{"url":...,"file":...,"sha256":...}]}; output dir new.
"""
import argparse,hashlib,json,pathlib,re
from PIL import Image,ImageOps
from urllib.parse import urlsplit
def make(spec,root,out):
    out.mkdir(parents=True,exist_ok=False)
    mapping={};total=0
    origin=urlsplit(spec['sourceOrigin']);assert origin.scheme=='https' and origin.netloc and not origin.path and not origin.query and not origin.fragment,'explicit HTTPS origin required'
    for x in spec['sources']:
        url=x['url'];sha=x['sha256'];p=(root/x['file']).resolve()
        if not p.is_relative_to(root.resolve()) or not p.is_file():raise ValueError('missing exact source')
        u=urlsplit(url)
        if (u.scheme,u.netloc)!=(origin.scheme,origin.netloc) or u.query or u.fragment or not re.fullmatch('[a-f0-9]{64}',sha) or url in mapping:raise ValueError('invalid source identity')
        source=p.read_bytes()
        if hashlib.sha256(source).hexdigest()!=sha:raise ValueError('source hash mismatch')
        suffix=re.search(r'/([a-f0-9]{64})\.[a-z]+$',u.path)
        if not suffix or suffix[1]!=sha:raise ValueError('URL content identity mismatch')
        with Image.open(p) as opened:
            image=ImageOps.exif_transpose(opened).convert('RGBA' if 'A' in opened.getbands() else 'RGB')
            variants=[]
            for w in sorted(set(min(image.width,n) for n in (320,640,960))):
                resized=image.resize((w,round(image.height*w/image.width)),Image.Resampling.LANCZOS)
                for fmt,q in [('WEBP',82),('AVIF',65)]:
                    import io
                    buf=io.BytesIO();resized.save(buf,format=fmt,quality=q);data=buf.getvalue()
                    if len(data)>=len(source):continue
                    digest=hashlib.sha256(data).hexdigest();filename=sha+'-'+str(w)+'-'+digest[:16]+'.'+fmt.lower()
                    target=out/filename
                    if not target.exists():target.write_bytes(data);total+=len(data)
                    variants.append({'src':'/photos/v1/'+filename,'width':w,'height':resized.height,'bytes':len(data),'format':fmt.lower(),'sha256':digest})
            mapping[url]={'originalSha256':sha,'originalBytes':len(source),'variants':variants}
    manifest={'version':1,'photos':mapping,'totalDerivativeBytes':total}
    (out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
    return manifest
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('spec',type=pathlib.Path);p.add_argument('root',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);a=p.parse_args();make(json.loads(a.spec.read_text()),a.root,a.out)

