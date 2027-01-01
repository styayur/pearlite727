import {bearing,bearingDefaults,bearingFrom,stribeck,journal} from './t-marine-lube.js';
import {pi,sin,cos,clamp,number} from './t-marine-math.js';
import {el,btn,fmt,svg,scene,circle,path,line,text,arrow,heading,layout,panel,attrs,colors,
  explain,chart,range,results,saved,bindInfo,currentSource,route,point} from './t-marine-ui.js';

function journalDiagram(root,t,x,y){
  const plate=el(root,'figure',null,'sea-plate');
  const s=scene(plate,388,283,t('轴颈、油膜和中截面压力','Journal, oil film and mid-plane pressure'));
  const R=95,C=24,O=187,Y=137,e=y.ecc;
  circle(s,O,Y,R+12,'#d6d8cf');circle(s,O,Y,R,'#f1e3b8');
  const polar=(a,r)=>[O+r*cos(a),Y+r*sin(a)];
  for(const c of y.field){
    if(!c.pressure)continue;
    const [x0,y0]=polar(c.angle,R+13),[x1,y1]=polar(c.angle,R+13+29*c.pressure/y.pMax);
    line(s,x0,y0,x1,y1,colors[1],1.8);
  }
  const centre=O-C*e;
  circle(s,centre,Y,R-C,'#b1c5c2');
  circle(s,centre,Y,R-C-7,'#e1e8e3','#88a299');
  line(s,45,Y,325,Y,'#58695d',1,'5 4');
  line(s,O,23,O,244,'#58695d',1,'5 4');
  line(s,centre,Y-16,centre,Y+16,colors[0],1.5);
  circle(s,O,Y,2.2,'#183d34');circle(s,centre,Y,2.6,colors[0]);
  arrow(s,centre,48,centre+35,56,colors[0],2);
  text(s,centre,Y-37,'Ø '+fmt(x.diameter)+' mm');
  text(s,O+R+16,Y+6,'0°','start');text(s,O-R-18,Y+6,'180°','end');
  text(s,O,Y+136,'90°');
  text(s,10,21,'hₘᵢₙ '+fmt(y.hMin,2)+' μm','start',colors[0]);
  path(s,'M50 28L51 85L'+(O-R+C*(1-e)/2)+' 132',colors[0],1.2);
  if(y.capacity>0)arrow(s,centre,Y,centre+60*y.fx/y.capacity,Y+60*y.fy/y.capacity,colors[2],2.6);
  text(s,380,21,'pₘₐₓ '+fmt(y.pMax,3)+' MPa','end',colors[1]);
  const mark=line(s,0,0,0,0,'#0b3028',1.4,'3 2'),dot=circle(s,0,0,4.2,'white','#0b3028',2);
  el(plate,'figcaption',t('间隙放大。外侧短线为压力，蓝箭头为油膜合力。','Gap enlarged. Outer ticks show pressure. The blue arrow is the film resultant.'));
  const read=el(plate,'div',null,'sea-cursor');
  let i=y.field.findIndex(row=>row.pressure===y.gridMax),j=x.axial/2;
  function show(k=i,m=j){
    const row=y.field[k],[X,Z]=polar(row.angle,R+8);
    attrs(mark,{x1:O,y1:Y,x2:X,y2:Z});attrs(dot,{cx:X,cy:Z});
    read.textContent=fmt(row.angle*180/pi,1)+'° · z '+fmt((m/x.axial-.5)*y.length,2)+' mm · h '+
      fmt(row.film,2)+' μm · p '+fmt(row.pressure*y.axial[m],4)+' MPa';
  }
  const angle=range(plate,'θ°',0,x.sectors-1,1,i,k=>{i=k;show();angle.set(k)},'sector');
  const axial=range(plate,'z / L',0,x.axial,1,j,m=>{j=m;show();axial.set(m)},'axial');
  const sync=()=>{
    angle.input.nextElementSibling.textContent=fmt(i*360/x.sectors,1)+'°';
    axial.input.nextElementSibling.textContent=fmt(j/x.axial-.5);
    angle.input.setAttribute('aria-valuetext',fmt(i*360/x.sectors,1)+'°');
    axial.input.setAttribute('aria-valuetext',fmt(j/x.axial-.5));
  };
  angle.input.addEventListener('input',sync);axial.input.addEventListener('input',sync);
  const hit=e=>{
    const [u,v]=point(s,e);
    return Math.round((Math.atan2(v-Y,u-O)+2*pi)*x.sectors/(2*pi))%x.sectors;
  };
  s.onpointermove=e=>show(hit(e));s.onpointerleave=()=>show();s.style.cursor='crosshair';
  s.onclick=e=>{i=hit(e);angle.set(i);sync();show()};show();sync();
  return k=>{i=k%x.sectors;angle.set(i);sync();show()};
}
const regimes={dry:['干摩擦','Dry contact'],boundary:['边界润滑','Boundary'],mixed:['混合润滑','Mixed'],film:['流体润滑','Fluid film']};
export function mount(host,ctx){
  const {t,state}=ctx,title=t('轴承油膜','Journal oil film');
  heading(host,t,title);
  const {view,controls,lower}=layout(host);
  const defaults={...bearingDefaults,station:.25,boreStation:.5};
  const x=saved(state,'inputs',defaults);
  let source=currentSource(ctx,state.source)?state.source:null;
  const status=el(controls,'div');
  const toolbar=el(controls,'div',null,'sea-row');
  const inputs=panel(controls,ctx,x),{add}=inputs;
  add('mode',t('求解条件','Constraint'),[
    ['balance',t('给定载荷求偏心率','Solve under load')],['given',t('指定偏心率','Fixed eccentricity')],['dry',t('干摩擦对照','Dry reference')]]);
  add('diameter',t('轴径','Diameter')+' · mm',.1,6000);
  add('clearance',t('直径间隙','Diametral gap')+' · mm',.00001,50);
  add('rpm',t('转速','Speed')+' · rpm',0,50000);
  add('load',t('载荷','Load')+' · N',0,1e9);
  add('viscosity',t('40 °C 黏度','μ at 40 °C')+' · Pa·s',.0001,10);
  add('temp',t('油温','Oil temperature')+' · °C',-20,180);
  add('ratio',t('长径比','Length ratio')+' L/D',.005,20);
  add('ecc',t('偏心率','Eccentricity')+' e/c',0,.95);
  const extra=inputs.extra(t('表面、供油与计算网格','Surface, supply and grid'));
  add('roughness',t('合成均方根粗糙度','Combined RMS')+' · μm',.001,200,'any',extra);
  add('oilFlow',t('供油','Oil flow')+' · L/min',.001,5000,'any',extra);
  add('beta',t('温黏系数','Thermal slope')+' · 1/K',0,.1,'any',extra);
  add('hardness',t('较软表面硬度','Softer hardness')+' · MPa',1,20000,'any',extra);
  add('wearFactor',t('磨损系数','Wear factor')+' K',0,.01,'any',extra);
  add('sectors',t('周向分段','Angular cells'),16,2048,4,extra);
  add('axial',t('轴向分段','Axial cells'),2,128,2,extra);
  const station=inputs.extra(t('从实物取截面','Sample actual parts'));
  add('station',t('轴上相对位置','Journal x/L'),0,1,'any',station);
  add('boreStation',t('孔内相对位置','Bore x/L'),0,1,'any',station);
  const use=btn(toolbar,'marine-use',t('采用所选工件','Use selection'),()=>inputs.attempt(()=>compute(x,bindInfo(ctx,ctx.part,ctx.sleeve))),true);
  const release=btn(toolbar,'marine-manual',t('手动编辑','Edit manually'),()=>inputs.attempt(()=>compute(saved(state,'manual',defaults),null)));
  if(state.previousInputs)btn(toolbar,'marine-return',t('恢复转入前参数','Restore prior settings'),()=>inputs.attempt(()=>{
    compute(saved(state,'previousInputs',defaults),currentSource(ctx,state.previousSource)?state.previousSource:null);
    delete state.previousInputs;delete state.previousSource;ctx.go('bearing');
  }));
  const hero=el(view,'div',null,'sea-hero'),notice=el(view,'p',null,'sea-warn'),values=el(view,'div');
  const plots=el(lower,'div',null,'sea-graphics');
  const details=el(lower,'div');
  const scope=t('短轴承稳态层流。轴向端部通大气，发散半周取零表压。','Steady laminar short bearing. Vented ends and zero gauge pressure in the diverging half.');
  function compute(input,bound=source){
    number(input.station,0,1,'station');number(input.boreStation,0,1,'station');
    let p={...input};
    if(bound)p=bearingFrom(ctx.part,ctx.sleeve,p);
    const y=bearing(p);
    if(bound&&!source&&!state.manual)state.manual={...x};
    Object.assign(x,p);state.inputs={...x};state.source=source=bound;
    if(!bound)state.manual={...x};
    const a=bound?journal(ctx.part,x.station):null,b=bound&&ctx.sleeve?journal(ctx.sleeve,x.boreStation,true):null;
    status.textContent=bound?ctx.part.name+' · r'+a.revision+' · x '+fmt(a.x)+' mm'+(b?' / '+ctx.sleeve.name+' · r'+b.revision+' · x '+fmt(b.x)+' mm':t(' · 配件间隙手填',' · Manual gap')):
      t('手填尺寸。选轴和带孔配件后可取实际截面。','Manual dimensions. Select a shaft and a bored mate to use their sections.');
    use.disabled=!ctx.part;release.hidden=!bound;
    for(const f of ['diameter','clearance','ratio']){
      const v=inputs.fields.get(f);v.disabled=!!bound&&(f==='diameter'||!!b);
      if(v.disabled)v.value=x[f];
    }
    const e=inputs.fields.get('ecc');e.disabled=x.mode!=='given';e.value=e.disabled?fmt(y.ecc,6):x.ecc;
    inputs.fields.get('boreStation').disabled=!ctx.sleeve;
    inputs.fields.get('station').disabled=!ctx.part;
    hero.replaceChildren();plots.replaceChildren();details.replaceChildren();
    const select=journalDiagram(hero,t,x,y);
    const graph=el(hero,'div');
    const curve=(k,label)=>({label,data:[...y.field,y.field[0]].map((p,i)=>[i*360/x.sectors,p[k]])});
    chart(graph,ctx,{name:'pressure',title:t('中截面表压','Mid-plane gauge pressure'),unit:'MPa',xLabel:'θ',xUnit:'°',
      curves:[curve('pressure','p')],mark:y.peak*180/pi,onpick:(_,k)=>select(k)});
    chart(graph,ctx,{name:'film',title:t('油膜厚度','Film thickness'),unit:'μm',xLabel:'θ',xUnit:'°',
      curves:[curve('film','h')],onpick:(_,k)=>select(k)});
    const warn=[];
    if(!y.short||!y.thin)warn.push(t('超出短薄膜示例域 L/D ≤ 0.5、C/D ≤ 0.01。只比较趋势。','Outside L/D ≤ 0.5 or C/D ≤ 0.01. Compare trends only.'));
    if(x.mode==='balance'&&!y.converged)warn.push(t('在 e/c ≤ 0.95 内无法承载。显示边界状态，不能判作平衡。','Insufficient capacity up to e/c = 0.95. Boundary state only.'));
    if(x.mode==='dry')warn.push(t('干摩擦对照取接触、无油压。温升未知。','Dry contact has no film pressure. Temperature rise is unknown.'));
    if(a?.tapered||b?.tapered)warn.push(t('锥面按所选截面等径估算。','A taper uses the selected local diameter.'));
    if(y.rise>15)warn.push(t('估算温升较大，需重新计算黏度。','Large estimated rise. Re-evaluate viscosity.'));
    if(Math.abs(y.quadratureError)>.002*y.reference)warn.push(t('压力积分误差偏大，请增加周向分段。','Refine the angular grid for better load integration.'));
    notice.textContent=warn.join(' ');
    results(ctx,values,title,x,y,[
      ['capacity',t('油膜承载','Film capacity'),y.capacity,'N'],['pMax',t('峰值表压','Peak pressure'),y.pMax,'MPa'],
      ['peak',t('连续峰压角','Peak angle'),y.pMax?y.peak*180/pi:null,'°'],['gridMax',t('网格峰压','Grid maximum'),y.gridMax,'MPa'],
      ['hMin',t('最小膜厚','Minimum film'),y.hMin,'μm'],['ecc',t('偏心率','Eccentricity'),y.ecc,'',5],
      ['mu',t('工作黏度','Viscosity'),y.mu,'Pa·s',5],['friction',t('估计摩擦系数','Friction estimate'),y.friction,'',6],
      ['power',t('摩擦功率','Friction loss'),y.power,'W'],['rise',t('估算温升','Est. rise'),y.rise,'K'],
      ['lambda',t('膜厚比','Film ratio')+' λ',y.lambda],['regime',t('状态示意','Regime'),t(...regimes[y.regime])],
      ['wear',t('磨损率示意','Illustrative wear'),y.wear,'mm³/h',6],['residual',t('承载减载荷','Load residual'),y.residual,'N',5]
    ],scope+' '+t('摩擦、磨损及温升为 L1 示意。','Friction, wear and heating are L1 estimates.')+' '+notice.textContent,x.mode==='dry'||!y.short||!y.thin?'L1':'L2',bound);
    const curveData=stribeck(x).filter(p=>p.converged&&p.sommerfeld>0&&p.friction!=null);
    const g=el(plots,'div');
    if(curveData.length>1){
      chart(g,ctx,{name:'stribeck',title:t('斯特里贝克曲线','Stribeck curve'),xLabel:'log₁₀ S',unit:'f',
        curves:[{label:'f',data:curveData.map(p=>[Math.log10(p.sommerfeld),p.friction])}],
        mark:y.sommerfeld>0?Math.log10(y.sommerfeld):null});
      el(g,'small',t('固定载荷及温度，扫转速并重求平衡点。仅列可承载工况。','Speed sweep at fixed load and temperature. Each point is rebalanced. Unsupported loads are excluded.'));
    }else el(g,'p',t('无有效的斯特里贝克曲线。检查载荷与间隙。','No feasible Stribeck curve. Check load and gap.'));
    chart(plots,ctx,{name:'axial',title:t('峰压角的轴向分布','Axial pressure at peak angle'),unit:'MPa',xLabel:'z',xUnit:'mm',
      curves:[{label:'p',data:y.axial.map((p,i)=>[(i/x.axial-.5)*y.length,p*y.pMax])}]});
    el(details,'p',scope+' '+t('压力与几何为 L2 理论计算。润滑分区、磨损和热量分配为 L1 教学估计。','Pressure and geometry are L2 theoretical results. Regime, wear and heat split are L1 teaching estimates.'));
    explain(details,t('从膜厚到油压与合力','From clearance to pressure and load'),
      'h = c(1 + ε cos θ) · ∂z(h³ ∂z p) = 6 μω ∂θh · L = '+fmt(y.length)+' mm',
      t('直径间隙 C 的一半是径向间隙 c。沿轴向解三对角方程，再分周积分求合力。忽略周向泄流及空化流量守恒。解析承载','The radial gap c is half of C. Solve across the axis, then integrate circumferentially. Circumferential leakage and cavitation mass conservation are omitted. Analytical capacity')+
      ' '+fmt(y.reference,5)+' N · Δ '+fmt(y.quadratureError,6)+' N','marine-bearing',t);
    explain(details,t('黏度、摩擦和油温','Viscosity, friction and oil temperature'),
      'μ(T) = μ₄₀ exp[−β(T−40)] · ΔT = P/(ṁ cₚ) · V̇ = K Fᶜ U/H',
      t('剪切阻力用全周 Couette 近似，不计压差剪切。按膜厚比 λ 从 1 到 3 线性减小接触份额，边界摩擦取 0.10，干摩擦取 0.25。单程油温升按全部热量进油、850 kg/m³、2000 J/(kg·K) 估算，不回代黏度。磨损系数须实测。','Couette shear over the full journal omits pressure-gradient shear. Contact falls linearly for λ = 1–3. Boundary and dry friction use 0.10 and 0.25. All heat goes to oil at 850 kg/m³ and 2000 J/(kg·K), without viscosity feedback. Wear factors need measurement.'),'marine-wear',t);
  }
  inputs.change=p=>compute(p);
  const old=state.source;
  compute(x);
  if(old&&!source)inputs.alert.textContent=t('选择已变。保留上次尺寸，需重新点选工件。','Selection changed. Previous dimensions retained. Reapply your selection.');
  route(controls,'shaft',t('查看热膨胀与支承','Explore expansion and supports'));
}
