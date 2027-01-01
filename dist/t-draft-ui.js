// Shared DOM helpers. Operation data always enters the document as text.
import {number,check} from './t-draft-engine.js';
import {fmt} from './t-draft-paper.js';

export function el(parent,tag,text='',className=''){
  const n=document.createElement(tag);
  if(text!==''&&text!=null)n.textContent=text;
  if(className)n.className=className;
  parent.append(n);return n;
}
export const row=p=>el(p,'div','','dr-row');
export function tag(node,key){node.dataset.draft=key;return node}
export function button(p,key,title,fn,primary=false){
  const b=tag(el(p,'button',title,primary?'tech-main':''),key);
  b.type='button';b.onclick=fn;return b;
}
export function link(p,href,title){
  const a=el(p,'a',title);a.href=href;
  if(href.startsWith('https:')){a.target='_blank';a.rel='noopener'}
  return a;
}
export function fold(p,title,open=false){
  const d=el(p,'details');el(d,'summary',title);d.open=open;return d;
}
export function note(p,text){return el(p,'p',text,'dr-note')}
export function select(p,key,title,options,value,change){
  const label=el(p,'label',title),f=tag(el(label,'select'),key);
  for(const [id,text] of options)f.add(new Option(text,id));
  f.value=String(value);
  f.onchange=()=>change(f.value,f);
  return f;
}
export function checkbox(p,key,title,checked,change){
  const l=el(p,'label','','dr-check');
  const f=tag(el(l,'input'),key);f.type='checkbox';f.checked=checked;
  el(l,'span',title);f.onchange=()=>change(f.checked,f);return f;
}
export function input(p,key,title,value,min,max,change,step='any',range=false){
  const l=el(p,'label',title),f=tag(el(l,'input'),key);
  f.type=range?'range':'number';f.required=!range;Object.assign(f,{min,max,step,value});
  f.addEventListener('input',()=>{
    if(!Number.isFinite(f.valueAsNumber)||!f.validity.valid){
      f.setAttribute('aria-invalid','true');return;
    }
    f.removeAttribute('aria-invalid');change(f.valueAsNumber,f);
  });
  return f;
}
export function tabs(host,ctx,areas){
  const group=el(host,'nav','','dr-tabs');
  group.setAttribute('aria-label',ctx.t('切换实验','Switch experiment'));
  const key=areas.some(a=>a[0]===ctx.sub)?ctx.sub:areas[0][0];
  for(const [v,zh,en] of areas){
    const a=link(group,'#'+ctx.key+(v?'/'+v:''),ctx.t(zh,en));
    if(v===key)a.setAttribute('aria-current','page');
  }
  const compact=tag(el(host,'select','','dr-tabs-compact'),'activity');
  compact.setAttribute('aria-label',ctx.t('切换实验','Switch experiment'));
  for(const [v,zh,en] of areas)compact.add(new Option(ctx.t(zh,en),v));
  compact.value=key;
  compact.onchange=()=>ctx.go(ctx.key+(compact.value?'/'+compact.value:''));
  return key;
}
export function table(p,titles,rows){
  const sc=el(p,'div','','t-scroll');
  const tb=el(sc,'table'),head=el(el(tb,'thead'),'tr');
  for(const text of titles)el(head,'th',text).scope='col';
  const body=el(tb,'tbody');
  for(const row of rows){
    const tr=el(body,'tr');
    for(const [j,value] of row.entries()){
      const cell=el(tr,j?'td':'th',value);
      if(!j)cell.scope='row';
    }
  }
  return tb;
}
export function svg(p,w,h,title){
  const n=draw(p,'svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':title});
  n.classList.add('dr-svg');return n;
}
export function draw(parent,tag,attrs={},text){
  const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,v] of Object.entries(attrs))n.setAttribute(key,v);
  if(text!=null)n.textContent=text;
  parent.append(n);return n;
}
export const path=(p,d,style={})=>draw(p,'path',{d,fill:'none',stroke:'currentColor',...style});
export const line=(p,x1,y1,x2,y2,style={})=>draw(p,'line',{x1,y1,x2,y2,stroke:'currentColor',...style});
export const text=(p,x,y,label,extra={})=>draw(p,'text',{x,y,'text-anchor':'middle',...extra},label);
export const points=(list,close=false)=>list.map(([x,y],i)=>(i?'L':'M')+fmt(x,4)+' '+fmt(y,4)).join(' ')+(close?' Z':'');
export function local(svg,ev){
  return new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
}
export function drill(p,t,id,lab,text=''){
  const note=el(p,'p','','dr-note');
  if(text)note.append(text+' ');
  link(note,'#read/draft-'+id,t('读原理和例题','Read the worked example'));
  if(lab){note.append(' · ');link(note,'#'+lab,t('关联实验','Related lab'))}
}
// Restore plain numbers only. Bad imported states cannot select an arbitrary
// property, inject an option, or increase mesh, profile or table sizes.
export function defaults(saved,base){
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return {...base};
  return Object.fromEntries(Object.entries(base).map(([key,fallback])=>{
    const v=saved[key];
    return [key,typeof v===typeof fallback&&(typeof v==='string'?v.length<=100:typeof v==='number'?Number.isFinite(v):typeof v==='boolean')?v:fallback];
  }));
}
export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
export function status(p,ok,text){
  p.classList.toggle('dr-danger',!ok);p.textContent=text;
}
export function alertArea(p){
  const a=tag(el(p,'p','','dr-error'),'error');a.setAttribute('role','alert');return a;
}
const reasons={
 ambiguous:['只有轮廓时解不唯一，请先选择一种候选结构。','An outline is ambiguous. Select a candidate construction first.'],
 closure:['给定总长与各段之和不符。','The stated overall does not match the sum of the segments.'],
 band:['上偏差要大于下偏差，最小尺寸应为正。','The upper deviation must exceed the lower one. Sizes must stay positive.'],
 limits:['请检查极限尺寸的大小关系。','Check the order of the limits.'],
 modifier:['当前体系和要素仅支持无修饰符的教学检验。','Use no modifier for this feature or convention in this inspection.'],
 frame:['检查公差框格中的要素和基准。','Check the feature and datum in the tolerance frame.'],
 stale:['工件或版本已变，请重新选取。旧数据不参与检验。','The workpiece or its revision changed. Select it again before inspection.'],
 round:['请选择圆轴和带通孔的轴套，避开键槽和非回转件。','Choose a round shaft and a through-bored sleeve without keyways or prismatic features.'],
 bore:['轴套必须在整个重合段有孔。','The sleeve needs a bore throughout the overlap.'],
 overlap:['没有有效轴向重合，请减小偏移。','There is no effective overlap. Reduce the offset.'],
 profile:['本页接受同轴回转件。带键槽、偏心孔、齿形或棱柱的零件不能由这些视图唯一重构。','Use coaxial turned shapes here. These views cannot reconstruct slots, eccentric holes, teeth or prismatic parts.'],
 segments:['需要 1 至 20 段，每段长度和外径均为正。','Use 1 to 20 sections with positive length and outer diameters.'],
 paper:['图形超出可印区域。请选择自动比例或更大图幅。','The figure exceeds the plotting area. Use automatic scale or a larger sheet.'],
 step:['只在 18 < D ≤ 30 mm 启用这三个标准宽度。','The three checked widths apply only at 18 < D ≤ 30 mm.'],
 chain:['检查环的方向、极限尺寸和实际长度。','Check signs, limits and actual member lengths.'],
 sample:['请输入 2 至 50 个测量值。','Enter 2 to 50 readings.'],
 mate:['请先在页首选择另一个带孔工件。','Select a separate bored workpiece above.'],
 invalid:['数据无效。请纠正标红的输入。','Invalid input. Correct the highlighted field.'],
 'geometry/wall':['内径必须小于同一位置的外径。','The bore must be smaller than the outside diameter at the same station.'],
 'geometry/disconnected':['相邻段材料须有重叠，不能只在边缘相接。','Adjacent sections must share material across the joint.'],
 'geometry/coverage':['长度须为正且各段连续。','Use positive lengths with no gaps.']
};
export function explain(error,t){
  const pair=reasons[error?.message];
  return Array.isArray(pair)?t(...pair):t('数值超出教学范围，请检查输入和单位。','A value is outside the model range. Check inputs and units.');
}
export function guarded(area,ctx,fn,fail){
  return (...args)=>{
    try{area.textContent='';return fn(...args)}
    catch(error){
      if(!(error instanceof RangeError))throw error;
      area.textContent=explain(error,ctx.t);
      if(fail)fail(error);
      return null;
    }
  };
}
export function validateRef(ref){
  if(ref==null)return null;
  check(['id','name','project'].every(k=>typeof ref[k]==='string'&&ref[k].length<=120)&&Number.isSafeInteger(ref.revision),'stale');
  number(ref.revision,0,Number.MAX_SAFE_INTEGER);
  const {project,id,revision,name}=ref;return {project,id,revision,name};
}
