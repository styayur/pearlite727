import {el,btn,fold} from './tech-ui.js';
import {clamp} from './t-marine-math.js';
export {el,btn,fold};
export const fmt=(x,n=3)=>{
  if(x==null||!Number.isFinite(x))return '—';
  return Math.abs(x)>=1e7||Math.abs(x)>0&&Math.abs(x)<.5*10**(-n)?x.toExponential(2):String(+x.toFixed(n));
};
export const colors=['#185d54','#a04827','#355e90','#654378','#79722e'];
const dark='#2b453d';
const ns='http://www.w3.org/2000/svg';
export function attrs(node,obj){
  for(const [k,v] of Object.entries(obj))if(v!=null)node.setAttribute(k,v);
  return node;
}
export function svg(parent,kind,obj={},text){
  const n=attrs(document.createElementNS(ns,kind),obj);
  if(text!=null)n.textContent=text;
  parent.append(n);return n;
}
export const scene=(parent,w,h,title)=>svg(parent,'svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':title,class:'sea-scene'});
export const rect=(parent,x,y,width,height,fill,stroke=dark,r=0)=>svg(parent,'rect',{x,y,width,height,fill,stroke,rx:r});
export const circle=(parent,cx,cy,r,fill,stroke=dark,width=1)=>svg(parent,'circle',{cx,cy,r,fill,stroke,'stroke-width':width});
export const line=(parent,x1,y1,x2,y2,stroke=dark,width=1,dash)=>svg(parent,'line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash});
export const path=(parent,d,stroke=dark,width=1,fill='none',dash)=>svg(parent,'path',{d,stroke,'stroke-width':width,fill,'stroke-dasharray':dash,'stroke-linejoin':'round'});
export const text=(parent,x,y,label,anchor='middle',fill=dark,size=14)=>svg(parent,'text',{x,y,'text-anchor':anchor,fill,'font-size':size},label);
export function arrow(parent,x,y,X,Y,color=colors[1],thickness=2){
  const a=Math.atan2(Y-y,X-x),c=Math.cos(a),s=Math.sin(a),l=Math.min(8,Math.hypot(X-x,Y-y));
  line(parent,x,y,X-l*c/2,Y-l*s/2,color,thickness);
  path(parent,'M'+X+' '+Y+'l'+(-l*c+.46*l*s)+' '+(-l*s-.46*l*c)+'l'+(-.92*l*s)+' '+(.92*l*c)+'Z',color,1,color);
}
export function route(row,href,name,current=false){
  const a=el(row,'a',name);a.href='#'+href;
  if(current)a.setAttribute('aria-current','page');
  return a;
}
export function point(s,e){
  const q=s.createSVGPoint();q.x=e.clientX;q.y=e.clientY;
  const p=q.matrixTransform(s.getScreenCTM().inverse());
  return [p.x,p.y];
}
export function drag(node,s,callback){
  let pointer=null;
  node.style.touchAction='none';node.style.cursor='grab';
  const move=e=>{if(e.pointerId===pointer){e.preventDefault();callback(...point(s,e))}};
  node.addEventListener('pointerdown',e=>{
    if(e.button!==0||pointer!=null)return;
    pointer=e.pointerId;node.setPointerCapture(pointer);move(e);
  });
  node.addEventListener('pointermove',move);
  node.addEventListener('lostpointercapture',()=>{pointer=null});
}
// Associate the same annotations with drawing hit areas and real buttons.
// Hovering never takes keyboard focus and leaves a pinned reading in place.
export function legend(parent,data,t,selected=0){
  const box=el(parent,'div',null,'sea-legend'),row=el(box,'div',null,'sea-row');
  const note=el(box,'p');
  const buttons=[];
  function show(i,pin=false){
    if(pin)selected=i;
    note.textContent=data[i][1];
    data.forEach(([,,nodes],j)=>{
      buttons[j].setAttribute('aria-pressed',String(j===selected));
      for(const n of nodes)n.classList.toggle('sea-pick',i===j);
    });
  }
  data.forEach(([label,,nodes],i)=>{
    const b=btn(row,'marine-feature',label,()=>show(i,true));buttons.push(b);
    for(const n of nodes){
      n.style.cursor='pointer';svg(n,'title',{},label);
      n.addEventListener('pointerenter',()=>show(i));
      n.addEventListener('pointerleave',()=>show(selected));
      n.addEventListener('click',()=>show(i,true));
    }
    b.onfocus=()=>show(i);b.onblur=()=>show(selected);
  });
  show(selected);
  return show;
}
export function heading(host,t,title,choices=[]){
  host.classList.add('sea');
  const row=el(host,'div',null,'sea-head');
  el(row,'h2',title);
  if(choices.length){
    const nav=el(row,'nav',null,'sea-row');nav.setAttribute('aria-label',t('选择实验','Choose experiment'));
    for(const c of choices)route(nav,...c);
  }
}
export function layout(host){
  const frame=el(host,'div',null,'sea-lab');
  const view=el(frame,'div',null,'sea-view');
  const controls=el(frame,'div',null,'sea-inputs');
  const lower=el(frame,'div',null,'sea-lower');
  return {view,controls,lower};
}
export function explain(root,title,formula,note,link,t){
  const f=fold(root,title);
  el(f,'p',formula,'sea-equation');el(f,'p',note);
  route(f,'read/'+link,t('推导、例题与来源','Derivation, examples and sources'));
  return f;
}
export function message(t,error){
  const key=String(error.message).split('/').at(-1);
  const dict={
    rpm:['转速为零或至少 0.000001 rpm。','Use zero or at least 0.000001 rpm.'],
    speed:['进速为零或至少 10⁻⁹ m/s。','Use zero or at least 10⁻⁹ m/s.'],
    valve:['开度为零或在 0.0001 至 1 之间。','Use zero or an opening between 0.0001 and 1.'],
    rod:['连杆必须长于曲柄半径。','The connecting rod must exceed the crank radius.'],
    toggle:['两圆不相交或机构处于死点。改变角度或杆长。','No intersection or a toggle. Adjust angle or link lengths.'],
    heat:['截止比须小于压缩比，并且必须有正的加热量。','Cutoff must be below compression. Supply positive heat.'],
    cam:['升程、停歇和回程角之和不能超过 360°。','Rise, dwell and return must fit in one revolution.'],
    bore:['所选截面没有孔。请选择有通孔的套筒。','This section has no bore. Select a hollow sleeve.'],
    round:['请选择无齿、键槽或偏孔的回转轴。','Choose a round shaft without teeth, slots or offset holes.'],
    interference:['配件孔径不大于轴径，无法形成油隙。','The mate bore must exceed the shaft diameter for an oil film.'],
    clearance:['直径间隙须小于轴径，流体油膜须有正间隙。','Diametral clearance must be below the diameter. A fluid film needs a positive gap.'],
    distinct:['轴和配件需要不同工件。','Choose distinct parts for journal and housing.'],
    supports:['三个支承从左至右至少相距总长的 2%。','Order supports left to right with at least 2% of the length between them.'],
    stations:['支点过于接近截面边界或分段过多，调整支座位置或选择较简单的轴。','A support lies too close to a step or there are too many sections. Shift the support or simplify the shaft.'],
    ratio:['长径比超出模型，改选轴颈或套筒。','Length ratio outside this model. Select another journal or sleeve.'],
    conditioning:['静力平衡误差过大。请缩短细长段或调整支承。','Equilibrium error is excessive. Shorten the slender span or move supports.']
  };
  return Object.hasOwn(dict,key)?t(...dict[key]):t('请检查尺寸、范围及约束。','Check dimensions, ranges and constraints.')+' · '+key;
}
export function subset(x,keys){return Object.fromEntries(keys.map(k=>[k,x[k]]))}
export function saved(state,key,defaults){
  const source=state[key];
  return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,source&&Object.hasOwn(source,k)?source[k]:v]));
}
export function panel(parent,ctx,x){
  const {t}=ctx,fields=new Map();
  const alert=el(parent,'p',null,'sea-warn');alert.setAttribute('role','alert');
  const box=el(parent,'div',null,'sea-fields');
  const controls={alert,box,fields,change:()=>{},before:()=>{}};
  function commit(input){
    if(input.type==='number'&&!input.value){input.setAttribute('aria-invalid','true');return}
    controls.before();
    const update={...x};
    for(const [key,item] of fields){
      if(item.disabled)continue;
      item.removeAttribute('aria-invalid');
      if(item.type==='number'){
        if(!item.validity.valid||!Number.isFinite(item.valueAsNumber)){
          item.setAttribute('aria-invalid','true');
          alert.textContent=t('请输入范围内的数值。','Enter a value in range.')+' '+item.min+' – '+item.max;
          return;
        }
        update[key]=item.valueAsNumber;
      }else update[key]=item.value;
    }
    try{controls.change(update,input.dataset.marine);alert.textContent=''}
    catch(e){
      alert.textContent=message(t,e)+' '+t('保留上次有效结果。','Last valid result retained.');
      input.setAttribute('aria-invalid','true');
    }
  }
  controls.add=(key,title,min,max,step='any',where=box)=>{
    const label=el(where,'label',title);
    const v=el(label,Array.isArray(min)?'select':'input');v.dataset.marine=key;
    if(Array.isArray(min)){
      for(const [value,name] of min)v.add(new Option(name,value));
      v.onchange=()=>commit(v);
    }else{
      v.type='number';v.min=min;v.max=max;v.step=step;
      v.oninput=()=>commit(v);v.onchange=()=>{if(!v.value)controls.restore()};
    }
    v.value=x[key];fields.set(key,v);
    return v;
  };
  controls.restore=()=>{
    for(const [key,v] of fields){if(!v.disabled)v.value=x[key];v.removeAttribute('aria-invalid')}
    alert.textContent='';
  };
  controls.extra=title=>el(fold(parent,title),'div',null,'sea-fields');
  controls.attempt=fn=>{
    try{fn();controls.restore()}catch(e){alert.textContent=message(t,e)}
  };
  return controls;
}
export function metrics(root,rows,base=null,compare='Δ'){
  const dl=el(root,'dl',null,'sea-metrics'),all={};
  for(const [key,label,value,unit='',precision=3] of rows){
    const item=el(dl,'div');
    el(item,'dt',label);
    const node=el(item,'dd');
    const v=el(node,'span',typeof value==='string'?value:fmt(value,precision));
    v.dataset.marineValue=key;all[key]=v;
    if(unit)el(node,'small',' '+unit);
    if(base&&Number.isFinite(base[key])&&Number.isFinite(value))
      el(node,'small',' '+compare+' '+fmt(value-base[key],precision),'sea-delta');
  }
  return all;
}
export function snapshot(ctx,name,current,outputs,units,scope,level='L2',source=null){
  const inputs=structuredClone(current);
  ctx.record({title:name,inputs,outputs,units,level,scope,source});
}
export function results(ctx,root,title,x,y,rows,scope,level='L2',source=null,key='comparison',detail=null,split=rows.length){
  const {t}=ctx,before=ctx.state[key];
  const safe=before&&typeof before==='object'&&before.outputs&&typeof before.outputs==='object'&&typeof before.label==='string';
  const outputs=Object.fromEntries(rows.map(([id,,v])=>[id,v]));
  const units=Object.fromEntries(rows.map(([id,,,u])=>[id,u??'1']));
  const draw=()=>{
    const saved=ctx.state[key];
    const base=saved&&typeof saved==='object'?saved.outputs:null;
    root.replaceChildren();
    metrics(root,rows.slice(0,split),base);
    if(detail){detail.querySelector('dl')?.remove();metrics(detail,rows.slice(split),base)}
    const r=el(root,'div',null,'sea-row');
    const save=btn(r,'marine-compare',t('记下本次结果','Set comparison'),()=>{
      const [k,,v,u]=rows[0];
      ctx.state[key]={outputs,label:k+' '+(Number.isFinite(v)?fmt(v):v)+' '+(u??''),inputs:structuredClone(x)};
      draw();root.querySelector('[data-action=marine-compare]').focus({preventScroll:true});
    });
    if(base&&typeof saved.label==='string'){
      btn(r,'marine-clear',t('清除比较','Clear comparison'),()=>{
        delete ctx.state[key];draw();root.querySelector('[data-action=marine-compare]').focus({preventScroll:true});
      });
      el(r,'small',t('Δ 为当前值减基准值','Δ is current minus reference')+' · '+saved.label.slice(0,64));
    }
    return save;
  };
  if(!safe)delete ctx.state[key];
  draw();snapshot(ctx,title,x,outputs,units,scope,level,source);
}
export function range(parent,label,min,max,step,value,oninput,key){
  const row=el(parent,'label',null,'sea-range');
  el(row,'span',label);
  const v=el(row,'input');v.type='range';v.min=min;v.max=max;v.step=step;v.value=value;
  v.dataset.marineRange=key;
  const out=el(row,'span',fmt(+value));v.oninput=()=>{out.textContent=fmt(v.valueAsNumber);oninput(v.valueAsNumber)};
  return {input:v,set:x=>{v.value=x;out.textContent=fmt(x)}};
}
function tick(x){
  return Math.abs(x)>9999?x.toExponential(1):fmt(x,Math.abs(x)<1?3:2);
}
// A chart owns its live pointer and pinned cursor. Native range controls
// provide the same channel for keyboard, touch and screen reader users.
export function chart(parent,ctx,{name,title,unit='',curves,xLabel='',xUnit='',domain,extent,mark,onpick,guide=true}){
  const {t}=ctx;
  const outer=el(parent,'figure',null,'sea-chart');outer.dataset.marineChart=name;
  const head=el(outer,'figcaption');el(head,'strong',title+(unit?' · '+unit:''));
  if(xLabel)el(head,'small',xLabel+(xUnit?' · '+xUnit:''));
  const values=curves.flatMap(c=>c.data.filter(p=>p.every(Number.isFinite)));
  if(!values.length){el(outer,'p',t('无有效曲线','No valid curve'));return {mark:()=>{}}}
  const [xmin,xmax]=domain??[Math.min(...values.map(p=>p[0])),Math.max(...values.map(p=>p[0]))];
  const [ymin,ymax]=extent??[Math.min(0,...values.map(p=>p[1])),Math.max(0,...values.map(p=>p[1]))];
  const x=q=>66+364*(q-xmin)/(xmax-xmin||1),y=q=>176-155*(q-ymin)/(ymax-ymin||1);
  const s=scene(outer,462,211,title);
  for(let k=0;k<=4;k++){
    const v=ymin+(ymax-ymin)*k/4;
    if(!k||ymax!==ymin){
      line(s,66,y(v),430,y(v),'#ccd4cc');text(s,60,y(v)+4,tick(v),'end',dark,14);
    }
    const a=xmin+(xmax-xmin)*k/4;
    if(!k||xmax!==xmin)text(s,x(a),197,tick(a),'middle',dark,14);
  }
  line(s,66,20,66,176);line(s,66,y(0),430,y(0),dark,1.1);
  const keys=el(outer,'div',null,'sea-keys');
  curves.forEach(({label,data,color,dash},index)=>{
    let d='',next='M';
    for(const [u,v] of data){
      if(!Number.isFinite(v)||!Number.isFinite(u)){next='M';continue}
      d+=next+x(u).toFixed(2)+' '+y(v).toFixed(2);next='L';
    }
    const ink=color??colors[index%colors.length];
    const l=path(s,d,ink,2.4,'none',dash??(index%2?'7 3':undefined));svg(l,'title',{},label);
    if(curves.length>1){
      const k=el(keys,'span',label);
      k.style.borderColor=ink;k.style.borderLeftStyle=index%2?'dashed':'solid';
      k.onpointerenter=()=>l.setAttribute('stroke-width',4);k.onpointerleave=()=>l.setAttribute('stroke-width',2.4);
    }
  });
  const marker=line(s,0,16,0,177,'#ae5420',1.8,'4 3');
  const pos=v=>{
    marker.setAttribute('visibility',Number.isFinite(v)&&v>=xmin&&v<=xmax?'visible':'hidden');
    if(Number.isFinite(v))attrs(marker,{x1:x(v),x2:x(v)});
  };
  pos(mark);
  const probe=line(s,0,16,0,177,'#284c40',1);
  const points=curves.map((c,i)=>circle(s,0,0,4,'#fff',c.color??colors[i%colors.length],1.8));
  const read=el(outer,'div',null,'sea-probe');
  const input=el(read,'input');input.type='range';input.min=0;
  const samples=curves[0].data.filter(q=>q.every(Number.isFinite));
  if(!samples.length)return {mark:pos};
  input.max=samples.length-1;input.step=1;input.setAttribute('aria-label',title+' · '+xLabel);
  const out=el(read,'span');let fixed;
  const nearest=(a,q)=>a.reduce((j,v,i)=>Math.abs(v[0]-q)<Math.abs(a[j][0]-q)?i:j,0);
  const show=(i,pin=false)=>{
    const a=samples[i][0];attrs(probe,{x1:x(a),x2:x(a)});
    input.value=i;
    const labels=[];
    curves.forEach(({data},j)=>{
      const [u,b]=data[nearest(data,a)];
      if(Number.isFinite(b))attrs(points[j],{cx:x(u),cy:y(b),visibility:'visible'});
      else points[j].setAttribute('visibility','hidden');
      labels.push(fmt(b,4));
    });
    out.textContent=fmt(a,3)+' '+xUnit+' → '+labels.join(' / ')+' '+unit;
    input.setAttribute('aria-valuetext',out.textContent);
    if(pin){fixed=i;onpick?.(a,i)}
  };
  input.oninput=()=>show(input.valueAsNumber,true);
  const where=e=>nearest(samples,xmin+clamp((point(s,e)[0]-66)/364,0,1)*(xmax-xmin));
  s.onpointermove=e=>show(where(e));s.onpointerleave=()=>show(fixed);
  s.onclick=e=>show(where(e),true);s.style.cursor='crosshair';
  fixed=Number.isFinite(mark)?nearest(samples,mark):Math.floor(samples.length/2);
  show(fixed);
  if(!guide){read.hidden=true;for(const v of [probe,...points])v.style.visibility='hidden'}
  return {mark:pos,select:q=>{fixed=nearest(samples,q);show(fixed)},svg:s};
}
export function bindInfo(ctx,a,b){
  return {projectId:ctx.project.id,partId:a.id,revision:a.revision,sleeveId:b?.id??null,sleeveRevision:b?.revision??null};
}
export function currentSource(ctx,s){
  if(!s||typeof s!=='object'||!ctx.part)return false;
  const live=bindInfo(ctx,ctx.part,ctx.sleeve);
  return Object.keys(live).every(k=>live[k]===s[k]);
}
