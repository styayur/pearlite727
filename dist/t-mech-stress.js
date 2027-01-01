import {tensor,cases,fromReport,stressDefaults} from './t-mech-tensor.js';
import {dot} from './t-mech-linear.js';
import {el,link,fmt,button,select,edit,details,reading,grid,matrix,picture,path,graph,svg,label,circle,arrow,
  support,green,rust,line,blue,ink,partInputs,partSource,reportError} from './t-mech-ui.js';

const titles={stress:['平面应力','Plane stress'],strain:['平面应变','Plane strain'],spatial:['三维应力','3D stress'],
  prescribed:['给定三维应变','3D strain input'],thermal:['热约束','Thermal restraint'],rosette:['应变花','Rosette'],shaft:['弯扭组合','Combined loads']};
const labels={
  xx:'σx',yy:'σy',zz:'σz',xy:'τxy',xz:'τxz',yz:'τyz',ax:'εx',ay:'εy',az:'εz',gxy:'γxy',gxz:'γxz',gyz:'γyz',
  theta:['法线方位 θ','Normal azimuth θ'],phi:['法线仰角 φ','Normal elevation φ'],nu:['泊松比 ν','Poisson ratio ν'],E:['弹性模量 E','Modulus E'],yield:['屈服强度','Yield stress'],
  a:['栅 A','Gauge A'],b:['栅 B','Gauge B'],c:['栅 C','Gauge C'],angleA:'θA',angleB:'θB',angleC:'θC',
  alpha:['膨胀系数 α','Expansion α'],dT:['温升 ΔT','Rise ΔT'],L:['长度','Length'],D:['外径','Outer diameter'],d:['内径','Bore'],
  width:['宽 b','Width b'],height:['高 h','Depth h'],T:['扭矩 T','Torque T'],F:['端力 Fy','Tip force Fy'],N:['轴力','Axial load'],
  position:['截面位置','Section x/L'],fibre:['纤维角','Fibre angle']
};
function unit(k){
  if(['ax','ay','az','gxy','gxz','gyz','a','b','c'].includes(k))return 'µε';
  if(['L','D','d','width','height'].includes(k))return 'mm';
  if(k.startsWith('angle')||['theta','phi','fibre'].includes(k))return '°';
  return ({F:'N',N:'N',T:'N·m',dT:'K',alpha:'1/K',position:'x/L',nu:'1'})[k]??'MPa';
}
const times=(v,s)=>v.map(z=>z*s);
const face=(a,s)=>[0,1,2].map(i=>a===i?s:0);
const names=['x','y','z'];
function cube(root,r,t,azimuth){
  const s=picture(root,394,334,t('三维应力微元与真实平面截交线','Stress element with geometric plane intersection'));
  const a=azimuth*Math.PI/180,b=.44;
  const U=[Math.cos(a),-Math.sin(a),0],V=[-Math.sin(a)*Math.sin(b),-Math.cos(a)*Math.sin(b),Math.cos(b)];
  const depth=[Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b)];
  const project=(p,x=192,y=166,scale=74)=>[x+scale*dot(p,U),y-scale*dot(p,V)];
  const cuts=[],facets=[];
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    const corners=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([u,v])=>{
      const p=face(axis,sign);p[(axis+1)%3]=u;p[(axis+2)%3]=v;return p;
    });
    facets.push({corners,z:depth[axis]*sign});
    corners.forEach((p,k)=>{
      const q=corners[(k+1)%4],x=dot(r.triad[0],p),y=dot(r.triad[0],q);
      if(Math.abs(x)<1e-10)cuts.push(p);
      if(x*y<-1e-19)cuts.push(p.map((v,i)=>v+x/(x-y)*(q[i]-v)));
    });
  }
  facets.sort((a,b)=>a.z-b.z);
  for(const f of facets){
    svg(s,'polygon',{points:f.corners.map(p=>project(p)).join(' '),fill:f.z<0?'none':'#cbded1',
      'fill-opacity':.32,stroke:f.z>=0?ink:line,'stroke-width':1.25,'stroke-dasharray':f.z>=0?'none':'5 4'});
  }
  const angle=p=>Math.atan2(dot(p,r.triad[2]),dot(p,r.triad[1]));
  cuts.sort((p,q)=>angle(p)-angle(q));
  svg(s,'polygon',{points:cuts.map(p=>project(p)).join(' '),fill:'#b1cace','fill-opacity':.66,stroke:blue,'stroke-width':2.3});
  if(!r.outputs.repeated)r.principal.forEach(({v},i)=>{
    const u=project(times(v,-1.38)),w=project(times(v,1.38));
    graph(s,[u,w],green,1.3,{'stroke-dasharray':'4 3'});
    label(s,w[0]+6,w[1]-5,'p'+(i+1),green,'start',14);
  });
  const n=project(times(r.triad[0],1.84)),origin=project([0,0,0]);
  arrow(s,...origin,...n,blue,2.3);label(s,n[0]-5,n[1]-7,'n',blue);
  const max=Math.max(...r.outputs.values.map(Math.abs));
  if(max){
    const v=project(times(r.traction,1.53/max));
    arrow(s,...origin,...v,rust,3);
    label(s,v[0]+8,v[1]+16,'t',rust,'start');
  }
  circle(s,...origin,3,ink);
  for(let i=0;i<3;i++){
    const v=project(face(i,1),56,290,35),q=project(face(i,1),56,290,47);
    arrow(s,56,290,...v,ink,1.5);label(s,q[0],q[1]+4,names[i],ink);
  }
}
function mohr(root,r,t){
  const s=picture(root,388,334,t('三个莫尔圆与选中平面的法向和剪应力','Three Mohr circles and the traction on the selected cut'));
  const p=r.outputs.values,lo=Math.min(0,p[2]),hi=Math.max(0,p[0]),w=(hi-lo)||1;
  const x=v=>194+255*(v-(lo+hi)/2)/w,y=v=>163-255*v/w;
  arrow(s,28,163,360,163,ink,1.3);
  arrow(s,x(0),310,x(0),18,ink,1.3);
  label(s,366,182,'σ',ink);label(s,x(0)+10,18,'τ',ink);
  for(const [a,b,c] of [[0,2,green],[0,1,blue],[1,2,rust]]){
    const center=(p[a]+p[b])/2,radius=(p[a]-p[b])/2;
    const ring=circle(s,x(center),163,radius*255/w,'none',c);
    ring.setAttribute('stroke-width',1.8);
    circle(s,x(center),163,2.3,c);
  }
  const q=x(r.outputs.normal);
  const signed=Math.abs(r.local[0][2])<1e-8?r.local[0][1]:r.outputs.shear;
  graph(s,[[q,163],[q,y(signed)]],rust,1.6,{'stroke-dasharray':'5 3'});
  circle(s,q,y(signed),5.3,rust,'white');
  for(let i=0;i<p.length;i++){
    circle(s,x(p[i]),163,3.5,ink);
    label(s,x(p[i]),i===1?150:185,'σ'+(i+1),ink);
  }
  label(s,194,324,'σ, τ  /  MPa');
}
function position(root,p,q,t){
  const h=picture(root,650,112,t('悬臂工件与选定表面纤维','Cantilever with selected surface fibre'));
  const x=55+355*p.position;
  svg(h,'rect',{x:55,y:36,width:355,height:31,fill:'#d9e4db',stroke:green});
  support(h,55,51,'clamp');path(h,'M'+x+' 21V81',rust,2.5);
  if(p.F)arrow(h,410,p.F<0?4:101,410,p.F<0?36:67,rust);
  if(p.N)arrow(h,410,51,410+Math.sign(p.N)*42,51,blue);
  label(h,225,98,'x = '+fmt(q.x)+' mm');
  if(p.section==='round'){
    circle(h,558,52,39,'#d9e4db',green);if(p.d)circle(h,558,52,39*p.d/p.D,'#fff',green);
    circle(h,558+78*q.z/p.D,52-78*q.y/p.D,4.5,rust);
    if(p.T){
      const d=Math.sign(p.T);
      path(h,'M558 6a46 46 0 0 '+(d>0?1:0)+' '+(46*d)+' 46',rust,1.8);
      arrow(h,604-(d<0?92:0),52,558+44*d,63,rust);
    }
  }else{
    svg(h,'rect',{x:519,y:13,width:78,height:78,fill:'#d9e4db',stroke:green});circle(h,558,13,4.5,rust);
  }
  label(h,558,108,'y ↑    z →');
}
export function mount(host,ctx){
  const {t,state,signal}=ctx;
  host.classList.add('me-lab');
  let p={...stressDefaults},source=null,azimuth=-34;
  for(const [k,v] of Object.entries(p)){
    const x=state.params?.[k];
    if(typeof v==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e12)p[k]=x;
    if(k==='case'&&cases.includes(x))p.case=x;
    if(k==='section'&&x==='rectangle')p.section=x;
  }
  if(cases.includes(ctx.sub))p.case=ctx.sub;
  if(p.case===state.params?.case){
    const {template,index,row}=state.source??{};
    source=partSource(ctx.part,'stress',p,state.source);
    if((p.case==='rosette'&&template==='rosette'||p.case==='stress'&&['bending','torsion'].includes(template))&&
      Number.isSafeInteger(index)&&index>0&&Number.isSafeInteger(row)&&row>=0)source={template,index,row};
  }
  const route=el(host,'div',null,'me-row');
  const model=select(route,'case',t('应力来源','Input'),cases.map(k=>[k,t(...titles[k])]),p.case,v=>{
    p.case=v;source=null;if(v==='thermal'&&!p.dT)p.dT=50;form();
  });
  button(route,'part',t('实际工件','Actual part'),()=>{
    try{
      Object.assign(p,partInputs(ctx.part,'stress'));
      source={id:ctx.part.id,name:ctx.part.name,revision:ctx.part.revision};form();
    }catch(e){warn.textContent=reportError(t,e)}
  });
  button(route,'reset',t('重置','Reset'),()=>{p={...stressDefaults};source=null;form()});
  const anchor=link(route,t('应力变换例题','Worked rotation'),'#read/mech-mohr');anchor.className='me-end';
  const warn=el(host,'p',null,'me-alert');warn.setAttribute('role','status');
  const layout=el(host,'div',null,'me-layout'),main=el(layout,'section'),side=el(layout,'aside');
  const charts=el(main,'div',null,'me-scenes me-plot');
  const caption=el(main,'p',null,'me-note'),rotations=el(main,'div',null,'me-range');
  const outputs=el(main,'div',null,'me-readings');
  const point=el(main,'div'),matrices=el(main,'div',null,'me-matrices'),directions=el(main,'div');
  const formulas=details(main,t('分解与弹性假设','Resolution and elastic assumptions'));
  el(formulas,'p','t = σn,    σₙ = n·t,    τ = t − σₙn\nσ′ = Q σ Qᵀ,    ε = [(1+ν)σ − ν tr(σ)I]/E + αΔT I\nσVM = √[(σ₁−σ₂)² + (σ₂−σ₃)² + (σ₃−σ₁)²] / √2','me-formula');
  el(formulas,'p',t('Q 的行是切面的单位法线 n、方位切向和仰角切向。ε 矩阵显示张量剪应变，工程量 γ = 2ε。平面应变限定 εz = 0，温升也会产生 σz。应变花必须是温度补偿读数。','The rows of Q are the normal, azimuthal tangent and elevation tangent. The strain matrix shows tensor shear, with engineering γ = 2ε. Plane strain sets εz = 0, so heating changes σz. Use temperature-compensated rosette readings.'));
  el(formulas,'p',t('Tresca 看最大主应力差，von Mises 看偏应力第二不变量。比值达到 1 仅提示初始屈服。超过该点需要流动法则与硬化参数，本页不外推塑性应变。','Tresca uses the largest principal difference. Von Mises uses the second deviatoric invariant. A ratio of one denotes initial yield. Plastic flow and hardening data are required beyond it.'));
  link(formulas,t('屈服准则与局限','Yield theory and limits'),'#read/mech-yield');
  const fields=el(side,'div');
  const importBox=details(side,t('读入实验报告','Read Research report'));
  link(importBox,t('打开原始实验与模板','Open Research templates'),'./research.html?lang='+ctx.lang+'#personal');
  el(importBox,'p',t('可导入应变花、扭转或三点弯曲的实验台 JSON 报告。应变花从报告的应变张量重建栅读数，弯扭仅取表面应力。报告不含实物位置时请自行核对。','Import Research JSON for a rosette, torsion or three-point bending. Rosette readings are reconstructed from reported strains. Bending and torsion supply surface stresses only. Verify the specimen location.'));
  const upload=el(el(importBox,'label',t('报告 JSON','Report JSON')),'input');upload.type='file';upload.accept='.json';upload.dataset.mech='upload';
  const row=edit(importBox,'row',t('有效行，起始为 1','Valid row, starting at one'),1,()=>{});
  button(importBox,'read-report',t('读入此行','Use row'),async()=>{
    try{
      const f=upload.files[0];
      if(!f||f.size>16*1024**2)throw Error('fem/report');
      const selected=fromReport(JSON.parse(await f.text()),row.valueAsNumber-1);
      if(signal.aborted)return;
      p={...stressDefaults,...selected.inputs};source=selected.source;form();
    }catch{warn.textContent=reportError(t,Error('fem/report'))}
  });
  el(side,'p',t('L2 · 小变形、各向同性线弹性。拉为正，坐标用右手系。手动材料参数需与实际件复核。','L2 · Small strains and isotropic elasticity. Tension positive in right-handed axes. Check the manual material values against the part.'),'me-note');
  function form(){
    if(p.case==='rosette')p.dT=0;
    if(ctx.page==='stress'&&location.hash.startsWith('#stress/')&&location.hash!=='#stress/'+p.case)
      history.replaceState(history.state,'','#stress/'+p.case);
    model.value=p.case;fields.replaceChildren();rotations.replaceChildren();
    const box=el(fields,'div',null,'me-fields');
    function input(container,k,range){
      const name=typeof labels[k]==='string'?labels[k]:t(...labels[k]);
      const control=edit(container,k,name,p[k],v=>{
        p[k]=v;
        if(source?.id)source=partSource(ctx.part,'stress',p,source);
        else if(!range)source=null;
        render();
      },unit(k),range);
      if(range)control.parentNode.append(el(document.createDocumentFragment(),'output',fmt(p[k])));
    }
    for(const k of ['theta','phi'])input(rotations,k,k==='theta'?[-180,180,1]:[-90,90,1]);
    edit(rotations,'camera',t('观察方位','Camera'),azimuth,v=>{azimuth=v;render()},'°',[-180,180,1]);
    const keys={stress:'xx yy xy',strain:'xx yy xy',spatial:'xx yy zz xy xz yz',prescribed:'ax ay az gxy gxz gyz',
      thermal:'dT alpha',rosette:'a angleA b angleB c angleC',shaft:''};
    if(p.case==='shaft'){
      select(box,'section',t('截面','Section'),[['round',t('圆管或圆棒','Tube or rod')],['rectangle',t('矩形','Rectangular')]],p.section,v=>{
        p.section=v;source=null;if(v==='rectangle')p.T=0;form();
      });
      keys.shaft=p.section==='round'?'L D d F N T':'L width height F N';
      input(rotations,'position',[0,1,.01]);
      if(p.section==='round')input(rotations,'fibre',[-180,180,1]);
    }
    const add=(where,keys)=>keys.split(' ').forEach(k=>input(where,k));
    add(box,keys[p.case]);add(box,'E nu yield');
    if(!['thermal','rosette'].includes(p.case)){
      const a=details(fields,t('热膨胀','Thermal expansion'));
      add(el(a,'div',null,'me-fields'),'alpha dT');
    }
    if(p.case==='shaft')el(fields,'p',t('悬臂根部为 x = 0，正端力向上。纤维角从 +y 向 +z 测量。忽略横向剪切和肩部集中。矩形示例取上边中点。','The root is x = 0. Tip force is positive upwards. Fibre angle runs from +y towards +z. Transverse shear and shoulders are omitted. Rectangles use the top midpoint.'),'me-note');
    if(p.case==='thermal')el(fields,'p',t('仅限制 x 向总伸长，侧向自由。σx = −E α ΔT。','Only axial extension restrained. Sides free. σx = −E α ΔT.'),'me-note');
    render();
  }
  function render(){
    let r;
    try{r=tensor(p)}
    catch(e){warn.textContent=reportError(t,e);main.classList.add('me-stale');return}
    main.classList.remove('me-stale');
    for(const box of [charts,outputs,point,matrices,directions])box.replaceChildren();
    for(const input of rotations.querySelectorAll('input')){
      const out=input.parentNode.querySelector('output');
      if(out)out.textContent=fmt(input.valueAsNumber);
    }
    cube(charts,r,t,azimuth);mohr(charts,r,t);
    const m=r.outputs;
    caption.textContent=t('蓝色是截面法线，红色为牵引向量。圆图纵轴为面内带符号剪应力，有法面外分量时显示合剪应力的大小。','Blue shows the plane normal and red the traction. The circle plot uses signed in-plane shear, or its magnitude when a second shear component is present.');
    warn.textContent=m.maxStrain>10000||m.ratioVM>=1||m.ratioTresca>=1?
      t('应变超过 1% 或达到屈服判据。读数仅作线弹性试算，不能作为塑性预测。','A strain exceeds 1% or a yield criterion is met. Treat this as an elastic trial only.'):'';
    reading(outputs,'σₙ',m.normal,'MPa');reading(outputs,'|τ|',m.shear,'MPa');
    reading(outputs,'von Mises',m.vm,'MPa');reading(outputs,'Tresca',m.tresca,'MPa');
    reading(outputs,'σVM / σY',m.ratioVM);reading(outputs,'(σ₁−σ₃) / σY',m.ratioTresca);
    reading(outputs,t('弹性能密度','Energy density'),m.energy,'MJ/m³');
    reading(outputs,t('静水应力','Mean stress'),m.mean,'MPa');
    if(source)el(point,'p',source.id?source.name+' · r'+source.revision:source.template+' · #'+source.row);
    if(r.point){
      position(point,p,r.point,t);
      el(point,'p','A '+fmt(r.point.A)+' mm² · I '+fmt(r.point.I)+' mm⁴ · J '+fmt(r.point.J)+' mm⁴ · M '+fmt(r.point.m)+' N·mm');
    }
    matrix(matrices,'σ / MPa',r.S);matrix(matrices,'σ′ / MPa',r.local);
    matrix(matrices,'ε / µε',r.strain);matrix(matrices,'ε′ / µε',r.localStrain);
    grid(directions,[t('主轴','Principal'), 'σ / MPa','x','y','z'],r.principal.map(({value,v},i)=>['p'+(i+1),value,...v]));
    if(m.repeated)el(directions,'small',t('重根对应的主方向不唯一。','Principal directions in a repeated eigenspace are not unique.'));
    const {gxy,ex,ey}=r.gauges??{};
    if(r.gauges)el(directions,'p','εx '+fmt(ex)+' · εy '+fmt(ey)+' · γxy '+fmt(gxy)+' µε');
    state.params={...p};state.source=source;
    ctx.record({title:t(...titles[p.case]),inputs:{...p,source},outputs:{...m,S:r.S,strain:r.strain,local:r.local,point:r.point,principal:r.principal},
      units:{stress:'MPa',strain:'µε',length:'mm',angle:'°',energy:'MJ/m³'},level:'L2',
      scope:t('各向同性、小变形线弹性。屈服判据不提供塑性解。','Isotropic small-strain elasticity. Yield checks do not predict plastic flow.')});
    host.dataset.solution=p.case;
  }
  form();
}
