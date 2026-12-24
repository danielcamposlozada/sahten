from pathlib import Path
import shutil
root=Path(__file__).resolve().parent
source=root/'staged-v6'; dest=root/'staged-v7'
assert source.is_dir() and not dest.exists()
shutil.copytree(source,dest)
old='Armá tu pedido online y envialo por WhatsApp. Te confirmamos disponibilidad, entrega y forma de pago por chat.'
headline='¡Seguimos tomando tus pedidos!'
copy='Armá tu carrito como siempre. El pago con Mercado Pago desde la web está pausado temporalmente<span id="contingency-home-date"> hasta el 15 de enero</span>. Finalizá por WhatsApp y coordinamos el pago y la entrega.'
css='''
/* Fixed viewport overlay: no layout reservation, below cart dialogs and above page content. */
.home-contingency,#contingency-notice{position:fixed;z-index:8;left:max(16px,env(safe-area-inset-left));bottom:max(20px,env(safe-area-inset-bottom));width:min(440px,calc(100vw - 32px));max-width:none;margin:0;pointer-events:none}
.home-contingency .contingency-note,#contingency-notice .contingency-note{margin:0;max-width:none;pointer-events:auto;align-items:start;grid-template-columns:34px minmax(0,1fr) 36px;gap:12px;padding:14px;font-size:13px;line-height:1.45}
.home-contingency .contingency-note:before,#contingency-notice .contingency-note:before{display:none}
.home-contingency .contingency-icon,#contingency-notice .contingency-icon{width:34px;height:34px}
.home-contingency .contingency-dismiss,#contingency-notice .contingency-dismiss{width:36px;height:36px}
#contingency-home-date[hidden]{display:none!important}
.home-contingency{left:auto;right:max(24px,env(safe-area-inset-right));top:110px;bottom:auto}
#contingency-notice{left:auto;right:max(24px,env(safe-area-inset-right));width:min(370px,calc(100vw - 32px))}
body:has(.ov.on) #contingency-notice,body:has(dialog[open]) #contingency-notice,body.contingency-reading #contingency-notice,body.contingency-reading .home-contingency{visibility:hidden;pointer-events:none}
@media(max-width:760px){
.home-contingency,#contingency-notice{left:max(12px,env(safe-area-inset-left));right:max(12px,env(safe-area-inset-right));width:auto;bottom:calc(84px + env(safe-area-inset-bottom))}
.home-contingency{top:94px;bottom:auto}
#contingency-notice{top:max(270px,40vh);bottom:auto}
.home-contingency .contingency-note,#contingency-notice .contingency-note{grid-template-columns:28px minmax(0,1fr) 34px;gap:9px;padding:12px;font-size:12px}
.home-contingency .contingency-icon,#contingency-notice .contingency-icon{width:28px;height:28px}
.home-contingency .contingency-dismiss,#contingency-notice .contingency-dismiss{width:34px;height:34px;min-width:34px}
}
'''
for path in ('index.html','pedir/index.html'):
 p=dest/path
 s=p.read_text()
 assert s.count(headline)==1 and s.count(old)==1
 s=s.replace(headline,'Seguimos tomando pedidos')
 if path=='index.html':
  s=s.replace('<span id="contingency-home-date" class="contingency-date">Hasta el 15 de enero</span>','')
  s=s.replace(old,copy)
 else:
  s=s.replace("var date=Date.now()<ends?'<span class=\"contingency-date\">Hasta el 15 de enero</span>':'';", "var date=Date.now()<ends?' hasta el 15 de enero':'';")
  s=s.replace("</strong>'+date+'</div><p>"+old, "</strong></div><p>Armá tu carrito como siempre. El pago con Mercado Pago desde la web está pausado temporalmente'+date+'. Finalizá por WhatsApp y coordinamos el pago y la entrega.")
  assert old not in s
  assert "title.parentNode.insertBefore(old,title);" in s
  s=s.replace("title.parentNode.insertBefore(old,title);","document.body.appendChild(old);",1)
  s=s.replace("if(!noticeDismissed){old.innerHTML=noteHtml();", "if(!noticeDismissed&&!old.firstElementChild){old.innerHTML=noteHtml();",1)
 tag='/* Preserve the original horizontal hero composition'
 assert s.count(tag)==1
 s=s.replace(tag,css+'\n'+tag,1)
 # While actively scrolling or selecting products, do not cover shopping or navigation controls.
 s=s.replace('</body>', '<script>(function(){var body=document.body;function update(){body.classList.toggle("contingency-reading",window.scrollY>80);}window.addEventListener("scroll",update,{passive:true});update();body.addEventListener("click",function(e){if(e.target.closest(".add,#bar,.catalog-cart,.cart-summary,button[data-category]"))body.classList.add("contingency-reading");});body.addEventListener("focusin",function(e){if(e.target.matches("input,textarea,select"))body.classList.add("contingency-reading");});})();</script></body>',1)
 p.write_text(s)
print('Patched only two HTML files.')
