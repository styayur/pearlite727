import {statistics,rosette,regress,tension} from './personal-math.js';
import {numeric,convert,guessUnit,unitsOf} from './personal-table.js';

// Each example is a synthetic classroom exercise, including its geometry.
// The same defaults are shown for review during import. Never infer specimen
// dimensions from the example or an unrelated column.
export const templates={
  measure:{
    title:['公差与重复测量','Tolerance & repeats'],
    input:[['序号或横轴','Index or X',''],['读数','Reading','']],
    parameters:['low','high'],
    formula:'x̄ = Σxᵢ/n · s² = Σ(xᵢ−x̄)²/(n−1) · uₐ = s/√n',
    scope:['核对零位、温度、重复性及分辨力。上下限只用于逐值计数，未给出测量判定规则。','Check zero, temperature, repeatability and resolution. Limits give reading counts only, without a conformity rule.'],
    demo:[['i','D (mm)'],[1,19.99],[2,20.01],[3,20],[4,20.02],[5,20.01],[6,19.98],[7,20],[8,20.01]]
  },
  tension:{
    title:['单轴拉伸','Uniaxial tension'],
    input:[['伸长','Extension','mm'],['载荷','Force','N']],
    parameters:['A0','L0','Lu','fitMin','fitMax','offset'],
    formula:'ε = ΔL/L₀ · σ = F/A₀ · Rₘ = max σ · A = 100(Lᵤ/L₀−1) · σₜ = σ(1+ε) · εₜ = ln(1+ε)',
    scope:['按一次加载的采集顺序，核实截面、标距和弹性拟合区。偏移线与含截距的弹性线平行，取拟合后至峰值首个交点。峰值只代表所选记录。仅在确认均匀变形和近似恒体积后估算颈缩前真值。断后伸长需拼合后的实测标距。',
      'Use acquisition order for one loading run. Check geometry and the elastic window. The offset line retains the intercept. Use the first crossing after the fit up to the sampled maximum. True values require uniform deformation and approximately constant volume. Measure final length on rejoined halves.'],
    demo:[['ΔL (mm)','F (kN)'],[0,0],[.01,1],[.02,2],[.05,5],[.075,7.5],[.1,8],[.2,8.2],[.5,8.4],[2,9.5],[5,11],[6,10.1],[7,9.2]]
  },
  compression:{
    title:['压缩','Compression'],
    input:[['缩短量','Shortening','mm'],['压力','Force','N']],
    parameters:['A0','L0','fitMin','fitMax'],
    formula:'ε = −ΔL/L₀ · σ = F/A₀ · E = dσ/dε',
    scope:['缩短量和压力取正，使用试样实测变形。端面摩擦、鼓肚和失稳会破坏均匀受压假设。','Positive shortening and compressive force. Use specimen deformation. Friction, barreling and buckling invalidate uniform loading.'],
    demo:[['−ΔL (mm)','F (kN)'],[0,0],[.01,1],[.02,2],[.04,4],[.1,8],[.15,9]]
  },
  torsion:{
    title:['圆轴扭转','Circular shaft torsion'],
    input:[['扭角','Twist','°'],['扭矩','Torque','N·m']],
    parameters:['d','L0','fitMin','fitMax'],
    formula:'γ = dθ/(2L₀) · τ = 16T/(πd³) · G = dτ/dγ',
    scope:['圆实心轴，小变形弹性扭转。标距内测角，换算为弧度和 N·mm。塑性段外缘应力不可沿用弹性分布。','Solid circular bar under small elastic twist. Use gauge twist, radians and N·mm. Elastic surface stress is invalid after yielding.'],
    demo:[['θ (°)','T (N·m)'],[0,0],[.1,2.75],[.2,5.47],[.4,11],[.6,16.42]]
  },
  bending:{
    title:['三点弯曲','Three-point bending'],
    input:[['中点挠度','Midspan deflection','mm'],['集中载荷','Point load','N']],
    parameters:['span','width','height','fitMin','fitMax'],
    formula:'ε = 6hδ/L² · σ = 3FL/(2bh²) · E = dσ/dε',
    scope:['矩形截面、两端简支、跨中加载，小挠度，忽略剪切变形。校正加载头压陷和支座柔度。','Rectangular simply supported beam, central load, small deflection, negligible shear. Correct indentation and support compliance.'],
    demo:[['δ (mm)','F (N)'],[0,0],[.1,100],[.2,200],[.3,300],[.4,400]]
  },
  rosette:{
    title:['应变花与主应力','Rosette & principal stress'],
    input:[['栅 A','Gauge A','µε'],['栅 B','Gauge B','µε'],['栅 C','Gauge C','µε']],
    parameters:['angleA','angleB','angleC','E','nu'],
    formula:'εθ = (εx+εy)/2 + (εx−εy)cos(2θ)/2 + γxy sin(2θ)/2 · σ₁,₂ = E(ε₁,₂ + νε₂,₁)/(1−ν²)',
    scope:['各栅同步、温度补偿、由 +x 逆时针计角。各向同性线弹性平面应力。圆心与半径属于面内应力莫尔圆，等双轴时主方向不定。','Synchronize and temperature-compensate gauges. Angles run counterclockwise from +x. Isotropic linear plane stress. Mohr circle is in-plane. Equal principal stresses have no unique direction.'],
    demo:[['A (µε)','B (µε)','C (µε)'],[100,80,-30],[200,160,-60],[300,240,-90]]
  },
  resistance:{
    title:['电阻应变测量','Resistance strain'],
    input:[['序号或横轴','Index or X',''],['桥路输出比','Bridge output ratio','mV/V']],
    parameters:['factor'],
    formula:'v = Vₒ/Vᵢ · ε = 4v/[K(1−2v)]',
    scope:['单臂四分之一桥，三固定电阻等值，初始平衡，拉伸输出正。检查极性、激励、引线与温漂，勿用于半桥或全桥。','Balanced quarter bridge, three equal fixed arms, positive output in tension. Check polarity, excitation, leads and thermal drift. Not valid for half or full bridges.'],
    demo:[['i','Vₒ/Vᵢ (mV/V)'],[1,.1],[2,.2],[3,.3]]
  },
  hardness:{
    title:['维氏硬度','Vickers hardness'],
    input:[['对角线 1','Diagonal 1','mm'],['对角线 2','Diagonal 2','mm']],
    parameters:['force'],
    formula:'d = (d₁+d₂)/2 · HV = 2 sin(68°) F/(9.80665 d²)',
    scope:['输入牛顿与毫米。检查压头、保载时间、边距、表面与两对角线的一致性。数值仅作教学复算。','Use N and mm. Check indenter, dwell, spacing, surface and diagonal agreement. Teaching calculation only.'],
    demo:[['d₁ (µm)','d₂ (µm)'],[101,103],[99,101],[102,102]]
  },
  expansion:{
    title:['线膨胀','Thermal expansion'],
    input:[['温度','Temperature','°C'],['长度变化','Length change','µm']],
    parameters:['L0','fitMin','fitMax'],
    formula:'α = (dΔL/dT)/L₀',
    scope:['同一升温或降温支，扣除仪器基线，拟合区内近似线性。斜率给区间估计，跨相变拟合无效。','Use a single heating or cooling branch and subtract instrument drift. Local linear slope estimates an interval coefficient. Do not fit across transformations.'],
    demo:[['T (°C)','ΔL (µm)'],[20,0],[40,11.8],[60,24.3],[80,35.9],[100,48]]
  },
  metallography:{
    title:['金相多视场','Metallographic fields'],
    input:[['总像素数','Total pixels','px'],['标注像素数','Marked pixels','px']],
    parameters:[],
    formula:'Aₐ = 100 Nₐ/N · mean = ΣAₐ/n',
    scope:['每行一个独立视场，等权平均。确认倍率、选区与人工标签。二维面积分数不直接给出质量分数或相身份。','One independent field per row, equal weights. Check scale, sampling and labels. Area fraction alone does not identify phases or mass fractions.'],
    demo:[['N (px)','Nₐ (px)'],[10000,3200],[10000,3350],[9500,2950]]
  }
};
export const parameters={
  low:['公差下限','Lower limit',null],high:['公差上限','Upper limit',null],
  A0:['原截面 A₀','Area A₀',25,'mm²'],L0:['标距 L₀','Gauge L₀',50,'mm'],Lu:['断后标距 Lᵤ','Final gauge Lᵤ',null,'mm'],
  fitMin:['拟合起点','Fit from',0],fitMax:['拟合终点','Fit to',.0015],offset:['偏移 Δε','Offset Δε',.002],
  d:['直径 d','Diameter d',10,'mm'],span:['跨距 L','Span L',100,'mm'],width:['宽度 b','Width b',10,'mm'],height:['厚度 h','Depth h',5,'mm'],
  angleA:['栅 A','Gauge A',0,'°'],angleB:['栅 B','Gauge B',45,'°'],angleC:['栅 C','Gauge C',90,'°'],
  E:['弹性模量 E','Modulus E',200000,'MPa'],nu:['泊松比 ν','Poisson ratio ν',.3],
  factor:['灵敏系数 K','Gauge factor K',2],force:['试验力 F','Test force F',9.80665,'N'],
  uB:['B 类标准不确定度','Type B standard uncertainty',0],k:['覆盖因子 k','Coverage factor k',2],rho:['相关系数 ρ','Correlation ρ',0]
};
export const demoRows=id=>templates[id].demo.map(row=>row.map(String));
export const inputFor=(id,mode)=>id==='tension'&&mode==='engineering'?
  [['工程应变','Engineering strain','1'],['工程应力','Engineering stress','MPa']]:
  templates[id].input;
