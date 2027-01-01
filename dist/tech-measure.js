// Reference geometry at 20 °C. Internal lengths in mm except explicit µm inputs and profile traces.
import {diameter,heights,validateGeometry} from './tech-geometry.js';
import {fit,chain,seeded,summarize,circleThrough} from './metrology.js';
import {profileStats} from './geometry-model.js';

export const instruments={ruler:1,caliper:.02,micrometer:.001,bore:.002,dial:.01,height:.01,cmm:.001,roughness:.00001};
export const forms=['straightness','flatness','roundness','cylindricity','parallelism','perpendicularity','position','runout','totalRunout'];
export const dimensions=['outer','inner','length','depth','step','width','height'];
const choose=(id,list)=>{if(!list.includes(id))throw RangeError('mode');return id};
function num(v,min,max){
  if(!Number.isFinite(v)||v<min||v>max)throw RangeError('range');
  return v;
}
const integer=(v,lo,hi)=>{if(!Number.isInteger(v))throw RangeError('range');return num(v,lo,hi)};
const sample=(n,f)=>Array.from({length:n},(_,i)=>f(i/(n-1),i));
const average=v=>v.reduce((a,b)=>a+b,0)/v.length;
const span=v=>Math.max(...v)-Math.min(...v);
const rad=Math.PI/180;
const clean=v=>Math.abs(v)<1e-12?0:v;
const limits=(v,lo,hi)=>v>=lo-1e-10&&v<=hi+1e-10;

export function stackLimits(members,independent=false){
  if(!Array.isArray(members)||members.length>32)throw RangeError('chain');
  const worst=chain(members);
  for(const q of members){num(q.min,-1e5,1e5);num(q.max,-1e5,1e5)}
  if(!independent)return {worst,statistical:null};
  const mean=members.reduce((s,m)=>s+m.sign*(m.max+m.min)/2,0);
  // Independent, centred normal inputs whose drawing half widths are three sigmas.
  const sigma=Math.hypot(...members.map(v=>(v.max-v.min)/6));
  return {worst,statistical:{mean,sigma,min:mean-3*sigma,max:mean+3*sigma}};
}
export function toleranceFit(basic,basis='H',holeGrade=7,shaftGrade=6,offset=0){
  const d=fit({basic,basis,holeGrade,shaftGrade,offset,holeActual:0,shaftActual:0});
  const zone=({lo,hi,min,max,width})=>({lo,hi,min,max,width});
  return {basic,basis,offset,hole:zone(d.hole),shaft:zone(d.shaft),type:d.type,min:d.min,max:d.max};
}
function depth(g,datum){
  let x=0;
  for(const q of datum==='left'?g.sections:g.sections.slice().reverse()){
    const first=datum==='left'?q.b0:q.b1;
    if(!(first>0))break;
    x+=q.x1-q.x0;
    if((datum==='left'?q.b1:q.b0)===0)break;
  }
  if(!x)throw RangeError('bore');
  return x;
}
function local(g,x,inner,theta){
  if(g.block)throw RangeError('round');
  const d=diameter(g,x,inner);
  if(inner&&d<=0)throw RangeError('bore');
  const k=g.keyway;
  if(!inner&&k&&x>=k.x0&&x<=k.x1&&Math.abs(Math.cos(theta))*d<=k.width){
    // Opposed radial point contacts, one on the slot floor or flank.
    const radius=d/2;
    return radius+Math.min(radius,(radius-k.depth)/Math.abs(Math.sin(theta)),k.width/(2*Math.abs(Math.cos(theta))));
  }
  return d;
}
function dimension(g,o,x){
  const {type,datum,theta}=o;
  if(type==='length')return g.length;
  if(type==='depth')return depth(g,datum);
  if(type==='step')return (local(g,x,false,theta)-local(g,o.x2,false,theta))/2;
  if(type==='width'||type==='height'){
    if(!g.block)throw RangeError('block');
    if(type==='height'){
      const span=heights(g,x,o.y);
      if(!span)throw RangeError('contact');
      return span[1]-span[0];
    }
    return g.block.width;
  }
  return local(g,x,type==='inner',theta);
}

