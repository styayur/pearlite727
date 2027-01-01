import {network,networkDefaults,propeller,propellerDefaults} from './t-marine-network.js';
import {el,btn,fmt,colors,scene,svg,text,line,rect,circle,path,arrow,heading,layout,explain,legend,panel,saved,results,chart,route,range} from './t-marine-ui.js';

const [green,rust,blue]=colors;
const stationLabels=t=>[
  t('水箱','Tank'),t('吸入口','Suction'),t('排出口','Delivery'),t('阀后','Valve'),t('管段 A','Pipe A'),t('管段 B','Pipe B'),t('出口','Outlet')
];

function plumbing(root,ctx,x,y){
  const {t}=ctx,parallel=x.branch==='parallel';
  const s=scene(el(root,'div',null,'sea-plate'),482,270,t('泵与管路的连接和测压点','Pump circuit with pressure taps'));
  const wet=y.feasible?blue:'#737e7b',pipe=d=>{path(s,d,'#70827e',10);path(s,d,y.feasible?'#c9dfdf':'#e7e9e7',6)};
  const tank=(x,y)=>{
    rect(s,x,y,63,40,'#c8dfde','none');
    path(s,'M'+x+' '+(y-18)+'v58h63v-58',green,2);
    line(s,x,y,x+63,y,blue,1.6);
    line(s,x+17,y+7,x+46,y+7,blue);
    line(s,x+23,y+12,x+40,y+12,blue);
  };
  pipe('M49 222H114V135H300');
  if(parallel){
    pipe('M300 135V75H398V135');
    pipe('M300 135V202H398V135H429V70');
  }else pipe('M300 135H345V202H428V70');
  tank(14,194);tank(396,30);
  const pump=svg(s,'g');
  circle(pump,160,135,30,'#dce2cf',green,2);
  circle(pump,160,135,6,green);
  for(let n=0;n<6;n++){
    const b=path(pump,'M165 134Q178 132 181 121',green,2.3);
    b.setAttribute('transform','rotate('+60*n+' 160 135)');
  }
  const valve=svg(s,'g');
  path(valve,'M219 122L251 148V122L219 148Z','#654f2f',1.6,'#e2c99f');
  line(valve,235,135,235,110);line(valve,223,110,247,110,'#654f2f',3);
  line(valve,229,135,241,135,x.valve?green:rust,Math.min(8,1+7*x.valve));
  text(s,160,187,fmt(x.rpm,1)+' rpm');
  text(s,235,96,fmt(x.valve*100,2)+' %');
  if(y.feasible){
    for(const [X,Y] of [[83,222],[206,135],[parallel?354:315,parallel?75:135],[376,202]])arrow(s,X-9,Y,X+9,Y,wet,2.2);
    arrow(s,428,120,428,93,wet,2.2);
    text(s,22,40,fmt(y.flow,3)+' L/s','start',green,20);
    text(s,22,63,'H = '+fmt(y.head,3)+' m','start',green,16);
    text(s,parallel?344:315,parallel?34:96,fmt(y.one.flow,2)+' L/s','middle',blue);
    text(s,378,252,fmt(y.two.flow,2)+' L/s','middle',blue);
  }
  const coords=[[45,193],[114,135],[201,135],[274,135],[332,parallel?75:135],[346,202],[429,30]];
  const labels=stationLabels(t);
  const info=coords.map(([X,Y],i)=>{
    const g=svg(s,'g'),q=y.stations[i],no=i+1;
    const dy=i===4?-21:i===6||i===0?-17:23;
    line(g,X,Y,X,Y+dy);circle(g,X,Y,3.5,'#fdf9ea',green);
    circle(g,X,Y+dy,11,'#fffefa',wet);text(g,X,Y+dy+5,no);
    circle(g,X,Y+dy,18,'transparent','none');
    const detail=q?['p = '+fmt(q.pressure,2)+' kPa', 'HGL '+fmt(q.hgl,3)+' m','z '+fmt(q.z,3)+' m','E '+fmt(q.energy,3)+' m'].join('  ·  '):
      t('当前没有可计算的流动工况。','No flow solution for this setting.');
    return [no+' '+labels[i],detail,i===2?[g,pump]:i===3?[g,valve]:[g]];
  });
  legend(root,info,t,1);
  el(root,'small',t('选测点读取绝压与水头。示意图只表示连接关系，标高见坡线。','Choose a tap to inspect absolute pressure and head. The sketch shows connectivity. See the grade lines for elevations.'));
}

