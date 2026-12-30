import {surface,el,tr} from './microstructure-ui.js';
import {fmt} from './lab-ui.js';

export const inks=['#226352','#944028','#335589'];
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
function tick(v){
  return v!==0&&(Math.abs(v)>=1e4||Math.abs(v)<.01)?v.toExponential(2):fmt(v,3);
}
export function curvePlot(host,title,onSelect,describe,small=false){
  const box=el(host,'div','',small?'ms-mini':'ms-chart');
  let data,preview=null,plot;
  const display=surface(box,title,render);
  const {canvas}=display;
  const reading=el(box,'div','','ms-info');
  const announce=()=>canvas.setAttribute('aria-label',tr(title)+' '+tr('readAt')+' '+describe(data.cursor));
  function render(ctx,w,h){
    if(!data)return;
    const {xMax,yMin,yMax,xTitle,yTitle,lines}=data;
    const left=w<390?61:76,top=35,bottom=h-50,right=w-16;
    const x=v=>left+(right-left)*v/xMax;
    const y=v=>bottom-(v-yMin)*(bottom-top)/(yMax-yMin);
    plot={left,right,xMax};
    function segment(list,ink,width=1,dash=[]){
      ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();
      for(const [a,b] of list)ctx.lineTo(a,b);
      ctx.stroke();
    }
    ctx.font='13px system-ui';ctx.fillStyle='#314e45';ctx.textAlign='left';
    ctx.fillText(yTitle,8,19,w-16);
    ctx.textAlign='right';ctx.fillText(xTitle,right,h-8,w-16);
    for(let i=0;i<=4;i++){
      const a=yMin+(yMax-yMin)*i/4;
      ctx.textAlign='right';ctx.fillText(tick(a),left-7,y(a)+4,left-9);
      segment([[left,y(a)],[right,y(a)]],'#d6dbd3');
      const b=xMax*i/4;
      ctx.textAlign=i===4?'right':'center';
      ctx.fillText(tick(b),x(b),bottom+19,Math.min(75,(right-left)/4));
    }
    segment([[left,top],[left,bottom],[right,bottom]],'#537267');
    ctx.save();ctx.beginPath();ctx.rect(left-1,top-1,right-left+2,bottom-top+2);ctx.clip();
    if(yMin<0&&yMax>0)segment([[left,y(0)],[right,y(0)]],'#78827d');
    for(const {points,index=0} of lines){
      segment(points.map(p=>[x(p[0]),y(p[1])]),inks[index],index?1.8:2.3,[[],[6,4],[2,3]][index]);
    }
    if(data.guide){
      const [a,b]=data.guide;
      segment([[left,y(b)],[x(a),y(b)],[x(a),bottom]],'#805522',1.5,[3,4]);
      ctx.fillStyle='#805522';
      ctx.fillRect(x(a)-3.5,y(b)-3.5,7,7);
    }
    ctx.restore();
    const main=lines.find(l=>!l.index).points;
    function mark(i,ink){
      const [a,b]=main[i];
      segment([[x(a),top],[x(a),bottom]],ink,1,[3,3]);
      ctx.setLineDash([]);ctx.beginPath();ctx.arc(x(a),y(b),5,0,Math.PI*2);
      ctx.fillStyle='#fff';ctx.fill();ctx.lineWidth=2;ctx.stroke();
    }
    mark(data.cursor,inks[0]);
    if(preview!==null&&preview!==data.cursor)mark(preview,inks[1]);
  }
  function update(){
    const text=describe(preview??data.cursor);
    if(reading.textContent!==text)reading.textContent=text;
    display.request();
  }
  function pointer(e){
    if(!data||!plot)return;
    const rect=canvas.getBoundingClientRect();
    const x=(e.clientX-rect.left)*canvas.clientWidth/rect.width;
    const f=clamp((x-plot.left)/(plot.right-plot.left),0,1);
    return Math.round(f*data.last);
  }
  canvas.onpointermove=e=>{
    if(e.pointerType==='touch'||e.buttons)return;
    const i=pointer(e);
    if(i!=null&&i!==preview){preview=i;update()}
  };
  canvas.onpointerup=e=>{
    if(e.isPrimary&&e.button===0&&pointer(e)!=null){preview=null;onSelect(pointer(e))}
  };
  const clear=()=>{if(preview!=null){preview=null;update()}};
  canvas.onpointerleave=canvas.onpointercancel=clear;
  canvas.onkeydown=e=>{
    if(e.key==='Escape'&&preview!=null){clear()}
    else if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
      const i=({ArrowLeft:data.cursor-1,ArrowRight:data.cursor+1,Home:0,End:data.last})[e.key];
      preview=null;onSelect(clamp(i,0,data.last));
    }else return;
    e.preventDefault();e.stopPropagation();
  };
  function escape(e){
    if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||preview==null||canvas.closest('.pg-browsing'))return;
    e.preventDefault();e.stopPropagation();clear();
  }
  document.addEventListener('keydown',escape,true);
  return {
    set(row){data=row;preview=null;update();announce()},
    move(cursor){data.cursor=cursor;preview=null;update();announce()},
    dispose(){document.removeEventListener('keydown',escape,true);display.dispose()}
  };
}
