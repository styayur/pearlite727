export const ns='http://www.w3.org/2000/svg';
export const ink='#243e35',green='#1a6352',rust='#954425',blue='#315878',line='#b7c8bf';
export function fmt(x,n=5){
  if(typeof x!=='number'||!Number.isFinite(x))return '—';
  const y=Math.abs(x);
  if(y<1e-14)return '0';
  return y<1e-4||y>=1e6?x.toExponential(n-1):String(+x.toPrecision(n));
}
export function el(host,tag,text,cls){
  const e=document.createElement(tag);
  if(text!==undefined&&text!==null)e.textContent=String(text);
  if(cls)e.className=cls;
  host.append(e);return e;
}
export function button(host,key,label,run){
  const b=el(host,'button',label);b.type='button';b.dataset.mech=key;b.onclick=run;
  return b;
}
export function link(host,text,to){
  const a=el(host,'a',text);a.href=to;return a;
}
export function details(host,title){
  const d=el(host,'details');el(d,'summary',title);return d;
}
export function select(host,key,title,opts,current,on){
  const label=el(host,'label',title);
  const e=el(label,'select');
  for(const [v,name] of opts)e.add(new Option(name,v));
  e.value=String(current);e.dataset.mech=key;
  e.onchange=()=>on(e.value);
  return e;
}
export function edit(host,key,title,num,on,unit='',range){
  const label=el(host,'label');
  el(label,'span',title+(unit?' · '+unit:''));
  const e=el(label,'input');e.type=range?'range':'number';
  e.dataset.mech=key;
  if(range)Object.assign(e,{min:range[0],max:range[1],step:range[2]??1});
  else e.step='any';
  e.value=String(num);
  e.oninput=()=>on(e.valueAsNumber);
  return e;
}
export function grid(host,labels,rows){
  const wrap=el(host,'div',null,'t-scroll');
  const table=el(wrap,'table'),head=table.createTHead().insertRow(),body=table.createTBody();
  labels.forEach(s=>{el(head,'th',s).scope='col'});
  for(const values of rows){
    const row=body.insertRow();
    values.forEach((x,i)=>{
      const cell=el(row,i===0?'th':'td',typeof x==='number'?fmt(x,6):x);
      if(!i)cell.scope='row';
    });
  }
  if(wrap.scrollWidth>wrap.clientWidth)wrap.tabIndex=0;
  return wrap;
}
export function reading(host,title,x,unit=''){
  const e=el(host,'div');
  el(e,'small',title);el(e,'strong',(typeof x==='number'?fmt(x,6):x)+(unit?' '+unit:''));
}
export function matrix(host,name,A){
  const wrap=el(host,'div',null,'me-matrix');
  el(wrap,'strong',name);
  const table=el(el(wrap,'div',null,'t-scroll'),'table');
  for(const row of A){
    const tr=table.insertRow();
    for(const v of row){
      const td=el(tr,'td',fmt(v,5));td.title=String(v);
    }
  }
  return wrap;
}
export function svg(host,tag,attrs={},text){
  const e=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  if(text!=null)e.textContent=text;
  host.append(e);return e;
}
export function picture(host,w,h,label){
  const s=svg(host,'svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':label,class:'me-scene'});
  svg(s,'title',{},label);
  return s;
}
export const path=(s,d,color=ink,width=1.6,extra={})=>svg(s,'path',{d,fill:'none',stroke:color,'stroke-width':width,...extra});
export const graph=(s,points,color=ink,width=1.6,extra={})=>path(s,'M'+points.map(p=>p.join(' ')).join('L'),color,width,extra);
export const label=(s,x,y,text,color=ink,anchor='middle',size=15)=>svg(s,'text',{x,y,fill:color,'text-anchor':anchor,'font-size':size},text);
export const circle=(s,x,y,r,fill=green,stroke='none')=>svg(s,'circle',{cx:x,cy:y,r,fill,stroke});
export function arrow(s,x,y,u,v,color=rust,w=2){
  const dx=u-x,dy=v-y,l=Math.hypot(dx,dy);
  if(l<1e-8)return;
  const a=dx/l*Math.min(l*.45,9),b=dy/l*Math.min(l*.45,9);
  path(s,'M'+x+' '+y+' L'+u+' '+v,color,w);
  svg(s,'polygon',{points:[[u,v],[u-a-.42*b,v-b+.42*a],[u-a+.42*b,v-b-.42*a]].join(' '),fill:color});
}
export function support(s,x,y,type='pin'){
  if(type==='clamp'){
    path(s,'M'+x+' '+(y-26)+'v52',ink,3);
    for(let i=-22;i<26;i+=8)path(s,'M'+x+' '+(y+i)+'l-8 7',ink,1);
    return;
  }
  path(s,'M'+x+' '+y+'l-12 18h24Z',ink,1.7,{fill:'#ebf1e9'});
  if(type==='roller')for(const d of [-7,7])circle(s,x+d,y+22,3,'white',ink);
  path(s,'M'+(x-16)+' '+(y+(type==='roller'?26:20))+'h32',ink,1.5);
}
export function axes(s,x,y,a='x',b='y'){
  arrow(s,x,y,x+32,y,green,1.3);arrow(s,x,y,x,y-30,green,1.3);
  label(s,x+39,y+5,a,green);label(s,x,y-36,b,green);
}
export function mouse(svg,event){
  const m=svg.getScreenCTM();
  return m?new DOMPoint(event.clientX,event.clientY).matrixTransform(m.inverse()):null;
}
export function reportError(t,error){
  const what=String(error.message).split('/')[1];
  const dict={
    singular:['矩阵奇异或约束不足。请限制刚体移动及转动，检查支座和刚度。','Singular or underconstrained. Restrain rigid motion and check supports and stiffness.'],
    triangle:['单元翻转、退化或过细。请检查长宽比和圆孔半径。','Inverted, collapsed or slender triangle. Check aspect ratio and hole radius.'],
    conflict:['同一自由度的约束冲突。','Conflicting constraints on one degree of freedom.'],
    residual:['残差过大。请检查量级、网格和约束。','Residual too large. Inspect scale, mesh and constraints.'],
    iterations:['迭代未收敛。请降低材料或单元的长宽比，改用带状直接法。','No convergence. Reduce stiffness contrast or element aspect ratio, or try band factorization.'],
    budget:['超出矩阵预算。请降低网格密度或选择自动求解。','Matrix budget exceeded. Coarsen the mesh or choose Auto.'],
    count:['单元或模态数量越界。请恢复建议的划分。','Element or mode count is out of range. Restore the suggested mesh.'],
    resolution:['振型欠分辨。请加密网格，使单元数超过弯曲阶次。','Unresolved mode. Use more elements than the bending order.'],
    temperature:['节点温度低于绝对零度。请检查热流方向、量级、边界和时间步长。','A node fell below absolute zero. Check flux sign, magnitude, boundary data and time step.'],
    even:['两段划分要求偶数个单元。','Two regions need an even number of elements.'],
    four:['支座和载荷需落在节点，请使用 4 的倍数。','Use a multiple of four so supports and loads lie on nodes.'],
    notch:['缺口边界需与节点对齐。网格层数取 4 的倍数。','Use a multiple of four to align the notch with mesh nodes.'],
    fit:['过盈示例限开口薄片轴向自由、外压为零。','The fit model needs axially free ends and zero external pressure.'],
    torsion:['矩形扭转需翘曲解。请把扭矩改为 0，或选圆截面。','Rectangular torsion needs a warping solution. Set torque to zero or use a circular section.'],
    report:['请选择实验台导出的应变花、三点弯曲或扭转 JSON 报告及有效行。','Select a valid row of a Research rosette, bending or torsion JSON report.'],
    geometry:['当前形状不适合该简化。请选取等截面直杆、圆套或长方体。','This idealization needs a prismatic bar, round sleeve or plain block.'],
    worker:['计算线程未能启动。请从本地 HTTP 站打开并重试。','Cannot start the calculation worker. Serve the package over local HTTP and retry.']
  };
  if(Object.hasOwn(dict,what))return t(...dict[what]);
  if(String(error.message).includes('θ'))return t('三个栅向必须相互独立。','Use three independent gauge directions.');
  return t('请检查输入。几何、刚度与材料常数须在允许范围，所有数值须有限。','Check dimensions, stiffness and material bounds. All values must be finite.');
}
export function partInputs(part,kind){
  const g=part.actual;
  function reject(){throw new RangeError('fem/geometry')}
  if(!g||g.sections.length!==1||g.gear||g.holes||g.keyway||g.relief)reject();
  const {d0:D,d1,b0:d,b1}=g.sections[0];
  if(D!==d1||d!==b1)reject();
  const width=g.block?.width,height=g.block?.height;
  const L=g.length,A=g.block?width*height:Math.PI/4*(D**2-d**2);
  const I=g.block?width*height**3/12:Math.PI/64*(D**4-d**4);
  const alpha=part.material.alpha,rho=part.material.density*1000;
  if(kind==='stress')return g.block?{case:'shaft',section:'rectangle',L,width,height,T:0,alpha}:
    {case:'shaft',section:'round',L,D,d,alpha};
  if(kind==='plate'){
    if(!g.block)reject();
    return {L,H:width,t:height,shape:'plain'};
  }
  if(kind==='tube'){
    if(g.block||!d)reject();
    return {a:d/2,b:D/2,alpha};
  }
  return {bar:{L,A,A2:A,alpha,alpha2:alpha},heat:{L,A,rho,rho2:rho},
    beam:{L,I},mode:{L,I,A,rho}}[kind];
}
export function partSource(part,kind,params,source){
  if(!part||source?.id!==part.id||source.revision!==part.revision)return null;
  try{
    const original=partInputs(part,kind);
    if(Object.keys(original).every(k=>params[k]===original[k]))return {id:part.id,name:part.name,revision:part.revision};
  }catch{
    // An older or incompatible shape cannot attest to these inputs.
  }
  return null;
}
