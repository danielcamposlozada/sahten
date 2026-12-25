(function(g){
'use strict';
const photos=/*__PHOTO_MAP__*/{};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const variants=(url,format)=>{const entry=Object.prototype.hasOwnProperty.call(photos,url)?photos[url]:null;return (entry?.[format]||[]).map(v=>v[0]+' '+v[1]+'w').join(', ');};
const fallback=el=>{
 if(!el||!el.hasAttribute('data-sahten-photo'))return false;
 el.removeAttribute('data-sahten-photo');
 const picture=el.parentElement;
 if(picture?.matches('picture.sahten-photo-picture'))picture.replaceWith(el);
 el.removeAttribute('srcset');el.removeAttribute('sizes');
 return true;
};
function guard(markup){
 const err=/ onerror="([^"]*)"/.exec(markup);
 return (err?markup.replace(err[0],' onerror="if(!window.sahtenPhoto.fallback(this)){'+err[1]+'}"'):markup.replace('<img ','<img onerror="window.sahtenPhoto.fallback(this)" ')).replace('<img ','<img data-sahten-photo="1" ');
}
function html(url,markup,sizes){
 const avif=variants(url,'avif'),webp=variants(url,'webp');if(!avif&&!webp)return markup;
 let sources='';if(avif)sources+='<source type="image/avif" srcset="'+esc(avif)+'" sizes="'+esc(sizes)+'">';
 if(webp)sources+='<source type="image/webp" srcset="'+esc(webp)+'" sizes="'+esc(sizes)+'">';
 return '<picture class="sahten-photo-picture">'+sources+guard(markup)+'</picture>';
}
function setImage(img,url,sizes){
 if(!img)return;
 if(!url){img.hidden=true;img.removeAttribute('src');fallback(img);return;}
 if(img.getAttribute('src')===url&&!img.hidden)return;
 fallback(img);img.hidden=false;
 const webp=variants(url,'webp');
 if(webp){img.setAttribute('data-sahten-photo','1');img.setAttribute('sizes',sizes);img.setAttribute('srcset',webp);img.onerror=()=>fallback(img);}
 else{img.removeAttribute('srcset');img.removeAttribute('sizes');img.onerror=null;}
 img.setAttribute('src',url);
}
g.sahtenPhoto=Object.freeze({html,setImage,fallback});
})(window);
