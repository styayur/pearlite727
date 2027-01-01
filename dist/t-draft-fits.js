// Signed diametral gaps are reported in µm. A real workpiece remains fixed
// when its specification changes. Only the explicitly synthetic pair moves.
import {basicPair,fitWidths,fit,number,check,binding,current,same,chainDefault,stack,
  frameDefault,inspectFrame,uncertainty,rough,seq} from './t-draft-engine.js';
import {cylinder,diameter} from './tech-geometry.js';
import {fmt,signed} from './t-draft-paper.js';
import {frameInputs,frameFor,showFrame,vocabulary,frameText,systems} from './t-draft-frame.js';
import {el,tag,row,note,fold,link,button,select,checkbox,input,tabs,table,guarded,defaults,alertArea,drill,
  svg,draw,path,line,text,points,local,clamp,validateRef,status,explain} from './t-draft-ui.js';

const topics=[['','配合','Fits'],['chain','尺寸链','Chain'],['frame','几何公差','GD&T'],
  ['gauge','测量','Measurement'],['surface','表面','Texture']];
const types={clearance:['间隙','Clearance'],transition:['过渡','Transition'],interference:['过盈','Interference']};
const messages={
  overhang:['伸出轴端','Overhang'],interference:['无正间隙','No positive gap'],
  loose:['过松','Loose'],pressLimit:['超过设定压入量','Excess press allowance'],elasticity:['未求解弹性变形','Elasticity excluded']
};
const from=(ctx,ref,mode)=>{
  if(!ref)return null;
  const part=current(ref,ctx);
  if(mode)check(same(ref,ctx.project,ctx[mode]),'stale');
  return part;
};
const caption=ref=>ref.name+' · r'+ref.revision;
const record=(ctx,title,inputs,outputs,units,scope)=>ctx.record({title,inputs,outputs,units,level:'L2',scope});
function invalidate(ctx,area){
  ctx.record({title:ctx.t('输入待修正','Check inputs'),inputs:{},outputs:{valid:false},units:{},scope:area.textContent,level:'L0'});
}
function pairName(b,hole,t){
  if(b.grade&&Math.abs(hole?b.lo:b.hi)<1e-9)return (hole?'H':'h')+b.grade;
  return t('自定','Custom');
}
function split(host){
  const wrap=el(host,'div','','dr-split');
  return [el(wrap,'section'),el(wrap,'section','','dr-aside')];
}
function metrics(parent,entries){
  const m=el(parent,'dl','','dr-metrics');
  for(const [name,value] of entries){
    const group=el(m,'div');el(group,'dt',name);el(group,'dd',value);
  }
  return m;
}
function interfaceDiagram(view,t,r,manual,axis){
  const d=svg(view,596,320,t('孔轴公差带与零线，方向键可移动整带。','Hole and shaft bands. Use arrow keys to translate a band.'));
  d.setAttribute('role','group');
  const k=110/axis;
  const y=v=>143-k*v;
  for(const v of [-axis,-axis/2,0,axis/2,axis]){
    line(d,67,y(v),574,y(v),{stroke:v?'#c7d4cb':'#234f41','stroke-width':v?1:1.7,'stroke-dasharray':v?'2 3':'none'});
    text(d,57,y(v)+5,signed(v,3),{'text-anchor':'end'});
  }
  text(d,17,16,'µm',{'text-anchor':'start'});
  for(const [key,cx,b,colour,fill,actual] of [['hole',184,r.hole,'#295f7d','#d4e6f2',r.actual.hole],['shaft',451,r.shaft,'#824b2e','#eadacc',r.actual.shaft]]){
    const hole=key==='hole',label=hole?t('孔','Hole'):t('轴','Shaft');
    const center=(y(b.hi)+y(b.lo))/2,actualY=y((actual-r.D)*1000);
    const grip=draw(d,'g',{'data-grip':key,tabindex:0,role:'slider','aria-label':label+' / µm',
      'aria-valuemin':-10000,'aria-valuemax':10000-b.width,'aria-valuenow':b.lo,
      'aria-valuetext':fmt(b.lo)+' … '+fmt(b.hi)+' µm'});
    draw(grip,'rect',{x:cx-66,y:y(b.hi),width:132,height:k*b.width,fill,stroke:colour,'stroke-width':2});
    for(const v of [b.hi,b.lo])line(grip,cx-66,y(v),cx+67,y(v),{stroke:colour,'stroke-width':2});
    if(Math.abs(center-actualY)<145&&actualY>16&&actualY<266){
      path(grip,points([[cx-64,actualY],[cx-80,actualY-6],[cx-80,actualY+6]],true),{fill:colour,stroke:colour});
    }
    text(grip,cx+73,Math.min(y(b.hi)+3,center-5),signed(b.hi),{'text-anchor':'start',fill:colour});
    text(grip,cx+73,Math.max(y(b.lo)+6,center+16),signed(b.lo),{'text-anchor':'start',fill:colour});
    draw(grip,'rect',{x:cx-69,y:Math.min(center-20,y(b.hi)-4),width:138,height:Math.max(40,k*b.width+8),fill:'transparent'});
    text(d,cx,283,label+' · '+pairName(b,hole,t),{'font-weight':600});
    text(d,cx,306,'Ø '+fmt(b.min,6)+' … '+fmt(b.max,6)+' mm');
  }
  return d;
}
function seatView(p,t,r){
  const plate=svg(p,596,163,t('配合标注与装配，间隙示意放大。','Dimension callouts and assembly with an enlarged illustrative gap.'));
  const gap=clamp(r.hot*.38,-14,15);
  const ink='#264e41';
  for(const s of [-1,1]){
    const y=80+s*(27+gap);
    draw(plate,'rect',{x:102,y:s===1?y:13,width:183,height:s===1?147-y:y-13,fill:'#cededf',stroke:ink,'stroke-width':1.6});
    for(let i=0;i<13;i++)line(plate,103+i*14,y,111+i*14,y+s*9,{stroke:'#658384'});
  }
  draw(plate,'rect',{x:39,y:53,width:297,height:54,fill:'#bfc9bf',stroke:ink,'stroke-width':1.6});
  if(gap<=0)for(const y of [53,107+gap])draw(plate,'rect',{x:102,y,width:183,height:Math.max(1,-gap),fill:'#a65536'});
  line(plate,22,80,355,80,{'stroke-dasharray':'12 4 2 4',stroke:'#476e86'});
  for(const [y1,y2,x,v,letter] of [[80-(27+gap),22,265,r.hole,'D'],[107,139,322,r.shaft,'d']]){
    path(plate,points([[x,y1],[364,y2],[575,y2]]),{stroke:ink});
    text(plate,372,y2-5,letter+'  Ø'+fmt(r.D,5)+' mm',{'text-anchor':'start'});
    text(plate,372,y2+18,signed(v.hi)+' / '+signed(v.lo)+' µm',{'text-anchor':'start'});
  }
  text(plate,362,86,'Δ = '+signed(r.hot,3)+' µm',{'text-anchor':'start','font-weight':600});
}
function fits(host,ctx,area){
  const {t,state}=ctx;
  let p=defaults(state.pair,basicPair());
  let rod=null,hole=null;
  try{
    rod=validateRef(state.pair?.rod);hole=validateRef(state.pair?.hole);
    fit(p,from(ctx,rod,'part'),from(ctx,hole,'sleeve'));
  }catch(e){p=basicPair();rod=null;hole=null;ctx.notice(explain(e,t))}
  const [main,tools]=split(host);
  const output=tag(el(main,'output','','dr-result'),'fit-result');
  const diagram=tag(el(main,'div'),'bands');
  const diagramNote=note(main,t('拖动任一公差带，或聚焦后用 ↑ ↓ 移动 1 µm。小标记显示带内或邻近的实物直径。','Drag either band or focus it and use ↑ ↓ to shift by 1 µm. Markers indicate nearby workpiece sizes.'));
  const assembly=tag(el(main,'div'),'seat');
  const detail=tag(el(main,'div'),'fit-table');
  const provenance=tag(el(tools,'p','','dr-note'),'source');
  const actions=row(tools);
  const action=guarded(area,ctx,fn=>fn());
  let r,drag=null,k=0;
  const fields={};
  const setup=el(tools,'div','','dr-fields');
  const tolerances=el(tools,'div','','dr-labels');
  const gauge=fold(tools,t('试装位置和工作温度','Trial assembly and temperatures'),false);
  const thermal=el(gauge,'div','','dr-fields');
  function field(host,key,title,min,max,step='any',range=false){
    fields[key]=input(host,key,title,p[key],min,max,v=>{p[key]=v;update()},step,range);
  }
  field(setup,'D',t('公称直径 / mm','Nominal diameter / mm'),.1,5000);
  const preset=select(setup,'grade',t('配合示例','Examples'),[
    ['custom',t('自定偏差','Custom')],['H7h6','H7/h6'],['H8h7','H8/h7'],
    ['free',t('有隙自定','Free')],['tight',t('过盈自定','Press')],['cross',t('过渡自定','Mixed')]],'custom',v=>action(()=>{
      if(v==='custom')return;
      let zones;
      if(v==='H7h6'||v==='H8h7'){
        const [a,b,c]=fitWidths(p.D);
        zones=v==='H7h6'?[0,b,-a,0]:[0,c,-b,0];
      }else zones={free:[0,21,-25,-12],tight:[0,21,28,41],cross:[0,21,8,21]}[v];
      [p.EI,p.ES,p.ei,p.es]=zones;sync();update();
    }));
  for(const key of ['ES','es','EI','ei'])field(tolerances,key,key+' / µm',-10000,10000);
  field(thermal,'fh',t('模拟孔带内位置','Hole fraction'),0,1,.01,true);
  field(thermal,'fs',t('模拟轴带内位置','Shaft fraction'),0,1,.01,true);
  field(thermal,'tf',t('孔温 / °C','Bore / °C'),-80,450);
  field(thermal,'tm',t('轴温 / °C','Shaft / °C'),-80,450);
  field(thermal,'af','αD / µm·m⁻¹·K⁻¹',0,200);
  field(thermal,'am','αd / µm·m⁻¹·K⁻¹',0,200);
  field(thermal,'offset',t('装入偏移 / mm','Axial offset / mm'),0,1e5);
  const press=checkbox(gauge,'press',t('按压入检查，限 0.08 mm','Press check, 0.08 mm limit'),p.press,v=>{p.press=v;update()});
  note(tools,t('标准宽度限 18 < D ≤ 30 mm。H 的下偏差为零，h 的上偏差为零；其余位置直接给出数值。','Checked widths only for 18 < D ≤ 30 mm. H starts at zero and h ends there. Other offsets are numerical examples.'));
  function sync(){
    for(const [key,n] of Object.entries(fields)){
      n.value=String(p[key]);n.removeAttribute('aria-invalid');
    }
    press.checked=p.press;
    fields.fh.disabled=fields.af.disabled=!!hole;fields.fs.disabled=fields.am.disabled=!!rod;
  }
  function attach(includeMate){
    action(()=>{
      const a=ctx.part,b=includeMate?ctx.sleeve:null;
      check(!includeMate||b,'mate');
      const candidate={...p,D:number(a.actual.sections[0].d0,.1,5000),offset:0,
        am:a.material.alpha*1e6,af:b?b.material.alpha*1e6:p.af};
      fit(candidate,a,b);
      p=candidate;rod=binding(ctx.project,a);hole=b?binding(ctx.project,b):null;sync();update();
    });
  }
  button(actions,'shaft-only',t('取实轴','Use shaft'),()=>attach(false));
  button(actions,'pair',t('取实际配对','Use pair'),()=>attach(true)).disabled=!ctx.sleeve;
  button(actions,'manual',t('模拟配对','Simulate'),()=>{p=basicPair();rod=null;hole=null;sync();update()});
  const destination=row(tools);
  async function send(bore){
    if(!r)return;
    const {importToDrawing}=await import('./t-draft-drawing.js');
    if(ctx.signal.aborted)return;
    action(()=>{
      const b=bore?r.hole:r.shaft,source=bore?from(ctx,hole):from(ctx,rod);
      const g=source?.actual??(bore?cylinder(r.actual.hole+12,40,r.actual.hole):cylinder(r.actual.shaft,80));
      importToDrawing(ctx,g,source,{fit:{D:p.D,lo:b.lo,hi:b.hi,hole:bore}});
      ctx.go('drawing');
    });
  }
  const links=[button(destination,'to-shaft',t('轴图','Shaft sheet'),()=>send(false)),
    button(destination,'to-hole',t('孔图','Bore sheet'),()=>send(true))];
  function failure(){
    r=null;output.textContent='—';diagram.replaceChildren();detail.replaceChildren();assembly.replaceChildren();
    links.forEach(n=>n.disabled=true);
    ctx.record({title:t('配合','Fit'),inputs:{},outputs:{valid:false},units:{},scope:area.textContent,level:'L0'});
  }
  function readout(){
    const refHole=hole?caption(hole):t('模拟孔','Simulated bore'),refRod=rod?caption(rod):t('模拟轴','Simulated shaft');
    provenance.textContent=refRod+' × '+refHole+' · '+(rod?t('移动公差带不改变实测尺寸。','Moving a band keeps actual sizes fixed.'):t('模拟件随带内位置取值。','Samples follow their band fractions.'));
    output.textContent=t(...types[r.type])+' · Δmin '+signed(r.min)+' / Δmax '+signed(r.max)+' µm · T = '+fmt(r.width)+' µm';
    detail.replaceChildren();assembly.replaceChildren();
    seatView(assembly,t,r);
    const warnings=[...r.problems,...r.warnings].map(k=>messages[k]?t(...messages[k]):k);
    const result=tag(el(assembly,'output'),'assembly');
    status(result,r.pass,(r.pass?t('可装配','Can assemble'):t('装配受限','Assembly blocked'))+(warnings.length?' · '+warnings.join(' · '):''));
    metrics(detail,[[t('20 °C 最小间隙','Min at 20 °C'),signed(r.cold,4)+' µm'],
      [t('工作最小间隙','Min in service'),signed(r.hot,4)+' µm'],[t('轴向余量','Axial margin'),signed(r.axial,4)+' mm']]);
    table(detail,[t('公差带','Band'),'Ø / mm','T / µm',t('实物 / mm','Actual / mm'),t('判定','Check')],
      [[t('孔','Bore')+' '+pairName(r.hole,true,t),r.hole,r.actual.hole,r.holePass],
       [t('轴','Shaft')+' '+pairName(r.shaft,false,t),r.shaft,r.actual.shaft,r.shaftPass]]
       .map(([label,b,value,pass])=>[label,fmt(b.min,6)+' – '+fmt(b.max,6),fmt(b.width),fmt(value,6),pass?t('满足','Within'):t('超出','Outside')]));
    note(detail,t('工作温度下按图样计算的极限','Limits from drawing at working temperatures')+' '+r.hotRange.map(x=>signed(x,4)).join(' … ')+' µm');
    note(detail,t('装配截面为示意，径向间隙放大。直径按 20 °C 最紧截面检验，工作间隙在全重合段另求最小值。正值为隙，负值为过盈。线膨胀模型不计算接触应力。','Schematic seat with magnified radial gap. Test diameters at the tightest 20 °C station and recompute the minimum over the full hot overlap. Positive means clearance. Negative means interference. Linear expansion excludes stress.'));
    drill(detail,t,'f3','fits/chain');
  }
  const update=guarded(area,ctx,()=>{
    check(!tools.querySelector('input[aria-invalid=true],input:invalid'),'invalid');
    const a=from(ctx,rod,'part'),b=from(ctx,hole,'sleeve');
    r=fit(p,a,b);
    const axis=drag?.axis??Math.max(40,Math.ceil(Math.max(...[p.EI,p.ES,p.ei,p.es].map(Math.abs))/10)*10+10);
    k=axis;
    const focused=document.activeElement?.closest?.('[data-grip]')?.dataset.grip;
    diagram.replaceChildren();interfaceDiagram(diagram,t,r,!a,axis);
    if(focused)diagram.querySelector('[data-grip='+focused+']')?.focus({preventScroll:true});
    preset.value=(r.hole.grade===7&&r.shaft.grade===6&&p.EI===0&&p.es===0)?'H7h6':
      (r.hole.grade===8&&r.shaft.grade===7&&p.EI===0&&p.es===0)?'H8h7':'custom';
    links.forEach(n=>n.disabled=false);
    readout();
    state.pair={...p,rod,hole};
    record(ctx,t('极限与实物试装','Limits and trial assembly'),state.pair,r,
      {D:'mm',EI:'µm',ES:'µm',ei:'µm',es:'µm',cold:'µm',hot:'µm',actual:'mm',min:'µm',max:'µm',tf:'°C',tm:'°C',axial:'mm'},
      t('20 °C 参考尺寸与均匀线膨胀。图样极限和实物配对分别核对。','Reference dimensions at 20 °C and uniform expansion. Limits and actual assembly checked separately.'));
  },failure);
  function translate(key,lo,hi,delta){
    const shift=clamp(delta,-10000-lo,10000-hi);
    const keys=key==='hole'?['EI','ES']:['ei','es'];
    p[keys[0]]=lo+shift;p[keys[1]]=hi+shift;
    sync();update();
  }
  diagram.onpointerdown=e=>{
    const key=e.target.closest('[data-grip]')?.dataset.grip;
    if(!key||!r)return;
    e.preventDefault();diagram.setPointerCapture(e.pointerId);
    drag={key,y:local(diagram.firstChild,e).y,lo:r[key].lo,hi:r[key].hi,axis:k};
  };
  diagram.onpointermove=e=>{
    if(!drag||!diagram.firstChild)return;
    const {key,y,lo,hi,axis}=drag;
    translate(key,lo,hi,Math.round((y-local(diagram.firstChild,e).y)*axis/110));
  };
  diagram.onpointerup=diagram.onlostpointercapture=diagram.onpointercancel=()=>{if(drag){drag=null;update()}};
  diagram.onkeydown=e=>{
    const key=e.target.closest('[data-grip]')?.dataset.grip;
    if(!key||!r||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    translate(key,r[key].lo,r[key].hi,(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)*(e.shiftKey?10:1));
  };
  tools.addEventListener('input',e=>{if(e.target.getAttribute('aria-invalid')==='true')update()});
  sync();update();
}

function chain(host,ctx,area){
  const {state,t}=ctx;
  const [main,side]=split(host);
  el(main,'h3',t('从基准走回原点','Follow the closed loop'));
  const fig=el(main,'div'),result=tag(el(main,'output','','dr-result'),'chain-result');
  const report=el(main,'div'),rowsHost=tag(el(side,'div'),'links');
  let rows;
  try{
    const data=state.chain?.rows??chainDefault();
    stack(data);
    rows=data.map(r=>({...defaults(r,chainDefault()[0]),source:validateRef(r.source)}));
    for(const row of rows)if(row.source)row.actual=from(ctx,row.source).actual.length;
  }catch(e){rows=chainDefault();ctx.notice(explain(e,t))}
  let rss=state.chain?.rss===true;
  const stats=checkbox(side,'rss',t('独立、居中正态且半宽为 3σ','Independent centred normals with half-width 3σ'),rss,v=>{rss=v;update()});
  const actions=row(side);
  const add=button(actions,'add',t('增加组成环','Add link'),()=>{rows.push({sign:-1,L:1,minus:-.01,plus:.01,actual:1});edit();update()});
  button(actions,'reset-chain',t('重置','Reset'),()=>{rows=chainDefault();stats.checked=rss=false;edit();update()});
  const set=(q,part)=>{
    if(!part){delete q.source;return}
    q.source=binding(ctx.project,part);q.L=part.design.length;q.actual=part.actual.length;
  };
  button(actions,'actual-chain',t('按当前轴与配件建链','Use shaft and mate'),()=>{
    const list=[ctx.part,ctx.sleeve].filter(Boolean);
    list.forEach((p,i)=>set(rows[i],p));edit();update();
  });
  function edit(){
    rowsHost.replaceChildren();add.disabled=rows.length>=12;
    for(const [i,q] of rows.entries()){
      const box=el(rowsHost,'div','','dr-chain-row');
      const header=row(box);
      select(header,'sign-'+i,'L'+(i+1),[[1,'+'],[-1,'−']],q.sign,v=>{q.sign=+v;update()});
      select(header,'source-'+i,t('长度','Length'),[['',t('输入','Manual')],...ctx.parts.map(p=>[p.id,p.name+' · r'+p.revision])],q.source?.id??'',id=>{
        set(q,ctx.parts.find(p=>p.id===id));edit();update();
      });
      const del=button(header,'remove-'+i,'−',()=>{rows.splice(i,1);edit();update()});
      del.disabled=rows.length<=2;del.setAttribute('aria-label',t('移除环','Remove link')+' '+(i+1));
      const group=el(box,'div','','dr-fields');
      for(const [key,label] of [['L',t('公称','Nominal')],['actual',t('实际','Actual')],['minus',t('下偏差','Lower')],['plus',t('上偏差','Upper')]]){
        const isLength=['L','actual'].includes(key);
        input(group,key+'-'+i,label+' / mm',q[key],isLength?.0001:-1e5,1e5,v=>{q[key]=v;update()}).disabled=isLength&&!!q.source;
      }
    }
  }
  const update=guarded(area,ctx,()=>{
    check(!side.querySelector('input[aria-invalid=true],input:invalid'),'invalid');
    const r=stack(rows,rss);
    fig.replaceChildren();report.replaceChildren();
    const walk=[0];
    for(const m of r.members)walk.push(walk.at(-1)+m.contribution);
    const x=v=>50+500*(v-Math.min(...walk))/Math.max(1e-9,Math.max(...walk)-Math.min(...walk));
    const H=rows.length*42+73;
    const plane=svg(fig,600,H,t('按实际长度首尾相接的有向尺寸链','Signed links at actual lengths'));
    for(const [i,q] of rows.entries()){
      const start=x(walk[i]),end=x(walk[i+1]),y=29+42*i;
      line(plane,start,y,end,y,{'stroke-width':2.2,stroke:q.sign>0?'#285d47':'#8a472c'});
      path(plane,points([[end-q.sign*9,y-4],[end,y],[end-q.sign*9,y+4]]),{'stroke-width':2});
      line(plane,end,y,end,y+42,{'stroke-dasharray':'3 4',stroke:'#7d8a84'});
      text(plane,clamp((start+end)/2,84,516),y-6,'L'+(i+1)+'   '+signed(q.sign*q.actual,5)+' mm');
    }
    line(plane,x(0),H-44,x(walk.at(-1)),H-44,{'stroke-width':4,stroke:'#235d4e'});
    text(plane,296,H-10,'C = '+signed(r.actual,5)+' mm',{'font-weight':600});
    status(result,r.pass,t('极值','Limits')+' '+signed(r.min,6)+' … '+signed(r.max,6)+' mm · '+t('实际','Actual')+' '+signed(r.actual,6)+' mm');
    metrics(report,[[t('公称闭合环','Nominal closure'),fmt(r.nominal,5)+' mm'],[t('总公差','Full tolerance'),fmt(r.width,5)+' mm']]);
    if(!r.pass||r.members.some(v=>!v.pass))el(report,'p',t('存在超差，逐环与闭合环分别判定。','A limit was exceeded. Judge links separately from the closure.'),'dr-danger');
    table(report,['mm',t('最小闭合时','At minimum'),t('最大闭合时','At maximum'),t('实际值','Actual'),t('环判定','Link check')],
      r.members.map((v,i)=>['L'+(i+1),fmt(v.atMin,6),fmt(v.atMax,6),fmt(rows[i].actual,6),v.pass?'✓':'×']));
    if(rss)note(report,t('概率区间','Statistical interval')+' μ ± 3σ = '+fmt(r.statistical.min,5)+' … '+fmt(r.statistical.max,5)+' mm · σ = '+fmt(r.statistical.sigma,6)+' mm');
    note(report,t('选工件会读取图样长度和实物长度。各环偏差自行设定。极值法允许各端点同时出现。概率区间只在勾选的过程假定下成立。','Part selections read design and actual lengths. Set each link deviation explicitly. Worst case allows simultaneous extremes. Statistical estimates require the selected process assumptions.'));
    drill(report,t,'f8','drawing');
    state.chain={rows:structuredClone(rows),rss};
    record(ctx,t('有向尺寸链','Signed chain'),state.chain,r,{length:'mm',closure:'mm',sigma:'mm'},
      t('线性链。概率结果需要独立居中假设。','Linear stack. Statistical results require independent centred inputs.'));
  },()=>{result.textContent='—';fig.replaceChildren();report.replaceChildren();invalidate(ctx,area)});
  side.addEventListener('input',e=>{if(!e.target.validity.valid)update()});
  edit();update();
}

function frames(host,ctx,area){
  const {t,state}=ctx;
  let f=frameFor(state.frame),ref;
  try{
    inspectFrame(f);ref=validateRef(state.frame?.source);
    const part=from(ctx,ref,'part');
    if(part){
      const g=part.actual;
      check(!g.block&&!g.gear&&!g.keyway&&!g.holes,'round');
      f.size=diameter(g,g.length/2,f.feature==='bore');
      check(f.size>0,'bore');inspectFrame(f);
    }
  }catch(e){f=frameDefault();ref=null;ctx.notice(explain(e,t))}
  const [main,tools]=split(host),view=el(main,'div');
  let previousFeature=f.feature;
  el(tools,'h3',t('编辑框格','Edit the frame'));
  const update=guarded(area,ctx,()=>{
    check(!tools.querySelector('input[aria-invalid=true],input:invalid'),'invalid');
    if(f.feature!==previousFeature)ref=null;
    previousFeature=f.feature;
    origin.textContent=ref?caption(ref)+' · x = '+fmt(ctx.part.actual.length/2,5)+' mm':t('模拟尺寸','Simulated size');
    showFrame(view,ctx,f,true,ref);
    state.frame={...f,source:ref??null};
  },()=>{view.replaceChildren();invalidate(ctx,area)});
  frameInputs(tools,t,f,update);
  const limits=fold(tools,t('尺寸极限和实物','Size limits and workpiece'),true);
  const fields=el(limits,'div','','dr-fields');
  const sizes=[];
  for(const [key,label] of [['lo',t('下限','Lower')],['hi',t('上限','Upper')],['size',t('实际','Actual')]]){
    sizes.push(input(fields,key,label+' / mm',f[key],.001,1e5,v=>{f[key]=v;if(key==='size')ref=null;update()}));
  }
  const origin=tag(note(limits,''),'frame-source');
  button(limits,'measure',t('读取实物中截面','Read real mid-section'),guarded(area,ctx,()=>{
    const g=ctx.part.actual;check(!g.block&&!g.gear&&!g.keyway&&!g.holes,'round');
    const v=diameter(g,g.length/2,f.feature==='bore');check(v>0,'bore');
    ref=binding(ctx.project,ctx.part);f.size=v;
    sizes[2].value=v;sizes[2].removeAttribute('aria-invalid');
    update();
  }));
  const errors=el(tools,'div','','dr-fields');
  const params=[['dx',t('中心偏移 x','Centre x')],['dy',t('中心偏移 y','Centre y')],['tilt',t('两端漂移','End drift')],['lobe',t('形状幅值','Form amplitude')]];
  for(const [key,label] of params)input(errors,key,label+' / µm',f[key],-1e4,1e4,v=>{f[key]=v;update()});
  note(tools,t('偏移和形状误差为人工给定。圆形截面取 72 个方向，轴向取 9 层。位置度按固定轴线最大半径的两倍判断。','Offsets and form errors are synthetic. Use 72 directions at each of 9 axial stations. Position uses twice the largest radius from a fixed axis.'));
  drill(tools,t,'f5','drawing/frame');
  vocabulary(main,t);
  tools.addEventListener('input',e=>{if(!e.target.validity.valid)update()});
  update();
}
function profile(host,ctx,area){
  const {t,state}=ctx;
  const p=defaults(state.profile,{a:1.5,w:2.2,cycles:12,window:20,length:4});
  const [view,tools]=split(host);
  const update=guarded(area,ctx,()=>{
    check(!tools.querySelector('input[aria-invalid=true],input:invalid'),'invalid');
    const r=rough(p);
    view.replaceChildren();
    const f=svg(view,610,276,t('轮廓和去趋势残差','Profile and detrended residual'));
    const k=100/Math.max(.01,...r.trace.map(Math.abs),...r.z.map(Math.abs));
    line(f,41,138,599,138,{stroke:'#698175'});
    for(const [data,colour,dash] of [[r.trace,'#775744','5 3'],[r.z,'#205c47','none']]){
      path(f,points(data.map((v,i)=>[41+550*i/512,138-k*v])),{stroke:colour,'stroke-width':1.9,'stroke-dasharray':dash});
    }
    for(const [v,y] of [[100/k,38],[0,138],[-100/k,238]])text(f,32,y,fmt(v,2),{'text-anchor':'end'});
    text(f,23,17,'µm');text(f,571,267,fmt(p.length)+' mm');
    note(view,t('虚线为原始合成轮廓，实线为减去局部平均后的残差。窗半宽为零时保留原始轮廓。','Dashed trace is synthetic. The solid trace subtracts a moving mean. A zero half-window leaves the input unchanged.'));
    metrics(view,[['Ra',fmt(r.ra,5)+' µm'],['Rq',fmt(r.rq,5)+' µm'],[t('全段峰谷差','Full range'),fmt(r.height,5)+' µm'],['Δx',fmt(r.dx,6)+' mm']]);
    note(view,t('使用周期边界和等距离散点。盒式滤波不是标准滤波。全段峰谷差不自动标为 Rz。','Periodic, equally spaced samples and a box filter. This filter is illustrative. Full range alone is insufficient to declare Rz.'));
    drill(view,t,'f6','drawing/frame');
    state.profile={...p};
    record(ctx,t('轮廓采样','Profile sampling'),p,{Ra:r.ra,Rq:r.rq,height:r.height,dx:r.dx},{Ra:'µm',Rq:'µm',height:'µm',dx:'mm'},
      t('合成轮廓与教学滤波。','Synthetic profile and illustrative filtering.'));
  },()=>{view.replaceChildren();invalidate(ctx,area)});
  const controls=el(tools,'div','','dr-fields');
  for(const [key,title,m,n,step] of [['a',t('微观振幅 / µm','Roughness amplitude / µm'),0,100],
    ['w',t('波纹振幅 / µm','Waviness / µm'),0,100],['cycles',t('周期数','Cycles'),1,32,1],
    ['window',t('滤波半窗 / 点','Half-window / samples'),0,64,1],['length',t('评定长度 / mm','Length / mm'),.001,100]]){
    input(controls,key,title,p[key],m,n,v=>{p[key]=v;update()},step);
  }
  tools.addEventListener('input',e=>{if(!e.target.validity.valid)update()});
  update();
}
function gauge(host,ctx,area){
  const {t,state}=ctx;
  const q=defaults(state.gauge,{step:.001,uCal:.0005,offset:10,angle:20,k:2,lower:24.985,upper:25.005});
  const [view,tools]=split(host);
  const samples=el(tools,'label',t('重复读数 / mm','Repeated readings / mm'));
  const list=tag(el(samples,'textarea'),'samples');
  list.rows=3;
  list.value=(Array.isArray(state.gauge?.samples)&&state.gauge.samples.length<=50&&state.gauge.samples.every(Number.isFinite)?
    state.gauge.samples:[25,25.002,25.001,25.002,25]).join(' ');
  const controls=el(tools,'div','','dr-fields');
  const update=guarded(area,ctx,()=>{
    check(!tools.querySelector('input[aria-invalid=true],input:invalid'),'invalid');
    check(list.value.length<1024,'sample');
    const values=list.value.trim().split(/[\s,，;]+/).map(x=>x===''?NaN:Number(x));
    const p={...q,samples:values};
    const r=uncertainty(p);view.replaceChildren();
    const fig=svg(view,550,190,t('尺寸规范和不确定度区间','Specification and uncertainty interval'));
    const lo=Math.min(p.lower,r.corrected-r.U),hi=Math.max(p.upper,r.corrected+r.U);
    const X=x=>76+398*(x-lo)/(hi-lo);
    draw(fig,'rect',{x:X(p.lower),width:X(p.upper)-X(p.lower),y:40,height:92,fill:'#e4ede2',stroke:'#537564'});
    for(const x of [p.lower,p.upper])text(fig,X(x),x===p.lower?28:156,fmt(x,6));
    line(fig,X(r.corrected-r.U),87,X(r.corrected+r.U),87,{'stroke-width':5});
    draw(fig,'circle',{cx:X(r.corrected),cy:87,r:7,fill:'#973f26'});
    text(fig,274,182,fmt(r.corrected,6)+' ± '+fmt(r.U,6)+' mm');
    const labels={accept:t('保护带内','Accept'),reject:t('区间完全在限外','Reject'),review:t('与界限重叠，复核','Overlap, review')};
    tag(el(view,'output',labels[r.decision],r.decision==='accept'?'dr-pass':'dr-danger'),'decision');
    metrics(view,[['x̄',fmt(r.average,6)+' mm'],['e',fmt(1000*r.error,4)+' µm'],['uA',fmt(1000*r.uA,4)+' µm'],
      ['uB',fmt(1000*r.uB,4)+' µm'],['u',fmt(1000*r.u,4)+' µm'],['U',fmt(1000*r.U,4)+' µm']]);
    note(view,t('绿色框是尺寸规范。将示值减去已知阿贝偏差后，用扩展不确定度向两侧展开。只在区间完全落入规范时接受。','Green denotes specification. Subtract known Abbe error and extend the corrected reading by U on both sides. Accept only when fully enclosed.'));
    note(view,t('本例另计独立均匀分辨率项。若读数散布已含同一分量，须避免重复。k 为选定因子，未保证统计覆盖率。','A separate uniform resolution term is assumed independent. Do not double-count it in measured scatter. The selected k does not guarantee coverage.'));
    drill(view,t,'f7','fits');
    state.gauge=p;
    record(ctx,t('计量与判定','Measurement decision'),p,r,{length:'mm',angle:'µrad',k:'1'},
      t('已知阿贝误差和独立合成分量。','Known Abbe error and independent uncertainty components.'));
  },()=>{view.replaceChildren();invalidate(ctx,area)});
  list.oninput=()=>update();
  for(const [key,title,min,max] of [['step',t('分辨率 / mm','Resolution / mm'),1e-6,10],['uCal',t('校准 u / mm','Calibration u / mm'),0,10],
    ['offset',t('阿贝臂 / mm','Abbe arm / mm'),-1000,1000],['angle',t('小角 / µrad','Tilt / µrad'),-10000,10000],
    ['k',t('包含因子 k','Coverage k'),1,4],['lower',t('下限 / mm','Lower / mm'),-1e5,1e5],['upper',t('上限 / mm','Upper / mm'),-1e5,1e5]]){
    input(controls,key,title,q[key],min,max,v=>{q[key]=v;update()});
  }
  tools.addEventListener('input',e=>{if(e.target.tagName==='INPUT'&&!e.target.validity.valid)update()});
  update();
}
export function mount(host,ctx){
  const root=el(host,'div','','dr-page');
  const page=tabs(root,ctx,topics),area=alertArea(root);
  ({'':fits,chain,frame:frames,surface:profile,gauge})[page](root,ctx,area);
}
