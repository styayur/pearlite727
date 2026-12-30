// Classroom scenarios. The empirical S460NL results below are used only for a
// domain check, never to generate any shaft damage or service-life prediction.
import {cases,defaults,fields,simulate,research} from './marine.js';
import {experiments,data} from './evidence.js';
import {engineeringReferences} from './engineering-references.js';
import registry from './dataset-registry.json' with {type:'json'};

export {cases};
export const version='marine-research-1';
export const safety=['课堂试算。不可用于船舶设计、检验签发、维修放行、寿命认证或安全操作。',
  'Teaching only. No ship design, inspection sign-off, maintenance release, life certification or safe operation.'];
const additions={
  stern:{moment:50,kt:1.6,depth:.2,root:.8,n1:20000,n2:120000,ratio:.6,s0:100,m:4,water:1,alloy:0},
  liner:{bottom:25,interval:2000,u:.005,alloy:0,
    x1:420.14,y1:420.08,x2:420.06,y2:420.04,x3:420.03,y3:420.02,d1:420.02,d2:420.01,d3:420.01,origin:0},
  valve:{distance:90,E:150,constraint:.25,hours:1200,hotFraction:.55,cycles:1800,Q:170,alloy:0},
  crank:{kt:1.6},ring:{reserve:.2},propeller:{dip:60},tube:{deposit:.25},pump:{jc:2}
};
const extra={
  kt:['假设应力集中 K','Assumed stress factor K','1',1,6,.05],
  depth:['坑深类比 a','Pit depth analogue a','mm',0,5,.01],
  root:['坑底半径类比 ρ','Pit tip radius analogue ρ','mm',.01,10,.01],
  n1:['高载循环 n₁','High-load cycles n₁','1',0,1e9,1],
  n2:['低载循环 n₂','Low-load cycles n₂','1',0,1e9,1],
  ratio:['低载与高载幅值比','Low / high amplitude','1',0,1,.01],
  s0:['假想百万次应力幅 S₀','Assumed amplitude S₀ at 10⁶ cycles','MPa',10,500,1],
  m:['假想 S–N 指数 m','Assumed S–N exponent m','1',1,12,.1],
  bottom:['下部温升','Lower rise','K',0,220,1],
  interval:['测量间隔','Inspection interval','h',1,1e6,1],
  u:['单次读数标准不确定度','Standard uncertainty per reading','mm',0,1,.001],
  distance:['头杆测点间距','Head–stem spacing','mm',5,1000,1],
  E:['假设弹性模量 E','Assumed modulus E','GPa',20,250,1],
  constraint:['轴向约束比例','Axial restraint fraction','1',0,1,.01],
  hours:['服役时长','Elapsed service','h',0,1e6,1],
  hotFraction:['高温停留比例','Hot dwell fraction','1',0,1,.01],
  cycles:['热循环数','Thermal cycles','1',0,1e9,1],
  Q:['假设活化能 Q','Assumed activation energy Q','kJ/mol',10,400,1],
  reserve:['假设目标热隙','Target hot gap','mm',0,3,.01],
  dip:['假设局部压降','Assumed pressure drop','kPa',0,250,.5],
  deposit:['追加局部减薄假设','Additional thinning trial','mm',0,3,.01],
  jc:['假设阴极电流密度幅值','Assumed cathodic current density','A/m²',0,100,.1]
};
export const levels=[['上部','Top'],['中部','Middle'],['下部','Bottom']];
for(const [i,[zh,en]] of levels.entries())for(const [name,label,eng] of [
  ['x','本次 X','X now'],['y','本次 Y','Y now'],['d','上次均值','Previous mean']
])extra[name+(i+1)]=[zh+' '+label,en+' '+eng,'mm',100,1000,.001];
export const inputs={...fields,...extra};
export const choices={
  stern:[['调质低合金钢','Tempered low-alloy steel'],['调质中碳钢','Tempered medium-carbon steel']],
  water:[['密封隔离假设','Assumed isolated'],['海水接触','Seawater contact']],
  origin:[['课堂读数','Classroom readings'],['用户录入','User readings']],
  liner:[['片状石墨灰铸铁','Flake graphite grey iron'],['合金铸铁','Alloyed cast iron']],
  valve:[['时效镍基合金','Aged nickel alloy'],['耐热钢对照','Heat-resistant steel']]
};
export const subjects={
  stern:['轴径、载荷与腐蚀坑','Diameter, loads and pits'],
  liner:['跨高度复测缸径','Bore survey at three heights'],
  valve:['温差与高温停留','Temperature difference and dwell'],
  crank:['圆角缺口敏感性','Fillet sensitivity'],
  ring:['热态开口余量','Hot end clearance'],
  propeller:['局部压力与汽化','Local pressure and vaporization'],
  tube:['减薄与承压截面','Wall loss under pressure'],
  pump:['面积极化假设','Area and current balance']
};
const study=id=>cases.find(c=>c.id===id);
export function setup(id){
  return {...defaults(id),...additions[id]};
}
const manual={
  inglis:{title:'Stresses at Elliptical Holes · Inglis',url:'https://www.fracturemechanics.org/ellipse.html'},
  uncertainty:{title:'NIST · Combining uncertainty components',url:'https://physics.nist.gov/cuu/Uncertainty/combination.html'},
  thermal:{title:'OpenStax · Thermal expansion and thermal stress',url:'https://openstax.org/books/university-physics-volume-2/pages/1-3-thermal-expansion'},
  arrhenius:{title:'NIST/SEMATECH · Arrhenius',url:'https://www.itl.nist.gov/div898/handbook/apr/section1/apr151.htm'}
};
const sources=[...research.sources,...engineeringReferences];
const refIds={
  stern:['sea-bend','fatigue','inglis'],liner:['uncertainty'],valve:['thermal','arrhenius'],
  crank:['fatigue'],ring:['thermal'],propeller:[],tube:['arrhenius'],pump:[]
};
const dataset={stern:'corrosion',liner:'metal',valve:'creep',crank:'fatigue',ring:'thermal',propeller:'corrosion',tube:'creep',pump:'corrosion'};
export function references(id){
  const match=registry.find(v=>v.id===dataset[id]);
  return {knowledge:'part/sea-'+id,source:'result/sea-'+id,route:'marine',
    dataset:{id:match.id,material:match.material,title:match.title,doi:match.doi,url:match.url,license:match.license,
      kind:match.kind,condition:match.condition,temperature:match.temperature,limitations:match.limitations,
      sha256:match.sha256,edition:match.edition,authors:match.authors,year:match.year},
    papers:[...research.outputs.find(o=>o.id==='sea-'+id).refs,...refIds[id]].map(key=>{
      const {title,url}=manual[key]??sources.find(r=>r.id===key);
      return {key,title,url};
    })};
}
const {fatigue}=experiments();
const amplitudes=fatigue.results.filter(v=>v.role==='fit').map(v=>v.amplitude);
const domain=[Math.min(...amplitudes),Math.max(...amplitudes)];
const outside=x=>x<domain[0]||x>domain[1];
const transfer=fatigue.results.filter(v=>v.role==='shift');
export const evidence={material:'S460NL',version:data.version,domain,
  count:transfer.length,miss:transfer.filter(v=>outside(v.amplitude)).length,
  mae:fatigue.groups.shift.mae,baseline:fatigue.groups.shift.baseline.mae,
  unit:'log10(cycles)',doi:'10.5281/zenodo.15862656',appliesToShaft:false};
