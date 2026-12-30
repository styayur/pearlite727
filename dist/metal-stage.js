import {transform,areaTools,measure} from './metal-model.js';

const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const pair=(a,b)=>[a[0]-b[0],a[1]-b[1]];
export const fmt=x=>x==null?'—':Number(x.toPrecision(6)).toString();

function path(g,points,map,color,closed,label,weight=1,placed=[],width=null){
  if(!points.length)return;
  const line=points.map(map),[x,y]=line[0];
  g.save();g.beginPath();g.moveTo(x,y);
  for(const pt of line.slice(1))g.lineTo(...pt);
  if(closed&&line.length>=3){g.closePath();g.fillStyle=color+'30';g.fill()}
  g.lineJoin=g.lineCap='round';
  g.strokeStyle='#172825';g.lineWidth=4*weight;g.stroke();
  g.strokeStyle=color;g.lineWidth=2*weight;g.stroke();
  for(const p of [line[0],line.at(-1)]){
    g.beginPath();g.arc(...p,3*weight,0,Math.PI*2);
    g.fillStyle=color;g.fill();g.lineWidth=1;g.strokeStyle='#15211c';g.stroke();
  }
  if(label){
    g.font='bold '+Math.round(13*weight)+'px system-ui';
    g.lineWidth=3*weight;g.strokeStyle='#172825';
    const m=g.getTransform(),w=width??g.canvas.width/m.a,h=g.canvas.height/m.d;
    // Keep distant/off-screen labels away from the visible image. Where marks
    // coincide, stagger the readouts and leave the exact values in the list.
    if(x>=0&&x<=w&&y>=0&&y<=h){
      const length=g.measureText(label).width,tx=clamp(x+7*weight,4,w-length-4);
      for(const offset of [-8,20,-28,40,-48,60]){
        const ty=clamp(y+offset*weight,16*weight,h-5);
        if(placed.some(q=>Math.abs(ty-q.y)<18*weight&&tx+length+4>q.x&&q.end+4>tx))continue;
        g.strokeText(label,tx,ty);g.fillText(label,tx,ty);
        placed.push({x:tx,y:ty,end:tx+length});
        break;
      }
    }
  }
  g.restore();
}
function rectangle(g,a,b,map){
  const [x,y]=map(a),[u,v]=map(b);
  g.save();g.strokeStyle='#152d25';g.lineWidth=2;g.strokeRect(x,y,u-x,v-y);
  g.strokeStyle='#fff';g.setLineDash([6,4]);g.strokeRect(x,y,u-x,v-y);g.restore();
}
function annotations(g,{s,selected},map,weight=1,width=null){
  const placed=[];
  if(s.region){
    const {x,y,width:w,height:h}=s.region;
    rectangle(g,[x,y],[x+w,y+h],map);
  }
  if(s.bar&&!s.bar.from)path(g,s.bar.points,map,'#ffffff',false,s.bar.length+' '+s.bar.unit,weight,placed,width);
  for(const mark of s.marks){
    const r=measure(mark,s.scale);
    path(g,mark.points,map,mark.id===selected?'#ffb67e':'#f9ed91',
      areaTools.includes(mark.tool),'#'+mark.id+'  '+fmt(r.value)+' '+r.unit,weight,placed,width);
  }
}

// CanvasRenderingContext2D.filter can silently do nothing in some engines.
// Derive one display layer per live source and read only 128 rows at a time.
const tones=new WeakMap();
// Free backing buffers when a view is closed or replaced. An original may
// also be its own comparison, so callers release only unshared canvases.
export function releaseTone(canvas){
  const tone=tones.get(canvas);
  if(tone){tone.canvas.width=0;tones.delete(canvas)}
}
export function releaseCanvas(canvas){
  if(!canvas)return;
  releaseTone(canvas);
  canvas.width=0;
}
function displayLayer(source,s){
  if(!s||!s.brightness&&s.contrast===100&&!s.mono)return source;
  const key=[s.brightness,s.contrast,s.mono].join();
  const current=tones.get(source);
  if(current?.key===key)return current.canvas;
  const canvas=current?.canvas??document.createElement('canvas');
  const {width,height}=source;
  canvas.width=width;canvas.height=height;
  const input=source.getContext('2d'),out=canvas.getContext('2d');
  const lut=Uint8ClampedArray.from({length:256},(_,i)=>
    (i*(1+s.brightness/100)-127.5)*s.contrast/100+127.5);
  for(let y=0;y<height;y+=128){
    const strip=input.getImageData(0,y,width,Math.min(128,height-y)),p=strip.data;
    for(let i=0;i<p.length;i+=4){
      const r=lut[p[i]],g=lut[p[i+1]],b=lut[p[i+2]];
      if(s.mono)p[i]=p[i+1]=p[i+2]=Math.round(.299*r+.587*g+.114*b);
      else {p[i]=r;p[i+1]=g;p[i+2]=b}
    }
    out.putImageData(strip,0,y);
  }
  tones.set(source,{key,canvas});
  return canvas;
}
function paint(g,source,s,layer){
  g.fillStyle='#fff';g.fillRect(0,0,source.width,source.height);
  g.drawImage(displayLayer(source,s),0,0);
  if(layer)g.drawImage(layer,0,0);
}

