import {missions,defaults,plan} from './tech-missions.js';
import {tr} from './tech-process-labels.js';
import {el,row,grid,note,btn,choose,field,table,fmt,fold,svg} from './tech-ui.js';
import {report} from './tech-archive.js';

const labels={
  d:['基准直径 mm','Nominal Ø mm'],blank:['毛坯直径 mm','Stock Ø mm'],land:['轴颈长度 mm','Journal mm'],
  tolerance:['公差 ± mm','Tolerance ± mm'],feed:['进给 mm/r','Feed mm/rev'],module:['模数 mm','Module mm'],
  z:['主动齿数','Input teeth'],ratio:['齿数比','Teeth ratio'],angle:['压力角 °','Pressure angle °'],
  rpm:['转速 r/min','Speed rpm'],clearance:['冷态间隙 mm','Cold gap mm'],hot:['温度 °C','Temperature °C'],
  mu:['摩擦系数 μ','Friction μ'],load:['载荷 N','Load N'],porosity:['孔隙率 0–1','Porosity 0–1'],
  offset:['曲柄半径 mm','Crank throw mm'],fillet:['圆角半径 mm','Fillet mm'],torque:['扭矩 N·m','Torque N·m'],
  blades:['叶片数','Blades'],span:['叶展 mm','Span mm'],pitch:['安装角 °','Pitch °'],
  gap:['直径间隙 mm','Diametral gap mm'],outputRpm:['输出 r/min','Output rpm'],center:['中心距 mm','Centres mm'],
  pressure:['平均压强 MPa','Pressure MPa'],frictionW:['摩擦功率 W','Friction W'],hotBore:['热态孔径 mm','Hot bore mm'],
  Jp:['截面极惯性矩 mm⁴','Polar area moment mm⁴'],tau:['名义扭转应力 MPa','Nominal shear MPa'],pinForce:['曲柄切向力 N','Pin load N'],moment:['不平衡量 g·mm','Unbalance g·mm'],
  correction:['配重 g','Balance mass g'],force:['离心力 N','Centrifugal force N'],tipSpeed:['叶尖速度 m/s','Tip speed m/s'],
  stock:['取毛坯','Stock'],assemble:['试装','Assemble'],service:['工况分析','Service'],outer:['量外径','Check OD'],
  inner:['量内径','Check bore'],roughness:['测粗糙度','Roughness'],roundness:['测圆度','Roundness'],cylindricity:['测圆柱度','Cylindricity']
};
const causes={
  size:['读数超出公差。保留磨削余量，从毛坯重做。','Out of tolerance. Leave grinding stock and remake.'],
  gap:['热膨胀耗尽间隙。增加冷态间隙或降低轴温。','Expansion consumed the gap. Increase cold clearance or cool the shaft.'],
  friction:['摩擦功率超过本课 80 W 目标。改善润滑或降低载荷。','Above the exercise target of 80 W. Improve lubrication or reduce load.'],
  mesh:['中心距与齿形不匹配。恢复标准中心距再啮合。','Centres are incompatible. Restore standard spacing.'],
  pores:['孔隙率超过本课 2% 目标。补缩并降低卷气。','Above the 2% exercise limit. Improve feeding and reduce trapped gas.'],
  notch:['过渡太陡。放大圆角并检查轴肩位置。','Abrupt shoulder. Increase the radius and recheck the journal.'],
  balance:['模拟首叶质量亏损超过 2%。改善补缩或在等半径补重。','First blade exceeds the 2% mass-loss exercise limit. Correct the casting or balance at equal radius.']
};
const concepts=[
  ['直径必须同时满足图纸与试装。磨小的轴可能仍能转动。','Check the drawing and the fit. An undersize journal can still turn.'],
  ['比较中心距与 m(z₁+z₂)/2。根切风险、错位与硬化层影响寿命，运动学不能预测断齿。','Compare centres with m(z₁+z₂)/2. Inspect undercut, alignment and case depth. Kinematics cannot predict fracture.'],
  ['比较油膜良好 μ=0.012 与边界摩擦 μ=0.15 的 μFv 和热间隙。磨损只作风险解释。','Compare a lubricated contact at μ=0.012 with boundary friction at μ=0.15 using μFv and hot clearance. Wear risk is qualitative.'],
  ['上中下三截面共用孔轴基准。检查铸造孔隙、珩磨与膨胀，转到组织页观察基体。','Inspect the three bore levels, honing, casting voids and expansion. Open Structure to examine the matrix.'],
  ['轴向包络与偏心示意分开。τ = 16T/(πd³)，圆角与轴颈比低于 0.03 时提示疲劳缺口风险。未求解三维应力或寿命。','The offset drawing supplements the revolved envelope. τ = 16T/(πd³). A blend ratio below 0.03 flags fatigue risk. No 3D stress or life prediction.'],
  ['车削质量只计桨毂。叶片用厚 4 mm 的等效薄片，按各叶质量矩矢量和配平。盐水腐蚀和叶背低压空蚀只作风险提示。','The stock ledger covers the hub. Balance separate equivalent 4 mm blades by mass moments. Consider salt corrosion and suction-side cavitation qualitatively.']
];
function schematic(root,i,c,t){
  if(i<4)return;
  const put=svg(root,360,160,t('结构示意','Schematic'));
  const outline={stroke:'#315d4b','stroke-width':1.35,fill:'#a1b9b1'};
  if(i===4){
    const y=102-c.offset;
    put('path',{d:'M12 102H348',stroke:'#687b72','stroke-dasharray':'9 5'});
    for(const x of [24,240])put('rect',{...outline,x,y:88,width:96,height:28,rx:3});
    for(const x of [116,212])put('rect',{...outline,x,y:y-24,width:32,height:c.offset+48,rx:Math.min(14,c.fillet*2)});
    put('rect',{...outline,x:148,y:y-13,width:64,height:26});
    put('text',{x:160,y:y-20,fill:'#1c4239','font-size':12},'e '+c.offset);
    put('text',{x:126,y:146,fill:'#1c4239','font-size':12},'R '+c.fillet+' mm');
  }else{
    const reach=34+Math.min(c.span,180)*.2;
    for(let k=0;k<c.blades;k++){
      put('path',{...outline,fill:k?'#b08a57':'#c69161',transform:'translate(180 80) rotate('+(360*k/c.blades)+') skewX('+c.pitch*.3+')',
        d:'M-8 0Q-29 -'+reach+' 2 -'+reach+' Q25 -'+reach+' 8 0Z'});
    }
    for(const r of [16,6])put('circle',{...outline,cx:180,cy:80,r,fill:r===16?'#d1b087':'#eff2eb'});
    put('text',{x:12,y:23,'font-size':12,fill:'#38584c'},c.blades+' × '+c.pitch+'°');
  }
}
export function mountMissions(root,ctx){
  const {t,project:p,view,run}=ctx;
  const current=p.missions.at(-1),i=view.mission??current?.index??0;
  const last=current?.index===i?current:null;
  const c=view.settings[i]??={...defaults[i],...last?.config};
  const select=choose(root,t('工程任务','Engineering mission'),'mission',missions.map(([a,b],k)=>[k,'M'+(k+1)+' · '+t(a,b)]),i,k=>{
    view.mission=+k;ctx.refresh();
  });
  select.id='mission';
  el(root,'h3',t(...missions[i].slice(2)));
  const more=fold(root,t('图纸与工况','Drawing and conditions'),!last);
  const params=grid(more);
  const configs=[['medium','low','high'],['medium','high'],['bronze','brass'],['castIron'],['medium','high'],['bronze','brass']][i];
  choose(params,t('材料','Material'),'material',configs.map(id=>[id,ctx.materialName(id)]),c.material,k=>c.material=k);
  for(const [k,v] of Object.entries(defaults[i]))if(k!=='material'){
    const input=field(params,t(...labels[k]),k,c[k]??v);
    input.oninput=()=>{c[k]=input.valueAsNumber;preview(true)};
  }
  const drawing=el(more,'div'),route=el(root,'div');
  const title=s=>s.action==='assemble'?t(...labels.assemble):labels[s.op.type]?t(...labels[s.op.type]):tr(t,s.op.type);
  function preview(edit=false){
    drawing.replaceChildren();
    try{
      const recipe=plan(i,c);
      schematic(drawing,i,c,t);
      for(const stock of recipe.stock){
        const g=stock.design;
        note(drawing,stock.name+' · L '+g.length+' mm · Ø '+g.sections.map(s=>fmt(s.d0)+(s.b0?' / '+fmt(s.b0):'')).join(' → '));
      }
      if(!last||edit)ctx.preview(recipe.stock[0].design);
    }catch(e){note(drawing,e.message)}
  }
  preview();
  const buttons=row(route);
  const start=(fault,finish)=>run('mission',{start:true,index:i,config:c,fault,finish});
  if(last&&!last.result){
    const {steps}=plan(i,last.config,last.fault),next=steps[last.cursor];
    btn(buttons,'next',t('下一步','Next')+' · '+title(next),()=>run('mission',{}),true);
    btn(buttons,'complete',t('完成余下工序','Finish route'),()=>run('mission',{finish:true}));
    note(route,last.cursor+' / '+steps.length+' · '+t('本次使用取料时的图纸。修改后另起方案。','This run uses the starting drawing. Changes apply to the next run.'));
  }
  btn(buttons,'start',t('领取毛坯','Take stock'),()=>start(false,false),!last);
  btn(buttons,'make',last&&!last.result?.pass?t('修正并重做','Correct and remake'):t('按图制造','Run route'),()=>start(false,true),!!last?.result&&!last.result.pass);
  btn(buttons,'fault',i===2?t('轴温升至 300 °C','Test shaft at 300 °C'):t('复现故障','Run fault'),()=>start(true,true));
  if(last?.result){
    const r=last.result;
    const state=el(root,'p',r.pass?t('达到本次教学目标','Exercise target reached'):t(...causes[r.reason]),r.pass?'tech-progress':'tech-risk');
    state.dataset.outcome=r.pass?'pass':'fail';
    const add=table(root,[t('教学计算','Teaching calculation'),t('结果','Value')]);
    for(const [k,v] of Object.entries(r))if(typeof v==='number'&&labels[k]){
      add(k==='ratio'&&i===4?'r / D':t(...labels[k]),fmt(v,5));
    }
    if(r.undercut)note(root,t('存在根切风险','Undercut risk'));
    const options=row(root);
    btn(options,'case-report',t('导出本次报告','Case report'),()=>ctx.download('M'+(i+1)+'-'+last.id+'.json',
      JSON.stringify({run:last,engineering:report(p,p.parts.filter(x=>last.ids.includes(x.id)))},null,2),'application/json'));
    if(i===3)btn(options,'micro',t('观察组织','Inspect matrix'),()=>ctx.go('structure'));
    if(i<3)btn(options,'inspect-joint',t('查看装配','Assembly'),()=>ctx.go('assembly'));
  }
  if(i>=4||ctx.mode!=='explore')note(root,t(...concepts[i]));
  const list=fold(root,t('制造顺序','Route'),!last?.result);
  try{
    const recipe=plan(i,last?.config??c,last?.fault);
    const ol=el(list,'ol',null,'tech-list');
    recipe.steps.forEach((s,k)=>el(ol,'li',recipe.stock[s.which].name+' · '+title(s)+(s.op.diameter?' Ø '+fmt(s.op.diameter):''),
      k<(last?.cursor??0)?'done':k===(last?.cursor??0)?'next':''));
  }catch(e){note(list,e.message)}
  const previous=p.missions.filter(m=>m.index===i&&m.result);
  if(previous.length){
    const host=ctx.adjacent;
    el(host,'h3',t('方案对照','Route comparison'));
    const add=table(host,[t('方案','Run'),t('质量 g','Mass g'),t('利用率','Yield'),t('工序','Steps'),t('已计时 s','Timed s'),t('判定','Decision')],true);
    for(const m of previous.slice().reverse()){
      const mass=m.metrics.reduce((s,r)=>s+r.mass,0),chips=m.metrics.reduce((s,r)=>s+r.chips,0);
      const cells=add('',fmt(mass),fmt(100*mass/(mass+chips),1)+'%',m.log.length,fmt(m.metrics.reduce((s,r)=>s+r.seconds,0),1),m.result.pass?'✓':t('复核','Review'));
      btn(cells[0],'review',m.metrics[0].name,()=>ctx.detail(t('工艺记录','Run record'),m));
    }
    note(host,t('利用率按最近一次制坯后的材料计算，时间只含有时长模型的工序。','Yield starts at the latest blank. Time covers timed steps only.'));
  }
}
