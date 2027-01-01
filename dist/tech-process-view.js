import {diameter} from './tech-geometry.js';
import {compareRoutes,cuts,forming,mills,processPart} from './tech-process.js';
import {holes} from './tech-process-cut.js';
import {el,button,tr,fmt,dl} from './tech-process-labels.js';
export {mountStructure} from './tech-structure-view.js';

const units={rpm:'rpm',feed:'mm',radius:'mm',rake:'°',clearance:'°',lead:'°',kc:'N/mm²',angle:'°',
  seconds:'s',force:'N',power:'W',cuttingSpeed:'m/min',temperature:'°C',ra:'µm',speed:'mm/s',
  chipMass:'g',offcutMass:'g',mass:'g',charge:'g',swarfVolume:'mm³',removedVolume:'mm³',addedVolume:'mm³',
  mouldVolume:'mm³',pourVolume:'mm³',hardness:'×',strain:'',porosity:'',layers:'',levels:'',teeth:'',z:'',
  reduction:'',infill:'',fill:'',shrink:'',compensation:'',offset:''};
const unit=k=>units[k]??'mm';
const numbers=['travel','seconds','levels','bite','cuttingSpeed','ra','chipThickness','force','power','removedVolume',
  'swarfVolume','chipMass','offcutMass','mass','cellWidth','cellHeight','strain','mouldVolume','pourVolume','charge','modulus',
  'layers','porosity','haz','freeExpansion','addedVolume','caseDepth','hardness'];
function readout(box,t,r){
  const data=[];
  if(r.diameter!=null){
    data.push([t('加工前后 Ø','Before → after Ø'),fmt(r.beforeDiameter)+' → '+fmt(r.diameter)+' mm']);
    if(r.allowance!=null)data.push([tr(t,'allowance'),fmt(r.allowance,5)+' mm']);
  }
  for(const name of numbers){
    const n=r[name];
    if(n==null||n===0&&['offcutMass','porosity','caseDepth'].includes(name))continue;
    data.push([tr(t,name),fmt(n,name==='freeExpansion'?5:3)+' '+unit(name)]);
  }
  dl(box,data);
  if(r.outOfTolerance)el(box,'p',t('采样处偏离设计公差。提交后请用量具核查。','Sample outside tolerance. Measure after machining.'),'tech-risk');
  if(r.defects?.length)el(box,'p',r.defects.map(k=>tr(t,k)).join(' · '),'tech-risk');
}
function routeStudy(root,ctx){
  const {t,part}=ctx;
  if(part.design.block||part.design.gear||part.design.keyway||part.design.holes)return;
  const d=el(root,'details');
  el(d,'summary',t('比较同一图纸的四种路线','Compare four routes to this drawing'));
  el(d,'p',t('均为致密理想坯。切削、铸、模锻和沉积依次留 2、1.5、1、0.5 mm 单边余量。工时指数按制坯负担与待切体积比较。','Dense blanks with 2, 1.5, 1 and 0.5 mm radial stock. Relative time compares preparation and machining volume.'),'tech-note');
  const list=el(d,'dl',null,'tp-study');
  try{
    for(const r of compareRoutes(part)){
      el(list,'dt',tr(t,r.type)+' · '+fmt(100*r.utilization,1)+'%');
      const text=t(r.operations+' 道工序 · 工时指数 '+fmt(r.timeIndex,2),r.operations+' steps · time index '+fmt(r.timeIndex,2));
      el(list,'dd',text+' · '+fmt(r.stockMass,1)+' g · '+tr(t,r.risks));
    }
  }catch(e){el(list,'dd',tr(t,e.message))}
  el(d,'p',t('棒料保留原组织，铸件关注偏析，锻件可能形成流线，增材件关注层间方向性。没有标定工时或强度。','Bar retains the supplied structure. Check segregation in castings, grain flow in forgings and layer direction in deposits. Time and strength are uncalibrated.'),'tech-note');
}
function lesson(t,type){
  if(mills.includes(type))return t('刀具中心沿显示的折返路径进给。切深从原顶面量起，重叠处只保留较深的刀痕。边缘误差约为半个网格对角线。','A flat cutter sweeps the shown passes. Depth starts at the original top. Overlaps retain the deeper cut. Edge resolution is about half a cell diagonal.');
  if(holes.includes(type))return t('从左端进刀。钻孔开底孔，扩孔去较多余量，镗削修正孔径，铰削和珩磨只宜去小余量。未模拟钻尖、偏心与磨粒。','Feed from the left face. Drill a pilot, enlarge, bore to correct size, then ream or hone a small allowance. Drill points, runout and abrasives are omitted.');
  if(type==='gear')return t('按齿顶圆包络检查毛坯，在现有通孔外生成齿形。检查根切和两轮模数。','The tip circle must fit inside the blank. Check undercut and mating gear module.');
  if(type==='grind')return t('外圆磨削用于小余量精整。模型切除指定包络，不估算砂轮粗糙度。','Use a small finishing allowance. The wheel removes the selected envelope. Grit roughness is unknown.');
  if(cuts.includes(type))return t('前角影响切屑流动，后角避免后刀面摩擦。主偏角改变未变形切屑厚度。低速黏附可能形成积屑瘤，高速热负荷可能加剧磨损。理想车纹 Ra ≈ f²/(32r)，小进给近似。输入自己的比切削力才估算 Fc 和功率。','Rake redirects the chip and relief clears the flank. Entry angle changes uncut thickness. Adhesion may grow a built-up edge. Heat can accelerate wear. Ideal Ra ≈ f²/(32r) at small feeds. Supply a specific cutting force to estimate Fc and power.');
  if(type==='cast')return t('型腔按补偿率放大，充型不足沿轴向截短，冷却后按线收缩率缩放。冒口仅改变缩孔风险标记。脱模后空隙率参与质量计算。未求解流动和凝固前沿。','Pattern correction enlarges the mould. Incomplete filling shortens the blank. Linear contraction follows. Risers affect risk flags only. Voids reduce mass. Flow and solidification fronts are illustrative.');
  if(type==='weld')return t('按同材配板叠加并添加三角形焊道。热伸长为 αΔT 乘焊宽，约束收缩可能引起拉应力和角变形。查看组织页的热影响区。','A matching plate and triangular bead add material. Free expansion equals αΔT times bead width. Restrained cooling may leave tension and angular distortion. Inspect the HAZ in Structure.');
  if(type==='additive')return t('按方形道截面与材料体积估算净沉积时间。观察选定层的铺丝方向与孔隙。较厚层阶梯纹更明显。未计转场和支撑。','Net print time assumes a square road. Inspect direction and gaps on one layer. Taller layers accentuate stair steps. Travel moves and supports are omitted.');
  if(forming.includes(type))return t('按等体积塑性变形计算。镦粗缩短轴向，拉拔减小截面，模锻按图纸分配材料并校正径向尺寸，轧制假设宽展为零。','Deformation conserves volume. Upsetting shortens the stock, drawing reduces area, die forging redistributes volume along the drawing and rolling neglects spread.');
  return t('Empiria 有限体积法计算代表截面的冷却初段。相图给出峰温平衡相，淬硬和回火是教学判据。冷却路径结束回到 20 °C。','Empiria finite volumes model early cooling in a sample section. The diagram gives peak equilibrium phases. Quench and temper use teaching rules. The cycle ends at 20 °C.');
}

