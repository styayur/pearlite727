import {base,cylinder,diameter,properties} from './tech-geometry.js';
import {number,requireStep,stockProfile} from './tech-process-cut.js';

export const forming=['forge','upset','die','elongate','roll','extrude','draw'];
const volume=g=>properties(g).volume;
function scale(g,k,s){
  return {length:g.length*k,sections:g.sections.map(p=>({
    x0:p.x0*k,x1:p.x1*k,d0:p.d0*s,d1:p.d1*s,b0:p.b0*s,b1:p.b1*s}))};
}
// Compress only the length under an open die. Corner steps are idealized.
// Piecewise affine axial maps preserve each parcel volume by radial scaling.
function underDie(g,x0,x1,k){
  const sections=[];
  const transform=x=>x-(1-k)*Math.max(0,Math.min(x,x1)-x0);
  for(const s of g.sections){
    const points=[s.x0,...[x0,x1].filter(x=>x>s.x0&&x<s.x1),s.x1];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],q=a>=x0&&b<=x1?1/Math.sqrt(k):1;
      const at=(x,u,v)=>q*(u+(v-u)*(x-s.x0)/(s.x1-s.x0));
      sections.push({x0:transform(a),x1:transform(b),d0:at(a,s.d0,s.d1),d1:at(b,s.d0,s.d1),
        b0:at(a,s.b0,s.b1),b1:at(b,s.b0,s.b1)});
    }
  }
  return {length:transform(g.length),sections};
}
export function deform(part,op){
  const {type}=op,g=part.actual;
  requireStep(!g.gear&&!g.relief&&!g.keyway&&!g.holes,'process-simple');
  const reduction=number(op.reduction??.15,.001,.9);
  let geometry,strain,zone=null;
  if(type==='roll'){
    requireStep(g.block,'process-block');
    const q=1-reduction;
    geometry=base(g.length/q,g.block.width,g.block.height*q);
    strain=2*Math.abs(Math.log(q))/Math.sqrt(3);
  }else{
    requireStep(!g.block,'process-round');
    if(type==='die'){
      const desired=stockProfile(part.design,op.allowance??0);
      const s=Math.sqrt(volume(g)/volume(desired));
      geometry=scale(desired,1,s);
      // Weighted axial strain over material parcels under a uniform feed assumption.
      const V=volume(g);
      strain=geometry.sections.reduce((sum,p)=>{
        const L=p.x1-p.x0,share=volume({length:L,sections:[{...p,x0:0,x1:L}]})/V;
        return sum+share*Math.abs(Math.log(L/(share*g.length)));
      },0);
    }else{
      // Area reduction for drawing, extrusion and elongation. Axial
      // compression for free forging and upsetting.
      const k=['upset','forge'].includes(type)?1-reduction:1/(1-reduction);
      if(type==='forge'){
        const a=number(op.x0??0,0,g.length),b=number(op.x1??g.length,a+.001,g.length);
        geometry=underDie(g,a,b,k);
        if(b-a<g.length)zone={x0:a,x1:a+(b-a)*k};
      }else geometry=scale(g,k,1/Math.sqrt(k));
      strain=Math.abs(Math.log(k));
    }
  }
  requireStep(Math.abs(volume(geometry)/volume(g)-1)<1e-8,'process-balance');
  const temperature=number(op.temperature??20,20,1250);
  const limit={aluminium:650,copper:900,castIron:1100}[part.material.family]??1300;
  requireStep(temperature<limit&&part.material.family!=='castIron','process-brittle');
  return {geometry,strain,zone,temperature,reduction:type==='die'?null:reduction};
}
function blank(design,allowance){
  if(design.block)return base(design.length+2*allowance,design.block.width+2*allowance,design.block.height+2*allowance);
  return stockProfile(design,allowance);
}
export function cast(part,op){
  const allowance=number(op.allowance??1),target=blank(part.design,allowance);
  const fill=number(op.fill??1,.05,1),shrink=number(op.shrink??.02,0,.15);
  const porosity=number(op.porosity??.01,0,.4),compensation=number(op.compensation??shrink,0,.15);
  const k=(1-shrink)/(1-compensation),lengthFactor=k*fill;
  const geometry=target.block?base(target.length*lengthFactor,target.block.width*k,target.block.height*k):
    scale(target,lengthFactor,k);
  const mouldVolume=volume(target)/(1-compensation)**3;
  const defects=[];
  if(fill<1)defects.push('misrun');
  if(porosity>0)defects.push('gas');
  if(porosity>.02)defects.push('microporosity');
  if(shrink>.01&&!op.riser)defects.push('shrinkageRisk');
  if(['steel','castIron'].includes(part.material.family)||['bronze','brass'].includes(part.material.id))defects.push('segregationRisk');
  return {geometry,mouldVolume,pourVolume:mouldVolume*fill,allowance,porosity,shrink,fill,compensation,
    defects,modulus:volume(geometry)/properties(geometry).area};
}
// Raster lines through the build layer. The model uses a central longitudinal
// section for the preview. Total travel comes from conservation of deposited volume.
export function hatch(g,layer,infill,angle=0,offset=.5){
  const W=g.block?.width??Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
  const H=g.block?.height??W,L=g.length;
  const z=(offset-.5)*H,pitch=layer/infill;
  const along=angle===0,length=along?L:W,width=along?W:L;
  const count=Math.max(1,Math.ceil(width/pitch)),skip=Math.ceil(count/64),paths=[];
  for(let j=0;j<count;j+=skip){
    const v=(j+.5)*width/count;
    let start=null;
    for(let i=0;i<=128;i++){
      const u=(i+.5)*length/128;
      const x=along?u:v,y=(along?v:u)-W/2;
      const r=2*Math.hypot(y,z);
      const material=i<128&&(g.block||(r<=diameter(g,x)&&r>=diameter(g,x,true)));
      if(material&&start===null)start=i*length/128;
      if(!material&&start!==null){
        const end=i*length/128;
        paths.push(along?[start,v,end,v]:[v,start,v,end]);start=null;
      }
    }
  }
  return {paths,skip,height:H,width:W};
}
export function deposit(part,op){
  const allowance=number(op.allowance??1),geometry=blank(part.design,allowance);
  const layer=number(op.layer??.25,.01,5),infill=number(op.infill??.95,.1,1);
  const angle=number(op.angle??0,0,90),speed=number(op.speed??30,.01,500);
  requireStep(angle===0||angle===90,'process-tool');
  const offset=number(op.offset??.5,0,1),{paths,skip,height,width}=hatch(geometry,layer,infill,angle,offset);
  const layers=Math.ceil(height/layer);
  requireStep(layers<=20000,'process-range');
  const travel=volume(geometry)*infill/layer**2;
  return {geometry,layer,layers,angle,allowance,speed,paths,skip,width,travel,seconds:travel/speed,
    porosity:1-infill,defects:infill<1?['voids','layerRisk']:['layerRisk']};
}
// One rectangular partner of the same material. Topography is represented by
// prisms. The raised triangular bead is additional metal, not a painted line.
export function weld(part,op){
  const g=part.actual;
  requireStep(g.block&&!g.relief,'process-plate');
  const {width:W,height:H}=g.block;
  const joint=op.joint??'butt';
  requireStep(['butt','lap','corner'].includes(joint),'process-tool');
  const length=number(op.length??g.length/2,g.length/64,g.length),L=g.length+(joint==='butt'?length:0);
  const bead=number(op.bead??Math.min(H/2,L/10),L/64,L/2);
  const nx=128,dx=L/nx;
  const seam=joint==='butt'?g.length:joint==='lap'?g.length-length:g.length-Math.min(H,g.length/2);
  const thickness=joint==='corner'?length:joint==='lap'?H:0;
  const heat=number(op.temperature??1200,100,2000);
  const strain=part.material.alpha*(heat-20);
  const haz=bead*(1+heat/1500);
  const depths=[];
  for(let i=0;i<nx;i++){
    const x=(i+.5)*dx;
    const metal=Math.max(0,bead/2-Math.abs(x-seam));
    depths.push((-(x>=seam?thickness:0)-metal)||0);
  }
  const geometry={...base(L,W,H),relief:{nx,ny:1,depths}};
  const defects=['residualRisk'];
  if(heat<800)defects.push('fusionRisk');
  if(bead>H)defects.push('distortionRisk');
  return {geometry,joint,seam,bead,temperature:heat,haz,
    freeExpansion:strain*bead,defects,addedVolume:volume(geometry)-volume(g)};
}

// Normalized routing study for one turned profile. Each preform envelops the
// same drawing. No shop timings or cost factors are claimed.
export function compareRoutes(part){
  const g=part.design;
  requireStep(!g.block&&!g.gear&&!g.keyway&&!g.holes,'process-round');
  const target=volume(g),D=Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
  const raw=volume(cylinder(D+4,g.length));
  return ['turn','cast','die','additive'].map((type,i)=>{
    const input=i?volume(stockProfile(g,[0,1.5,1,.5][i])):raw;
    const prep=[0,1,2,4][i];
    const waste=input-target;
    return {type,stockVolume:input,finalVolume:target,utilization:target/input,
      stockMass:input*part.material.density/1000,removedVolume:waste,operations:(i?1:0)+1+Number(waste>target*.2),
      timeIndex:prep+1+waste/target,risks:['chip','shrinkageRisk','fold','layerRisk'][i]};
  });
}
