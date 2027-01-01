import {bearing,shaft,network,propeller} from './t-marine-model.js';
import {bounded,need} from './t-field.js';

// Signed links describe which hypothesis a particular observation can
// corroborate or challenge. The user can accept, dispute or ignore a link.
const p=v=>Array.isArray(v)?v:[v,v];
export const cases=[];
function add(name,lab,issue,history,geometry,hypotheses,checks,fields,metric,unit,basis,plan,run){
  cases.push({id:'F'+(cases.length+1),name:p(name),lab,issue:p(issue),history:p(history),geometry,
    hypotheses:hypotheses.map(p),checks:checks.map(([q,a,...links])=>({q:p(q),a:p(a),links})),
    fields:fields.map(([k,key,value,trial,min,max,unit])=>({k,key:p(key),value,trial,min,max,unit})),
    metric:p(metric),unit,basis,plan:p(plan),run});
}
add(['艉轴承异常升温','Hot stern bearing'],'bearing',['升速后回油温度上行，降速后回落。','Outlet oil warms during acceleration and falls on slowdown.'],
 ['拆检前 120 h 换油，40 h 前修磨轴瓦。','Oil changed 120 h before inspection, bearing dressed 40 h ago.'],
 'Ø80 × 36 mm · 900 r/min · 9 kN · 0.120 mm',
 [['油量不足','Insufficient supply'],['表面接触发热','Asperity contact'],['测温偏差','Sensor bias']],
 [[['流量计','Flowmeter'],['0.60 L/min，旁路有回流。','0.60 L/min with bypass return.'],1],
 [['表面轮廓','Profile'],['合成均方根高度 3.40 μm，有轴向条纹。','Combined RMS 3.40 μm with axial streaks.'],2],
 [['双探头','Dual probes'],['稳态温差 0.4 K，响应同步。','Steady readings differ by 0.4 K and track together.'],-3],
 [['油样','Oil sample'],['有少量金属屑，来源未定位。','Metal fragments present, source unknown.'],2,1]],
 [['oilFlow',['油量','Oil flow'],.6,1.8,.05,5,'L/min'],['roughness',['粗糙度','RMS'],3.4,.9,.1,7,'μm'],['temp',['入口温度','Inlet'],85,60,20,110,'°C']],
 ['单程油温升','Oil rise'],'K','ΔT = P/(ṁ cₚ)',
 ['分别增流和减小粗糙度，检查膜厚比。保持其余参数不动再比较。','Increase flow and reduce roughness separately. Inspect film parameter while holding other inputs fixed.'],
 x=>{const a=bearing({load:9000,...x});return {value:a.rise,loss_W:a.power,film_um:a.hMin,lambda:a.lambda,balanced:a.converged,largeViscosityChange:a.rise*.025>=1,outOfRange:x.temp+a.rise>180}});
add(['轴系校中偏差','Shaft misalignment'],'shaft',['靠艏支承反力降低，联轴器附近振动变大。','Forward reaction drops and coupling vibration rises.'],
 ['大修更换中间支承垫片。冷态记录来自下水前。','Middle bearing shim replaced. Cold record predates launching.'],
 'L 1800 + 1200 mm · Ø100/110 · 360 r/min',
 [['中间支座偏高','Raised middle support'],['基础刚度变化','Foundation change'],['额外径向力','Extra radial load']],
 [[['激光轴线','Laser line'],['中座相对基线 +0.300 mm。','Middle support +0.300 mm from reference.'],1],
 [['顶升曲线','Jack test'],['斜率与冷态参考不同，重复差 8%。','Slope differs from cold reference, 8% repeat spread.'],2],
 [['负载记录','Load log'],['平均载荷未变，缺少瞬态记录。','Mean unchanged, transients missing.'],-3],
 [['热态复测','Hot survey'],['偏差随吃水变化，温度未同步。','Offset varies with draft, temperatures unsynchronised.'],1,2]],
 [['offset',['偏高','Offset'],.30,.04,-.6,.6,'mm'],['stiffness',['支承刚度','Support'],90000,90000,10000,250000,'N/mm'],['load',['外载','Load'],1500,1500,200,4000,'N']],
 ['艏端反力','Forward reaction'],'N','K u = f + Kₛ δ',
 ['逐步改变支座高度并扫刚度。负反力提示检查脱空，线性弹簧允许受拉。','Sweep height and stiffness. Negative reactions require a lift-off check because linear springs admit tension.'],
 x=>{const a=shaft(x);return {value:a.reactions[0],reactions_N:a.reactions,stress_MPa:a.stress,deflection_mm:a.deflection}});