// This small view is also the path scrubber. The main viewport receives the
// actual final solid. Only explicit confirmation writes the staged operation.
function pathView(canvas,part,result,op,fraction){
  const c=canvas.getContext('2d'),g=part.actual;
  c.clearRect(0,0,600,216);c.fillStyle='#eef1e9';c.fillRect(0,0,600,216);
  c.save();
  if(result.paths){
    const additive=op.type==='additive',W=additive?result.width:g.block.width,L=g.length;
    c.translate(25,190);c.scale(550/L,-164/W);c.fillStyle='#d6dfd5';c.fillRect(0,0,L,W);
    const end=Math.ceil(fraction*result.paths.length);
    for(const [i,p] of result.paths.entries()){
      const [x,y,X,Y]=additive?p:[p[0],p[1]+W/2,p[2],p[1]+W/2];
      c.strokeStyle=i<end?'#2c6959':'#81978c';
      c.lineWidth=additive?Math.min(result.layer,W/50):Math.max(W/150,result.tool*.8);
      c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
      if(i===end-1){
        c.fillStyle='#b6512d';c.beginPath();c.arc(X,Y,(result.tool??W/12)/2,0,2*Math.PI);c.fill();
      }
    }
  }else if(cuts.includes(op.type)){
    const blank=part.original??g,R=Math.max(...blank.sections.flatMap(s=>[s.d0,s.d1]));
    const at=x=>54+500*x/blank.length;
    c.fillStyle='#b0bfb6';c.fillRect(18,22,36,172);
    c.fillStyle='#3b5e54';c.fillRect(19,106+65*Math.sin(4*Math.PI*fraction),34,5);
    for(const [shape,color]of [[blank,'#d6c3b0'],[g,'#72968b']]){
      c.fillStyle=color;
      for(const s of shape.sections)for(const sign of [-1,1]){
        const y=d=>108+sign*68*d/R;
        c.beginPath();c.moveTo(at(s.x0),y(s.d0));c.lineTo(at(s.x1),y(s.d1));c.lineTo(at(s.x1),y(s.b1));c.lineTo(at(s.x0),y(s.b0));c.closePath();c.fill();
      }
    }
    const x=Math.min(g.length,result.x0+fraction*(result.x1-result.x0)),y=108-68*diameter(g,x,result.inner)/R;
    c.fillStyle='#934527';c.beginPath();c.moveTo(at(x),y);c.lineTo(at(x)-18,y-36);c.lineTo(at(x)+32,y-36);c.closePath();c.fill();
    c.lineWidth=3;c.strokeStyle='#3c5149';c.setLineDash([13,7]);c.beginPath();c.moveTo(8,108);c.lineTo(585,108);c.stroke();
  }else{
    const trace=result.trace;
    if(trace){
      ['#98401e','#846923','#265855'].forEach((color,i)=>{
        c.strokeStyle=color;c.lineWidth=4;c.beginPath();
        const all=trace.map(row=>row[1]),min=Math.min(...all),max=Math.max(...all);
        trace.forEach((row,j)=>c.lineTo(22+550*j/(trace.length-1),22+164*(max-row[i+1])/Math.max(1,max-min)));c.stroke();
      });
    }else{
      c.fillStyle='#52675b';c.fillRect(24,22,552,172);
      const width=op.type==='cast'?Math.min(1,3*fraction)*result.fill:1;
      c.fillStyle=op.type==='cast'&&fraction<.7?'#bd6635':'#beccbf';
      c.fillRect(42,38,516*width,140);
      if(op.type==='weld'){
        const x=42+516*result.seam/g.length;
        c.fillStyle='#d3986a';c.fillRect(x-516*result.haz/g.length,38,1032*result.haz/g.length,140);
        c.fillStyle='#934527';c.fillRect(x-5,38,10,140*fraction);
      }
    }
  }
  c.restore();
}
export function mountProcess(root,ctx){
  const {t,part,mode}=ctx,g=part.actual,L=g.length;
  const body=el(root,'div',null,'tp-root');
  const label=el(body,'label',t('加工方法','Operation')),select=el(label,'select');
  select.dataset.process='type';
  for(const [title,types] of [[t('切削与磨削','Machining'),cuts],[t('铣削与孔位','Milling'),mills],
    [t('塑性成形','Forming'),forming],[t('铸造与连接','Casting and joining'),['cast','weld','additive']],
    [t('热处理','Thermal'),['heat','harden']]]){
    const group=el(select,'optgroup');group.label=title;
    for(const type of types){const item=el(group,'option',tr(t,type));item.value=type}
  }
  const last=part.history?.findLast(e=>e.action==='process');
  select.value=g.block?'plane':g.gear?'harden':last?.op.type==='turn'?'finish':'turn';
  const pane=el(body,'div');
  let cleanup=()=>{};
  function setup(){
    cleanup();pane.replaceChildren();
    const type=select.value,round=cuts.includes(type),milling=mills.includes(type),inner=holes.includes(type);
    const isStock=type==='cast'||type==='additive';
    const inputs={},first=el(pane,'div',null,'tech-pair');
    const advanced=el(pane,'details');
    el(advanced,'summary',t('刀具与工艺参数','Tool and process settings'));
    const extra=el(advanced,'div',null,'tech-pair');
    let pending=null,job=0,stage=null,cur=null,frame=0;
    function field(k,value,where=first,caption=null){
      const choose=Array.isArray(value),check=typeof value==='boolean';
      const suffix=choose||check?'':unit(k);
      const l=el(where,'label',(caption??tr(t,k))+(suffix?' · '+suffix:''),check?'tp-check':'');
      const v=el(l,choose?'select':'input');
      v.dataset.process=k;
      if(choose){for(const code of value){const o=el(v,'option',tr(t,code));o.value=code}}
      else if(check){v.type='checkbox';v.checked=value}
      else{v.type='number';v.step='any';v.value=value==null?'':fmt(value,6)}
      inputs[k]=v;
      return v;
    }
    const mid=part.design.sections[0];
    const innerTarget=mid.b0||Math.min(10,mid.d0*.4);
    const end=Math.min(L,mid.x1),D=diameter(g,end/2);
    if(round){
      if(type==='gear'){
        field('module',part.design.gear?.module??2);field('z',part.design.gear?.z??20);field('angle',part.design.gear?.angle??20);
      }else if(type==='face')field('depth',Math.max(.5,L-part.design.length));
      else if(type==='part'){field('x',L*.6);field('width',Math.min(2,L/10))}
      else if(type==='profile')field('allowance',0);
      else if(inner){
        field('diameter',Math.min(D*.9,innerTarget));field('depth',L);
      }else if(type==='chamfer'){field('x1',L);field('width',1);field('depth',1)}
      else{
        field('x0',0);field('x1',type==='groove'?Math.min(end,4):end);
        const target=D>mid.d0?mid.d0+(type==='turn'?Math.min(.5,(D-mid.d0)*.5):0):D-(type==='grind'?.02:.2);
        field('diameter',target);field('depth',(D-target)/2,first,t('径向切深','Radial depth'));
      }
      field('clamped',true);
      field('rpm',600,extra);field('feed',type==='finish'?.08:.2,extra);
      field('cuttingSpeed',Math.PI*D*.6,extra);
      if(!inner||type==='bore'){
        field('radius',.8,extra);field('rake',8,extra);field('clearance',7,extra);field('lead',90,extra);
        field('kc',null,extra);
      }
      field('tolerance',.02,extra);
    }else if(milling){
      const W=g.block?.width??L,H=g.block?.height??D;
      field('tool',Math.min(W,L)/5);
      field('depth',type==='spot'?H:Math.min(2,H/5));field('stepDown',Math.min(1,H/5));
      if(!['plane','flatGrind'].includes(type)){
        field('x0',type==='spot'?L/2:L/6);
        if(type!=='spot')field('x1',L*.84);
        field('y0',['slot','spot'].includes(type)?0:-W*.3);
        if(!['slot','spot'].includes(type))field('y1',W*.3);
      }
      field('feed',.08,extra,t('每齿进给','Feed per tooth'));field('rpm',800,extra);field('teeth',4,extra);
    }else if(forming.includes(type)){
      if(type==='die')field('allowance',0);
      else field('reduction',.15);
      field('temperature',20);
    }else if(isStock){
      field('allowance',1);
      if(type==='cast'){
        field('fill',1);field('shrink',.02);field('compensation',.02);field('porosity',.01);field('riser',true);
      }else{
        field('layer',.25);field('infill',.95);field('angle',['0','90'],first,t('路径角 °','Path angle °'));
        field('offset',.5);field('speed',30);
      }
      el(first,'p',t('比率取 0–1。按图纸重新制坯，补料或返料单独列出。','Fractions use 0–1. A new blank follows the drawing. Net charge is shown separately.'),'tech-note tp-wide');
    }else if(type==='weld'){
      field('joint',['butt','lap','corner']);field('length',L/2);field('bead',Math.min((g.block?.height??D)/2,L/10));field('temperature',1200);
    }else{
      field('temperature',850);field('cooling',['water','oil','air','furnace']);
      if(type==='harden')field('depth',1);
    }
    if(!extra.children.length)advanced.remove();
    if(mode==='free')advanced.open=true;
    const graph=el(pane,'div',null,'tp-chart');
    const canvas=el(graph,'canvas');canvas.width=600;canvas.height=216;
    canvas.setAttribute('aria-label',t('预览刀位或工艺过程','Tool position or process preview'));
    const caption=el(graph,'small');
    const progress=el(graph,'input');
    progress.type='range';progress.min=0;progress.max=1000;progress.value=1000;progress.dataset.process='progress';
    progress.setAttribute('aria-label',t('工序进度','Progress'));
    const buttons=el(pane,'div',null,'tech-actions'),error=el(pane,'p',null,'tech-risk');
    error.setAttribute('role','status');
    const output=el(pane,'div');
    const apply=button(buttons,t('执行工序','Apply'),()=>{if(pending)ctx.run('process',pending)},'tech-main');
    apply.dataset.process='apply';
    const add=button(buttons,t('加入路线','Queue step'),()=>ctx.run('route',{ops:[...ctx.project.route,read()]}));
    add.dataset.process='queue';
    const play=button(buttons,t('演示','Play'),start);
    const stop=button(buttons,t('取消预览','Cancel preview'),cancel);
    function cancel(){
      cancelAnimationFrame(job);cancelAnimationFrame(frame);job=frame=0;
      pending=null;stage=cur=null;ctx.preview(null);graph.hidden=true;output.replaceChildren();
      apply.disabled=play.disabled=true;error.textContent='';
      again.hidden=false;stop.hidden=true;
    }
    const again=button(buttons,t('重新预览','Preview'),refresh);again.hidden=true;
    const guide=el(pane,'details');guide.open=mode==='learn';
    el(guide,'summary',t('机理与边界','Mechanism and limits'));
    el(guide,'p',lesson(t,type),'tech-note');
    if(mode!=='explore')el(guide,'p',t('工时只含理想进给。温度、磨损和目标精度须经实测确认。','Time covers ideal feed only. Confirm temperature, wear and precision by experiment.'),'tech-note');
    function read(){
      const op={type};
      for(const [k,v]of Object.entries(inputs)){
        if(k==='cuttingSpeed'||k==='kc'&&!v.value||k==='depth'&&inputs.diameter&&!inner)continue;
        if(v.type==='checkbox')op[k]=v.checked;
        else if(v.type==='number'||k==='angle')op[k]=v.value===''?NaN:Number(v.value);
        else op[k]=v.value;
      }
      return op;
    }
    function draw(){
      if(!cur)return;
      const f=progress.valueAsNumber/1000;
      pathView(canvas,stage,cur,pending,f);
      const step=type==='cast'?[t('浇注','Pour'),t('充型','Fill'),t('凝固','Freeze'),t('收缩','Shrink'),t('脱模','Release')][Math.floor(f*4.999)]:
        cur.trace?t('表面、次表面与心部冷却','Surface, subsurface and core cooling'):
        cur.paths?t('俯视刀路','Plan path'):round?t('刀位与工件截面','Tool and section'):t('成形示意','Forming sketch');
      caption.textContent=step+' · '+Math.round(100*f)+'%'+(cur.skip>1?t(' · 抽样',' · sampled'):'');
    }
    function start(){
      if(!cur)return;
      cancelAnimationFrame(frame);
      const begin=performance.now();
      function advance(now){
        progress.value=Math.min(1000,(now-begin)/2.6);draw();
        if(progress.valueAsNumber<1000)frame=requestAnimationFrame(advance);
      }
      frame=requestAnimationFrame(advance);
    }
    function refresh(){
      cancelAnimationFrame(frame);cancelAnimationFrame(job);
      pending=stage=cur=null;apply.disabled=play.disabled=true;
      output.replaceChildren();error.textContent='';again.hidden=true;stop.hidden=false;
      graph.hidden=true;
      const op=read();
      add.disabled=Object.values(op).some(Number.isNaN);
      job=requestAnimationFrame(()=>{
        try{
          stage={...part,original:g};
          cur=processPart(stage,op);
          pending=op;
          ctx.preview(stage.actual);
          graph.hidden=false;apply.disabled=play.disabled=false;
          progress.value=1000;draw();readout(output,t,cur);
        }catch(e){
          ctx.preview(null);
          error.textContent=tr(t,e.message);
          if(e.message.startsWith('geometry/'))error.textContent=t('尺寸不合法。请检查材料余量和壁厚。','Check dimensions, stock allowance and wall thickness.')+' '+e.message;
        }
      });
    }
    function update(v){
      if(round){
        const position=inner?0:((inputs.x0?.valueAsNumber??0)+(inputs.x1?.valueAsNumber??L))/2;
        const d=diameter(g,Math.max(0,Math.min(L,position||0)));
        if(inputs.diameter&&!inner){
          if(v===inputs.depth)inputs.diameter.value=fmt(d-2*v.valueAsNumber,6);
          else inputs.depth.value=fmt((d-inputs.diameter.valueAsNumber)/2,6);
        }
        const speedD=inner?inputs.diameter.valueAsNumber:d;
        if(v===inputs.cuttingSpeed)inputs.rpm.value=fmt(1000*v.valueAsNumber/(Math.PI*speedD),4);
        else inputs.cuttingSpeed.value=fmt(Math.PI*speedD*inputs.rpm.valueAsNumber/1000,4);
      }
      refresh();
    }
    for(const v of Object.values(inputs))v.oninput=()=>update(v);
    progress.oninput=()=>{cancelAnimationFrame(frame);draw()};
    update(null);
    cleanup=()=>{cancelAnimationFrame(job);cancelAnimationFrame(frame)};
  }
  select.onchange=setup;setup();routeStudy(body,ctx);
  return ()=>{cleanup();body.remove()};
}
