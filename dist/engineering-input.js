// Saved trials carry inputs, so changing a verdict requires explicit replay semantics.
export const legacyVersion='praxis-engineering-1';
export const version='legibility-engineering-2';
const steel=['medium','low','high','custom'];
const core=['rough','finish','inspect','assemble','service'];
export const plans={
  shaft:{material:'medium',route:['forge','rough','heat','temper','finish','inspect','assemble','service'],
    compare:['localTau','damage','hotGap'],ops:['forge','heat','temper',...core]},
  gear:{material:'low',route:['forge','rough','hob','heat','temper','finish','inspect','assemble','service'],
    compare:['caseLeft','toothForce','hotGap'],ops:['forge','hob','heat','temper',...core]},
  bearing:{material:'bronze',route:['form',...core],compare:['coldGap','hotGap','power'],ops:['form',...core]},
  base:{material:'grey',route:['cast','rough','age','finish','inspect','assemble','service'],
    compare:['voidVolume','flatness','drift'],ops:['cast','age',...core]}
};
const input=(min,max,step,value,unit='')=>({min,max,step,value,unit});
const menu=(options,value=options[0])=>({options,value});
const choices=['anneal','normalize','harden','austemper','carburise','induction'];
export const steelPart=id=>id==='shaft'||id==='gear';
export function sourceEligible(source){
  const t=source?.thermal;
  return !!(source?.kind==='stock'&&!source.fabrication&&source.recipe?.family==='steel'&&Number.isFinite(source.recipe.carbon)&&
    source.recipe.carbon>=.08&&source.recipe.carbon<=1&&typeof source.id==='string'&&Number.isInteger(source.seed)&&
    Array.isArray(source.size)&&source.size.length===3&&source.size.every(n=>Number.isFinite(n)&&n>0)&&
    Array.isArray(source.marks)&&Array.isArray(source.parts)&&!source.parts.length&&Number.isFinite(t?.temperature)&&
    Number.isFinite(t.coldWork)&&t.solidFraction===1&&!t.process&&!t.front&&!source.parent&&!source.fixture&&!source.stored);
}

// Grouping is shared by the form, validators and exports. The nominal range
// here is a scenario choice. No tolerance letters are assigned to user limits.
export function controls(id,source=null){
  if(!Object.hasOwn(plans,id))throw RangeError('case');
  const gear=id==='gear',base=id==='base',bearing=id==='bearing',metal=steelPart(id);
  const stock=metal?[...steel,...(sourceEligible(source)?['source']:[])]:base?['grey','ductile','medium']:['bronze','grey','medium'];
  return {
    stock:{
      material:menu(stock,metal&&sourceEligible(source)?'source':plans[id].material),
      ...(metal?{carbon:input(.08,1,.01,gear?.18:.45,'wt% C'),condition:menu(['asReceived','coldDrawn','martensite','tempered'])}:{}),
      basic:input(19,30,1,20,'mm'),length:input(20,180,5,gear?20:bearing?30:base?100:80,'mm'),
      ...(gear?{teeth:input(18,42,1,24),module:input(2.5,5,.5,3,'mm')}:{}),
      seed:input(1,9999,1,727)
    },
    ...(metal?{thermal:{
      cycle:menu(choices,gear?'carburise':'harden'),peakT:input(500,1050,1,900,'°C'),
      hold:input(0,10,1,4),temperT:input(150,650,10,gear?180:500,'°C'),
      depth:input(.05,1.5,.05,.6,'mm'),effort:input(.1,1,.1,.6)
    }}:{}),
    ...(base?{foundry:{feed:input(0,30,.5,12,'cm³'),shrink:input(0,6,.5,3,'%'),
      gradient:input(0,10,1,3),relief:input(0,100,5,80,'%'),flatLimit:input(2,60,1,15,'µm')}}:{}),
    cutting:{
      method:menu(['grind','finishTurn','fastTurn']),bias:input(-60,60,1,base?0:-10,'µm'),
      ...(!base?{boreBias:input(-60,60,1,10,'µm')}:{}),
      ...(gear?{trim:input(.05,1,.05,.1,'mm')}:{}),
      limit:input(1,70,1,20,'µm'),tool:menu(['cmm','caliper','micrometer']),zero:input(-25,25,1,0,'µm')
    },
    loading:{
      ...(!base?{gapAim:input(-40,70,1,20,'µm'),band:input(1,40,1,15,'µm'),
        riseBore:input(0,150,5,20,'K'),riseShaft:input(0,150,5,20,'K')}:{}),
      ...(metal?{torque:input(0,400,5,60,'N·m')}:{}),
      ...(id==='shaft'?{kt:input(1,4,.1,1.5),referenceShear:input(15,220,5,100,'MPa'),
        protection:menu(['sealed','exposed'])}:{}),
      ...(bearing||gear?{lubrication:menu(['film','mixed','dry'])}:{}),
      ...(bearing?{rpm:input(0,3000,50,750,'rpm'),radialLoad:input(0,5000,50,500,'N'),
        powerLimit:input(5,500,5,50,'W')}:{}),
      ...(base?{clampLoad:input(0,5000,100,1000,'N')}:{}),
      costWeight:input(0,100,5,50,'%')
    },
    tension:{modulus:input(50,250,5,200,'GPa'),yieldMPa:input(50,1000,10,300,'MPa'),
      hardening:input(0,500,10,200,'MPa'),elongation:input(5,60,1,20,'%'),
      alpha:input(0,30,1,12,'µm/(m·K)'),rise:input(-100,200,5,40,'K')},
    indentation:{force:input(1,100,1,50,'N'),diagonal:input(.1,1,.01,.3,'mm'),
      pendulumMass:input(1,30,1,10,'kg'),drop:input(1,2,.05,1.5,'m'),returnHeight:input(0,1,.05,.6,'m')},
    fatigue:{countA:input(0,1000000,1000,20000),lifeA:input(1000,1000000,1000,100000),
      countB:input(0,1000000,1000,50000),lifeB:input(1000,1000000,1000,200000)}
  };
}
const fields=groups=>Object.assign({},...Object.values(groups));
export function defaults(id,source=null){
  const data=fields(controls(id,source));
  return {...Object.fromEntries(Object.entries(data).map(([key,f])=>[key,f.value])),route:plans[id].route.slice()};
}
export function validate(id,p,source){
  const specs=fields(controls(id,source));
  if(!p||Object.getPrototypeOf(p)!==Object.prototype||!Array.isArray(p.route)||p.route.length>20||[...p.route].some(op=>!plans[id].ops.includes(op)))throw RangeError('route');
  for(const key of Object.keys(p))if(key!=='route'&&!Object.hasOwn(specs,key))throw RangeError('unexpected input');
  for(const [key,s] of Object.entries(specs)){
    if(!Object.hasOwn(p,key))throw RangeError(key);
    const v=p[key];
    if(s.options?!s.options.includes(v):!Number.isFinite(v)||v<s.min||v>s.max||
      Math.abs((v-s.min)/s.step-Math.round((v-s.min)/s.step))>1e-7)throw RangeError(key);
  }
  return specs;
}
