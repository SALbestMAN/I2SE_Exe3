// Shows a simulation that was calculated in Python (elevator_system/gui.py).
let SRC;const $=i=>document.getElementById(i),I={},cvs=$('c'),screen2d=cvs.getContext('2d',{alpha:false});let g=screen2d;
// ---- sizes, in "units" (one floor is 1.9 units high)
const CW=2.1,FS=1.9*Math.cos(Math.PI*7/180),TILT=Math.sin(Math.PI*7/180),END=4.2,PX=170;
const COL=['#ffb81f','#12dcd0','#ff3f86','#86e03f','#ff6a24','#4f9bff','#f0eee4','#bf72ff'];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
let N=12,E=3,mode='ours',speed=3,playing=!calm,t=0,run,folk=[],halfW,shaftX,signs=[[],[]],bands=[],top0=0,at=0;
const cam={x:0,y:14,s:20},DPR=()=>Math.min(devicePixelRatio||1,quality);let quality=2,VW=1,VH=1;
const X=x=>VW/2+(x-cam.x)*cam.s,Y=y=>VH/2-(y-cam.y)*cam.s;          // units -> screen pixels
// smaller copies of every image, so that it stays clean when it is drawn small
const LV=new Map();function level(im,px){let l=LV.get(im);if(!l){l=[im];LV.set(im,l)}let n=0;while(l[n].width>px*2.1&&n<5){if(!l[n+1]){const c=document.createElement('canvas');c.width=Math.max(1,l[n].width>>1);c.height=Math.max(1,l[n].height>>1);const q=c.getContext('2d');q.imageSmoothingQuality='high';q.drawImage(l[n],0,0,c.width,c.height);l.push(c)}n++}return l[n]}
const put=(im,x,y,w,h)=>g.drawImage(level(im,w*cam.s*DPR()),X(x),Y(y),w*cam.s+.6,h*cam.s+.6); // x left, y top
const rnd=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)},clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,k)=>a+(b-a)*k;
// ---- the signs: laid out again for every height, so that they always fill the edge evenly
const SW=1.5;
function columnOfSigns(side,bottom,top){
 const all=SRC.signs.map((q,i)=>({i,h:SW/q})).filter(q=>q.i%2===side).sort((a,b)=>rnd(a.i+side*9)-rnd(b.i+side*9)),out=[],GAP=.28;let left=top-bottom,n=0;
 while(true){const free=all.filter(q=>!out.slice(-(all.length-3)).includes(q)&&q.h+GAP<=left);if(!free.length)break;let q=free[n%free.length];if(left<9){q=free.reduce((a,b)=>b.h>a.h?b:a)}out.push(q);left-=q.h+GAP;n++}
 const sum=out.reduce((a,q)=>a+q.h,0),k=Math.min(1.16,(top-bottom-GAP*(out.length-1))/sum),gap=out.length>1?(top-bottom-sum*k)/(out.length-1):0;let y=top;
 return out.map(q=>{const h=q.h*k,r={i:q.i,y,h,w:SW*Math.min(k,1.1)};y-=h+gap;return r})}
function layoutSigns(){for(const s of[0,1]){const L=columnOfSigns(s,2.2,N*FS+.5),old=signs[s];signs[s]=L.map((q,j)=>{const o=old.find(p=>p.i===q.i&&!p.used);if(o)o.used=1;return{...q,cy:o?o.cy:q.y+2.5,ch:o?o.ch:q.h*.2,a:o?o.a:0}})}
 bands=[];for(let f=2;f<N;f+=3){const s=(f-2)/3%2;bands.push({f,s,i:(f*5+s)%SRC.bands})}}
