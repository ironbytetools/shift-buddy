(function(root){
var NS='http://www.w3.org/2000/svg',uid=0;
function el(tag,at,par,tx){var e=document.createElementNS(NS,tag);for(var k in at)e.setAttribute(k,at[k]);if(tx!=null)e.textContent=tx;if(par)par.appendChild(e);return e}
function h(tag,cls,par,tx){var e=document.createElement(tag);if(cls)e.className=cls;if(tx!=null)e.textContent=tx;if(par)par.appendChild(e);return e}
function poly(n,rot,cx,cy,r){var d='';for(var i=0;i<n;i++){var a=rot+i*2*Math.PI/n;d+=(i?'L':'M')+(cx+r*Math.cos(a)).toFixed(2)+' '+(cy+r*Math.sin(a)).toFixed(2)}return d+'Z'}
var SH=['circle','square','diamond','triangle','pentagon','tridown','hexagon','plus'];
function shape(k,cx,cy,r){
 if(k==='circle')return 'M'+(cx-r)+' '+cy+'a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z';
 if(k==='square'){var s=r*.9;return 'M'+(cx-s)+' '+(cy-s)+'h'+2*s+'v'+2*s+'h'+(-2*s)+'Z'}
 if(k==='diamond')return poly(4,0,cx,cy,r*1.25);
 if(k==='triangle')return poly(3,-Math.PI/2,cx,cy,r*1.2);
 if(k==='tridown')return poly(3,Math.PI/2,cx,cy,r*1.2);
 if(k==='pentagon')return poly(5,-Math.PI/2,cx,cy,r*1.1);
 if(k==='hexagon')return poly(6,0,cx,cy,r*1.1);
 var a=r*.38,b=r*1.1;return 'M'+(cx-a)+' '+(cy-b)+'h'+2*a+'v'+(b-a)+'h'+(b-a)+'v'+2*a+'h'+(a-b)+'v'+(b-a)+'h'+(-2*a)+'v'+(a-b)+'h'+(a-b)+'v'+(-2*a)+'h'+(b-a)+'Z'}
function nice(min,max,n){if(max<=min)max=min+1;var span=max-min,step=Math.pow(10,Math.floor(Math.log10(span/n))),err=span/n/step;step*=err>=7.5?10:err>=3.5?5:err>=1.5?2:1;var lo=Math.floor(min/step)*step,hi=Math.ceil(max/step)*step,t=[];for(var v=lo;v<=hi+step/2;v+=step)t.push(+v.toFixed(10));return t}
function full(v){return v==null?'no data':(+v).toLocaleString('en-US',{maximumFractionDigits:2})}
function compact(v){var a=Math.abs(v);if(a>=1e9)return +(v/1e9).toFixed(1)+'B';if(a>=1e6)return +(v/1e6).toFixed(1)+'M';if(a>=1e4)return +(v/1e3).toFixed(1)+'K';return full(v)}
function Chart(host,spec){this.host=host;this.id='ch'+(++uid);this.hidden={};this.idx=0;this.idy=0;this.table=false;this.spec=spec;this.build();var me=this;if(window.ResizeObserver){var w=0;this.ro=new ResizeObserver(function(){var nw=host.clientWidth;if(nw!==w){w=nw;me.draw()}});this.ro.observe(host)}else window.addEventListener('resize',function(){me.draw()});}
Chart.prototype.fmt=function(v){return (this.spec.format||full)(v)};
Chart.prototype.slot=function(i){return Math.min(i,7)+1};
Chart.prototype.vis=function(){var me=this;return this.spec.series.map(function(s,i){return {s:s,i:i}}).filter(function(o){return !me.hidden[o.s.id]})};
Chart.prototype.build=function(){var me=this,sp=this.spec,H=this.host;H.textContent='';H.classList.add('ch');
 var cap=h('div','ch-cap',H);var t=h('strong','ch-title',cap,sp.title);t.id=this.id+'-t';if(sp.desc)h('span','ch-sub',cap,sp.desc);
 if(sp.type!=='spark'){this.tbtn=h('button','btn btn-ghost ch-tbl',cap,'View as table');this.tbtn.type='button';this.tbtn.setAttribute('aria-pressed','false');this.tbtn.addEventListener('click',function(){me.table=!me.table;me.tbtn.setAttribute('aria-pressed',me.table);me.tbtn.textContent=me.table?'View as chart':'View as table';me.draw();me.tbtn.focus()})}
 this.leg=h('ul','ch-legend',H);this.leg.setAttribute('aria-label',sp.title+' series');
 this.plot=h('div','ch-plot',H);this.tab=h('div','ch-tablewrap',H);this.tab.hidden=true;this.tab.tabIndex=0;this.tab.setAttribute('role','region');this.tab.setAttribute('aria-label',sp.title+' table');
 this.tip=h('div','ch-tip',H);this.tip.hidden=true;this.tip.setAttribute('aria-hidden','true');
 this.live=h('span','sr-only',H);this.live.setAttribute('role','status');this.live.setAttribute('aria-live','polite');
 this.plot.addEventListener('keydown',function(e){me.key(e)});this.plot.addEventListener('focus',function(){if(me.mode!=='spark'&&!me.kb){me.kb=1;me.idx=0;me.idy=0;me.show(true)}});this.plot.addEventListener('blur',function(){me.kb=0;me.hideTip()});
 this.draw()};
Chart.prototype.legend=function(){var me=this,sp=this.spec;this.leg.textContent='';if(sp.type==='spark'||sp.type==='heat'||(sp.series.length<2&&sp.type!=='donut'))return;
 sp.series.forEach(function(s,i){var li=h('li','',me.leg),b=h('button','ch-key',li);b.type='button';b.setAttribute('aria-pressed',me.hidden[s.id]?'false':'true');
  var sv=el('svg',{width:20,height:12,viewBox:'0 0 20 12','aria-hidden':'true','class':'s'+me.slot(i)},b);
  if(sp.type==='line'||sp.type==='area'){el('path',{d:'M0 6H20','class':'ch-lk'},sv);el('path',{d:shape(SH[i%8],10,6,4),'class':'ch-lm'},sv)}else el('rect',{x:4,y:2,width:12,height:8,'class':'ch-lm'},sv);
  h('span','ch-kn',b,s.name);if(sp.type==='donut')h('span','ch-kv',b,me.fmt(s.value));
  b.addEventListener('click',function(){if(!me.hidden[s.id]&&me.vis().length<2)return;me.hidden[s.id]=!me.hidden[s.id];me.idx=0;me.draw();me.leg.querySelectorAll('button')[i].focus();me.say((me.hidden[s.id]?'Hid ':'Showed ')+s.name)})})};
Chart.prototype.say=function(t){this.live.textContent='';var l=this.live;setTimeout(function(){l.textContent=t},30)};
Chart.prototype.hideTip=function(){this.tip.hidden=true;if(this.cross)this.cross.style.display='none';if(this.band)this.band.style.display='none';this.setMark(null)};
Chart.prototype.setMark=function(){};
Chart.prototype.draw=function(){var sp=this.spec,me=this;this.mode=sp.type;this.legend();
 if(this.table){this.plot.hidden=true;this.tab.hidden=false;this.leg.hidden=true;this.tableView();return}
 this.plot.hidden=false;this.tab.hidden=true;this.leg.hidden=false;this.plot.textContent='';this.tip.hidden=true;
 var W=Math.max(160,this.plot.clientWidth||this.host.clientWidth||320),Hh=sp.type==='spark'?parseFloat(getComputedStyle(this.host).getPropertyValue('--h-spark'))||24:Math.max(120,this.plot.clientHeight||240);
 this.W=W;this.H=Hh;this.svg=el('svg',{width:W,height:Hh,viewBox:'0 0 '+W+' '+Hh,'aria-hidden':sp.type==='spark'?null:'true'},this.plot);if(sp.type==='spark'){this.svg.setAttribute('role','img');this.svg.removeAttribute('aria-hidden')}
 this.cross=null;this.band=null;
 ({line:this.xy,area:this.xy,bar:this.xy,hbar:this.hbar,donut:this.donut,heat:this.heat,spark:this.spark})[sp.type].call(this);
 if(sp.type!=='spark'){this.plot.tabIndex=0;this.plot.setAttribute('role','group');this.plot.setAttribute('aria-roledescription','chart');this.plot.setAttribute('aria-label',sp.title+'. Use the arrow keys to move through the data, or open the table view.')}
 this.host.classList.toggle('loading',!!sp.loading)};
Chart.prototype.grid=function(ml,mt,pw,ph,ticks,y,fmtf){var g=el('g',{},this.svg);ticks.forEach(function(t){el('line',{x1:ml,x2:ml+pw,y1:y(t),y2:y(t),'class':'ch-grid'},g);el('text',{x:ml-8,y:y(t)+4,'text-anchor':'end','class':'ch-ax'},g,fmtf(t))});return g};
Chart.prototype.xy=function(){var me=this,sp=this.spec,W=this.W,H=this.H,V=this.vis(),n=sp.x.length,col=sp.type==='bar',area=sp.type==='area',vals=[];
 V.forEach(function(o){o.s.values.forEach(function(v){if(v!=null)vals.push(v)})});
 var lo=sp.zero===false&&!col?Math.min.apply(0,vals):Math.min(0,Math.min.apply(0,vals)),hi=Math.max.apply(0,vals),tk=nice(lo,hi,4),big=Math.max.apply(0,tk)>=1e4,ff=function(v){return big?compact(v):full(v)};
 var lw=Math.max.apply(0,tk.map(function(t){return ff(t).length}))*6.6+16,ml=Math.max(36,lw),mr=8,eligible=!col&&V.length>1&&V.length<=4,lab=0;
 if(eligible){lab=Math.min(96,Math.max.apply(0,V.map(function(o){return o.s.name.length}))*6.4+12);mr=lab}
 var mt=10,mb=28,pw=W-ml-mr,ph=H-mt-mb,y0=tk[0],y1=tk[tk.length-1],y=function(v){return mt+ph-(v-y0)/(y1-y0)*ph},xs=function(i){return col?ml+(i+.5)*pw/n:(n<2?ml+pw/2:ml+i*pw/(n-1))};
 this.grid(ml,mt,pw,ph,tk,y,ff);
 var step=Math.max(1,Math.ceil(n/Math.max(2,Math.floor(pw/(Math.max.apply(0,sp.x.map(function(s){return String(s).length}))*6.6+14)))));
 sp.x.forEach(function(l,i){if(i%step===0)el('text',{x:xs(i),y:H-8,'text-anchor':'middle','class':'ch-ax'},me.svg,l)});
 this.band=el('rect',{y:mt,height:ph,'class':'ch-band'},this.svg);this.band.style.display='none';
 var ends=[];
 if(col){var k=V.length,bw=Math.max(2,Math.min(24,(pw/n*.8-(k-1)*2)/k)),gw=k*bw+(k-1)*2;
  V.forEach(function(o,j){o.s.values.forEach(function(v,i){if(v==null)return;var x=xs(i)-gw/2+j*(bw+2),yy=y(Math.max(v,0)),hh=Math.abs(y(v)-y(0));el('rect',{x:x,y:v<0?y(0):yy,width:bw,height:Math.max(1,hh),'class':'ch-m s'+me.slot(o.i)},me.svg)})});
  if(k===1){var mx=V[0].s.values.indexOf(Math.max.apply(0,V[0].s.values));if(n<=12&&mx>=0)el('text',{x:xs(mx),y:y(V[0].s.values[mx])-6,'text-anchor':'middle','class':'ch-val'},this.svg,this.fmt(V[0].s.values[mx]))}}
 else{V.forEach(function(o){var d='',a='',first=-1,last=-1;o.s.values.forEach(function(v,i){if(v==null)return;d+=(d?'L':'M')+xs(i).toFixed(1)+' '+y(v).toFixed(1);if(first<0)first=i;last=i});
  if(area&&d)el('path',{d:d+'L'+xs(last)+' '+y(Math.max(y0,0))+'L'+xs(first)+' '+y(Math.max(y0,0))+'Z','class':'ch-area s'+me.slot(o.i)},me.svg);
  el('path',{d:d,'class':'ch-line s'+me.slot(o.i)},me.svg);
  if(last>=0){el('path',{d:shape(SH[o.i%8],xs(last),y(o.s.values[last]),4),'class':'ch-end s'+me.slot(o.i)},me.svg);ends.push({y:y(o.s.values[last]),n:o.s.name,c:me.slot(o.i)})}});
  if(eligible){ends.sort(function(a,b){return a.y-b.y});var ok=ends.every(function(e,i){return !i||e.y-ends[i-1].y>=14});if(ok)ends.forEach(function(e){el('text',{x:W-mr+10,y:e.y+4,'class':'ch-dl'},me.svg,e.n)})}}
 this.cross=col?null:el('line',{y1:mt,y2:mt+ph,'class':'ch-cross'},this.svg);if(this.cross)this.cross.style.display='none';
 this.mk=el('g',{},this.svg);this.geo={xs:xs,y:y,mt:mt,ph:ph,ml:ml,pw:pw,n:n,col:col,bandw:pw/n};
 var hit=el('rect',{x:ml,y:mt,width:pw,height:ph,fill:'transparent'},this.svg);
 var mv=function(e){var r=me.svg.getBoundingClientRect(),px=e.clientX-r.left,i=col?Math.floor((px-ml)/(pw/n)):(n<2?0:Math.round((px-ml)/(pw/(n-1))));me.idx=Math.max(0,Math.min(n-1,i));me.show(false,e)};
 hit.addEventListener('pointermove',mv);hit.addEventListener('pointerdown',mv);hit.addEventListener('pointerleave',function(){me.hideTip()})};
Chart.prototype.hbar=function(){var me=this,sp=this.spec,V=this.vis(),W=this.W,H=this.H,n=sp.x.length,vals=[];V.forEach(function(o){o.s.values.forEach(function(v){vals.push(v)})});
 var tk=nice(0,Math.max.apply(0,vals),4),big=tk[tk.length-1]>=1e4,ff=function(v){return big?compact(v):full(v)},ml=Math.min(130,Math.max.apply(0,sp.x.map(function(s){return String(s).length}))*6.6+16),mr=44,mt=4,mb=24,pw=W-ml-mr,ph=H-mt-mb,x=function(v){return ml+v/tk[tk.length-1]*pw},bh=ph/n;
 tk.forEach(function(t){el('line',{x1:x(t),x2:x(t),y1:mt,y2:mt+ph,'class':'ch-grid'},me.svg);el('text',{x:x(t),y:H-6,'text-anchor':'middle','class':'ch-ax'},me.svg,ff(t))});
 this.band=el('rect',{x:0,width:W,height:bh,'class':'ch-band'},this.svg);this.band.style.display='none';
 sp.x.forEach(function(l,i){var s=String(l);el('text',{x:ml-8,y:mt+(i+.5)*bh+4,'text-anchor':'end','class':'ch-ax'},me.svg,s.length>18&&ml>=130?s.slice(0,17)+'…':s)});
 var k=V.length,thick=Math.max(2,Math.min(24,(bh*.8-(k-1)*2)/k)),gh=k*thick+(k-1)*2;
 V.forEach(function(o,j){o.s.values.forEach(function(v,i){var yy=mt+(i+.5)*bh-gh/2+j*(thick+2);el('rect',{x:ml,y:yy,width:Math.max(1,x(v)-ml),height:thick,'class':'ch-m s'+me.slot(o.i)},me.svg);if(k<=2&&n<=16)el('text',{x:x(v)+6,y:yy+thick/2+4,'class':'ch-val'},me.svg,me.fmt(v))})});
 this.geo={bh:bh,mt:mt,n:n};var hit=el('rect',{x:0,y:mt,width:W,height:ph,fill:'transparent'},this.svg);
 var mv=function(e){var r=me.svg.getBoundingClientRect();me.idx=Math.max(0,Math.min(n-1,Math.floor((e.clientY-r.top-mt)/bh)));me.show(false,e)};
 hit.addEventListener('pointermove',mv);hit.addEventListener('pointerdown',mv);hit.addEventListener('pointerleave',function(){me.hideTip()})};
Chart.prototype.donutData=function(){var s=this.spec.series.map(function(s,i){return {s:s,i:i}}).filter(function(o){return !this.hidden[o.s.id]},this),tot=0;s.forEach(function(o){tot+=o.s.value});return {segs:s,tot:tot}};
Chart.prototype.donut=function(){var me=this,D=this.donutData(),W=this.W,H=this.H,r=Math.min(W,H)/2-8,ri=r*.62,cx=W/2,cy=H/2,a0=-Math.PI/2;this.segs=[];
 D.segs.forEach(function(o,j){var a1=a0+(D.tot?o.s.value/D.tot:0)*2*Math.PI,lg=a1-a0>Math.PI?1:0,p=function(rr,a){return (cx+rr*Math.cos(a)).toFixed(2)+' '+(cy+rr*Math.sin(a)).toFixed(2)},d='M'+p(r,a0)+'A'+r+' '+r+' 0 '+lg+' 1 '+p(r,a1)+'L'+p(ri,a1)+'A'+ri+' '+ri+' 0 '+lg+' 0 '+p(ri,a0)+'Z';
  var m=el('path',{d:d,'class':'ch-seg s'+me.slot(o.i)},me.svg);me.segs.push({m:m,o:o,mid:(a0+a1)/2,share:D.tot?o.s.value/D.tot:0});m.addEventListener('pointermove',function(e){me.idx=j;me.show(false,e)});m.addEventListener('pointerleave',function(){me.hideTip()});a0=a1});
 el('text',{x:cx,y:cy+2,'text-anchor':'middle','class':'ch-big'},this.svg,this.fmt(D.tot));el('text',{x:cx,y:cy+20,'text-anchor':'middle','class':'ch-ax'},this.svg,this.spec.totalLabel||'Total');this.geo={cx:cx,cy:cy,r:r}};
Chart.prototype.heat=function(){var me=this,sp=this.spec,W=this.W,rows=sp.rows,cols=sp.cols,vals=sp.values,div=sp.scale==='div',flat=[];vals.forEach(function(r){r.forEach(function(v){if(v!=null)flat.push(v)})});
 var mn=Math.min.apply(0,flat),mx=Math.max.apply(0,flat),mid=sp.mid||0,ext=Math.max(Math.abs(mn-mid),Math.abs(mx-mid)),nb=div?7:8,cls=function(v){if(v==null)return 'ch-c none';var t=div?(v-mid)/(ext||1)/2+.5:(v-mn)/((mx-mn)||1);return 'ch-c '+(div?'d':'l')+(Math.min(nb,Math.floor(t*nb)+1))};
 var ml=Math.min(110,Math.max.apply(0,rows.map(function(s){return s.length}))*6.6+16),mt=22,legendH=34,cw=(W-ml-4)/cols.length,rh=Math.max(22,Math.min(40,(this.H-mt-legendH)/rows.length));
 this.svg.setAttribute('height',mt+rh*rows.length+legendH);this.svg.setAttribute('viewBox','0 0 '+W+' '+(mt+rh*rows.length+legendH));this.plot.style.height=(mt+rh*rows.length+legendH)+'px';
 var cs=Math.max(1,Math.ceil(cols.length/Math.max(1,Math.floor((W-ml)/48))));cols.forEach(function(c,i){if(i%cs===0)el('text',{x:ml+(i+.5)*cw,y:14,'text-anchor':'middle','class':'ch-ax'},me.svg,c)});
 rows.forEach(function(r,j){el('text',{x:ml-8,y:mt+(j+.5)*rh+4,'text-anchor':'end','class':'ch-ax'},me.svg,r)});
 this.cells=[];vals.forEach(function(row,j){row.forEach(function(v,i){var c=cls(v);var rc=el('rect',{x:ml+i*cw+1,y:mt+j*rh+1,width:Math.max(1,cw-2),height:rh-2,'class':c},me.svg);me.cells.push(rc);
  if(v!=null&&cw>=34&&rh>=22){var t=me.fmt(v);if(t.length*6.4+6<cw)el('text',{x:ml+(i+.5)*cw,y:mt+(j+.5)*rh+4,'text-anchor':'middle','class':'ch-cv '+c.split(' ')[1]},me.svg,t)}})});
 var ly=mt+rows.length*rh+14,n=nb,sw=Math.min(28,(W-ml-120)/n);for(var q=1;q<=n;q++)el('rect',{x:ml+q*sw-sw,y:ly,width:sw-2,height:10,'class':'ch-c '+(div?'d':'l')+q},this.svg);
 el('text',{x:ml-8,y:ly+9,'text-anchor':'end','class':'ch-ax'},this.svg,this.fmt(div?mid-ext:mn));el('text',{x:ml+n*sw+6,y:ly+9,'class':'ch-ax'},this.svg,this.fmt(div?mid+ext:mx));
 this.geo={ml:ml,mt:mt,cw:cw,rh:rh};this.hcols=cols.length;
 var hit=el('rect',{x:ml,y:mt,width:W-ml,height:rows.length*rh,fill:'transparent'},this.svg);var mv=function(e){var r=me.svg.getBoundingClientRect();me.idx=Math.max(0,Math.min(cols.length-1,Math.floor((e.clientX-r.left-ml)/cw)));me.idy=Math.max(0,Math.min(rows.length-1,Math.floor((e.clientY-r.top-mt)/rh)));me.show(false,e)};hit.addEventListener('pointermove',mv);hit.addEventListener('pointerdown',mv);hit.addEventListener('pointerleave',function(){me.hideTip()})};
Chart.prototype.spark=function(){var sp=this.spec,v=sp.series[0].values,W=Math.min(this.W,parseFloat(getComputedStyle(this.host).getPropertyValue('--w-spark'))||96),H=this.H,mn=Math.min.apply(0,v),mx=Math.max.apply(0,v),pad=5;this.svg.setAttribute('width',W);this.svg.setAttribute('viewBox','0 0 '+W+' '+H);
 var d='';v.forEach(function(q,i){d+=(i?'L':'M')+(pad+i*(W-2*pad)/(v.length-1)).toFixed(1)+' '+(H-pad-(q-mn)/((mx-mn)||1)*(H-2*pad)).toFixed(1)});
 var f=v[0],l=v[v.length-1],ch=f?Math.round((l-f)/Math.abs(f)*100):0;this.svg.setAttribute('aria-label',sp.title+': from '+this.fmt(f)+' to '+this.fmt(l)+', '+(ch>0?'up ':ch<0?'down ':'no change ')+(ch?Math.abs(ch)+' percent':''));
 el('path',{d:d,'class':'ch-line s1'},this.svg);el('path',{d:shape('circle',W-pad,H-pad-(l-mn)/((mx-mn)||1)*(H-2*pad),4),'class':'ch-end s1'},this.svg)};
Chart.prototype.readout=function(){var sp=this.spec,me=this,i=this.idx;
 if(sp.type==='donut'){var g=this.segs[Math.min(i,this.segs.length-1)];return {head:g.o.s.name,rows:[{slot:me.slot(g.o.i),name:Math.round(g.share*1000)/10+'% of total',val:me.fmt(g.o.s.value)}]}}
 if(sp.type==='heat'){var v=sp.values[this.idy][i];return {head:sp.rows[this.idy]+', '+sp.cols[i],rows:[{slot:0,name:sp.valueName||'Value',val:v==null?'no data':me.fmt(v)}]}}
 return {head:String(sp.x[i]),rows:this.vis().map(function(o){return {slot:me.slot(o.i),name:o.s.name,val:o.s.values[i]==null?'no data':me.fmt(o.s.values[i]),line:sp.type==='line'||sp.type==='area'}})}};
Chart.prototype.show=function(kb,e){var sp=this.spec,r=this.readout(),T=this.tip;T.textContent='';h('div','ch-th',T,r.head);r.rows.forEach(function(q){var row=h('div','ch-tr',T);var k=h('span','ch-tk'+(q.slot?' s'+q.slot:' none'),row);h('strong','ch-tv',row,q.val);h('span','ch-tn',row,q.name)});T.hidden=false;
 var g=this.geo,px,py;
 if(sp.type==='line'||sp.type==='area'||sp.type==='bar'){px=g.xs(this.idx);py=g.mt+8;if(this.cross){this.cross.setAttribute('x1',px);this.cross.setAttribute('x2',px);this.cross.style.display=''}
  if(this.band&&g.col){this.band.setAttribute('x',px-g.bandw/2);this.band.setAttribute('width',g.bandw);this.band.style.display=''}
  this.mk.textContent='';if(!g.col)this.vis().forEach(function(o){var v=o.s.values[this.idx];if(v!=null)el('path',{d:shape(SH[o.i%8],px,g.y(v),4),'class':'ch-end s'+this.slot(o.i)},this.mk)},this)}
 else if(sp.type==='hbar'){this.band.setAttribute('y',g.mt+this.idx*g.bh);this.band.style.display='';px=this.W/2;py=g.mt+(this.idx+.5)*g.bh}
 else if(sp.type==='donut'){var s=this.segs[Math.min(this.idx,this.segs.length-1)];this.segs.forEach(function(q){q.m.classList.toggle('on',q===s)});px=g.cx+Math.cos(s.mid)*g.r*.8;py=g.cy+Math.sin(s.mid)*g.r*.8}
 else if(sp.type==='heat'){var m=this.cells[this.idy*this.hcols+this.idx];this.cells.forEach(function(c){c.classList.remove('on')});m.classList.add('on');px=g.ml+(this.idx+.5)*g.cw;py=g.mt+(this.idy+.5)*g.rh}
 var pr=this.plot.getBoundingClientRect(),hr=this.host.getBoundingClientRect(),tw=T.offsetWidth,th=T.offsetHeight,ox=pr.left-hr.left,oy=pr.top-hr.top,x=ox+px+14,y=oy+py-th/2;
 if(x+tw>hr.width-4)x=ox+px-tw-14;if(x<4)x=4;y=Math.max(4,Math.min(y,oy+this.plot.clientHeight-th));T.style.left=x+'px';T.style.top=y+'px';
 if(kb)this.say(r.head+': '+r.rows.map(function(q){return q.name+' '+q.val}).join(', '))};
Chart.prototype.hideTip=function(){this.tip.hidden=true;if(this.cross)this.cross.style.display='none';if(this.band)this.band.style.display='none';if(this.mk)this.mk.textContent='';if(this.segs)this.segs.forEach(function(q){q.m.classList.remove('on')});if(this.cells)this.cells.forEach(function(c){c.classList.remove('on')})};
Chart.prototype.key=function(e){var sp=this.spec,k=e.key,n,m,d=0,dy=0;
 if(sp.type==='heat'){n=sp.cols.length;m=sp.rows.length}else if(sp.type==='donut'){n=this.segs.length;m=1}else if(sp.type==='hbar'){n=sp.x.length;m=1}else{n=sp.x.length;m=1}
 var vert=sp.type==='hbar'||sp.type==='donut';
 if(k==='ArrowRight'||(vert&&k==='ArrowDown'))d=1;else if(k==='ArrowLeft'||(vert&&k==='ArrowUp'))d=-1;else if(k==='Home')this.idx=0;else if(k==='End')this.idx=n-1;
 else if(sp.type==='heat'&&k==='ArrowDown')dy=1;else if(sp.type==='heat'&&k==='ArrowUp')dy=-1;
 else if(k==='Escape'){this.hideTip();return}else return;
 e.preventDefault();this.idx=Math.max(0,Math.min(n-1,this.idx+d));this.idy=Math.max(0,Math.min(m-1,this.idy+dy));this.show(true)};
Chart.prototype.tableView=function(){var sp=this.spec,me=this,T=this.tab;T.textContent='';var tb=h('table','ch-table',T),cp=h('caption','sr-only',tb,sp.title+' as a table'),hd=h('thead','',tb),hr=h('tr','',hd),b=h('tbody','',tb);
 var th=function(p,t,sc){var c=h('th','',p,t);c.scope=sc;return c};
 if(sp.type==='donut'){th(hr,'Part','col');th(hr,'Value','col').className='num';th(hr,'Share','col').className='num';var tot=0;sp.series.forEach(function(s){tot+=s.value});sp.series.forEach(function(s){var r=h('tr','',b);th(r,s.name,'row');h('td','num',r,me.fmt(s.value));h('td','num',r,Math.round(s.value/tot*1000)/10+'%')})}
 else if(sp.type==='heat'){th(hr,'','col');sp.cols.forEach(function(c){th(hr,c,'col').className='num'});sp.rows.forEach(function(rn,j){var r=h('tr','',b);th(r,rn,'row');sp.values[j].forEach(function(v){h('td','num',r,v==null?'no data':me.fmt(v))})})}
 else{th(hr,sp.xName||'',  'col');sp.series.forEach(function(s){th(hr,s.name,'col').className='num'});sp.x.forEach(function(x,i){var r=h('tr','',b);th(r,String(x),'row');sp.series.forEach(function(s){h('td','num',r,s.values[i]==null?'no data':me.fmt(s.values[i]))})})}};
Chart.prototype.update=function(patch){for(var k in patch)this.spec[k]=patch[k];this.build()};
Chart.prototype.setLoading=function(b){this.spec.loading=b;this.host.classList.toggle('loading',b)};
root.DSChart={create:function(host,spec){return new Chart(host,spec)},shape:shape,compact:compact,full:full};
})(window);