// Axial generatrices and rings use the turned envelope. Extra errors are explicit virtual test inputs.
function form(g,o,x,op){
  const {type,theta}=o,inner=!!op.inner,angles=48,stations=17;
  const lobe=num(op.lobe??0,0,500)/1000,bow=num(op.bow??0,-500,500)/1000;
  const ecc=num(op.eccentricity??0,-500,500)/1000,tilt=num(op.tilt??0,-500,500)/1000;
  const left=num(op.start??0,0,g.length),right=num(op.end??g.length,0,g.length);
  if(right<=left)throw RangeError('interval');
  const face=['flatness','perpendicularity'].includes(type);
  if(g.block&&!face)throw RangeError('round');
  const radial=type==='roundness'||type==='runout';
  // A single ring follows the point probe. An axial interval owns its left
  // endpoint and takes the left-hand limit of the last land at the right.
  const last=radial?null:g.sections.find(q=>q.x1===right);
  const rc=u=>(last&&u===1?(inner?last.b1:last.d1):diameter(g,radial?x:left+(right-left)*u,inner))/2;
  if(inner&&!face&&!radial){
    for(const q of g.sections){
      if(q.x1<=left||q.x0>=right)continue;
      if((q.x0>=left&&q.b0<=0)||(q.x1<=right&&q.b1<=0)||!(q.b0||q.b1))throw RangeError('bore');
    }
  }
  // Axis of the nominal or the simulated end-to-end centres, in the y direction.
  const drift=u=>ecc+tilt*(u-.5);
  const offset=u=>o.datum==='centres'?0:drift(u);
  const circum=(u,angle,centred)=>{
    const r=rc(u),e=centred?0:offset(u);
    if(r<=0)throw RangeError('bore');
    if(r<=Math.abs(e)+lobe)throw RangeError('contact');
    return e*Math.cos(angle)+Math.sqrt(r*r-(e*Math.sin(angle))**2)+lobe*Math.cos(3*angle);
  };
  const ring=(u,centred)=>sample(angles+1,t=>circum(u,theta+2*Math.PI*t,centred));
  let traces,method;
  const u=(x-left)/(right-left);
  if(radial&&!limits(u,0,1))throw RangeError('interval');
  if(face){
    // Equally spaced rings on the exposed end face. Remove the known linear plane only for flatness.
    const p=o.datum==='right'?g.length:0;
    const ratio=g.block?0:diameter(g,p,true)/diameter(g,p,false);
    traces=sample(9,v=>sample(angles+1,t=>{
      const a=theta+2*Math.PI*t;
      const y=g.block?2*t-1:(ratio+(1-ratio)*v)*Math.cos(a);
      const z=g.block?2*v-1:(ratio+(1-ratio)*v)*Math.sin(a);
      return bow*(y*y+z*z)+(type==='flatness'?0:tilt*y/2);
    }));
    method=type==='flatness'?'plane':'datumPlane';
  }else if(type==='position'){
    traces=[sample(stations,v=>2*Math.abs(offset(v)))];method='axisZone';
  }else if(radial){
    traces=[ring(u,type==='roundness')];method=type==='roundness'?'centredRing':'datumRing';
  }else if(['cylindricity','totalRunout'].includes(type)){
    traces=sample(stations,v=>ring(v,type==='cylindricity'));method=type==='cylindricity'?'centredStack':'datumStack';
  }else{
    const raw=sample(stations,v=>circum(v,theta,false)+4*bow*v*(1-v));
    const mid=average(raw),d=raw.map((_,i)=>i/(stations-1)-.5);
    const slope=raw.reduce((s,y,i)=>s+y*d[i],0)/d.reduce((s,v)=>s+v*v,0);
    traces=[raw.map((y,i)=>y-mid-(type==='straightness'?slope*d[i]:0))];
    method=type==='straightness'?'leastSquaresLine':'datumLine';
  }
  const values=traces.flat(),required=clean(type==='position'?Math.max(...values):span(values));
  return {required,method,rows:traces.length,points:traces[0].length,left,right,
    min:Math.min(...values),max:Math.max(...values),trace:traces[Math.floor(traces.length/2)],
    rangeByRow:traces.map(v=>clean(span(v))),virtual:[lobe,bow,ecc,tilt].some(v=>v!==0)};
}

export function surfaceProfile(part,x,op={}){
  const s=part.surface??{},zone=s.zones?.slice().reverse().find(v=>x>=v.x0&&(x<v.x1||x===part.actual.length&&x===v.x1)&&v.inner===!!op.inner);
  if(op.inner&&diameter(part.actual,x,true)<=0)throw RangeError('bore');
  const feed=num(op.feed??.2,.01,2),radius=num(op.radius??.8,.05,10),cutoff=num(op.cutoff??.8,.08,2.5);
  if(feed>=2*radius||cutoff/feed>25)throw RangeError('sampling');
  const step=cutoff/100,count=500,sigma=Math.sqrt(Math.LN2)*cutoff/(Math.SQRT2*Math.PI);
  // Symmetric Gaussian convolution with an additional four standard deviations at both ends.
  const k=Math.ceil(4*sigma/step),weights=sample(2*k+1,(_,j)=>Math.exp(-.5*((j-k)*step/sigma)**2));
  const total=weights.reduce((a,b)=>a+b,0),target=zone?.ra??(!s.zones?.length?s.ra:null);
  const method=zone?.method??(!s.zones?.length?s.method:null)??'unknown';
  const raw=sample(count+2*k,(_,i)=>{
    const y=(i-k)*step;
    const b=y-feed*Math.round(y/feed);
    return 1000*(radius-Math.sqrt(radius*radius-b*b));
  });
  const reference=feed**2/(32*radius)*1000;
  const scale=target==null?1:num(target,0,10000)/Math.max(1e-10,profileStats(raw).Ra);
  const source=raw.map((v,i)=>scale*v+.4*reference*Math.sin(Math.PI*i/240));
  const filtered=sample(count,(_,j)=>source[j+k]-weights.reduce((a,w,i)=>a+w*source[j+i],0)/total);
  return {method,indicatedRa:target??null,theoreticalRa:reference,peak:1000*(radius-Math.sqrt(radius**2-feed**2/4)),
    sampled:source.slice(k,k+count),filtered,...profileStats(filtered),Rt:span(filtered),cutoff,step,sigma,feed,radius};
}

