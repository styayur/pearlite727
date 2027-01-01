import {areaMoments} from './tech-section.js';
// The route planner only emits ordinary workshop commands. Each run gets its
// own identities. A failed inspection is retained, never silently corrected.
import {apply,material,stepped,summary} from './tech-project.js';
import {cylinder,gear,diameter} from './tech-geometry.js';

export const missions=[
  ['阶梯轴','Stepped shaft','磨至图纸直径并装入轴套','Grind the journal to size and seat it in the sleeve'],
  ['一对齿轮','Gear pair','切齿、强化并校核中心距','Cut and harden two wheels, then check centre distance'],
  ['滑动轴承','Plain bearing','控制热态间隙与摩擦损失','Control hot clearance and friction loss'],
  ['柴油机气缸套','Diesel liner','铸铁缸孔多截面检查与珩磨','Hone and inspect a cast iron bore at three levels'],
  ['柴油机曲轴','Crankshaft','锻后加工主轴颈，比较圆角风险','Forge and turn a journal, compare shoulder radii'],
  ['船用螺旋桨','Marine propeller','加工桨毂并平衡铸造叶片','Turn the hub and balance the cast blades']
];
export const defaults=[
 {d:20,blank:30,land:30,tolerance:.02,material:'medium',feed:.16},
 {module:2,z:20,ratio:2,angle:20,rpm:600,material:'medium'},
 {d:20,clearance:.04,hot:60,mu:.012,load:500,feed:.12,material:'bronze'},
 {d:80,porosity:.005,hot:130,feed:.12,material:'castIron'},
 {d:42,offset:24,fillet:3,torque:210,material:'medium'},
 {d:52,blades:4,span:86,pitch:25,porosity:.008,rpm:420,material:'bronze'}
];
const limit=(x,a,b)=>{if(!Number.isFinite(x)||x<a||x>b)throw RangeError(['图纸范围','Drawing limits '].join(' · ')+a+' … '+b);return x};
export function plan(index,config={},fault=false){
  if(!Number.isInteger(index)||!defaults[index])throw RangeError('Mission');
  const c={...defaults[index],...config};
  const steps=[],stock=[],d=index===1?0:limit(c.d,10,120);
  const blank=(name,design,actual,id=c.material)=>{
    const which=stock.length;
    stock.push({name,design,actual,material:material(id)});
    steps.push({which,action:'create',op:{type:'stock'}});
  };
  let which=0;
  const step=(type,params={},action='process')=>steps.push({which,action,op:{type,...params}});
  const cut=(diameter,x1,feed=c.feed??.1,type='turn')=>step(type,{diameter,x1,feed});
  const gauge=(type,nominal,params={})=>step(type,{nominal,tolerance:c.tolerance??.02,...params},'measure');
  const fit=(type,params={})=>step(type,{...params},'assemble');
  const heat=()=>step('heat',{temperature:850,cooling:'oil'});
  if(index===0){
    const s=d+6,L=80;
    limit(c.blank,s+.5,200);limit(c.land,22,65);limit(c.tolerance,.002,.1);
    blank('A',stepped(d,s,L,c.land),cylinder(c.blank,L));
    heat();cut(s,L);cut(d+.6,c.land);cut(d+.08,c.land,.08,'finish');
    cut(d-(fault?.24:0),c.land,.025,'grind');
    gauge('outer',d,{x:c.land/2,instrument:'micrometer'});
    blank('B',cylinder(d+12,20,d+.032),cylinder(d+12,20),'bronze');
    which=1;step('drill',{diameter:d-1});step('bore',{diameter:d+.032});
    gauge('inner',d+.032);which=0;fit('shaft',{rpm:600,temperature:20,mateTemperature:20});
  }
  if(index===1){
    limit(c.rpm,1,10000);
    const m=limit(c.module,1,4),z=limit(c.z,14,50),factor=limit(c.ratio,1,3),angle=limit(c.angle,16,25);
    if(!Number.isInteger(z*factor)||!Number.isInteger(z))throw RangeError(['齿数必须为整数','Use whole teeth'].join(' · '));
    for(const count of [z,z*factor]){
      const tip=m*(count+2);
      blank(which?'Z₂':'Z₁',gear(m,count,angle,12,8),cylinder(tip+3,12));
      cut(tip,12);step('drill',{diameter:8});step('gear',{module:m,z:count,angle});
      step('harden',{temperature:900,depth:.8});gauge('outer',tip,{instrument:'cmm'});
      which++;
    }
    which=0;
    fit('gear',{rpm:c.rpm,center:m*z*(1+factor)/2-(fault?m:0)});
  }
  if(index===2){
    limit(c.hot,-80,450);limit(c.mu,0,2);limit(c.load,0,1e7);
    const bore=d+limit(c.clearance,.005,.25);
    blank('B',cylinder(d+12,24,bore),cylinder(d+12,24));
    step('drill',{diameter:d-1});step('bore',{diameter:bore-.05,feed:c.feed});
    step('ream',{diameter:bore,feed:c.feed});gauge('inner',bore,{sections:3});gauge('roughness',0,{tolerance:.0064,inner:true,feed:c.feed});
    blank('A',cylinder(d,60),cylinder(d+3,60),'medium');which=1;
    cut(d,60,.06,'finish');gauge('outer',d);
    fit('bearing',{temperature:fault?300:c.hot,mateTemperature:20,rpm:750,mu:c.mu,load:c.load});
  }
  if(index===3){
    limit(c.hot,20,450);
    blank('L',cylinder(d+14,122,d),cylinder(d+18,122,d-5));
    step('cast',{allowance:1.5,porosity:fault?.05:c.porosity,riser:!fault});
    cut(d+14,122);step('bore',{diameter:d-.12,feed:c.feed});step('hone',{diameter:d,feed:.06});
    gauge('inner',d,{instrument:'bore',sections:3});gauge('roundness',0,{instrument:'cmm',inner:true});
    gauge('cylindricity',0,{instrument:'cmm',inner:true});
  }
  if(index===4){
    const r=fault?.25:limit(c.fillet,.2,5),L=140;
    // Revolved axial envelope with a polygonal blend at each journal shoulder.
    // The displaced crank pin is drawn and loaded separately.
    const axial=[0,36-r,36-r*.293,36,104,104+r*.293,104+r,L];
    const dia=[d,d,d+r*.586,d+2*r,d+2*r,d+r*.586,d,d];
    const sections=axial.slice(0,-1).map((x0,i)=>({x0,x1:axial[i+1],
      d0:i===3?d+18:dia[i],d1:i===3?d+18:dia[i+1],b0:0,b1:0}));
    blank('K',{length:L,sections},cylinder(d+24,L));
    step('die',{temperature:1000});heat();step('profile',{allowance:.6});step('profile',{allowance:0,feed:.08});
    gauge('outer',d,{x:10});limit(c.offset,8,64);limit(c.torque,5,900);
  }
  if(index===5){
    limit(c.span,20,180);limit(c.blades,3,6);limit(c.pitch,5,60);limit(c.rpm,50,1600);
    if(!Number.isInteger(c.blades))throw RangeError(['叶片数','Blade count'].join(' · '));
    blank('P',cylinder(d,46,d/3),cylinder(d+8,46));
    step('cast',{allowance:2,porosity:fault?.085:c.porosity,riser:!fault});
    cut(d,46,.1,'finish');step('bore',{diameter:d/3});gauge('inner',d/3);
  }
  which=index===2?1:0;
  step('service',{},'service');
  return {stock,steps,config:c};
}
export function bladeBalance(c,porosity,density=8.8){
  const radius=(c.d+c.span)/2,area=c.span*.29*c.span;
  const bladeMass=area*4*density/1000,loss=bladeMass*porosity;
  const blades=Array.from({length:c.blades},(_,i)=>({angle:2*Math.PI*i/c.blades,mass:bladeMass-(i?0:loss)}));
  const moment=Math.hypot(...['cos','sin'].map(f=>blades.reduce((s,v)=>s+v.mass*radius*Math[f](v.angle),0)));
  return {blades,radius,bladeMass,moment,correction:moment/radius,force:moment*1e-6*(c.rpm*Math.PI/30)**2,
    tipSpeed:(c.d/2+c.span)*.001*c.rpm*Math.PI/30};
}
function service(p,run){
  const {config:c,index}=run;
  const parts=run.ids.map(id=>p.parts.find(a=>a.id===id)),a=parts[0];
  const joint=p.assemblies.find(v=>v.id===run.assembly);
  const inspections=parts.flatMap(q=>q.measurements);
  const rejected=inspections.filter(q=>q.stale||!q.pass).length;
  const common={rejected,fit:joint?.pass??null,source:'simulation',model:'techne-case-1'};
  if(!inspections.length||rejected)return {...common,pass:false,reason:'size'};
  if(index<3&&(!joint?.pass||joint.stale))return {...common,pass:false,reason:index===1?'mesh':'gap',gap:joint?.gap??null};
  if(index===0)return {...common,gap:joint.gap,pass:true};
  if(index===1)return {...common,ratio:joint.ratio,outputRpm:joint.outputRpm,center:joint.center,
    undercut:c.z<2/Math.sin(c.angle*Math.PI/180)**2,pass:true};
  if(index===2)return {...common,pass:joint.power<80,reason:'friction',gap:joint.gap,pressure:joint.pressure,frictionW:joint.power};
  const porosity=a.structure.porosity??0;
  if(index===3){
    const bore=diameter(a.actual,a.actual.length/2,true);
    return {...common,porosity,hotBore:bore*(1+a.material.alpha*(c.hot-20)),temperature:c.hot,
      wearRisk:porosity>.02?'high':'inspect',pass:porosity<=.02,reason:'pores'};
  }
  if(index===4){
    const D=diameter(a.actual,10),Jp=areaMoments(a.actual,10)?.Jp;
    if(!Jp)throw RangeError(['请使用圆轴轴颈','Circular journal required'].join(' · '));
    const tau=c.torque*1000*D/(2*Jp);
    const blend=a.design.sections[1],r=36-blend.x0;
    const pinForce=c.torque*1000/c.offset;
    return {...common,fillet:r,tau,Jp,pinForce,ratio:r/D,pass:r/D>=.03-1e-12,reason:'notch'};
  }
  const balance=bladeBalance(c,porosity,a.material.density);
  return {...common,...balance,porosity,pass:balance.correction/balance.bladeMass<=.02+1e-12,reason:'balance'};
}
export function missionCommand(p,op){
  let m=p.missions.at(-1);
  if(op.start){
    const {config}=plan(op.index,op.config,op.fault);
    m={id:crypto.randomUUID(),index:op.index,config,ids:[],cursor:0,fault:!!op.fault,started:new Date().toISOString(),log:[]};
    p.missions.push(m);
  }
  if(!m||m.result)throw RangeError(['请新建方案','Start a new route'].join(' · '));
  const {stock,steps}=plan(m.index,m.config,m.fault);
  const count=op.finish?steps.length-m.cursor:1;
  if(count<1||count>32)throw RangeError(['无可执行工序','No remaining operation'].join(' · '));
  for(let i=0;i<count;i++){
    const s=steps[m.cursor];
    if(s.action==='create'){
      const spec=stock[s.which],name='M'+(m.index+1)+'·'+p.missions.length+'-'+spec.name;
      m.ids.push(apply(p,'create',{...spec,name,source:{kind:'mission',id:m.id}}).id);
    }else{
      apply(p,'select',{id:m.ids[s.which]});
      if(s.action==='assemble'){
        const live=apply(p,'assemble',{...s.op,mateId:m.ids[1-s.which]});
        m.assembly=live.id;
      }else if(s.action==='service'){
        m.result=service(p,m);apply(p,'service',m.result);
      }else apply(p,s.action,s.op);
    }
    const part=p.parts.find(q=>q.id===p.active);
    m.log.push({...s,id:p.active,revision:part.revision,mass:part.mass,chips:part.chips,at:new Date().toISOString()});
    m.cursor++;
  }
  if(m.result)m.metrics=m.ids.map(id=>summary(p.parts.find(q=>q.id===id)));
  return m;
}