export function annotatedPNG(data){
  const {field,s,source,layer}=data;
  const out=document.createElement('canvas'),g=out.getContext('2d');
  out.width=field.width;out.height=field.height;
  paint(g,source,s,layer);
  annotations(g,{s},p=>p,clamp(field.width/1100,1,5));
  return new Promise((resolve,reject)=>out.toBlob(blob=>blob?resolve(blob):reject(new Error('export'))))
    .finally(()=>releaseCanvas(out));
}

export function createStage(canvas,readout,handlers){
  const {t,get,place,cancel,complete}=handlers;
  const g=canvas.getContext('2d');
  let zoom=1,pan=[0,0],cursor=null,drag=null,frame=0,size=[1,1],tr,showCursor=false;
  const inv=point=>tr.inverse(point);
  const screen=e=>{
    const rect=canvas.getBoundingClientRect();
    return [e.clientX-rect.left,e.clientY-rect.top];
  };
  function updateTransform(){
    const {field,s}=get();if(!field)return;
    tr=transform(field,size,s.turn,zoom,pan);
  }
  function setZoom(factor,point=size.map(v=>v/2)){
    const {field}=get();if(!field||!tr)return;
    const old=inv(point);
    zoom=clamp(factor,.1,Math.max(80,16/tr.fit));updateTransform();
    pan=pair(pan,pair(tr.forward(old),point));
    updateTransform();schedule();
  }
  function reset(){
    zoom=1;pan=[0,0];drag=null;cursor=null;showCursor=false;updateTransform();schedule();
  }
  function bounded([x,y]){
    const {field}=get();
    return [clamp(x,0,field.width),clamp(y,0,field.height)];
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(draw);
  }
  function draw(){
    frame=0;
    const data=get(),{field,s,source,layer,compare,tool,draft,radius,loupe}=data;
    const {width,height}=canvas.getBoundingClientRect();
    if(!field||!source||!width||!height)return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const w=compare?width/2:width;
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    size=[w,height];updateTransform();
    g.setTransform(dpr,0,0,dpr,0,0);
    g.clearRect(0,0,width,height);
    g.imageSmoothingEnabled=tr.k<1;
    g.save();g.beginPath();g.rect(0,0,w,height);g.clip();
    g.save();g.transform(...tr.matrix);paint(g,source,s,layer);g.restore();
    annotations(g,data,tr.forward,1,w);
    if(tool==='window'&&cursor&&(draft.length||drag&&!drag.panMode)){
      rectangle(g,draft[0]??drag.start,cursor,tr.forward);
    }else if(draft.length)path(g,showCursor&&cursor?[...draft,cursor]:draft,tr.forward,'#afffe3',false,'');
    if(drag?.points)path(g,drag.points,tr.forward,'#a7faea',false,'');
    let info=field.width+' × '+field.height+' px · '+fmt(tr.k*100)+'%';
    if(cursor&&showCursor){
      const [x,y]=tr.forward(cursor);
      const brush=tool==='paint'||tool==='erase';
      g.save();g.strokeStyle='#18201c';g.lineWidth=3;
      g.beginPath();
      if(brush)g.arc(x,y,radius*tr.k,0,Math.PI*2);
      else {g.moveTo(x-7,y);g.lineTo(x+7,y);g.moveTo(x,y-7);g.lineTo(x,y+7)}
      g.stroke();g.lineWidth=1;g.strokeStyle='#fff';g.stroke();g.restore();
      const px=Math.min(Math.floor(cursor[0]),field.width-1),py=Math.min(Math.floor(cursor[1]),field.height-1);
      const rgb=source.getContext('2d').getImageData(px,py,1,1).data;
      info+=' · ('+cursor.map(n=>fmt(n)).join(', ')+') px · RGB '+rgb.slice(0,3).join('/');
      if(loupe){
        const side=Math.min(150,w*.45,height*.45),u=x>w/2?10:w-side-10,v=10;
        g.save();g.fillStyle='#fff';g.fillRect(u,v,side,side);g.imageSmoothingEnabled=false;
        g.drawImage(source,cursor[0]-12,cursor[1]-12,24,24,u,v,side,side);
        g.lineWidth=2;g.strokeStyle='#104538';g.strokeRect(u,v,side,side);
        g.strokeStyle='#dc6c36';g.strokeRect(u+side/2-3,v+side/2-3,6,6);g.restore();
      }
    }
    g.restore();
    readout.textContent=info;
    if(compare){
      const view=compare===source?tr:transform(compare,size,0);
      g.save();g.translate(w,0);g.beginPath();g.rect(0,0,w,height);g.clip();
      g.transform(...view.matrix);paint(g,compare);g.restore();
      g.fillStyle='#fafcf6';g.fillRect(w-1,0,2,height);
    }
  }
  canvas.onwheel=e=>{
    if(!get().source||e.ctrlKey||e.metaKey)return;
    const p=screen(e);if(p[0]>size[0])return;
    e.preventDefault();setZoom(zoom*(e.deltaY>0?.8:1.25),p);
  };
  canvas.onpointerdown=e=>{
    const {source,tool,busy}=get();
    const p=screen(e);if(e.button>1||busy||!source||!tr||drag||p[0]>size[0])return;
    const raw=inv(p);
    const panMode=tool==='pan'||e.button===1||e.shiftKey;
    if(!panMode&&pair(bounded(raw),raw).some(v=>Math.abs(v)>1e-6))return;
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    const brush=tool==='paint'||tool==='erase';
    cursor=bounded(raw);showCursor=!panMode;
    drag={id:e.pointerId,panMode,p,origin:pan,start:cursor,points:!panMode&&brush?[cursor]:null};
    schedule();
  };
  canvas.onpointermove=e=>{
    if(!tr||!get().source)return;
    if(drag&&drag.id!==e.pointerId)return;
    const p=screen(e),raw=inv(p);
    cursor=bounded(raw);showCursor=p[0]<=size[0]&&!pair(cursor,raw).some(v=>Math.abs(v)>1e-6);
    if(drag?.panMode){
      pan=pair(drag.origin,pair(drag.p,p));
      updateTransform();showCursor=false;
    }else if(drag?.points&&drag.points.length<2047&&Math.hypot(...pair(cursor,drag.points.at(-1)))>=.5){
      drag.points.push(cursor);
    }
    schedule();
  };
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {panMode,p,start,points}=drag;drag=null;
    if(!panMode){
      cursor=bounded(inv(screen(e)));
      const line=['scale','line','lamella','intercept','window'].includes(get().tool);
      if(points)place([...points,cursor]);
      else if(line&&!get().draft.length&&Math.hypot(...pair(screen(e),p))>6)place([start,cursor]);
      else place([cursor]);
    }
    schedule();
  };
  canvas.onpointercancel=()=>{drag=null;schedule()};
  canvas.onpointerleave=()=>{if(!drag)showCursor=false;schedule()};
  canvas.onkeydown=e=>{
    const {source,tool,busy}=get();if(!source||busy||!tr)return;
    const moves={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
    if(Object.hasOwn(moves,e.key)){
      const centre=cursor??bounded(inv(size.map(v=>v/2)));
      const delta=moves[e.key].map(n=>-n*(e.shiftKey?10:1)*tr.k);
      cursor=bounded(inv(pair(tr.forward(centre),delta)));showCursor=true;
      const p=tr.forward(cursor);
      if(tool==='pan')pan=pair(pan,delta.map(n=>-n/tr.k*15));
      else if(p.some((v,i)=>v<0||v>size[i]))pan=pair(pan,pair(p,size.map(v=>v/2)));
      updateTransform();
    }else if(e.key==='Escape'){drag=null;cancel()}
    else if(e.key==='Home')reset();
    else if(['+','=','-'].includes(e.key))setZoom(zoom*(e.key==='-'?.8:1.25));
    else if(e.key==='Enter'&&e.shiftKey)complete();
    else if(e.key==='Enter'||e.key===' '){
      cursor??=bounded(inv(size.map(v=>v/2)));showCursor=true;
      if(tool!=='pan')place([cursor]);
    }else return;
    e.preventDefault();e.stopPropagation();schedule();
  };
  const observer=new ResizeObserver(schedule);
  observer.observe(canvas);
  return {reset,schedule,zoomBy:m=>setZoom(zoom*m),actual:()=>tr&&setZoom(1/tr.fit),
    focus:point=>{if(tr){cursor=point;showCursor=true;canvas.focus();schedule()}},
    destroy(){observer.disconnect();cancelAnimationFrame(frame);releaseCanvas(canvas)}};
}