function heads(root,ctx,x,y){
  const {t}=ctx,parallel=x.branch==='parallel',s=y.stations;
  const map=(key,branch)=>s.map((q,i)=>[i+1,q[key]]).filter(([i])=>!parallel||!branch||i!==branch);
  const branches=[{label:parallel?'HGL A':'HGL',data:map('hgl',6)}];
  if(parallel)branches.push({label:'HGL B',data:map('hgl',5)});
  const energy=[{label:parallel?'E A':'E',data:map('energy',6)}];
  if(parallel)energy.push({label:'E B',data:map('energy',5)});
  chart(root,ctx,{name:'grade',title:t('水力坡线与标高','Hydraulic grade and elevation'),unit:'m',xLabel:t('测点序号','Tap number'),
    curves:[...branches,{label:'z',data:map('z'),color:colors[3]}],mark:2});
  chart(root,ctx,{name:'head',title:t('能量线','Energy grade'),unit:'m',xLabel:t('测点序号','Tap number'),curves:energy,mark:2});
  el(root,'p',t('测点以编号等距排列。并联时 5、6 属于不同管段，连线跨过另一管段，读数取各路最近测点。','Taps are indexed, not spaced by length. In parallel, points 5 and 6 lie on separate paths. Lines skip the other branch and read the nearest tap per path.'));
}

