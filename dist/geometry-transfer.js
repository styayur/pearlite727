// Geometry transfer is versioned independently of scene and project archives.
import {base,segment,properties,validateGeometry} from './tech-geometry.js';
import {density} from './material-recipes.js';
import {samplePlastic} from './plasticity.js';
export const transferVersion='geometry-transfer/1';
const finite=Number.isFinite,clone=structuredClone;
function requireTransfer(ok,reason='invalid'){
  if(!ok)throw new RangeError('transfer/'+reason);
}
const close=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b));
export function benchSpec(item,material,{allowApproximation=false}={}){
  requireTransfer(item?.kind==='stock'&&item.recipe&&!item.parent&&!item.fixture&&item.thermal?.solidFraction===1&&
    !item.thermal.process&&!item.flow&&!item.reference,'stock');
  const at=new Date().toISOString();
  if(item.transfer){
    const {part,projectId,assemblies}=checkTransfer(item.transfer);
    const source={kind:'sandbox',id:item.id,at,version:transferVersion,projectId,partId:part.id,revision:part.revision,
      assemblies,mass:part.mass,method:'feature',events:clone(item.history)};
    return {name:part.name,actual:clone(part.actual),design:clone(part.design),material:clone(part.material),source,resume:clone(part)};
  }
  const r=item.recipe,mat=material(r.id==='alloy'?'medium':r.id);
  // Use steel constants as the baseline for a mixed Fe-C composition,
  // retaining the exact recipe name and material identity.
  mat.id=r.id;mat.name=r.name;mat.density=density(r);
  if(finite(r.carbon))mat.composition={Fe:100-r.carbon,C:r.carbon};
  const {actual,method,volume,errors,approximate}=benchGeometry(item);
  requireTransfer(!approximate||allowApproximation,'consent');
  requireTransfer(close(properties(actual).volume,volume),'volume');
  const mass=volume*mat.density/1000;
  const history=item.fabrication?.steps??item.history??[];
  const state={};
  for(const key of ['size','shape','priorOperations','origin','materialOrigin','provenance','thermal','micro','marks','plastic','fabrication','domain','events','lineage','history']){
    if(item[key]!=null)state[key]=clone(item[key]);
  }
  return {name:String(item.name||item.id).slice(0,72),material:mat,design:actual,actual,seed:item.seed??727,
    source:{kind:'sandbox',id:item.id,version:transferVersion,at,recipe:clone(r),method,mass,volume,errors,approximate,
      thermal:state.thermal,history:clone(history),events:state.events??[],snapshot:state}};
}
export function checkTransfer(t){
  requireTransfer(t?.version===transferVersion&&typeof t.projectId==='string'&&t.projectId.length>0&&t.projectId.length<=120&&
    typeof t.at==='string'&&finite(Date.parse(t.at))&&Array.isArray(t.assemblies)&&t.assemblies.length<=128,'version');
  const p=t.part;
  requireTransfer(new TextEncoder().encode(JSON.stringify(t)).length<=transferBytes,'size');
  requireTransfer(p&&typeof p.id==='string'&&p.id.length>0&&p.id.length<=120&&p.revision===t.revision&&
    Number.isSafeInteger(p.revision)&&p.revision>=0&&Array.isArray(p.history)&&p.history.length>0&&p.history.length<=160);
  const m=p.material,c=Object.values(m.composition),voids=p.structure.porosity??0;
  requireTransfer(c.length>0&&c.every(v=>finite(v)&&v>=0&&v<=100)&&Math.abs(c.reduce((a,b)=>a+b)-100)<.001&&
    finite(m.density)&&m.density>=.1&&m.density<=24&&finite(voids)&&voids>=0&&voids<=.95,'material');
  validateGeometry(p.design);
  const V=properties(p.actual).volume;
  requireTransfer(finite(p.mass)&&p.mass>0&&finite(p.chips)&&p.chips>=0&&close(p.mass,V*m.density*(1-voids)/1000)&&
    close(p.mass+p.chips,p.stockMass),'mass');
  const state=p.history.findLast(row=>row.state)?.state;
  requireTransfer(state&&state.id===p.id&&state.revision===p.revision&&
    ['actual','design','material','structure','surface','mass','chips','stockMass'].every(k=>
      JSON.stringify(state[k])===JSON.stringify(p[k])),'history');
  return t;
}
export function benchGeometry(item){
  const g=item.fabrication?.geometry;
  if(g){
    const {kind,length,d0,d1,outer,land,shoulder,width,height}=g;
    const bore=['gear','bearing','sleeve'].includes(kind);
    let actual,method='turned',approximate=false,errors={};
    if(kind==='stepped'&&land)actual={length,sections:[segment(0,land,shoulder),segment(land,length,d0,d1)]};
    else if(kind==='base'||kind==='hole'){
      if(kind==='hole'&&(d0||d1)){
        const d=2*Math.sqrt(width*height/Math.PI);
        actual={length,sections:[segment(0,length,d,d,d0,d1)]};
        approximate=true;method='annulus';errors={width:d-width,height:d-height};
      }else if(kind==='base'&&d0!==d1){
        actual=base(length,width,(d0+d1)/2);
        actual.relief={nx:64,ny:1,depths:Array.from({length:64},(_,i)=>(d1-d0)*(.5-(i+.5)/64))};
        approximate=true;method='taperPlate';errors={height:Math.abs(d1-d0)/128};
      }else{actual=base(length,width,kind==='base'?d0:height);method='prism'}
    }else if(bore){
      actual={length,sections:[segment(0,length,outer,outer,d0,d1)]};
      if(kind==='gear')method='pitchRing';
    }else actual={length,sections:[segment(0,length,d0,d1)]};
    return {actual,method,volume:g.volume,approximate,errors};
  }
  const [l,h,w]=item.size.map(v=>v*10);
  const [a,b,c]=item.plastic?.scale??[1,1,1];
  const actual=base(l*a,w*c,h*b);
  if(item.marks?.length||item.plastic?.nodes.some(v=>v.q||v.y||v.z))return materialField(item);
  return {actual,method:'prism',volume:l*h*w,approximate:false,errors:{}};
}
// Exact cell integrals of the Sandbox C¹ contact profile. A cell clipped
// by a previous cut carries only its share of the rim. Distances here are cm.
function weight(m,a,b,r){
  const primitive=x=>x-2*x**3/3+x**5/5;
  const lo=Math.max(-1,(a-m)/r),hi=Math.min(1,(b-m)/r);
  return hi<=lo?0:r*(primitive(hi)-primitive(lo));
}
function displaced(marks,x0,x1,y0,y1){
  let delta=0;
  for(const m of marks){
    const area=k=>weight(m.x,x0,x1,m.rx*k)*weight(m.y,y0,y1,m.rz*k);
    delta+=m.depth*(m.rim*area(2)-area(1));
  }
  return delta;
}
// Remove a diagonal edge pinch by tying the nearest two conflicting
// levels. Restore volume by one uniform scale after topology repair.
function regularize(a,nx,ny){
  for(let pass=0;pass<32;pass++){
    let changed=false;
    for(let y=1;y<ny;y++)for(let x=1;x<nx;x++){
      const i=y*nx+x,j=i-1,k=i-nx,l=k-1;
      const low=Math.max(a[i],a[l]),high=Math.min(a[j],a[k]);
      if(low<high){a[a[l]>a[i]?l:i]=high;changed=true}
      else if(Math.max(a[j],a[k])<Math.min(a[i],a[l])){
        a[a[j]>a[k]?j:k]=Math.min(a[i],a[l]);changed=true;
      }
    }
    if(!changed)return;
  }
  throw new RangeError('transfer/surface');
}
// Independent point samples of both original faces, in mm. Include every
// strain knot and mark boundary. The maximum is not a global error bound.
function sampledDeviation(item,actual,marks){
  const [l,h,w]=item.size,[,b,c]=item.plastic?.scale??[1,1,1];
  const {nx,ny,depths}=actual.relief,{height,width}=actual.block;
  const xs=new Set(Array.from({length:257},(_,i)=>l*i/256));
  const zs=new Set(Array.from({length:129},(_,i)=>w*i/128));
  for(const q of item.plastic?.nodes??[])xs.add(l*q.u);
  for(const m of marks)for(let k=-2;k<=2;k++){
    const x=m.x+k*m.rx,z=m.y+k*m.rz;
    if(x>0&&x<l)xs.add(x);
    if(z>0&&z<w)zs.add(z);
  }
  const kernel=u=>Math.abs(u)<1?(1-u*u)**2:0;
  let maximum=0;
  for(const x of xs){
    const u=x/l,i=Math.min(nx-1,Math.floor(u*nx));
    const s=item.plastic?samplePlastic(item.plastic,u):{q:0,y:0,z:0};
    const vertical=10*b*Math.exp(-s.q),lateral=10*c*Math.exp(s.q);
    const floor=10*s.y-h/2*vertical;
    maximum=Math.max(maximum,Math.abs(floor+height/2));
    const active=[];
    for(const m of marks){
      const r=(x-m.x)/m.rx;
      if(Math.abs(r)<2)active.push([m.y,m.rz,m.depth*m.rim*kernel(r/2),m.depth*kernel(r)]);
    }
    for(const z of zs){
      const y=(w/2-z)*lateral-10*s.z;
      const j=Math.max(0,Math.min(ny-1,Math.floor((y/width+.5)*ny)));
      let roof=h/2;
      for(const [at,r,rim,depth] of active){
        const v=(z-at)/r;
        roof+=rim*kernel(v/2)-depth*kernel(v);
      }
      maximum=Math.max(maximum,Math.abs(10*s.y+roof*vertical-height/2+depths[j*nx+i]));
    }
  }
  return maximum;
}
function materialField(item){
  const [l,h,w]=item.size,[a,b,c]=item.plastic?.scale??[1,1,1];
  const marks=(item.marks??[]).map(m=>({...m,x:m.u*l,y:m.v*w}));
  const volume=(l*h*w+displaced(marks,0,l,0,w))*1000;
  const nx=64,ny=32,length=l*10*a;
  const bent=item.plastic?.nodes.some(v=>v.q||v.y||v.z)??false;
  const states=bent?item.plastic.nodes:[{q:0,y:0,z:0}];
  const half=Math.max(...states.map(s=>Math.abs(s.z)+w*c*Math.exp(s.q)/2));
  const width=20*half,reference=h*10*b,area=length*width/(nx*ny);
  const cells=Array(nx*ny).fill(0);
  let flatten=0;
  for(let i=0;i<nx;i++){
    const s=bent?samplePlastic(item.plastic,(i+.5)/nx):states[0];
    const x0=i*l/nx,x1=(i+1)*l/nx,k=c*Math.exp(s.q);
    const at=j=>Math.max(0,Math.min(w,w/2+((.5-j/ny)*2*half-s.z)/k));
    flatten=Math.max(flatten,Math.abs(10*s.y+.5*reference*(1-Math.exp(-s.q))));
    for(let j=0;j<ny;j++){
      const y0=at(j+1),y1=at(j);
      if(y0===y1)continue;
      const v=((x1-x0)*(y1-y0)*h+displaced(marks,x0,x1,y0,y1))*1000;
      cells[j*nx+i]=v/area;
    }
  }
  const before=cells.slice();
  regularize(cells,nx,ny);
  const factor=volume/(area*cells.reduce((s,v)=>s+v,0));
  let correction=0;
  const depths=cells.map((v,i)=>{
    correction=Math.max(correction,Math.abs(v*factor-before[i]));
    return reference-v*factor;
  });
  const actual=base(length,width,reference);
  actual.relief={nx,ny,depths};
  return {actual,volume,method:bent?'flattened':'heightField',approximate:true,
    errors:{dx:length/nx,dy:width/ny,flatten,correction,sampledSurface:sampledDeviation(item,actual,marks)}};
}