add(['曲轴疲劳裂纹','Crank fatigue crack'],'stress/shaft',['曲柄销圆角见弧形指示，随运行时数延长。','A curved indication at a crankpin fillet grows with hours.'],
 ['锻钢，末次修磨后运行 6000 h。','Forged steel, 6000 hours after finish grinding.'],
 'Ø70 mm · R2 mm · a 1.6 mm',
 [['圆角局部放大','Fillet effect'],['载荷谱提高','Load increase'],['表面损伤源','Surface damage']],
 [[['磁粉','Magnetic particles'],['两方向复验均在圆角见线状指示。','Two orientations confirm a linear indication at the fillet.'],1,3],
 [['断口复制','Replica'],['一处起点邻近横向磨痕。','An origin is next to a transverse scratch.'],3],
 [['扭振记录','Torsional log'],['一次越过共振区，峰值数据缺失。','One resonance crossing, peak unavailable.'],2],
 [['半径样板','Radius gauge'],['半径小于旧件，过渡不平顺。','Tighter than former radius with a rough blend.'],1]],
 [['stress',['峰值应力','Peak stress'],180,140,10,500,'MPa'],['crack',['裂纹尺度','Crack'],1.6,1.6,.01,8,'mm'],['factor',['几何因子','Factor'],1.35,1.1,.7,2,'1']],
 ['张开型强度因子','Opening intensity'],'MPa√m','K = Y σ √(π a)',
 ['在相同缺陷上降低峰值载荷，另以试样评估过渡形状。无韧性数据时不判断剩余寿命。','Reduce peak load at the same flaw size. Compare blends on coupons. Do not infer life without toughness data.'],
 x=>({value:x.factor*x.stress*Math.sqrt(Math.PI*x.crack/1000),areaScale_m:x.crack/1000}));
add(['气缸套异常磨损','Liner wear'],'diesel',['上止点附近纵向沟槽加深，窜气量增大。','Grooves deepen near top dead centre as blow-by rises.'],
 ['灰铸铁缸套，换环后运行 320 h。','Grey iron liner, 320 hours after ring change.'],
 'Ø220 × 320 mm · 420 r/min',
 [['边界接触','Boundary contact'],['磨粒进入','Abrasive ingress'],['冷态几何偏差','Cold distortion']],
 [[['内径表','Bore gauge'],['三截面上部直径变化最大，冷态不圆度 0.04 mm。','Upper station changed most. Cold ovality 0.04 mm.'],3,1],
 [['滤芯检查','Filter'],['颗粒中有硬质硅酸盐。','Hard silicates identified.'],2],
 [['布油试验','Oil spread'],['上止点一侧供油延迟。','One upper feed is delayed.'],1],
 [['新件记录','New part log'],['原始冷态不圆度 0.01 mm。','Original cold ovality 0.01 mm.'],-3]],
 [['coefficient',['磨损因子','Wear factor'],8e-6,2e-6,1e-8,.001,'1'],['force',['接触力','Force'],300,260,10,3000,'N'],['hardness',['硬度','Hardness'],2200,2200,500,5000,'MPa']],
 ['每千米体积损失','Loss per km'],'mm³','V = k W s / H',
 ['比较过滤、供油和接触载荷。只把磨损因子作为假设，称量或轮廓积分再校核。','Compare filtration, feed and load. Verify the assumed coefficient by weighing or integrating a profile.'],
 x=>({value:x.coefficient*x.force*1e6/x.hardness,sliding_mm:1e6}));
