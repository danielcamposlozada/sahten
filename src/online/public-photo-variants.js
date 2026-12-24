// Pure helper: original URL remains unchanged; derivative selection only on exact manifest identity.
export function photoAttributes(original,manifest,{size='(max-width: 600px) 45vw, 300px',offline=false}={}){
 const sourceDigest=typeof original==='string'&&/\/([a-f0-9]{64})\.(?:jpg|jpeg|png|webp|avif)$/.exec(original)?.[1];
 const entry=sourceDigest&&manifest?.version===1&&manifest.photos?.[original]?.originalSha256===sourceDigest&&manifest.photos[original];
 const rows=entry?.variants?.filter(v=>/^\/photos\/v1\/[a-f0-9]{64}-\d+-[a-f0-9]{16}\.(webp|avif)$/.test(v.src)&&v.src.startsWith('/photos/v1/'+entry.originalSha256+'-')&&Number.isInteger(v.width)&&v.width>0&&Number.isInteger(v.height)&&v.height>0)||[];
 const webp=rows.filter(v=>v.format==='webp'&&v.src.endsWith('.webp')).sort((a,b)=>a.width-b.width);
 const avif=rows.filter(v=>v.format==='avif'&&v.src.endsWith('.avif')).sort((a,b)=>a.width-b.width);
 if(!webp.length)return offline?null:{src:original,loading:'lazy',decoding:'async'};
 const largest=webp.at(-1);return {src:largest.src,srcset:webp.map(v=>v.src+' '+v.width+'w').join(', '),avifSrcset:avif.map(v=>v.src+' '+v.width+'w').join(', '),sizes:size,width:largest.width,height:largest.height,loading:'lazy',decoding:'async'};
}
const escapeAttr=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderPublicPhoto(original,manifest,{alt='',size,offline=false,eager=false}={}){
 if(typeof original!=='string'||!(/^(https:\/\/|\/?(?:img|editorial|photos)\/)/.test(original)))return '';
 const a=photoAttributes(original,manifest,{size,offline});if(!a)return '';
 const attr=(key,value)=>value==null||value===''?'':' '+key+'="'+escapeAttr(value)+'"';
 const img='<img'+attr('src',a.src)+attr('srcset',a.srcset)+attr('sizes',a.sizes)+attr('width',a.width)+attr('height',a.height)+' alt="'+escapeAttr(alt)+'" loading="'+(eager?'eager':'lazy')+'" decoding="async">';
 return a.avifSrcset?'<picture><source type="image/avif"'+attr('srcset',a.avifSrcset)+attr('sizes',a.sizes)+'>'+img+'</picture>':img;
}