function pump(host,ctx){
  const {t,state}=ctx,{view,controls,lower}=layout(host);
  const x=saved(state,'inputs',networkDefaults);
  const form=panel(controls,ctx,x);
  form.add('branch',t('出口管段','Discharge pipes'),[['parallel',t('并联 A ∥ B','Parallel A ∥ B')],['series',t('串联 A → B','Series A → B')]]);
  form.add('rpm',t('泵速','Pump')+' · rpm',0,5000);
  form.add('valve',t('阀开度','Opening')+' 0–1',0,1);
  form.add('diameter',t('主径 A','Bore A')+' · mm',10,1000);
  form.add('length',t('A 长','A length')+' · m',.05,20000);
  form.add('branchDiameter',t('支径 B','Bore B')+' · mm',10,1000);
  form.add('branchLength',t('B 长','B length')+' · m',.05,20000);
  form.add('height',t('水位差','Level rise')+' · m',-100,500);
  form.add('bends',t('弯头数','Bends'),0,100,1);
  form.add('lift',t('吸上高度','Suction lift')+' · m',-40,80);
  form.add('temp',t('水温','Water')+' · °C',0,90);
  const fluid=form.extra(t('水箱、管壁与吸入管','Reservoirs, wall and inlet'));
  form.add('inlet',t('入口绝压','Tank abs.')+' · kPa',5,1000,'any',fluid);
  form.add('outlet',t('出口绝压','Out abs.')+' · kPa',5,1000,'any',fluid);
  form.add('suction',t('吸入管长','Inlet length')+' · m',.05,1000,'any',fluid);
  form.add('rho','ρ · kg/m³',500,1800,'any',fluid);
  form.add('roughness',t('粗糙度','Roughness')+' · mm',0,1,'any',fluid);
  const curve=form.extra(t('额定曲线 · 1450 rpm','Reference curve · 1450 rpm'));
  form.add('shutoff',t('关死扬程','Shutoff')+' · m',.1,500,'any',curve);
  form.add('rated',t('最佳流量','Best flow')+' · L/s',.01,500,'any',curve);
  form.add('peak','ηₘₐₓ',.05,.98,'any',curve);
  form.add('npshRated','NPSHᵣ · m',.1,50,'any',curve);
  btn(controls,'marine-reset',t('恢复示例管网','Restore example circuit'),()=>form.attempt(()=>compute(networkDefaults)));
  const scope=t('稳态一维清水，单向正扬程。阻力与能量平衡 L2；泵、阀、效率和必需汽蚀余量为教学曲线 L1。','Steady 1D water with forward flow and positive pump head. Resistance and balances L2. Pump, valve, efficiency and required NPSH use illustrative curves L1.');
  el(controls,'small',scope);
  const hero=el(view,'div',null,'sea-hero'),left=el(hero,'div'),right=el(hero,'div');
  const loop=el(left,'div'),plot=el(right,'div'),banner=el(view,'p','','sea-warn'),values=el(view,'div');
  const opening=range(right,t('阀开度','Opening'),0,1,.01,x.valve,v=>form.attempt(()=>compute({...x,valve:v})),'valve');
  const plots=el(lower,'div',null,'sea-graphics');
  const extra=el(lower,'div');
  explain(lower,t('各项水头怎样相加？','How are heads balanced?'),
    'E = z + p/(ρg) + v²/(2g) · HGL = z + p/(ρg) · hₗ = (fL/D + ΣK)v²/(2g) · Hₚ = Δz + Δp/(ρg) + Σhₗ',
    t('入口和出口均为大容器。主径用于吸入段、阀和 A。并联沿任一路求损失，分支流量和等于泵流量；串联则逐段求和。泵扬程递减、阻力递增，交点对微小流量变化具有恢复趋势。','Both boundaries are large reservoirs. The main bore serves the suction pipe, valve and A. Parallel branches have equal loss and split flow. Series losses add. Decreasing pump head and increasing resistance give a restoring head difference about the intersection.'),'marine-flow',t);
  explain(lower,t('为什么吸入口可能出现气泡？','Why can bubbles form near the eye?'),
    'NPSHₐ = (p₀ − pᵥ)/(ρg) − zₛ − hₛ · ΔH = NPSHₐ − NPSHᵣ',
    t('液面绝压降低、吸上高度增加或水温升高都会削弱裕度。局部压力接近蒸气压可产生气泡，压力恢复时泡溃灭。这里没有求解两相流，负裕度时显示的单相工作点只作诊断。','Lower surface pressure, greater lift or hotter water reduces the margin. Vapour can form at low local pressure and collapse on recovery. No two-phase flow is solved. At negative margin the single-phase intersection is diagnostic only.'),'marine-propeller',t);
  const issues={
    closed:t('阀门关闭，管路截断。','Valve closed. Flow path broken.'),
    stopped:t('泵停转。自然流动超出本模型。','Pump stopped. Passive flow is outside the model.'),
    shutoff:t('静扬程达到或超过关死扬程。提高泵速或降低出口水位。','Static lift reaches or exceeds shutoff head. Increase speed or lower the outlet.'),
    gravity:t('重力驱动超出泵的正扬程区。','Gravity drives flow beyond the positive-head curve.')
  };
  function compute(p){
    const y=network(p);
    Object.assign(x,p);state.inputs={...x};
    opening.set(x.valve);loop.replaceChildren();plot.replaceChildren();plots.replaceChildren();extra.replaceChildren();
    plumbing(loop,ctx,x,y);
    const curves=[{label:t('泵','Pump'),data:y.curve.map(v=>[v.flow,v.pump])}];
    if(x.valve)curves.push({label:t('管路','System'),data:y.curve.map(v=>[v.flow,v.system])});
    if(x.rpm)chart(plot,ctx,{name:'operating',title:t('扬程与工作点','Head and operating point'),unit:'m',xLabel:'Q',xUnit:'L/s',
      curves,mark:y.feasible?y.flow:null});
    const ok=y.feasible,read=v=>ok?v:null;
    banner.textContent=!ok?t('无可行工作点。','No feasible operating point. ')+issues[y.issue]:
      y.margin<=0||y.stations.some(q=>q.pressure<=y.vapor)?t('出现汽蚀风险。单相交点可能无法维持，先检查吸上高度与水温。','Cavitation risk. The single-phase point may be unattainable. Check lift and temperature.'):'';
    const rows=[
      ['flow',t('工作流量','Operating flow'),read(y.flow),'L/s'],['head',t('泵扬程','Head'),read(y.head),'m'],
      ['eta',t('泵效率','Efficiency'),read(y.eta*100),'%'],['power',t('轴功率','Shaft power'),read(y.power/1000),'kW'],
      ['loss',t('总损失','Total loss'),read(y.line),'m'],['static',t('静扬程','Static lift'),y.atRest,'m'],
      ['npsh','NPSHₐ',read(y.npsh),'m'],['required','NPSHᵣ',read(y.required),'m'],
      ['margin',t('汽蚀裕量','Margin'),read(y.margin),'m'],['vapor',t('蒸气压','Vapour pressure'),y.vapor,'kPa']
    ];
    const rest=[
      ['continuity',t('流量残差','Mass balance / ρ'),read(y.continuity),'L/s',8],
      ['energy',t('水头残差','Energy residual'),y.energyResidual,'m',8],
      ['split',t('并联压头差','Parallel mismatch'),ok&&x.branch==='parallel'?y.splitResidual:null,'m',8],
      ['suctionLoss',t('吸入损失','Inlet loss'),read(y.suction.loss),'m'],
      ['valveLoss',t('阀与弯头损失','Valve and bends'),read(y.common.loss),'m'],
      ['pressure',t('泵前绝压','Suction pressure'),y.stations[1]?.pressure??null,'kPa']
    ];
    for(const [name,q] of [['A',y.one],['B',y.two]])rest.push(
      [name+'Flow','Q '+name,read(q.flow),'L/s'],[name+'Velocity','v '+name,read(q.v),'m/s'],
      [name+'Re','Re '+name,read(q.re),'',0],[name+'F','f '+name,read(q.f),'',5],
      [name+'Major',name+' '+t('沿程','friction'),read(q.major),'m'],[name+'Minor',name+' '+t('局部','local'),read(q.minor),'m']);
    if(ok)heads(plots,ctx,x,y);
    el(extra,'h3',t('管段与守恒核查','Pipe details and balances'));
    if(ok)el(extra,'p',[['A',y.one],['B',y.two]].map(([name,q])=>name+' '+(q.re<=2300?t('层流','laminar'):q.re<4000?t('过渡插值','transition blend'):t('湍流','turbulent'))).join(' · '));
    results(ctx,values,t('泵与管路','Pump circuit'),x,y,[...rows,...rest],scope+' '+banner.textContent,'L1',null,'pumpCompare',extra,rows.length);
  }
  form.change=compute;compute(x);
}