add(['排气阀高温失效','Hot exhaust valve'],'materials',['阀盘边缘氧化层剥落，单缸排温偏高。','Scale spalls near the rim and one cylinder runs hot.'],
 ['镍基阀，停航后沉积物仍附着。','Nickel-base valve with deposits after shutdown.'],
 'Ø92 mm · 780 °C → 90 °C',
 [['阀座散热不良','Poor seat cooling'],['熔盐热腐蚀','Salt attack'],['排气温度升高','Hot gas']],
 [[['接触印痕','Contact print'],['接触环约四分之一不连续。','Contact ring interrupted over one quarter.'],1],
 [['沉积分析','Deposit assay'],['检出钠和硫，尚无相鉴定。','Sodium and sulphur detected, phases unknown.'],2],
 [['缸间对比','Cylinder trend'],['排温比相邻缸高 40 K。','Gas reads 40 K above adjacent cylinder.'],3],
 [['冷却回路','Cooling circuit'],['入口正常，局部热阻未测。','Normal inlet, local resistance unmeasured.'],1,3]],
 [['gas',['气侧温度','Gas'],780,740,450,1000,'°C'],['cooling',['冷端热阻','Cold R'],.12,.06,.02,.3,'K/W'],['hot',['热端热阻','Hot R'],.04,.04,.01,.2,'K/W']],
 ['阀体节点温度','Valve node'],'°C','Q̇ = (Tg − 90)/(Rg + Rc)',
 ['在台架对照接触热阻与排温，另做沉积物鉴定。温度降低本身不能证实腐蚀产物类型。','Compare seat resistance with gas temperature and analyse deposits separately. Temperature alone cannot identify corrosion products.'],
 x=>{const q=(x.gas-90)/(x.hot+x.cooling);return {value:90+q*x.cooling,heat_W:q}});
add(['螺旋桨空蚀','Propeller cavitation'],'flow/propeller',['高转速时噪声明显，叶背出现蜂窝状损伤。','Loud running at speed with clustered suction-side damage.'],
 ['镍铝青铜，轻载吃水减小后出现。','Nickel aluminium bronze. First reported in ballast.'],
 'D 1.25 m · V 4 m/s · 0.7R',
 [['低压气穴','Vapour cavities'],['电化学点蚀','Pitting'],['夹砂冲蚀','Particle erosion']],
 [[['频闪观察','Strobe'],['叶背白斑随叶位周期出现。','Patches repeat with blade angle.'],1],
 [['测深','Immersion'],['轴心浸深仅 1.2 m。','Axis depth only 1.2 m.'],1],
 [['取样','Sediment'],['水样检出细砂，缺少航程浓度。','Fine sand present, voyage concentration unknown.'],3],
 [['表面复型','Surface replica'],['局部凹坑有沉积物，成分待查。','Deposits in local pits need analysis.'],2,3]],
 [['rpm',['桨转速','Speed'],600,360,240,720,'r/min'],['depth',['浸深','Depth'],1.2,3,.8,8,'m'],['temp',['水温','Water'],28,28,5,38,'°C']],
 ['空化数','Cavitation number'],'1','σ = (p∞ − pᵥ)/(ρ Vrel²/2)',
 ['改变浸深或转速，比较空化数和推力代价。无叶面分布时不能确定空化初生。','Compare immersion and speed against thrust. Inception needs local blade pressure.'],
 x=>{const a=propeller(x);return {value:a.sigma,thrust_N:a.thrust,power_W:a.power}});
