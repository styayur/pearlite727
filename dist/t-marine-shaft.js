import {shaft,shaftFrom,shaftDefaults} from './t-marine-power.js';
import {pi,clamp,abs,series,number} from './t-marine-math.js';
import {el,btn,fmt,svg,scene,rect,circle,path,line,text,arrow,heading,layout,panel,attrs,colors,
  explain,chart,range,results,saved,bindInfo,currentSource,route,legend} from './t-marine-ui.js';

function drive(parent,ctx,x,y){
  const {t}=ctx;
  const fig=el(parent,'figure',null,'sea-plate');
  const s=scene(fig,744,211,t('主机、联轴器、中间轴、支承、艉轴与桨','Engine, coupling, bearings, intermediate shaft, tail and propeller'));
  const map=v=>130+v/y.L*529;
  const group=()=>svg(s,'g');
  const motor=group(),coupling=group(),shaft=group(),tail=group(),prop=group();
  const motorColor='#658774',ink='#284b41',bronze='#c39a69';
  rect(motor,9,110,87,13,'#a2afa4');rect(motor,14,53,77,57,motorColor,ink,5);
  for(let i=0;i<4;i++){
    const l=18+i*18;
    rect(motor,l,42,14,15,'#90ac97',ink,2);rect(motor,l+2,38,10,4,ink);
    rect(motor,l,75,14,31,'#90ac97',ink,3);circle(motor,l+7,91,3,'#536e5e');
  }
  rect(motor,14,62,77,6,'#bfc9c3');
  rect(coupling,91,81,43,23,'#a0b4b2');rect(coupling,102,61,11,63,'#88a09e');
  rect(coupling,115,61,10,63,'#aabcb9');
  for(const a of [66,114]){rect(coupling,97,a,33,5,'#c6ceca');rect(coupling,96,a-2,5,9,'#7e9693')}
  const maxD=Math.max(...y.parts.flatMap(g=>[g.d0,g.d1]));
  const h=d=>17*d/maxD;
  y.parts.forEach((p,i)=>{
    const x0=map(p.x0),x1=map(p.x1),a=h(p.d0),b=h(p.d1),isTail=i===y.parts.length-1;
    const host=isTail?tail:shaft;
    path(host,'M'+x0+' '+(92-a)+'L'+x1+' '+(92-b)+'V'+(92+b)+'L'+x0+' '+(92+a)+'Z',ink,1,isTail?'#91a9ac':'#b1c6c5');
    line(host,x0,92-a*.6,x1,92-b*.6,'#f0f4ed',1.8);
    if(p.b0||p.b1){
      for(const j of [-1,1])line(host,x0,92+j*h(p.b0),x1,92+j*h(p.b1),'#526862',1,'4 3');
    }
  });
  const trans=map(x.length);
  rect(tail,trans-6,65,12,54,'#789693');line(tail,trans,65,trans,119);
  for(const sign of [1,-1]){
    const blade=svg(prop,'g',{transform:sign<0?'rotate(180 670 92)':undefined});
    path(blade,'M664 91Q647 64 650 39Q664 17 690 22Q710 24 692 47Q674 65 677 92Z',ink,1.2,bronze);
    path(blade,'M671 88Q648 42 690 27','#956d45');
  }
  path(prop,'M657 76L684 82L703 89V95L684 103L657 108Z',ink,1,'#a87c53');
  line(s,83,92,713,92,'#365551',1,'9 4 2 4');
  arrow(s,713,92,738,92,colors[2]);
  text(s,740,79,'T','end',colors[2],16);
  text(s,52,25,'1');text(s,114,45,'2');text(s,(130+trans)/2,49,'3');text(s,(659+trans)/2,49,'4');text(s,676,17,'5');
  const blocks=[];
  const peak=Math.max(1,...y.reactions.map(abs));
  for(let i=0;i<3;i++){
    const host=group(),v=y.reactions[i],u=map(y.positions[i]),color=v<0?colors[1]:colors[0];
    blocks.push(host);
    rect(host,u-17,108,34,8,bronze);
    rect(host,u-21,116,42,8,'#98aaa6');
    rect(host,u-17,68,34,8,bronze);
    rect(host,u-21,60,42,8,'#becac4');
    path(host,'M'+u+' 124v4l-7 3l14 4l-14 4l14 4l-7 3v4',ink,1.5);
    line(host,u-22,151,u+22,151,ink,2);
    for(let j=-3;j<=3;j++)line(host,u+j*6,152,u+j*6-5,157,'#79857d');
    const z=12+24*abs(v)/peak;
    if(v<0)arrow(host,u,53-z,u,53,color,2);
    else arrow(host,u,53,u,53-z,color,2);
    text(host,u,177,'R'+(i+1),'middle',color,15);
    text(host,u,196,fmt(v/1000,2)+' kN','middle',color,15);
  }
  const bearingTip=(i)=>t('支座','Support')+' '+(i+1)+' · x '+fmt(y.positions[i])+' mm · R '+fmt(y.reactions[i],1)+' N';
  const pieces=[
    ['1 '+t('主机','Engine'),t('主机经联轴器输出功率','Engine output')+' '+fmt(y.power)+' kW',[motor]],
    ['2 '+t('联轴器','Coupling'),t('传递扭矩。横向模型忽略其质量。','Transmits torque. Coupling mass omitted from bending.')+' '+fmt(x.torque)+' N·m',[coupling]],
    ['3 '+t('中间轴','Intermediate'),fmt(x.length)+' mm · '+(y.parts.length-1)+' '+t('段','sections')+' · E '+fmt(y.E/1000)+' GPa',[shaft]],
    ['4 '+t('艉轴','Tail'),fmt(x.tailLength)+' mm · Ø '+fmt(x.tailDiameter)+' mm · '+t('热态径向间隙','Hot radial gap')+' '+fmt(y.hotClearance/2,5)+' mm',[tail]],
    ['5 '+t('螺旋桨','Propeller'),t('桨吸收扭矩','Absorbed torque')+' '+fmt(y.prop.torque)+' N·m · '+t('推力','Thrust')+' '+fmt(y.prop.thrust)+' N',[prop]],
    ...blocks.map((m,i)=>['R'+(i+1),bearingTip(i),[m]])];
  legend(parent,pieces,t,6);
  el(fig,'figcaption',t('线条按分段长度和轴径分别缩放，轴承符号示意。箭头显示反力方向，虚线标孔。','Separate axial and diameter scales. Symbolic bearings, signed reaction arrows and dashed bore lines.'));
}
export function mount(host,ctx){
  const {t,state}=ctx,title=t('推进轴系校中','Propulsion shaft alignment');
  heading(host,t,title);
  const defaults={...shaftDefaults,station:.25,boreStation:.5};
  const x=saved(state,'inputs',defaults);
  let source=currentSource(ctx,state.source)?state.source:null;
  const {view,controls,lower}=layout(host);
  const status=el(controls,'div'),row=el(controls,'div',null,'sea-row');
  const panelUI=panel(controls,ctx,x),{add}=panelUI;
  const use=btn(row,'marine-use',t('采用轴和配件','Use shaft and mate'),()=>panelUI.attempt(()=>compute(x,bindInfo(ctx,ctx.part,ctx.sleeve))),true);
  const manual=btn(row,'marine-manual',t('改为手填均匀轴','Manual uniform shaft'),()=>panelUI.attempt(()=>compute(saved(state,'manual',defaults),null)));
  if(state.previousInputs)btn(row,'marine-return',t('恢复转入前参数','Restore prior settings'),()=>panelUI.attempt(()=>{
    compute(saved(state,'previousInputs',defaults),currentSource(ctx,state.previousSource)?state.previousSource:null);
    delete state.previousInputs;delete state.previousSource;ctx.go('shaft');
  }));
  add('length',t('中间轴长','Intermediate L')+' · mm',1,100000);
  add('diameter',t('中间轴径','Intermediate Ø')+' · mm',.1,6000);
  add('tailLength',t('艉轴长','Tail L')+' · mm',1,100000);
  add('tailDiameter',t('艉轴径','Tail Ø')+' · mm',.1,6000);
  add('material',t('轴材近似','Elastic model'),[['steel',t('钢','Steel')],['bronze',t('铜合金','Copper alloy')],['aluminium',t('铝','Aluminium')],['castIron',t('铸铁','Cast iron')]]);
  add('torque',t('扭矩','Torque')+' · N·m',-1e8,1e8);add('rpm',t('转速','Speed')+' · rpm',0,30000);
  add('load',t('桨端附加载荷 ↓','Tip force ↓')+' · N',-1e8,1e8);
  add('offset',t('中座垫高','Centre offset')+' · mm',-50,50);
  add('bearingPosition',t('中座位置','Centre x/L'),.025,.975);
  add('stiffness',t('支座刚度','Bearing k')+' · N/mm',1,1e10);
  add('temp',t('轴温','Shaft')+' · °C',-20,180);
  add('sleeveTemp',t('轴套及油温','Bush and oil')+' · °C',-20,180);
  add('clearance',t('冷态直径间隙','Cold Ø gap')+' · mm',-50,50);
  add('gap',t('轴向预留','Axial gap')+' · mm',0,500);
  const detail=panelUI.extra(t('支承、油膜与桨负载','Supports, oil and propeller'));
  for(const [key,label,min,max] of [
    ['front',t('前座位置','Front x/L'),0,.35],['rear',t('后座位置','Aft x/L'),.65,1],
    ['propMass',t('桨质量','Prop mass')+' · kg',.1,1e6],['blade',t('桨径','Prop Ø')+' · m',.005,20],['speed',t('进速','Advance')+' · m/s',0,100],['depth',t('桨轴深度','Hub depth')+' · m',0,100],
    ['oil',t('油黏度','Oil')+' 40°C · Pa·s',.0001,10],['roughness','RMS · μm',.001,200],['ratio',t('轴瓦','Bearing')+' L/D',.005,20],
    ['station',t('实物截面','Journal x/L'),0,1],['boreStation',t('轴套截面','Bore x/L'),0,1]
  ])add(key,label,min,max,'any',detail);
  const rotor=panelUI.extra(t('惯量、激励与离散','Inertias, excitation and mesh'));
  add('driver',t('主机转动惯量','Engine inertia')+' · kg·m²',.0001,1e7,'any',rotor);
  add('driven',t('桨转动惯量','Prop inertia')+' · kg·m²',.0001,1e7,'any',rotor);
  add('order',t('激励阶次','Engine order'),.1,200,'any',rotor);add('damping',t('阻尼比','Damping ratio'),.0001,1,'any',rotor);
  add('intervals',t('目标单元数','Target elements'),2,80,1,rotor);
  const stage=el(view,'div'),warning=el(view,'p',null,'sea-warn'),plots=el(view,'div',null,'sea-graphics');
  const keys=el(view,'div'),extended=el(lower,'div',null,'sea-graphics'),notes=el(lower,'div');
  const scope=t('静态小挠度梁，双向线弹性支承。转子模态为教学估算。','Static small-deflection beam with bilateral springs. Modal estimates for teaching.');
  function compute(raw,bound=source){
    number(raw.station,0,1,'station');number(raw.boreStation,0,1,'station');
    const p=bound?shaftFrom(ctx.part,ctx.sleeve,raw):{...raw,profile:null,density:null,alpha:null};
    const y=shaft(p);
    if(bound&&!source&&!state.manual)state.manual={...x};
    Object.assign(x,p);source=state.source=bound;
    state.inputs={...x,profile:null,density:null,alpha:null};
    if(!bound)state.manual={...state.inputs};
    status.textContent=bound?ctx.part.name+' · r'+ctx.part.revision+' · '+t('全长实际截面。艉轴复制采样轴径。','Actual profile. Tail uses sampled diameter.')+(ctx.sleeve?' '+ctx.sleeve.name+' r'+ctx.sleeve.revision:''):
      t('手动轴段。自重和桨重自动计入。','Manual spans. Shaft and propeller weights included.');
    use.disabled=!ctx.part;manual.hidden=!bound;
    for(const k of ['length','diameter','material','tailDiameter','clearance','ratio','station','boreStation']){
      const input=panelUI.fields.get(k);
      input.disabled=k==='station'?!ctx.part:k==='boreStation'?!ctx.sleeve:!!bound&&(!['clearance','ratio'].includes(k)||!!ctx.sleeve);
      if(input.disabled)input.value=x[k];
    }
    for(const a of [stage,plots,extended,notes])a.replaceChildren();
    drive(stage,ctx,x,y);
    const warnings=[];
    if(y.unloaded)warnings.push(t('负反力表示支座可能脱空，线性双向弹簧结果需重新审查。','A negative reaction suggests lift-off. Reassess the bilateral model.'));
    if(y.reserve<=0)warnings.push(t('热伸长占尽轴向余量。未计算约束热应力。','Thermal growth consumes axial clearance. Restrained stress is not solved.'));
    if(!y.bearing)warnings.push(t('后支承未受压或间隙无效，未求油膜。','No compressive aft load or invalid gap. Oil-film solve withheld.'));
    else if(!y.bearing.converged||!y.bearing.short||!y.bearing.thin||y.bearing.lambda<3)
      warnings.push(t('油膜不足或超出短轴承假设，需核查载荷和尺寸。','Film support or short-bearing assumptions need review.'));
    if(y.torqueMargin<0)warnings.push(t('示例桨需更高扭矩。给定工况并非转速平衡点。','Illustrative propeller demands more torque. The assigned speed is not an equilibrium.'));
    if(!y.prop.submerged)warnings.push(t('桨叶未全浸没。桨负载仅为全浸对照，停报扭矩余量。','Tip exposed. Propeller loads assume full immersion for comparison. Torque margin withheld.'));
    if(!y.prop.physical)warnings.push(t('桨进速超出敞水教学曲线。','Propeller outside the illustrative open-water curve.'));
    if(abs(y.bendingRatio-1)<.12||abs(y.freq/y.torsional-1)<.12)warnings.push(t('接近简化共振点，12% 仅用于课堂提示。','Near a simplified resonance. The 12% band is a teaching cue.'));
    if(y.deflection>.01*y.L)warnings.push(t('挠度较大，线性梁假设可疑。','Large deflection challenges linear beam assumptions.'));
    warning.textContent=warnings.join(' ');
    const plot=(root,k,label,u,n=1)=>chart(root,ctx,{name:k,title:label,unit:u,xLabel:'x',xUnit:'mm',curves:[{label:k,data:y.field.map(r=>[r.x,n*r[k]])}]});
    plot(plots,'y',t('挠度 ↑','Deflection ↑'),'μm',1000);plot(plots,'moment',t('弯矩','Bending moment'),'N·m');
    const rows=[['deflection',t('最大挠度幅值','Max |deflection|'),y.deflection,'mm',5],['stress',t('等效应力峰值','Peak von Mises'),y.stress,'MPa'],
      ['power',t('传递功率','Power'),y.power,'kW'],['twist',t('总扭角','Twist'),y.twist,'°',5],
      ['critical',t('横向临界转速估计','Lateral critical estimate'),y.critical,'rpm'],['torsional',t('扭振固有频率','Torsional mode'),y.torsional,'Hz'],
      ['extension',t('自由热伸长','Thermal growth'),y.extension,'mm'],['reserve',t('剩余轴向间隙','Axial reserve'),y.reserve,'mm'],
      ['hotClearance',t('热态直径间隙','Hot Ø gap'),y.hotClearance,'mm',6],['loss',t('后瓦摩擦功率估计','Aft friction estimate'),y.bearing?.power??null,'W'],
      ['film',t('后瓦最小油膜','Min. aft film'),y.bearing?.hMin??null,'μm'],['torqueMargin',t('给定减桨扭矩','Torque margin'),y.torqueMargin,'N·m'],
      ...y.reactions.map((v,i)=>['R'+(i+1),t('支反力','Reaction')+' R'+(i+1),v,'N'])];
    results(ctx,keys,title,x,y,rows,scope+' '+t('润滑损耗和桨负载为 L1。','Losses and propeller loading use L1 estimates.')+' '+warning.textContent,'L2',bound);
    plot(extended,'angle',t('轴段累积扭角','Cumulative twist'),'°');
    const data=series(121,i=>{const r=i/60;return [r*y.torsional*60/x.order,1/Math.hypot(1-r*r,2*r*x.damping)]});
    chart(extended,ctx,{name:'response',title:t('扭振放大倍数','Torsional amplification'),xLabel:'n',xUnit:'rpm',
      curves:[{label:'A',data}],mark:x.rpm<=data.at(-1)[0]?x.rpm:null});
    el(notes,'p',scope+' '+t('L2 静力及理想振动，L1 润滑损耗和桨负载。','L2 statics and ideal modes. L1 losses and propeller load.'));
    explain(notes,t('平衡、弯曲和扭转','Equilibrium, bending and torsion'),
      'EI y⁗ = q · Rᵢ = kᵢ(δᵢ−yᵢ) · φ = Σ TL/(GJ) · P = Tω',
      fmt(y.intervals)+' '+t('个梁单元。截面以中点近似。','beam elements with midpoint sections.')+
      ' E '+fmt(y.E/1000)+' GPa · G '+fmt(y.G/1000)+' GPa · ΣF '+fmt(y.balance,6)+' N · ΣM '+fmt(y.momentResidual,5)+' N·mm','marine-shaft',t);
    explain(notes,t('临界转速和双转子','Critical speed and two rotors'),
      'ω₁² ≈ 2U / [∫y² dm + mₚ yₚ²] · ωₜ² = kₜ(1/J₁+1/J₂) · ΔL = αLΔT',
      t('取纯重力挠曲线作试函数。扭振忽略轴身惯量。后轴承用该处热直径和弹簧反力，不迭代热平衡。阶次激励','Gravity-only shape. Torsional shaft inertia omitted. The aft film uses local hot diameter and reaction without thermal iteration. Excitation')+
      ' '+fmt(y.freq)+' Hz · A '+fmt(y.amplification)+' · α '+fmt(y.expansion*1e6)+' μm/(m·K)','marine-vibration',t);
  }
  panelUI.change=p=>compute(p);const old=state.source;compute(x);
  if(old&&!source)panelUI.alert.textContent=t('工件选择已变，需重新选用实际轮廓。','Selection changed. Reapply the actual profile.');
  btn(controls,'marine-film',t('把后瓦工况送入润滑实验','Open aft film in Bearings'),()=>panelUI.attempt(()=>{
    const y=shaft(x);
    if(!y.bearing)throw Error('marine/clearance');
    ctx.labs.bearing={...ctx.labs.bearing,source:null,previousInputs:ctx.labs.bearing?.inputs??null,previousSource:ctx.labs.bearing?.source??null,inputs:{diameter:y.journalD*(1+y.expansion*(x.temp-20)),clearance:y.hotClearance,
      load:y.reactions[2],rpm:x.rpm,ratio:x.ratio,temp:x.sleeveTemp,viscosity:x.oil,roughness:x.roughness,mode:'balance'}};
    ctx.go('bearing');
  }));
  route(controls,'flow/propeller',t('查看螺旋桨','Explore propeller'));
}