export function measure(part,op={}){
  const g=part.actual;
  validateGeometry(g);
  const type=choose(op.type??'outer',[...dimensions,...forms,'roughness']);
  const geometric=forms.includes(type),rough=type==='roughness';
  const instrument=op.instrument??(rough?'roughness':geometric?'cmm':type==='inner'?'bore':type==='outer'?'micrometer':'caliper');
  if(!Object.hasOwn(instruments,instrument)||rough!==(instrument==='roughness')||
     (instrument==='micrometer'&&type!=='outer')||(instrument==='bore'&&type!=='inner')||
     (geometric&&!['dial','cmm'].includes(instrument)))throw RangeError('instrument');
  const step=instruments[instrument],temperature=num(op.temperature??part.temperature??20,-80,450);
  const alpha=num(part.material?.alpha??12e-6,0,.0002),factor=1+alpha*(temperature-20);
  const zero=num(op.zero??0,-1000,1000)/1000,contact=num(op.contact??0,0,1000)/1000;
  const seed=integer(op.seed??part.seed??1,0,4294967295),rng=seeded(seed);
  const repeats=integer(op.samples??5,1,32),sec=integer(op.sections??1,1,15);
  const angle=num(op.angle??0,-360,360),datum=choose(op.datum??'left',['left','right','centres']);
  const o={type,datum,theta:angle*rad,y:num(op.y??0,-1e5,1e5),x2:num(op.x2??0,0,g.length)};
  const x=num(op.x??g.length/2,0,g.length);
  const tolerance=num(op.tolerance??(rough?.0032:.02),0,1e5);
  const positions=sec>1&&['outer','inner'].includes(type)?sample(sec,u=>g.length*(.05+.9*u)):[x];
  const stats=geometric?form(g,o,x,op):null;
  const profile=rough?surfaceProfile(part,x,op):null;
  const stations=positions.map(p=>{
    let truth=geometric?stats.required:rough?profile.Ra/1000:dimension(g,o,p);
    let contacts=null;
    if(instrument==='cmm'&&['outer','inner'].includes(type)&&(!g.gear&&!g.keyway||type==='inner')){
      contacts=Array.from({length:3},(_,i)=>{
        const a=o.theta+i*2*Math.PI/3;
        return [p,truth*Math.cos(a)/2,truth*Math.sin(a)/2];
      });
      truth=circleThrough(contacts.map(v=>v.slice(1))).diameter;
    }
    let target=op.nominal;
    if(geometric||rough)target=0;
    if(target==null){
      try{target=dimension(part.design??g,o,p)}catch{throw RangeError('target')}
    }
    const nominal=num(target,-1e5,1e5);
    const lower=num(op.lower??(geometric||rough?0:nominal-tolerance),-1e5,1e5);
    const upper=num(op.upper??nominal+tolerance,lower,1e5);
    const actual=truth*factor,reference=instrument==='dial'&&!geometric?nominal:0;
    const errors=Array.from({length:repeats},()=>contact*(2*rng()-1));
    const readings=errors.map(err=>Number((step*Math.round((actual-reference+zero+err)/step+1e-10)).toFixed(7)));
    const {mean,uA,uB}=summarize(readings,step);
    const value=(mean+reference-zero)/factor;
    const uT=Math.abs(value*alpha*.5/factor);
    const expanded=uA==null?null:2*Math.hypot(uA/factor,uB/factor,uT);
    const pass=limits(value,lower,upper);
    const decision=expanded===null?'review':value+expanded<lower||value-expanded>upper?'reject':
      value+expanded<=upper+1e-10&&((geometric||rough)&&lower===0||value-expanded>=lower-1e-10)?'accept':'review';
    return {x:p,contacts,truth,actual,nominal,lower,upper,temperatureShift:actual-truth,errors,readings,mean,value,corrected:value,reference,
      error:value-truth,uA,uB,uT,expanded,pass,decision};
  });
  const first=stations.find(v=>!v.pass)??stations[0];
  const decision=stations.some(v=>v.decision==='reject')?'reject':stations.some(v=>v.decision==='review')?'review':'accept';
  return {...first,type,instrument,angle,datum,tolerance,step,temperature,alpha,zero,contact,seed,stations,decision,
    partId:part.id??null,revision:part.revision??0,stats,profile,model:'tech-measure-1'};
}
