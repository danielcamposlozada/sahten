"""Guarded normal Pages build: reuse verified CDN derivatives, fetch only new exact source URLs.
No database writes; no credentials beyond published anon menu used by upstream normal package.
"""
import argparse, concurrent.futures, hashlib, importlib.util, json, pathlib, re, tempfile
import urllib.error, urllib.request
from urllib.parse import urlsplit

HERE=pathlib.Path(__file__).resolve().parent
PROFILE='sahten-photo-v1-pillow13-webp82-avif65'
SOURCE_LIMIT=5*1024*1024
INDEX='/public-photo-index.json'  # descriptor deliberately OUTSIDE immutable /photos/v1/*
BOOTSTRAP=HERE/'bootstrap-bd989480.json'

class Missing(Exception):pass
def sha(data):return hashlib.sha256(data).hexdigest()
def read_url(url,limit):
    req=urllib.request.Request(url,headers={'Accept':'*/*','User-Agent':'Sahten-guarded-photo-packaging/1'})
    try:
        with urllib.request.urlopen(req,timeout=25) as r:
            if r.geturl()!=url:raise ValueError('Unexpected asset redirect')
            data=r.read(limit+1)
            if not data or len(data)>limit:raise ValueError('Asset byte limit')
            return data
    except urllib.error.HTTPError as e:
        if e.code==404:raise Missing(url) from e
        raise RuntimeError('Asset fetch HTTP '+str(e.code)) from e
def import_file(name,path):
    spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def pinned_pages_source(source_url,source_id):
    if not re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}',source_id):raise ValueError('Invalid pinned source ID')
    expected='https://'+source_id[:8]+'.sahten-menu.pages.dev'
    if source_url.rstrip('/')!=expected:raise ValueError('Unexpected Pages origin')
    return expected
def approved_sources(menu):
    s=menu['supabase'];u=urlsplit(s['url']);store=s['storeId']
    if u.scheme!='https' or not re.fullmatch(r'[a-z0-9]+\.supabase\.co',u.netloc) or u.path not in ('','/') or u.query or u.fragment or not re.fullmatch(r'[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}',store):raise ValueError('Unexpected public source origin')
    origin=u.scheme+'://'+u.netloc;prefix=origin+'/storage/v1/object/public/sahten-photos/'+store+'/'
    # The source builder intentionally preserves site editorial metadata from its
    # previous deployment. Do not fetch obsolete site.image URLs as if live product
    # material: generated hero/product tiles choose an actual catalogue photo.
    urls={p.get('image') for p in menu['products']}|set(menu.get('config',{}).get('categoryImages',{}).values())
    exact={};skipped=[]
    for url in sorted(x for x in urls if isinstance(x,str) and x):
        if url.startswith(prefix):
            name=url[len(prefix):];match=re.fullmatch(r'([a-f0-9]{64})\.(jpg|jpeg|png|webp|avif)',name)
            if match:exact[url]=(match[1],name);continue
        skipped.append(url)
    return origin,exact,skipped
def descriptor(source_url,source_id,reader=read_url,bootstrap=BOOTSTRAP):
    try:
        raw=reader(source_url+INDEX,2*1024*1024)
        d=json.loads(raw)
        # A successful non-JSON body is unexpected; never silently redownload everything.
        if d.get('version')!=1 or not isinstance(d.get('photos'),dict):raise ValueError('Invalid previous descriptor')
        if d.get('profile')!=PROFILE:return {'version':1,'profile':PROFILE,'photos':{}},'profile_changed'
        return d,'previous'
    except Missing:
        if bootstrap.is_file():
            d=json.loads(bootstrap.read_text())
            if d.get('deploymentId')==source_id and d.get('version')==1 and d.get('profile')==PROFILE:return d,'bootstrap'
        return {'version':1,'profile':PROFILE,'photos':{}},'first_build'
def validate_entry(url,original_hash,entry):
    if not isinstance(entry,dict) or entry.get('originalSha256')!=original_hash:raise ValueError('Previous source identity mismatch')
    size=entry.get('originalBytes')
    if type(size) is not int or not 0<size<=SOURCE_LIMIT:raise ValueError('Invalid original size')
    variants=entry.get('variants')
    if not isinstance(variants,list) or not 1<=len(variants)<=6:raise ValueError('Invalid previous derivatives')
    seen=set()
    for v in variants:
        fmt=v.get('format');w=v.get('width');h=v.get('height');digest=v.get('sha256');n=v.get('bytes')
        if fmt not in ('webp','avif') or type(w) is not int or not 1<=w<=960 or type(h) is not int or not 1<=h<=4096 or type(n) is not int or not 0<n<size or not isinstance(digest,str) or not re.fullmatch('[a-f0-9]{64}',digest):raise ValueError('Invalid derivative metadata')
        expected='/photos/v1/'+original_hash+'-'+str(w)+'-'+digest[:16]+'.'+fmt
        if v.get('src')!=expected or expected in seen:raise ValueError('Invalid derivative path')
        seen.add(expected)
    return variants