function prop(host,ctx){
  const {t,state}=ctx,{view,controls,lower}=layout(host),x=saved(state,'propeller',propellerDefaults);
  const form=panel(controls,ctx,x);
  form.add('diameter',t('桨径','Diameter')+' · m',.005,20);
  form.add('rpm',t('转速','Speed')+' · rpm',0,50000);
  form.add('speed',t('进速','Advance')+' · m/s',0,100);
  form.add('depth',t('轴深','Hub depth')+' · m',0,100);
  form.add('temp',t('水温','Water')+' · °C',0,90);
  form.add('rho','ρ · kg/m³',500,1800);
  form.add('air',t('气压','Air')+' · kPa',20,150);
  const coefficients=form.extra(t('系泊点假定值','Assumed bollard coefficients'));
  form.add('kt','Kₜ(0)',.02,1,'any',coefficients);form.add('kq','Kq(0)',.005,.3,'any',coefficients);
  btn(controls,'marine-reset',t('恢复示例桨','Restore example propeller'),()=>form.attempt(()=>compute(propellerDefaults)));
  const scope=t('L1 假设敞水曲线，限 0 ≤ J ≤ 1、全浸没、匀速轴向来流。空化数表示压力余量，未给出起蚀判据。','L1 assumed open-water curves, 0 ≤ J ≤ 1, fully submerged in uniform axial flow. Cavitation number measures pressure reserve without predicting inception.');
  el(controls,'p',scope);
  const hero=el(view,'div',null,'sea-hero'),left=el(hero,'div'),plate=el(left,'div',null,'sea-plate');
  const right=el(hero,'div'),figure=el(right,'div');
  const speed=range(right,t('进速','Advance')+' · m/s',0,100,.01,x.speed,v=>form.attempt(()=>compute({...x,speed:v})),'speed');
  const banner=el(view,'p','','sea-warn'),stats=el(view,'div'),notes=el(left,'div');
  el(lower,'h3',t('空蚀和腐蚀怎样区分？','Cavitation erosion or corrosion?'));
  el(lower,'p',t('叶背低压区的蒸气泡在压力恢复时溃灭，冲击反复作用形成机械点蚀。电化学腐蚀依赖阳极、阴极和电解质。二者会协同加剧，单看凹坑不能确定原因。先核对转速、浸深与坑位，再核对材料配对、介质与电位。','Vapour bubbles on the low-pressure face collapse during pressure recovery. Repeated impacts can pit the surface. Electrochemical corrosion depends on an anode, cathode and electrolyte. The mechanisms can reinforce each other. Check speed, immersion and pit location alongside metal pairs, medium and potentials.'));
  const row=el(lower,'div',null,'sea-row');route(row,'materials',t('进入海洋材料实验','Open marine materials'));route(row,'shaft',t('查看轴系负载','Inspect shaft loading'));
  explain(lower,t('敞水特性与尺度','Open-water scaling'),
    'n = rpm / 60 · J = Vₐ/(nD) · T = Kₜρn²D⁴ · Q = Kqρn²D⁵ · η₀ = JKₜ/(2πKq) · σ = (p∞ − pᵥ)/(ρW²/2)',
    t('W 取 0.7R 处进速与圆周速度的合成，环境压强取轴心静压。未计尾流、船体、桨叶局部压力与含气量。保持 J 不变且提高转速，推力和扭矩都按转速平方增加。','W combines advance and tangential speed at 0.7R. Ambient pressure uses hub depth. Wake, hull, blade pressure and gas content are omitted. At fixed J, thrust and torque increase with the square of speed.'),'marine-propeller',t);
  function compute(p){
    const y=propeller(p);
    Object.assign(x,p);state.propeller={...x};speed.set(x.speed);
    plate.replaceChildren();figure.replaceChildren();notes.replaceChildren();
    const s=scene(plate,416,275,t('从艉部观察桨盘及速度三角形','Aft view and velocity triangle'));
    circle(s,123,135,103,'#e1efeb','#91a9a1');
    for(let i=0;i<4;i++){
      const blade=path(s,'M112 145C87 106 82 40 108 34Q150 28 181 62Q197 79 166 90L136 131Z','#724e30',1.6,'#c6a16c');
      blade.setAttribute('transform','rotate('+90*i+' 123 135)');
    }
    const ring=circle(s,123,135,72,'none',green,1.6);
    ring.setAttribute('stroke-dasharray','5 3');
    circle(s,123,135,23,'#a57f56');circle(s,123,135,10,'#f2e0af');
    line(s,123,135,195,135,green);circle(s,195,135,4,'white',green,1.5);
    text(s,158,124,'0.7R');
    text(s,123,260,'D = '+fmt(x.diameter)+' m');
    const n=x.rpm/60,w=.7*Math.PI*n*x.diameter,k=125/(y.relative||1);
    const X=258+w*k,Y=204-x.speed*k;
    arrow(s,258,204,X,204,blue);arrow(s,X,204,X,Y,rust);arrow(s,258,204,X,Y,green);
    text(s,253,39,'W = '+fmt(y.relative,2)+' m/s','start',green);
    text(s,253,61,'Vₐ = '+fmt(x.speed,2)+' m/s','start',rust);
    text(s,253,234,'U = '+fmt(w,2)+' m/s','start',blue);
    el(notes,'small',t('桨叶为观察示意。速度三角形按向量比例绘制。','Illustrative blades. Velocity triangle drawn to vector scale.'));
    const samples=y.characteristic;
    chart(figure,ctx,{name:'openwater',title:t('敞水特性','Open-water curves'),xLabel:'J',mark:y.advance<=1?y.advance:null,
      curves:[{label:'Kₜ',data:samples.map(r=>[r.J,r.kt])},{label:'10 Kq',data:samples.map(r=>[r.J,10*r.kq])},{label:'η₀',data:samples.map(r=>[r.J,r.eta<1?r.eta:null])}]});
    banner.textContent=!x.rpm?t('停桨时进速系数无定义。','J is undefined at zero rpm.'):
      !y.physical?t('超出进速系数范围或假定曲线效率达到 1。请调整进速或系数。','J outside the model or assumed efficiency reaches unity. Adjust advance or coefficients.'):
      !y.submerged?t('叶尖出水，以下为假设全浸没的对比值。','Tip exposed. Values below assume complete immersion for comparison.'):
      y.sigma<=0?t('轴心静压已不高于蒸气压。','Hub pressure is at or below vapour pressure.'):'';
    const rows=[
      ['advance',t('进速系数','Advance ratio')+' J',y.advance],['kt','Kₜ',y.kt],['kq','Kq',y.kq,'',5],
      ['thrust',t('推力','Thrust'),y.thrust,'N'],['torque',t('转矩','Torque'),y.torque,'N·m'],
      ['power',t('吸收功率','Absorbed power'),y.power,'W'],['eta',t('敞水效率','Open-water efficiency'),y.eta],
      ['sigma',t('空化数','Cavitation number')+' σ',y.sigma],['relative','W · 0.7R',y.relative,'m/s']
    ];
    results(ctx,stats,t('螺旋桨','Propeller'),x,y,rows,scope+' '+banner.textContent,'L1',null,'propCompare');
  }
  form.change=compute;compute(x);
}

export function mount(host,ctx){
  const {t}=ctx,open=ctx.sub==='propeller';
  heading(host,t,open?t('敞水螺旋桨','Open-water propeller'):t('离心泵与管路','Centrifugal pump circuit'),
    [['flow',t('泵与管网','Pump network'),!open],['flow/propeller',t('螺旋桨','Propeller'),open]]);
  return (open?prop:pump)(host,ctx);
}