// ---- people: where each one is at every moment. Nobody ever jumps: each part starts where the last one ended
const WALK=1.15,edge=s=>s*(halfW-.35);
function plan(){const T={},C={};folk=run.people.map(r=>({...r,look:(r.id*7)%SRC.people,xc:shaftX(r.car),j:rnd(r.id)}));
 for(const p of folk){const key=p.src+'-'+p.car,l=T[key]??=[];let q=0;while(l[q]>p.call-3)q++;l[q]=p.pick;p.qx=p.xc+[-.52,.5,0][q%3]+(p.j-.5)*.12;p.qd=1.2-Math.floor(q/3)*.36-(q%3===2?.12:0);p.side=p.qx<0?-1:1;if(p.j<.25)p.side*=-1;p.in=Math.abs(edge(p.side)-p.qx)/WALK}
 for(const p of[...folk].sort((a,b)=>a.pick-b.pick)){const l=C[p.car]??=[];let q=0;while(l[q]>p.pick-1)q++;l[q]=p.drop;p.cx=p.xc+[-.5,.5,0,-.27,.26,-.55,.55,.02][q%8];p.cd=[2.35,2.4,2.3,2.7,2.75,3,3,3.05][q%8];p.o=(p.j<.5?-1:1);p.out=Math.abs(edge(p.o)-p.xc)/WALK}}
const ease=k=>k*k*(3-2*k);
function where(p,t){
 if(t<p.call-p.in||t>p.drop+p.out)return null;
 if(t<p.call){const k=(t-p.call+p.in)/p.in,x=mix(edge(p.side),p.qx,k);return{x,d:mix(.7,p.qd,ease(clamp((k-.6)/.4,0,1))),v:'s',flip:p.side>0,step:Math.abs(x-p.qx)}}
 if(t<p.pick-1)return{x:p.qx,d:p.qd,v:p.j>.72?'phone':p.j>.5?'side':'back',flip:p.side>0};
 if(t<p.pick){const k=ease(t-p.pick+1);return{x:mix(p.qx,p.cx,k),d:mix(p.qd,p.cd,k),v:'b',step:k*1.5,car:k>.5}}
 if(t<p.drop-1)return{x:p.cx,d:p.cd,v:'front',car:true};
 if(t<p.drop){const k=ease(t-p.drop+1);return{x:mix(p.cx,p.xc,k),d:mix(p.cd,.8,k),v:'f',step:k*1.8,car:k<.5}}
 const k=(t-p.drop)/p.out,x=mix(p.xc,edge(p.o),k);return{x,d:mix(.8,.6,k),v:'s',flip:p.o<0,step:Math.abs(x-p.xc)}}
function person(look,v,step,flip,x,y,k,alpha=1){ // x,y: feet
 const f=(Math.floor((step||0)*16)%16+16)%16,c=v==='s'?f:v==='side'?16:v==='phone'?17:v==='front'?18:v==='back'?19:v==='b'?20+(f>>1):28+(f>>1),im=level(I['p'+look],12*k*cam.s*DPR()),w=im.width/12,h=im.height/3,W=k*cam.s,H=1.5*k*cam.s;
 g.globalAlpha=alpha;g.save();g.translate(X(x),Y(y)+.12*W);if(flip)g.scale(-1,1);g.drawImage(im,(c%12)*w,Math.floor(c/12)*h,w,h,-W/2,-H,W,H);g.restore();g.globalAlpha=1}
