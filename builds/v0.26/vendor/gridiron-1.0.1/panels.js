(function(root){
var MAX=2,stack=[],pop=null,FOC='button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function emit(){document.dispatchEvent(new CustomEvent('panelchange',{detail:{depth:stack.length}}))}
function toasts(){var t=document.getElementById('toasts');if(t&&t.showPopover&&t.hasAttribute('popover')){try{if(t.matches(':popover-open'))t.hidePopover();t.showPopover()}catch(e){}}}
function bind(d){if(d.__b)return;d.__b=1;
 d.addEventListener('cancel',function(e){if(d.__guard&&d.__guard('escape')){e.preventDefault()}});
 d.addEventListener('close',function(){var i=stack.indexOf(d);if(i>=0)stack.splice(i,1);var o=d.__opener;if(o&&document.contains(o)&&(document.activeElement===document.body||document.activeElement===null))o.focus();emit()});
 d.addEventListener('click',function(e){if(e.target!==d||!d.classList.contains('dlg-dismiss'))return;var r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){if(!(d.__guard&&d.__guard('backdrop')))d.close()}})}
var P={max:MAX,depth:function(){return stack.length},
 open:function(d,o){o=o||{};if(d.open)return true;bind(d);var modal=o.modal!==false;
  if(modal&&stack.length>=MAX){if(window.console)console.warn('DSPanel: at most '+MAX+' modal layers');return false}
  P.closePopovers();d.__opener=o.opener||document.activeElement;
  if(modal){stack.push(d);d.showModal()}else d.show();
  toasts();var ini=o.initial||d.getAttribute('data-initial');if(ini){var e=d.querySelector(ini);if(e)e.focus()}
  emit();return true},
 closePopovers:function(){if(pop)pop.close(true)},
 popover:function(btn,el,o){o=o||{};var api,open=false,rp;
  function place(){el.style.maxHeight='';var r=btn.getBoundingClientRect(),vw=innerWidth,vh=innerHeight,m=8,g=4,w=el.offsetWidth,h=el.offsetHeight,top=r.bottom+g,pl='bottom';
   if(top+h>vh-m){if(r.top-g-h>=m){top=r.top-g-h;pl='top'}else{var below=vh-m-top,above=r.top-g-m;if(above>below){pl='top';el.style.maxHeight=Math.max(120,above)+'px';top=m}else{el.style.maxHeight=Math.max(120,below)+'px'}}}
   var left=o.align==='end'?r.right-w:r.left;if(left+w>vw-m)left=r.right-w;if(left+w>vw-m)left=vw-m-w;if(left<m)left=m;
   el.style.left=left+'px';el.style.top=top+'px';el.setAttribute('data-placement',pl);
   if(pl==='top'&&el.style.maxHeight){top=Math.max(m,r.top-g-el.offsetHeight);el.style.top=top+'px'}}
  function onKey(e){if(e.key==='Escape'&&open){e.stopPropagation();api.close()}}
  function onTab(e){if(!open||e.key!=='Tab')return;var f=[].slice.call(el.querySelectorAll(FOC)).filter(function(x){return x.getClientRects().length>0});if(!f.length)return;if(!e.shiftKey&&document.activeElement===f[f.length-1]){api.close(true);btn.focus()}else if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();api.close()}}
  function onDown(e){if(open&&!el.contains(e.target)&&!btn.contains(e.target))api.close(true)}
  function onOut(e){if(open&&e.relatedTarget&&!el.contains(e.relatedTarget)&&!btn.contains(e.relatedTarget))api.close(true)}
  function onMove(){if(open)place()}
  api={get isOpen(){return open},
   open:function(){if(open)return;if(pop&&pop!==api)pop.close(true);open=true;pop=api;el.hidden=false;el.setAttribute('role','dialog');btn.setAttribute('aria-expanded','true');place();
    document.addEventListener('keydown',onKey,true);document.addEventListener('pointerdown',onDown,true);el.addEventListener('focusout',onOut);el.addEventListener('keydown',onTab);addEventListener('resize',onMove);addEventListener('scroll',onMove,true);
    var f=el.querySelector(o.initial||FOC);if(f)f.focus();else{el.tabIndex=-1;el.focus()}document.dispatchEvent(new CustomEvent('panelchange',{detail:{depth:stack.length}}))},
   close:function(keepFocus){if(!open)return;open=false;if(pop===api)pop=null;el.hidden=true;btn.setAttribute('aria-expanded','false');
    document.removeEventListener('keydown',onKey,true);document.removeEventListener('pointerdown',onDown,true);el.removeEventListener('focusout',onOut);el.removeEventListener('keydown',onTab);removeEventListener('resize',onMove);removeEventListener('scroll',onMove,true);if(keepFocus!==true)btn.focus()},
   toggle:function(){open?api.close():api.open()}};
  btn.setAttribute('aria-haspopup','dialog');btn.setAttribute('aria-expanded','false');btn.addEventListener('click',function(){api.toggle()});
  el.querySelectorAll('[data-pop-close]').forEach(function(b){b.addEventListener('click',function(){api.close()})});return api},
 float:function(p,grip,o){o=o||{};var step=16,big=64,drag=null;
  function clamp(x,y){var w=p.offsetWidth,h=p.offsetHeight;return [Math.max(0,Math.min(innerWidth-w,x)),Math.max(0,Math.min(innerHeight-Math.min(h,innerHeight),y))]}
  function at(x,y){var c=clamp(x,y);p.style.left=c[0]+'px';p.style.top=c[1]+'px'}
  var head=p.querySelector('.fpanel-head')||grip;
  head.addEventListener('pointerdown',function(e){if(e.target.closest('button:not(.fpanel-grip)'))return;var r=p.getBoundingClientRect();drag={dx:e.clientX-r.left,dy:e.clientY-r.top};p.classList.add('drag');head.setPointerCapture(e.pointerId)});
  head.addEventListener('pointermove',function(e){if(drag)at(e.clientX-drag.dx,e.clientY-drag.dy)});
  head.addEventListener('pointerup',function(){drag=null;p.classList.remove('drag')});
  grip.addEventListener('keydown',function(e){var s=e.shiftKey?big:step,r=p.getBoundingClientRect(),m={ArrowLeft:[-s,0],ArrowRight:[s,0],ArrowUp:[0,-s],ArrowDown:[0,s]}[e.key];if(!m)return;e.preventDefault();at(r.left+m[0],r.top+m[1])});
  p.addEventListener('keydown',function(e){if(e.key==='Escape'){e.stopPropagation();api.close()}});
  addEventListener('resize',function(){if(!p.hidden){var r=p.getBoundingClientRect();at(r.left,r.top)}});
  var api={open:function(opener){api.opener=opener||document.activeElement;p.hidden=false;if(!p.style.left){at(innerWidth-p.offsetWidth-24,72)}var f=p.querySelector(o.initial||FOC);if(f)f.focus();document.dispatchEvent(new CustomEvent('panelchange',{detail:{depth:stack.length}}))},
   close:function(){p.hidden=true;if(api.opener&&document.contains(api.opener))api.opener.focus()},at:at};return api},
 init:function(){document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-close]');if(!b)return;var d=b.closest('dialog');if(d&&d.classList.contains('dlg'))d.close(b.getAttribute('data-close')||'')});toasts()}};
root.DSPanel=P;})(window);
