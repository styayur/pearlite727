import {element,numeric,chapterLink,explain,saveFile} from './lab-ui.js';
import {pair} from './i18n.js';
import labels from './microstructure-labels.json' with {type:'json'};
import research from './microstructure-research.json' with {type:'json'};

export const tr=(key,compact=true)=>labels[key]?pair(...labels[key],compact):key;
export function el(parent,tag,text='',cls=''){
  const node=element(tag,text,cls);
  parent.append(node);
  return node;
}
export function button(parent,id,fn,pressed){
  const b=el(parent,'button',tr(id));
  b.dataset.action=id;b.type='button';b.onclick=fn;
  if(pressed!=null)b.setAttribute('aria-pressed',String(pressed));
  return b;
}
export function choice(parent,id,items,value,fn){
  const wrap=el(parent,'label',tr(id),'ms-choice');
  const select=el(wrap,'select');
  select.dataset.choice=id;
  for(const key of items){
    const [v,title]=Array.isArray(key)?key:[key,tr(String(key))];
    select.add(new Option(title,String(v)));
  }
  select.value=String(value);
  select.onchange=()=>fn(select.value);
  return select;
}
export function range(parent,key,value,min,max,step,units,fn){
  const control=numeric({key,name:tr(key),value,min,max,step,units,onInput:fn});
  parent.append(control.root);
  return control;
}
export function details(parent,key,open=false){
  const d=el(parent,'details');
  d.dataset.msKey=key;
  d.open=open;
  el(d,'summary',tr(key));
  return d;
}
export function readout(parent,key){
  const wrap=el(parent,'div');
  el(wrap,'dt',tr(key));
  const dd=el(wrap,'dd');dd.dataset.value=key;
  return dd;
}
export function table(parent,headers,rows){
  if(!parent.classList.contains('ms-table'))parent=el(parent,'div','','ms-table');
  parent.tabIndex=0;
  parent.setAttribute('role','region');
  parent.setAttribute('aria-label',parent.closest('details')?.querySelector('summary')?.textContent??tr('table'));
  const body=el(parent,'table');
  const tr=el(el(body,'thead'),'tr');
  for(const s of headers)el(tr,'th',s).scope='col';
  const group=el(body,'tbody');
  for(const row of rows){
    const line=el(group,'tr');
    row.forEach((value,i)=>el(line,i?'td':'th',String(value)));
  }
  return body;
}
export function next(parent,...keys){
  const row=el(parent,'div','','pg-links');
  for(const key of keys)row.append(chapterLink(key,...labels[key]));
}
export function evidence(parent,key,inputs,repeat,external=[]){
  const item=research.outputs.find(x=>x.id==='ms-'+key);
  if(!item)return;
  const refs=item.refs.map(id=>research.sources.find(r=>r.id===id)??external.find(r=>r.id===id));
  const ref=refs[0];
  const d=explain({level:item.level,formula:item.formula,scope:pair(...item.scope),
    validation:pair(...item.validation),inputs,repeat,source:ref.title,href:ref.url});
  d.querySelector('summary').prepend(pair(...item.name)+' · ');
  const papers=d.querySelector('dd a').parentElement;
  for(const paper of refs.slice(1)){
    papers.append(document.createElement('br'));
    const a=el(papers,'a',paper.title);a.href=paper.url;a.target='_blank';a.rel='noopener noreferrer';
  }
  d.dataset.msKey=key;
  const inputsRow=d.querySelectorAll('dd')[1];
  const current=el(inputsRow,'div','','ms-mono');
  d.current=value=>{current.textContent=tr('checkRun')+' · '+value};
  d.bindReadings=(...nodes)=>{
    for(const node of nodes){
      const label=node.previousElementSibling?.tagName==='DT'?node.previousElementSibling:node;
      const trigger=label===node?el(node.parentElement,'button',tr('testUnits'),'ms-proof'):el(label,'button',label.textContent,'ms-proof');
      if(label!==node)label.replaceChildren(trigger);
      trigger.type='button';
      trigger.onclick=()=>{
        for(let p=d;p;p=p.parentElement?.closest('details'))p.open=true;
        const summary=d.querySelector('summary');
        summary.focus({preventScroll:true});summary.scrollIntoView({block:'center'});
      };
    }
  };
  parent.append(d);
  return d;
}

export function csv(name,rows){
  const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
  saveFile(name+'.csv',rows.map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv');
}

export function session(host,state,build){
  let release;
  host.classList.add('ms-lab');
  host.dataset.localized='';
  function render(focus){
    const active=host.ownerDocument.activeElement;
    const selector=focus||['action','choice'].find(k=>active?.dataset[k]);
    const id=selector&&active?.dataset[selector];
    saveExpanded();
    release?.();host.replaceChildren();
    release=build(render);
    for(const d of host.querySelectorAll('[data-ms-key]')){
      if(state.expanded&&Object.hasOwn(state.expanded,d.dataset.msKey))d.open=state.expanded[d.dataset.msKey];
    }
    if(id)host.querySelector('[data-'+selector+'="'+id+'"]')?.focus({preventScroll:true});
  }
  function saveExpanded(){
    state.expanded??={};
    for(const d of host.querySelectorAll('[data-ms-key]'))state.expanded[d.dataset.msKey]=d.open;
  }
  function dispose(){
    release?.();
    host.ownerDocument.removeEventListener('pearlite-language',renderLanguage);
  }
  const renderLanguage=()=>render();
  host.ownerDocument.addEventListener('pearlite-language',renderLanguage);
  render();
  dispose.snapshot=()=>{saveExpanded();return structuredClone(state)};
  return dispose;
}

// Keep the backing bitmap aligned to the drawable CSS area at any DPR.
// Repaint only on input, resize or an explicit step.
export function surface(parent,title,paint){
  const canvas=el(parent,'canvas','','ms-canvas');
  canvas.tabIndex=0;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',tr(title));
  const ctx=canvas.getContext('2d');
  let frame=0;
  function draw(){
    frame=0;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||!canvas.isConnected)return;
    const factor=canvas.getBoundingClientRect().width/canvas.offsetWidth;
    const ratio=Math.min(3,devicePixelRatio*(factor>1.01?factor:1));
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.save();
    paint(ctx,w,h);
    ctx.restore();
  }
  function request(){if(!frame)frame=requestAnimationFrame(draw)}
  const observer=new ResizeObserver(request);
  observer.observe(canvas);
  request();
  return {canvas,request,draw,dispose(){observer.disconnect();cancelAnimationFrame(frame)}};
}

export function player(host,advance,reset,finished,delay=280){
  let timer;
  const play=button(host,'play',()=>{
    if(timer)return pause();
    if(finished())reset();
    play.textContent=tr('pause');
    timer=setInterval(()=>{
      advance();
      if(finished())pause();
    },delay);
  });
  function pause(){
    clearInterval(timer);timer=null;
    play.textContent=tr(finished()?'again':'play');
  }
  const step=button(host,'step',()=>{pause();if(!finished())advance();sync()});
  button(host,'reset',()=>{pause();reset();sync()});
  function sync(){
    step.disabled=finished();
    if(!timer||finished())pause();
  }
  const hidden=()=>{if(document.hidden)pause()};
  document.addEventListener('visibilitychange',hidden);
  sync();
  return {pause,sync,dispose(){pause();document.removeEventListener('visibilitychange',hidden)}};
}