export function calculate(id,p){
  const c=study(id);
  if(!c||!p||typeof p!=='object'||Array.isArray(p))throw new RangeError('Component');
  const schema=setup(id);
  if(Object.keys(p).length!==Object.keys(schema).length)throw new RangeError('Parameters');
  for(const k of Object.keys(schema)){
    if(!Object.hasOwn(p,k))throw new RangeError(k);
    const v=p[k];
    if(!Object.hasOwn(inputs,k)){
      if(![0,1].includes(v))throw new RangeError(k);
      continue;
    }
    const [,,,lo,hi,step]=inputs[k],n=(v-lo)/step;
    if(!Number.isFinite(v)||v<lo||v>hi||Math.abs(Math.round(n)-n)>1e-7)throw new RangeError(k);
  }
  const original=Object.fromEntries(Object.keys(defaults(id)).map(k=>[k,p[k]]));
  const base=simulate(id,original);
  const metrics={},detail={};
  function metric(key,zh,en,value,unit,formula){
    if(value!==null&&!Number.isFinite(value))throw new RangeError(key);
    metrics[key]={name:[zh,en],value,unit,formula};
  }
  const readBase=()=>metric('original',...research.outputs.find(o=>o.id==='sea-'+id).name,base.value,base.unit,base.formula);
  switch(id){
    case 'stern':{
      const bending=32*p.moment*1e6/(Math.PI*p.diameter**3),torsion=base.extra[0].value;
      const nominal=Math.hypot(bending,Math.sqrt(3)*torsion),high=p.kt*nominal;
      const blocks=[[p.n1,high],[p.n2,high*p.ratio]].map(([cycles,amplitude])=>({
        cycles,amplitude,damage:cycles/1e6*(amplitude/p.s0)**p.m,outside:outside(amplitude)
      }));
      metric('bending','名义弯曲幅','Nominal bending',bending,'MPa','32M/(πd³)');
      metric('shear','名义剪应力幅','Nominal shear',torsion,'MPa','16T/(πd³)');
      metric('amplitude','局部幅值假设','Trial amplitude',high,'MPa','K √(σ² + 3τ²)');
      metric('damage','假想曲线损伤和','Trial damage sum',blocks[0].damage+blocks[1].damage,'1','Σ(nᵢ/10⁶)(Sᵢ/S₀)ᵐ');
      // An ellipse is a different geometry. Never convert its tip stress to a
      // shaft concentration or a corrosion-life multiplier automatically.
      metric('ellipse','椭圆孔类比 Kₜ','Elliptical hole Kₜ',1+2*Math.sqrt(p.depth/p.root),'1','1 + 2√(a/ρ)');
      readBase();
      detail.blocks=blocks;detail.evidence=evidence;
      break;
    }
    case 'liner':{
      detail.sections=levels.map((_,i)=>{
        const x=p['x'+(i+1)],y=p['y'+(i+1)],previous=p['d'+(i+1)];
        const rise=p.rise+(p.bottom-p.rise)*i/2;
        const mean=(x+y)/2,delta=mean-previous;
        return {x,y,previous,mean,delta,rise,ovality:Math.abs(x-y),
          rate:delta*1000/p.interval,hot:mean*(1+p.alpha*rise*1e-6)};
      });
      const rows=detail.sections;
      metric('maximum','最大两向差','Largest two-axis spread',Math.max(...rows.map(r=>r.ovality)),'mm','max |Dₓ−Dᵧ|');
      metric('change','上部直径变化','Top bore change',rows[0].delta,'mm','(Dₓ+Dᵧ)/2 − D₀');
      metric('spread','两向差不确定度¹','Uncertainty of X−Y¹',Math.SQRT2*p.u,'mm','u(Dₓ−Dᵧ)=√2 u');
      metric('taper','上、下均径差','Top−bottom mean',rows[0].mean-rows[2].mean,'mm','D̄₁−D̄₃');
      metric('trend','上部变化率','Top change rate',rows[0].rate,'mm/kh','1000 ΔD/t');
      metric('hot','上部热态均径','Hot top diameter',rows[0].hot,'mm','D̄(1+αΔT)');
      break;
    }
    case 'valve':{
      const kelvin=p.hot+273.15,reference=650+273.15;
      const dwell=p.hours*p.hotFraction;
      const factor=Math.exp(p.Q*1000/8.31446261815324*(1/reference-1/kelvin));
      metric('gradient','头杆平均梯度幅值','Mean gradient magnitude',(p.hot-p.stem)/p.distance,'K/mm','(T₁−T₂)/L');
      readBase();
      metric('stress','受约束弹性应力幅值','Restrained stress magnitude',p.constraint*p.E*base.value/1000,'MPa','η E α (T₁−T₂)');
      metric('dwell','累计高温时长','Total hot dwell',dwell,'h','t f');
      metric('relative','相对速率假设','Assumed rate ratio',factor,'1','exp[(Q/R)(1/923.15−1/T)]');
      metric('exposure','折算至 650 °C','Equivalent at 650 °C',dwell*factor,'h','t f k(T)/k(923.15)');
      detail.hotHoursPerCycle=p.cycles?dwell/p.cycles:null;
      break;
    }
    case 'crank':
      readBase();
      metric('nominal','同相名义等效幅','Nominal equivalent amplitude',base.extra[2].value,'MPa','√(σ² + 3τ²)');
      metric('local','假设缺口峰值幅','Trial notch amplitude',base.extra[2].value*p.kt,'MPa','K √(σ² + 3τ²)');
      break;
    case 'ring':
      readBase();
      metric('margin','相对目标热隙','Margin to trial target',base.value-p.reserve,'mm','gₕ−g*');
      metric('cold','目标对应冷隙','Cold gap for target',
        (p.reserve+Math.PI*p.bore*1e-6*(p.alpha*p.rise-p.linerAlpha*p.mateRise))/(1+p.alpha*p.rise*1e-6),
        'mm','[g* + πD(αᵣΔTᵣ−α꜀ΔT꜀)]/(1+αᵣΔTᵣ)');
      break;
    case 'propeller':
      readBase();
      metric('stagnation','假设局部压差','Trial local margin',p.dip>p.pressure?null:p.pressure-p.dip-p.vapor,'kPa','p−Δp−pᵥ');
      break;
    case 'tube':{
      readBase();
      const remaining=p.wall-p.loss-p.deposit;
      metric('thinner','追加减薄后环向应力','Hoop stress after extra loss',
        remaining>1e-10?p.deltaP*p.tube/(2*remaining):null,'MPa','ΔpD/[2(t−δ)]');
      break;
    }
    case 'pump':
      readBase();
      metric('anode','阳极平均电流密度幅值','Mean anode current magnitude',p.area*p.jc,'A/m²','|jₐ| = |jc| A꜀/Aₐ');
  }
  return {id,model:version,metrics,detail,base,servicePrediction:null};
}
export function transferRows(p){
  const {sections}=calculate('liner',p).detail;
  return [['Section','D (mm)','Axis','Previous mean (mm)','ΔT (K)'],
    ...sections.flatMap(({x,y,previous,rise},i)=>[[i+1,x,'X',previous,rise],[i+1,y,'Y',previous,rise]])];
}