// The bench keeps a presentation/collision envelope alongside the authoritative
// engineering part. Geometry and stock mass always come from the latter.
export const transferBytes=12*1024**2;
export function partPacket(project,part){
  const assemblies=project.assemblies.filter(a=>[a.partId,a.mateId].includes(part.id)).map(a=>a.id);
  return checkTransfer({version:transferVersion,at:new Date().toISOString(),projectId:project.id,
    projectParent:project.parent??null,revision:part.revision,assemblies,part:clone(part)});
}
export function benchEnvelope(g){
  const height=g.block?g.block.height-Math.min(...(g.relief?.depths??[0])):
    Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
  return [g.length,height,g.block?.width??height].map(v=>v/10);
}
export function benchCarrier(t){
  const {part:p}=checkTransfer(t),m=p.material;
  const material=['bronze','brass'].includes(m.id)?'copper':m.id==='castIron'?'alloy':m.id;
  const carbon=material==='copper'||material==='aluminium'?null:m.composition.C??0;
  const size=benchEnvelope(p.actual);
  requireTransfer(size.every(v=>v>=.1&&v<=32),'bounds');
  return {material,carbon,size,shape:p.actual.block?'block':'rod'};
}
export function validateCarrier(item){
  const a=benchCarrier(item.transfer);
  requireTransfer(item.kind==='stock'&&!item.fixture&&!item.plastic&&!item.fabrication&&!item.container&&
    !item.reference&&!item.parent&&!item.parts.length&&!item.marks.length&&!item.provenance&&
    item.thermal.solidFraction===1&&!item.thermal.process&&item.thermal.temperature===20&&
    item.recipe.id===a.material&&item.recipe.carbon===a.carbon&&item.shape===a.shape&&
    a.size.every((x,i)=>close(x,item.size[i])),'carrier');
}