export function fieldsFor(id,mode) {
  let keys=templates[id].parameters;
  if(id==='tension'&&mode==='engineering')keys=keys.filter(k=>k!=='A0');
  if(id==='tension'&&mode==='crosshead')keys=keys.filter(k=>!['fitMin','fitMax','offset'].includes(k));
  return keys;
}

export function setupFor(template,names,params={}) {
  const guessed=names.map(guessUnit);
  const find=u=>guessed.findIndex(g=>unitsOf(u).includes(g));
  const displacement=find('mm'),cross=/cross[ _-]?head|横梁/i;
  const mode=template==='tension'?(params.mode??(find('MPa')>=0?'engineering':cross.test(names[displacement])?'crosshead':'gauge')):'gauge';
  const input=inputFor(template,mode);
  const free=!input[0][2];
  const used=new Set();
  const columns=input.map(([, , unit],i)=>{
    if(free&&names.length===1)return i===0?-1:0;
    const j=unit?guessed.findIndex((g,j)=>unitsOf(unit).includes(g)&&!used.has(j)):-1;
    const column=j>=0?j:names.findIndex((_,k)=>!used.has(k));
    used.add(column);
    return column;
  });
  const units=input.map(([, , unit],i)=>guessed[columns[i]]||unit);
  const keys=new Set([...templates[template].parameters,'uB','k','rho','fitMin','fitMax']);
  const defaults=Object.fromEntries([...keys].map(k=>[k,parameters[k][2]]));
  if(template==='expansion')Object.assign(defaults,{fitMin:20,fitMax:100});
  if(!templates[template].parameters.includes('fitMin'))Object.assign(defaults,{fitMin:null,fitMax:null});
  const options={...defaults,repeats:template==='measure',...params,mode};
  return {template,columns,units,params:options,overlay:-1,error:-1,kind:template==='rosette'?'mohr':'line',
    title:'',annotation:'',showFit:fieldsFor(template,mode).includes('fitMax')};
}
const labels={
  measure:['X','Y'],tension:['ε (1)','σ (MPa)'],compression:['ε (1)','σ (MPa)'],
  torsion:['γ (1)','τ (MPa)'],bending:['ε (1)','σ (MPa)'],rosette:['i','σ₁ (MPa)'],
  resistance:['X','ε (µε)'],hardness:['i','HV'],expansion:['T (°C)','ΔL (µm)'],metallography:['i','Aₐ (%)']
};