function tag(n,c,x,y,r){const q=r*cam.s;if(q<3.2)return;g.fillStyle=c;g.beginPath();g.arc(X(x),Y(y),q,0,7);g.fill();g.fillStyle='#120a20';g.beginPath();g.arc(X(x),Y(y),q*.8,0,7);g.fill();if(q>4.5){g.fillStyle='#fff';g.font='700 '+q*(n>9?1:1.2)+'px "Avenir Next","Segoe UI",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(n,X(x),Y(y)+q*.07)}}
// ---- people in the street (same perspective as the picture: camera 96 units away, 24 high)
let crowd;const makeCrowd=()=>Array.from({length:120},(_,i)=>{const r=k=>rnd(i*13.7+k),side=i<44,a=side?[-34,-9.2-r(1)*2.6,34,0]:[[-13,-15.6-r(1)*2.4,13,0],[-13,-30.6-r(1)*2.2,13,0],[-11,-16,11,-15],[-11,-31,11,15],[-12.5-r(1)*1.6,-15,0,-17],[11.6+r(1)*1.6,-15,0,-17]][i%6];if(side)a[3]=0;const vert=!side&&i%6>3,L=vert?17:Math.hypot(a[2]-a[0],a[3]);return{x:a[0],y:a[1]+(side||vert?0:(r(9)-.5)*2),dx:vert?0:(a[2]-a[0])/L,dy:vert?-1:a[3]/L,L,back:r(2)<.5,v:.95+r(3)*.4,s:r(4)*L,look:Math.floor(r(5)*SRC.people),u:r(6)<.36,vert}});
function street(dt){const l=[];for(const c of crowd){c.s=(c.s+c.v*dt)%c.L;const q=c.back?c.L-c.s:c.s,x=c.x+c.dx*q,y=c.y+c.dy*q,k=96/(96+y),fade=clamp(Math.min(c.s,c.L-c.s)/1.2,0,1);l.push([y,c,x*k,24-24*k,k,fade,q])}
 l.sort((a,b)=>b[0]-a[0]);for(const [y,c,x,s,k,fade]of l){if(X(x)<-60||X(x)>VW+60)continue;const v=c.vert?(c.back?'b':'f'):'s',flip=c.back;g.save();g.translate(0,2*Y(s));g.scale(1,-1);person(c.look,v,c.s,flip,x,s,k,.2*fade);g.restore();person(c.look,v,c.s,flip,x,s,k,fade);if(c.u){g.globalAlpha=fade*.92;put(I.umb,x-.62*k,s+1.98*k,1.24*k,1.24*k);g.globalAlpha=1}}}
// ---- holograms
function glow(x,y,w,h,c){const a=X(x),b=Y(y),q=g.createLinearGradient(0,b,0,b-h*cam.s);q.addColorStop(0,c+'88');q.addColorStop(1,c+'00');g.fillStyle=q;g.beginPath();g.moveTo(a-.35*cam.s,b);g.lineTo(a+.35*cam.s,b);g.lineTo(a+w*cam.s,b-h*cam.s);g.lineTo(a-w*cam.s,b-h*cam.s);g.fill()}
function holograms(){g.globalCompositeOperation='lighter';const fl=.82+.1*Math.sin(at*23)+.08*Math.sin(at*7.3);
 glow(20.4,19.6,2.6,9,'#22c8f0');const f=Math.floor(at*7.5)%30;g.globalAlpha=1;put(I['holo'+f],17.8,29.4,5.2,9.6);g.globalAlpha=fl*.6;put(I['holo'+f],17.8,29.4,5.2,9.6);const sl=Math.sin(at*1.7)>.985?.4:0;if(sl)put(I['holo'+f],17.8+sl,29.4,5.2,9.6);
 g.globalAlpha=1;glow(-20.4,23,5,8,'#2f8cff');for(let i=0;i<3;i++){const a=at*(.23+i*.05)+i*2.1,c=Math.cos(a),k=1-.16*Math.sin(a)-i*.1,w=6.8*k,x=-20.4+c*4.2,y=28.4+i*1.9+Math.sin(a*1.7)*.8,fr=Math.floor(at*13+i*5)%16,sx=-Math.sin(a),im=I['koi'+i+'_'+fr];g.globalAlpha=fl*.95;g.save();g.translate(X(x),Y(y));g.scale(sx||.01,1);for(let z=0;z<2;z++)g.drawImage(im,-w/2*cam.s,-w*.24*cam.s,w*cam.s,w*.4815*cam.s);g.restore()}
 g.globalAlpha=1;g.globalCompositeOperation='source-over'}
// ---- rain
const drops=Array.from({length:260},(_,i)=>[rnd(i),rnd(i+500),.5+rnd(i+900)]);
function rain(){g.strokeStyle='rgba(190,205,255,.17)';g.lineWidth=1;g.beginPath();for(const[a,b,z]of drops){const y=((b+at*1.5*z)%1.1-.05)*VH,x=(a*VW+y*.03)%VW,l=22*z+8;g.moveTo(x,y);g.lineTo(x+l*.03,y+l)}g.stroke()}
// the top strip of a room is stored at the bottom of its own picture
function ceiling(im,right,f,x0){const l=level(im,END*cam.s*DPR()),k=l.height/1.9,a=.115;g.save();if(right){g.translate(X(-x0+END),0);g.scale(-1,1)}else g.translate(X(x0-END),0);g.drawImage(l,0,(1.9-a)*k,l.width,a*k,0,Y((f+1)*FS-.235),END*cam.s+.6,a*cam.s+.6);g.restore()}
// ---- one frame
const carAt=(i,t)=>{const fr=run.frames[i],q=clamp(t/.2,0,fr.length-1),a=fr[Math.floor(q)],b=fr[Math.min(Math.floor(q)+1,fr.length-1)];return a[0]+(b[0]-a[0])*(q%1)};
const doorAt=(i,t)=>{const fr=run.frames[i],q=n=>fr[clamp(Math.round(n/.2),0,fr.length-1)][2];return q(t)?1:0};let doors=[],lampGlow=[];
// Parts that do not move are painted once and kept as a picture, until the camera or the building changes
const layers={};let walked=0;
function layer(name,paint,moment=0){
 const key=[cam.x,cam.y,cam.s,N,E,cvs.width,cvs.height,moment].join(),l=layers[name]??={c:document.createElement('canvas')};
 if(l.key!==key){
  l.key=key;g=l.c.getContext('2d');
  if(l.c.width!==cvs.width||l.c.height!==cvs.height){l.c.width=cvs.width;l.c.height=cvs.height}
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cvs.width,cvs.height);
  g.setTransform(DPR(),0,0,DPR(),0,0);g.imageSmoothingQuality='high';paint();g=screen2d}
 g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(l.c,0,0);g.restore()}
function draw(dt){
 g.setTransform(DPR(),0,0,DPR(),0,0);g.imageSmoothingQuality='high';
 const f0=Math.max(0,Math.floor((cam.y-VH/2/cam.s)/FS)-1),f1=Math.min(N-1,Math.ceil((cam.y+VH/2/cam.s)/FS)),x0=-E*CW/2;
 // 1. shafts and elevators
 layer('back',()=>{g.fillStyle=SRC.sky;g.fillRect(0,0,VW,VH);put(I.city,-62,80,124,100);for(let f=f0;f<=f1;f++)for(let i=0;i<E;i++)put(I.A,x0+i*CW,f*FS+1.55,CW,1.9)});holograms();
 const inside=[],outside=[];for(const p of folk){const w=where(p,t);if(!w)continue;w.p=p;(w.d>1.72?inside:outside).push(w)}
 const cb=level(I.cabins,8*CW*cam.s*DPR()),stop={};for(let i=0;i<E;i++){const pos=carAt(i,t),v=pos-carAt(i,t-dt*speed),n=playing?clamp(Math.ceil(Math.abs(v)*FS*cam.s/3),1,6):1; // motion blur when it moves fast
  for(let k=0;k<n;k++){g.globalAlpha=1/(k+1);g.drawImage(cb,i*cb.width/8,0,cb.width/8,cb.height,X(x0+i*CW),Y((pos-v*k/n)*FS+1.95),CW*cam.s,2.15*cam.s)}g.globalAlpha=.42;g.globalCompositeOperation='multiply';g.fillStyle=COL[i];const cx=X(x0+i*CW+.19),cy=Y(pos*FS+2.04),cw=1.72*cam.s,ch=1.72*cam.s;g.fillRect(cx,cy,cw,ch);g.globalAlpha=1;g.globalCompositeOperation='source-over';
  const o=doorAt(i,t);doors[i]=(doors[i]||0)+(o-(doors[i]||0))*Math.min(1,dt*(4+speed*2));if(o)stop[Math.round(pos)]=COL[i];
  for(const w of inside.filter(w=>w.p.car===i).sort((a,b)=>b.d-a.d)){const y=(w.car?pos:Math.round(pos))*FS+.09+w.d*TILT;person(w.p.look,w.v,w.step,w.flip,w.x,y,1);tag(w.p.dst,COL[i],w.x,y+.62,.17)}}
 // 2. floors, glass and rooms
 layer('rooms',()=>{for(let f=f0;f<=f1;f++){for(let i=0;i<E;i++)put(I.B,x0+i*CW,f*FS+1.55,CW,1.9);const a=I['end'+f*3%5],b=I['end'+(f*2+3)%5];put(a,x0-END,f*FS+1.55,END,1.9);g.save();g.translate(X(-x0+END),0);g.scale(-1,1);g.drawImage(level(b,END*cam.s*DPR()),0,Y(f*FS+1.55),END*cam.s+.6,1.9*cam.s+.6);g.restore()}
 for(let f=f0-1;f<=f1;f++)if(f>=0&&f<N-1)for(const s of[0,1])ceiling(I['end'+(s?(f*2+3)%5:f*3%5)],s,f,x0)});
 for(let i=0;i<E;i++){const c=Math.round(carAt(i,t));for(let f=f0;f<=f1;f++){const o=f===c?doors[i]*.9:0,x=x0+(i+.5)*CW,w=.86*(1-o),y=f*FS+1.6*.9925+1.7*TILT;put(I.door,x-.87,y,w,1.6);put(I.door,x+.87-w,y,w,1.6)}}
 // every elevator glows in its own colour
 g.globalCompositeOperation='lighter';for(let i=0;i<E;i++){const c=X(x0+(i+.5)*CW),y=Y(carAt(i,t)*FS+1.15),q=g.createRadialGradient(c,y,0,c,y,1.75*cam.s);q.addColorStop(0,COL[i]+'48');q.addColorStop(.45,COL[i]+'22');q.addColorStop(1,COL[i]+'00');g.fillStyle=q;g.fillRect(c-1.75*cam.s,y-1.75*cam.s,3.5*cam.s,3.5*cam.s)}g.globalCompositeOperation='source-over';
 // 3. people on the walkway
 for(const w of outside.sort((a,b)=>b.d-a.d)){const y=w.p[t<w.p.drop-1?'src':'dst']*FS+w.d*TILT;g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(X(w.x),Y(y),.26*cam.s,.05*cam.s,0,0,7);g.fill();person(w.p.look,w.v,w.step,w.flip,w.x,y,1);if(t<w.p.drop+1.2)tag(w.p.dst,COL[w.p.car],w.x,y+1.42,.17)}
 // 4. railings, edge walls, floor numbers
 layer('front',()=>{for(let f=f0;f<=f1;f++){for(let i=0;i<E;i++)put(I.C,x0+i*CW,f*FS+1.55,CW,1.9);const a=I['endc'+f*3%5],b=I['endc'+(f*2+3)%5];put(a,x0-END,f*FS+1.55,END,1.9);g.save();g.translate(X(-x0+END),0);g.scale(-1,1);g.drawImage(level(b,END*cam.s*DPR()),0,Y(f*FS+1.55),END*cam.s+.6,1.9*cam.s+.6);g.restore();}});
 for(let f=f0;f<=f1;f++){
  const l=lampGlow[f]=(lampGlow[f]||0)+((stop[f]?1:0)-(lampGlow[f]||0))*Math.min(1,dt*8),q=cam.s;if(q>9){g.fillStyle='#0a0818';g.fillRect(X(x0-.62),Y(f*FS+.02),.5*q,.25*q);g.fillStyle=l>.15?(stop[f]||'#fff'):'#8fe6ff';g.font='700 '+.24*q+'px "DIN Alternate","Avenir Next",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(f,X(x0-.37),Y(f*FS-.11))}}
 // city light on the building: blue from the left, pink from the right, darker low down
 {const a=X(-halfW),b=X(halfW),u=Y(N*FS),d=Y(-.35),q=g.createLinearGradient(a,0,b,0);q.addColorStop(0,'#c3c6ff');q.addColorStop(.25,'#f1ecff');q.addColorStop(.7,'#fff0f6');q.addColorStop(1,'#ffb4d6');g.globalCompositeOperation='multiply';g.fillStyle=q;g.fillRect(a,u,b-a,d-u);const v=g.createLinearGradient(0,Y(5),0,d);v.addColorStop(0,'#ffffff');v.addColorStop(1,'#cfc6e0');g.fillStyle=v;g.fillRect(a,Y(Math.min(5,N*FS)),b-a,d-Y(Math.min(5,N*FS)));g.globalCompositeOperation='source-over';
  const k=g.createLinearGradient(0,d-2,0,d+.9*cam.s);k.addColorStop(0,'rgba(6,3,18,.75)');k.addColorStop(1,'rgba(6,3,18,0)');g.fillStyle=k;g.fillRect(a-.2*cam.s,d-1,b-a+.4*cam.s,.9*cam.s)}
 // 5. roof and signs
 top0+=(N*FS-top0)*Math.min(1,dt*7);const r=I['roof'+E],rw=E*CW+8.4+1.2;put(r,-rw/2,top0+7.4,rw,7.75);
 for(const b of bands){const im=I['band'+b.i],h=.62,w=Math.min(2.9,h*im.width/im.height),x=(b.s?1:-1)*(E*CW/2+1.62);put(im,x-w/2,b.f*FS+1.72,w,w*im.height/im.width)}
 for(const s of[0,1])for(const q of signs[s]){const k=Math.min(1,dt*7);q.cy+=(q.y-q.cy)*k;q.ch+=(q.h-q.ch)*k;q.a+=(1-q.a)*k;const m=.22,im=I['sign'+q.i],x=(s?1:-1)*(halfW+.12);g.globalAlpha=q.a;put(im,x-q.w/2*(1+m),q.cy+q.ch*.0+q.w*m/2,q.w*(1+m),q.ch+q.w*m)}g.globalAlpha=1;
 walked+=playing?dt:0;layer('street',()=>{street(walked);walked=0},Math.floor(at*24));rain();drawProblems()}
// ---- controls
function stats(){let n=0,s=0;for(const p of folk)if(t>=p.drop){n++;s+=p.drop-p.call}const q=Math.floor(t);$('clock').textContent=String(Math.floor(q/60)).padStart(2,'0')+':'+String(q%60).padStart(2,'0');$('arr').textContent=n+' / '+folk.length;$('avg').textContent=(n?(s/n).toFixed(1):'0')+' s'}
function ui(){$('play').textContent=playing?'Pause':'Play';$('fo').value=want.N;$('eo').value=want.E;$('f-').disabled=want.N<=2;$('f+').disabled=want.N>=40;$('e-').disabled=want.E<=1;$('e+').disabled=want.E>=8;document.querySelectorAll('[data-s]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===speed));document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===mode))}
// Ask Python to run the simulation. Without a size it uses our building.json and requests.csv
// N and E are what is on the screen. want is what the user asked for, until the answer arrives
let asked=0;const want={N:12,E:3};async function start(first){
 const me=++asked,url=first?'run?method='+mode:`run?floors=${want.N}&elevators=${want.E}&method=${mode}`;$('wait').textContent='Python is running the simulation…';$('wait').hidden=false;ui();
 try{const answer=await fetch(url+options());if(!answer.ok)throw Error(answer.status);const data=await answer.json();if(me!==asked)return;
  run=data;N=want.N=data.floors;E=want.E=data.elevators;halfW=E*CW/2+END;shaftX=i=>-E*CW/2+(i+.5)*CW;t=0;doors=[];plan();layoutSigns();fit();ui();$('wait').hidden=true}
 catch(e){if(me===asked){$('wait').hidden=false;$('wait').textContent='No answer from Python. Is the program still running in the Terminal?'}}}
function clampCam(){cam.s=clamp(cam.s,Math.max(VW/124,VH/106),170);const w=VW/2/cam.s,h=VH/2/cam.s;cam.x=clamp(cam.x,-62+w,62-w);cam.y=clamp(cam.y,-20+h,86-h)}
function fit(){const h=N*FS+8,b=-7;cam.s=Math.min(VH/(h-b+2),VW/(2*halfW+(VW>700?17:3)));cam.x=0;cam.y=(h+b)/2;clampCam()}
function size(){VW=innerWidth;VH=innerHeight;cvs.width=VW*DPR();cvs.height=VH*DPR()}
$('play').onclick=()=>{playing=!playing;ui()};$('again').onclick=()=>{t=0;playing=true;ui()};const chg=f=>()=>{f();start()};$('f-').onclick=chg(()=>want.N--);$('f+').onclick=chg(()=>want.N++);$('e-').onclick=chg(()=>want.E--);$('e+').onclick=chg(()=>want.E++);
document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{speed=+b.dataset.s;ui()});document.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{mode=b.dataset.m;start()});
const zoom=(k,x,y)=>{const a=cam.x+(x-VW/2)/cam.s,b=cam.y-(y-VH/2)/cam.s;cam.s*=k;clampCam();cam.x=a-(x-VW/2)/cam.s;cam.y=b+(y-VH/2)/cam.s;clampCam()};
cvs.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0018),e.clientX,e.clientY)},{passive:false});const pt=new Map();let pinch=0;
cvs.onpointerdown=e=>{pt.set(e.pointerId,[e.clientX,e.clientY]);cvs.setPointerCapture(e.pointerId);pinch=0};cvs.onpointerup=cvs.onpointercancel=e=>{pt.delete(e.pointerId);pinch=0};
cvs.onpointermove=e=>{const o=pt.get(e.pointerId);if(!o)return;if(pt.size===1){cam.x-=(e.clientX-o[0])/cam.s;cam.y+=(e.clientY-o[1])/cam.s;clampCam()}pt.set(e.pointerId,[e.clientX,e.clientY]);if(pt.size===2){const[a,b]=[...pt.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoom(d/pinch,(a[0]+b[0])/2,(a[1]+b[1])/2);pinch=d}};
cvs.ondblclick=fit;addEventListener('resize',()=>{size();if(run)fit()});
// Slow computer: draw with fewer pixels, so that the movement stays smooth
let slow=0,frame=0;
function watchSpeed(ms){
 if(ms>250)return;
 frame+=(ms-frame)*.05;slow=frame>24?slow+1:0;
 if(slow>60&&quality>1){quality=Math.max(1,Math.min(quality,devicePixelRatio||1)-.25);slow=0;frame=16;size()}}
let last=0;function loop(now){const dt=clamp((now-last)/1000,0,.1);if(last)watchSpeed(now-last);last=now;if(playing){at+=dt;t=Math.min(run.end+12,t+dt*speed)}draw(dt);stats();showPanels();requestAnimationFrame(loop)}
async function main(){
 SRC=await(await fetch('images.json')).json();
 await Promise.all(Object.entries(SRC.files).map(([k,v])=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{I[k]=i;ok()};i.onerror=()=>no(Error(v));i.src=v})));
 crowd=makeCrowd();size();await start(true);if(!run)throw Error('no simulation');
 top0=N*FS;for(const s of signs)for(const q of s){q.cy=q.y;q.ch=q.h;q.a=1}$('msg').remove();requestAnimationFrame(n=>{last=n;loop(n)})}
main().catch(e=>$('msg').textContent='Could not start: '+e.message);