add(['海水泵流量下降','Low seawater flow'],'flow',['排出压力偏高，冷却器流量下降。','Elevated discharge pressure and reduced cooler flow.'],
 ['清洗滤网后切换阀组，电机未更换。','Valves realigned after strainer cleaning, same motor.'],
 'DN 90 · L 65 m · Δz 10 m · ρ 1025 kg/m³ · μ, pᵥ ≈ H₂O',
 [['阀门节流','Valve restriction'],['管内阻力增大','Higher pipe loss'],['泵扬程衰减','Pump degradation']],
 [[['阀杆行程','Stem travel'],['实测开度 20%，远传信号 85%。','Travel 20%, remote indication 85%.'],1],
 [['差压','Pressure taps'],['冷却器前后差压上升。','Differential across cooler increased.'],2],
 [['转速','Tachometer'],['1450 r/min，无明显打滑。','1450 r/min with no apparent slip.'],-3],
 [['零流量记录','Shutoff record'],['近期无关阀试验，叶轮状态未知。','No recent shutoff test. Wheel condition unknown.']]],
 [['valve',['阀开度','Valve'],.2,.9,.05,1,'1'],['diameter',['有效内径','Bore'],90,90,45,120,'mm'],['shutoff',['关阀扬程','Shutoff'],32,32,16,45,'m']],
 ['稳定流量','Stable flow'],'L/s','Hp(Q) = Δz + Σh(Q)',
 ['只在模型中恢复开度，再改变管径或泵曲线。流量恢复时复核吸入裕量。','Restore opening in the model. Separately vary bore and pump curve. Check suction margin as flow recovers.'],
 x=>{const a=network({...x,rho:1025});need(a.feasible);return {value:a.flow,head_m:a.head,margin_m:a.margin,density_kg_m3:1025}});
add(['齿轮啮合与磨损','Gear mesh and wear'],'drawing',['啮合冲击声随反转出现，齿面接触偏向一侧。','Reversal impact with edge contact.'],
 ['直齿轮副，箱体轴承更换后重新装配。','Spur pair reassembled after bearing change.'],
 'm 2 mm · z 20 / 40 · α 20°',
 [['中心距偏大','Large centre distance'],['齿廓磨损','Flank loss'],['轴线歪斜','Skew axes']],
 [[['跨棒复测','Span check'],['两轮折算圆周齿厚共损失 0.080 mm。','Combined tangential thickness loss 0.080 mm.'],2],
 [['孔距测量','Bore spacing'],['实测 60.120 mm，名义 60.000 mm。','60.120 mm against 60.000 mm nominal.'],1],
 [['涂色','Contact pattern'],['接触偏向端面，低载仍可重复。','Repeatable end contact at low load.'],3],
 [['润滑检查','Lubricant'],['磁塞有细屑，来源待鉴定。','Fine debris of uncertain origin.'],2,3]],
 [['distance',['中心距误差','Centre error'],.12,.015,-.1,.25,'mm'],['wear',['齿厚损失','Loss'],.08,.02,0,.4,'mm'],['lash',['初始侧隙','Initial lash'],.06,.06,.02,.25,'mm']],
 ['圆周侧隙','Tangential backlash'],'mm','j ≈ j₀ + 2Δa tan α + Δs',
 ['比较中心距复原与新齿轮，更换前后保留轴线和平行度证据。','Compare restored centre distance with new gears. Retain alignment evidence before and after.'],
 x=>{const value=x.lash+2*x.distance*Math.tan(Math.PI/9)+x.wear;
   return {value,centre_mm:60+x.distance,interference:value<=0}});
export function trial(c,values){
  const selected={};
  for(const f of c.fields)selected[f.k]=bounded(values[f.k],f.min,f.max);
  return c.run(selected);
}
export const inputs=(c,k='value')=>Object.fromEntries(c.fields.map(f=>[f.k,f[k]]));
export function evidence(c,steps){
  need(Array.isArray(steps)&&steps.length<=c.checks.length&&new Set(steps.map(x=>x.i)).size===steps.length);
  const score=c.hypotheses.map(()=>({support:0,against:0}));
  for(const {i,accept} of steps){
    need(Number.isInteger(i)&&!!c.checks[i]&&typeof accept==='boolean');
    if(accept)for(const code of c.checks[i].links)score[Math.abs(code)-1][code>0?'support':'against']++;
  }
  return score;
}