def prepare(menu,source_url,source_id,work,reader=read_url,bootstrap=BOOTSTRAP):
    source_url=pinned_pages_source(source_url,source_id)
    origin,exact,skipped=approved_sources(menu)
    old,mode=descriptor(source_url,source_id,reader,bootstrap)
    originals=work/'originals';originals.mkdir()
    dest=work/'derivatives';dest.mkdir()
    generated=[];reused={};stats={'profile':PROFILE,'priorMode':mode,'eligible':len(exact),'unoptimizedUrls':len(skipped),'reusedSources':0,'sourceDownloads':0,'sourceBytes':0,'cdnDownloads':0,'cdnBytes':0,'removedMappings':len(set(old['photos'])-set(exact))}
    def candidate(pair):
        url,(digest,name)=pair
        attempted=0;downloaded=0
        entry=old['photos'].get(url)
        if entry:
            variants=validate_entry(url,digest,entry)
            try:
                files=[]
                for v in variants:
                    attempted+=1;data=reader(source_url+v['src'],v['bytes']);downloaded+=len(data)
                    if len(data)!=v['bytes'] or sha(data)!=v['sha256']:raise ValueError('Previous derivative checksum mismatch')
                    files.append((v['src'].rsplit('/',1)[-1],data))
                return ('reused',url,entry,files,attempted,downloaded)
            except Missing:
                # Missing one prior CDN file: regenerate this single source, not all originals.
                pass
        data=reader(url,SOURCE_LIMIT)
        if sha(data)!=digest:raise ValueError('Public source content hash mismatch')
        return ('new',url,{'url':url,'file':name,'sha256':digest},[(name,data)],attempted,downloaded)
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for kind,url,entry,files,attempted,downloaded in pool.map(candidate,sorted(exact.items())):
            stats['cdnDownloads']+=attempted;stats['cdnBytes']+=downloaded
            if kind=='reused':
                reused[url]=entry;stats['reusedSources']+=1
                for name,data in files:
                    path=dest/name
                    if path.exists() and path.read_bytes()!=data:raise ValueError('Derivative collision')
                    path.write_bytes(data)
            else:
                for name,data in files:(originals/name).write_bytes(data);stats['sourceDownloads']+=1;stats['sourceBytes']+=len(data)
                generated.append(entry)
    if generated:
        pipeline=import_file('photo_pipeline',HERE/'photo-pipeline.py')
        made_dir=work/'generated'
        result=pipeline.make({'sourceOrigin':origin,'sources':generated},originals,made_dir)
        for url,entry in result['photos'].items():
            if entry['variants']:validate_entry(url,exact[url][0],entry);reused[url]=entry
            for v in entry['variants']:
                name=v['src'].rsplit('/',1)[-1];data=(made_dir/name).read_bytes();f=dest/name
                if f.exists() and f.read_bytes()!=data:raise ValueError('Derivative collision')
                f.write_bytes(data)
    if not set(reused)<=set(exact):raise ValueError('Stale photo mapping')
    manifest={'version':1,'photos':reused}
    (dest/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
    stats['optimizedSources']=len(reused);stats['newSources']=len(generated);stats['derivativeFiles']=len({v['src'] for e in reused.values() for v in e['variants']})
    return dest,stats,manifest
def build(package,source_url,source_id,output,reader=read_url,bootstrap=BOOTSTRAP):
    if output.exists():raise ValueError('Output already exists')
    menu_bytes=(package/'menu.json').read_bytes();menu=json.loads(menu_bytes)
    report=json.loads((package/'_deployment-report.json').read_text())
    if report.get('sourceDeploymentId')!=source_id or not report.get('catalogPreserved'):raise ValueError('Package source is not current approved catalogue')
    # Regenerate source bytes only when exact original hash has no verified CDN entries.
    with tempfile.TemporaryDirectory(prefix='sahten-photo-') as temp:
        deriv,stats,manifest=prepare(menu,source_url,source_id,pathlib.Path(temp),reader,bootstrap)
        opt=import_file('public_optimizer',HERE/'optimize-public-web.py')
        opt.build(package,deriv,output)
        # Public descriptor itself is never immutable. URL keys are originals only, variant files immutable.
        if (output/INDEX.lstrip('/')).exists():raise ValueError('Unexpected previous descriptor')
        d={'version':1,'profile':PROFILE,'photos':manifest['photos']}
        (output/INDEX.lstrip('/')).write_text(json.dumps(d,separators=(',',':')))
        # Explicit no-cache on publication pointer, immutable only hashed content.
        hp=output/'_headers';hp.write_text(hp.read_text()+INDEX+'\n  Cache-Control: no-cache\n')
        report['publicPhotoOptimization']=stats
        (output/'_deployment-report.json').write_text(json.dumps(report,indent=2))
        if (output/'menu.json').read_bytes()!=menu_bytes:raise ValueError('Commercial menu changed')
        for url,entry in d['photos'].items():
            for v in validate_entry(url,entry['originalSha256'],entry):
                data=(output/v['src'].lstrip('/')).read_bytes()
                if len(data)!=v['bytes'] or sha(data)!=v['sha256']:raise ValueError('Final derivative mismatch')
        print(json.dumps(stats,sort_keys=True))
        return stats
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--package',required=True,type=pathlib.Path);p.add_argument('--source-url',required=True);p.add_argument('--source-id',required=True);p.add_argument('--output',required=True,type=pathlib.Path);a=p.parse_args();build(a.package,a.source_url,a.source_id,a.output)
