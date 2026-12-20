import {replayRows,snapshot,progressText} from './solid-state.js';
import {createSampler} from './metallogenesis.js';
import {label} from './i18n.js';

// The same material-space cut is used for comparison and notebook exports.
export function paintSlice(canvas,item,z=.5) {
  const sample=createSampler(item),[a,b]=item.domain??[0,1];
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++) {
    const v=sample([a+(b-a)*(i+.5)/w,1-(j+.5)/h,z]);
    ctx.fillStyle=v.color;
    ctx.fillRect(i,j,1,1);
    ctx.fillStyle='rgba(23,42,33,'+Math.max(0,1.13-v.tone)+')';
    ctx.fillRect(i,j,1,1);
  }
}
export function historyTrack(parent,getItem,seek) {
  const doc=parent.ownerDocument;
  const add=(root,tag,text='')=>{
    const el=doc.createElement(tag);
    el.textContent=text;root.append(el);return el;
  };
  const section=add(parent,'section');
  section.dataset.localized='';
  section.className='history-track';
  const readout=add(section,'output'),input=add(section,'input');
  input.type='range';input.min=0;input.step=1;
  const play=add(section,'button'),live=add(section,'button');
  const compare=add(section,'details'),summary=add(compare,'summary');
  const grid=add(compare,'div');
  const panels=[0,1].map(()=>{
    const figure=add(grid,'figure'),canvas=doc.createElement('canvas'),image=add(figure,'img');
    canvas.width=128;canvas.height=78;
    return {canvas,image,caption:add(figure,'figcaption')};
  });
  let cursor=null,timer=0,rows=[],current;
  function stop() {
    clearInterval(timer);timer=0;
    play.textContent=label('回放热历史');
  }
  function renderComparison() {
    if(!compare.open)return;
    for(const [i,row] of [rows[0],rows.at(-1)].entries()) {
      const {canvas,image,caption}=panels[i];
      paintSlice(canvas,snapshot(getItem(),row));
      caption.textContent=label('示意步',true)+' '+row.t+' · '+Number(row.T.toFixed(1))+' °C';
      image.alt=caption.textContent;image.src=canvas.toDataURL();
    }
  }
  function update() {
    const item=getItem();
    rows=replayRows(item);
    section.hidden=rows.length<2;
    input.max=rows.length-1;
    const index=cursor===null?rows.length-1:rows.findIndex(r=>r.t===cursor);
    if(index<0)cursor=null;
    input.value=cursor===null?rows.length-1:index;
    const row=rows[Number(input.value)];
    current=snapshot(item,row);
    const text=progressText(current);
    readout.textContent=label('示意步',true)+' '+row.t+' · '+Number(row.T.toFixed(1))+' °C'+
      (text?' · '+label(text):'');
    live.disabled=cursor===null;
    renderComparison();
    return current;
  }
  function select(i) {
    cursor=i===null?null:rows[i].t;
    seek(update(),cursor!==null);
  }
  input.oninput=()=>{stop();select(Number(input.value))};
  live.onclick=()=>{stop();select(null)};
  compare.ontoggle=renderComparison;
  play.onclick=()=>{
    if(timer)return stop();
    if(cursor===null||input.value===input.max)select(0);
    play.textContent=label('暂停');
    timer=setInterval(()=>{
      if(doc.hidden||!section.isConnected||input.value===input.max)return stop();
      select(Number(input.value)+1);
    },130);
  };
  function localize() {
    input.setAttribute('aria-label',label('现场热历史'));
    play.textContent=label(timer?'暂停':'回放热历史');
    live.textContent=label('回到当前');
    summary.textContent=label('前后对比');
    update();
  }
  doc.addEventListener('pearlite-language',localize);
  localize();
  return {update,reset:()=>{stop();cursor=null;update()},dispose(){
    stop();doc.removeEventListener('pearlite-language',localize);
    for(const p of panels)p.canvas.width=p.canvas.height=1;
  }};
}
