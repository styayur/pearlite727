import cases from './marine-cases.json' with {type:'json'};
import research from './marine-research.json' with {type:'json'};
export {cases,research};
export const version='marine-classroom-1';
export const fields={
  diameter:['直径','Diameter','mm',60,400,1],radius:['圆角半径','Fillet radius','mm',2,26,1],
  moment:['弯矩幅','Bending amplitude','kN·m',0,100,1],torque:['扭矩幅','Torque amplitude','kN·m',0,100,1],
  alpha:['线膨胀系数','Expansion coefficient','µm/(m·K)',8,22,.1],
  linerAlpha:['配合件膨胀系数','Mate expansion coefficient','µm/(m·K)',8,22,.1],
  rise:['温升','Temperature rise','K',0,220,1],mateRise:['配合件温升','Mate temperature rise','K',0,220,1],
  gap:['冷态余量','Cold clearance','mm',0,3,.01],bore:['气缸直径','Cylinder bore','mm',120,900,1],
  hot:['阀头温度','Head temperature','°C',420,780,5],stem:['阀杆温度','Stem temperature','°C',150,400,5],
  speed:['参考流速','Reference speed','m/s',1,28,.5],pressure:['参考绝对压力','Absolute pressure','kPa',35,280,1],
  vapor:['饱和蒸气压','Vapour pressure','kPa',1,25,.5],density:['液体密度','Fluid density','kg/m³',980,1040,1],
  area:['阴极与阳极面积比','Cathode to anode area ratio','1',.5,12,.5],
  wall:['初始壁厚','Initial wall','mm',1,3,.1],loss:['均匀减薄量','Uniform metal loss','mm',0,2.5,.1],
  deltaP:['内外压差','Pressure difference','MPa',0,16,.5],tube:['管内径','Inside diameter','mm',60,120,2],
  load:['轴承径向力','Radial force','kN',0,350,5],length:['支承长度','Bearing length','mm',120,750,5]
};
export function defaults(id){
  const c=cases.find(c=>c.id===id);
  if(!c)throw new RangeError('Unknown study');
  return {...c.values,process:0,environment:0};
}
function validate(c,p){
  if(!c||!p||Object.keys(p).length!==Object.keys(c.values).length+2)throw new RangeError('Incomplete study');
  for(const key of Object.keys(c.values)){
    const [,,,min,max,step]=fields[key],x=p[key];
    if(!Number.isFinite(x)||x<min||x>max||Math.abs(Math.round((x-min)/step)-(x-min)/step)>1e-7)
      throw new RangeError(key);
  }
  for(const k of ['process','environment'])if(![0,1].includes(p[k]))throw new RangeError(k);
}
// A sign very close to zero is not a resolvable clearance in this lab.
const clearance=mm=>Math.abs(mm)<1e-10?0:mm;
export const conversions={
  moment:'1 kN·m = 10⁶ N·mm', torque:'1 kN·m = 10⁶ N·mm', alpha:'1 µm/(m·K) = 10⁻⁶ K⁻¹',
  pressure:'1 kPa = 10³ Pa', load:'1 kN = 10³ N', deltaP:'1 MPa = 1 N/mm²', gap:'|g| < 10⁻¹⁰ mm → 0'
};
const shear=(torque,d)=>16*torque*1e6/(Math.PI*d**3);
export function simulate(id,p){
  const c=cases.find(c=>c.id===id);
  validate(c,p);
  const {diameter:d,alpha,rise,gap}=p;
  const extra=[];
  let value,condition=0,blocked=false;
  const add=(label,en,x,u,formula)=>extra.push({name:[label,en],value:x,unit:u,formula});
  switch(id){
    case 'crank':{
      value=32*p.moment*1e6/(Math.PI*d**3);
      const tau=shear(p.torque,d);
      add('名义剪应力幅','Nominal shear amplitude',tau,'MPa','16T/(πd³)');
      add('圆角与轴径比','Fillet ratio',p.radius/d,'1','r/d');
      add('同相等效应力幅','In-phase equivalent amplitude',Math.hypot(value,Math.sqrt(3)*tau),'MPa','√(σ²+3τ²)');
      condition=p.moment===0&&p.torque===0?2:p.radius<c.values.radius?1:0;
      break;
    }
    case 'liner':
      value=alpha*1e-6*p.bore*rise;
      add('自由周长变化','Free circumference change',Math.PI*value,'mm','πΔD');
      condition=rise>c.values.rise?1:0;
      break;
    case 'ring':{
      const circumference=Math.PI*p.bore;
      const cylinder=circumference*p.linerAlpha*p.mateRise*1e-6;
      const ring=(circumference-gap)*alpha*rise*1e-6;
      add('缸孔周长变化','Bore circumference change',cylinder,'mm','πDαc ΔTc');
      add('开口环弧长变化','Ring arc length change',ring,'mm','(πD−g)αr ΔTr');
      value=clearance(gap+cylinder-ring);
      condition=value<=0?1:0;
      break;
    }
    case 'valve':
      value=alpha*(p.hot-p.stem);
      add('温差','Temperature difference',p.hot-p.stem,'K','T₁ − T₂');
      condition=p.hot-p.stem>c.values.hot-c.values.stem?1:0;
      break;
    case 'propeller':
    case 'pump':{
      const q=p.density*p.speed**2/2000;
      value=(p.pressure-p.vapor)/q;
      add('动压','Dynamic pressure',q,'kPa','ρv²/2000');
      add('参考压差','Reference margin',p.pressure-p.vapor,'kPa','p − pᵥ');
      if(id==='pump')add('阳极名义电流密度放大比','Anode density ratio at fixed cathodic current density',p.area,'1','|jₐ/jc| = Ac/Aa');
      condition=value<(c.values.pressure-c.values.vapor)*2000/(c.values.density*c.values.speed**2)?1:0;
      break;
    }
    case 'stern':
      value=clearance(gap+(d+gap)*p.linerAlpha*p.mateRise*1e-6-d*alpha*rise*1e-6);
      add('名义剪应力幅','Nominal shear amplitude',shear(p.torque,d),'MPa','16T/(πd³)');
      add('投影平均压力','Average projected pressure',p.load*1000/(p.length*d),'MPa','F/(Ld)');
      condition=value<=0?1:0;
      break;
    case 'tube':{
      const t=p.wall-p.loss;
      add('剩余壁厚','Remaining wall',t,'mm','t₀ − Δt');
      blocked=t<=0;
      value=blocked?null:p.deltaP*p.tube/(2*t);
      condition=blocked?2:p.loss>0?1:0;
      break;
    }
  }
  const output=research.outputs.find(o=>o.id==='sea-'+id);
  return {id,model:version,params:{...p},value,unit:output.unit,formula:output.formula,
    conversions:[...new Set(Object.keys(p).map(k=>conversions[k]).filter(Boolean))],
    blocked,extra,condition,reason:c.findings[condition],processing:c.process[p.process][1],
    exposure:c.environment[p.environment][1],sources:output.refs,scope:output.scope};
}