export function analyze({names,rows,settings},decimal='.') {
  const {template:id,params:p,columns,units,overlay,error}=settings;
  const input=inputFor(id,p.mode),axes=labels[id].slice();
  const present=i=>Number.isInteger(i)&&i>=0&&i<names.length;
  if(input.some((d,i)=>!(present(columns[i])||i===0&&!d[2]&&columns[i]===-1))||
      new Set(columns).size!==input.length)throw new RangeError('A ≠ B ≠ C');
  for(const field of [...fieldsFor(id,p.mode),'uB','rho','k']){
    const value=p[field];
    if(value==null&&parameters[field][2]===null)continue;
    if(!Number.isFinite(value)||Math.abs(value)>1e12||
      (['A0','L0','d','span','width','height','force','factor','offset','E'].includes(field)&&value<1e-12))
      throw new RangeError(field);
  }
  if(p.fitMin!=null&&p.fitMax!=null&&p.fitMax<=p.fitMin)throw new RangeError('x₁ < x₂');
  if(p.low!=null&&p.high!=null&&p.low>p.high)throw new RangeError('LSL ≤ USL');
  const axis=i=>{
    const label=names[columns[i]],unit=units[i];
    return !unit||guessUnit(label)===unit?label:label+' ('+unit+')';
  };
  if(!input[0][2])axes[0]=columns[0]<0?'i':axis(0);
  if(id==='measure'){
    axes[1]=axis(1);
    for(const j of [error,overlay])if(present(j)&&units[1]&&guessUnit(names[j])&&guessUnit(names[j])!==units[1])
      throw new RangeError(guessUnit(names[j])+' ≠ '+units[1]);
  }
  if(id==='tension'&&p.mode==='gauge'&&/cross[ _-]?head|横梁/i.test(names[columns[0]]))
    throw new RangeError('Crosshead ≠ extensometer');
  if(id!=='tension'&&p.mode!=='gauge')throw new RangeError('mode');
  if(p.bar!=null&&(!Number.isFinite(p.bar)||p.bar<0||p.bar>1e100))throw new RangeError('±Y');
  if(p.fitMin!=null&&!Number.isFinite(p.fitMin)||p.fitMax!=null&&!Number.isFinite(p.fitMax))throw new RangeError('X min, X max');
  if(id==='tension'&&p.mode==='crosshead')axes[0]='ΔL (mm)';
  const points=[],invalid=[],excluded=[],extra=[],uncertain=[];
  for(const row of rows){
    const key=row.id; // Source IDs remain fixed when sorted.
    if(row.excluded){excluded.push(key);continue}
    const cell=i=>typeof row.cells[i]==='number'?row.cells[i]:numeric(row.cells[i],decimal);
    const [x,y,z]=input.map((d,j)=>columns[j]===-1?key:convert(cell(columns[j]),units[j],d[2]));
    if(x==null||y==null||input.length===3&&z==null){invalid.push(key);continue}
    const point={id:key,x,y};
    switch(id){
      case 'tension':
      case 'compression':
        if(id==='compression'&&(x<0||y<0)||id==='tension'&&y<0){invalid.push(key);continue}
        if(p.mode!=='engineering'){
          point.y=y/p.A0;
          if(p.mode!=='crosshead')point.x=x/p.L0;
        }
        if(point.x<=-1&&p.mode!=='crosshead'){invalid.push(key);continue}
        break;
      case 'torsion':
        point.x=x*Math.PI*p.d/(360*p.L0);
        point.y=16e3*y/(Math.PI*p.d**3);
        break;
      case 'bending':
        point.x=6*p.height*x/p.span**2;
        point.y=3*y*p.span/(2*p.width*p.height**2);
        break;
      case 'rosette':
        point.mohr=rosette([x,y,z],[p.angleA,p.angleB,p.angleC],p.E,p.nu);
        point.x=key;point.y=point.mohr.s1;
        extra.push({id:key,x:key,y:point.mohr.s2});
        break;
      case 'resistance':
        if(Math.abs(y)>=500){invalid.push(key);continue}
        point.y=4e3*y/(p.factor*(1-.002*y));
        break;
      case 'hardness':
        if(x<=0||y<=0){invalid.push(key);continue}
        point.x=key;point.y=2*Math.sin(68*Math.PI/180)*p.force/9.80665/((x+y)/2)**2;
        break;
      case 'expansion':
        if(x< -273.15){invalid.push(key);continue}
        break;
      case 'metallography':
        if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||x<=0||y<0||y>x){invalid.push(key);continue}
        point.x=key;point.y=100*y/x;
        break;
      case 'measure':
        if(present(overlay)&&cell(overlay)!==null)extra.push({id:key,x,y:cell(overlay)});
        if(present(error)){
          const value=cell(error);
          if(value==null||value<0)uncertain.push(key);
          else point.error=value;
        }
        break;
    }
    if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||Math.abs(point.x)>1e100||Math.abs(point.y)>1e100)throw new RangeError('X, Y');
    points.push(point);
  }
  // Sorting the table must not redefine acquisition order, necking or the first crossing.
  if(id==='tension')points.sort((a,b)=>a.id-b.id);
  const result={points,axes,invalid,excluded,extra,uncertain,extraName:id==='rosette'?'σ₂ (MPa)':names[overlay]};
  if(!points.length)return result;
  const stats=statistics(points.map(pt=>pt.y),p);
  if(p.repeats&&points.length>=4){
    const spread=1.5*(stats.q3-stats.q1);
    result.flagged=points.filter(pt=>pt.y<stats.q1-spread||pt.y>stats.q3+spread).map(pt=>pt.id);
  }
  if(!p.repeats){
    // Serial samples along a curve are not independent repeats.
    for(const key of ['lower','upper','uc','U','uA','se'])delete stats[key];
  }
  let fit=regress(points,p.fitMin??-Infinity,p.fitMax??Infinity);
  const values={};
  if(id==='tension'){
    const calculation=tension(points,p);
    fit=calculation.fit??null;
    values['Rₘ / MPa']=calculation.Rm;
    values['A / %']=calculation.A;
    if(p.mode!=='crosshead'){
      values['E / MPa']=calculation.E;
      values['Rₚ ('+Number((p.offset*100).toPrecision(6))+'%) / MPa']=calculation.Rp;
      result.proof=calculation.proof;
      result.extra=calculation.curve;
      result.extraName='ln(1+ε) · σ(1+ε)';
    }
  }
  if(['compression','torsion','bending'].includes(id))values[(id==='torsion'?'G':'E')+' / MPa']=fit?.slope>0?fit.slope:null;
  if(id==='expansion')values['α / µm·m⁻¹·K⁻¹']=fit?fit.slope*1e3/p.L0:null;
  if(id==='measure'&&p.low!=null)values['n < LSL']=points.filter(q=>q.y<p.low).length;
  if(id==='measure'&&p.high!=null)values['n > USL']=points.filter(q=>q.y>p.high).length;
  return {...result,fit,stats,values};
}
