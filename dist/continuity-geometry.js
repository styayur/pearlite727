// All machining dimensions are at 20 °C in millimetres. A diameter is a
// linear function of axial position on the working section, including its ends.
export const shapes=['shaft','stepped','hole','sleeve','gear','bearing','base'];
export const shafts=['shaft','stepped'];
export const bores=['hole','sleeve','gear','bearing'];
export const accepts=(ok,code='invalid')=>{if(!ok)throw new RangeError('continuity/'+code)};
export const exact=(row,keys)=>row&&Object.getPrototypeOf(row)===Object.prototype&&
  Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));
export function range(x,lo,hi,step=null){
  accepts(Number.isFinite(x)&&x>=lo&&x<=hi&&(!step||Math.abs(x/step-Math.round(x/step))<1e-7),'range');
  return x;
}
const dimensions={
  shaft:{length:80},stepped:{length:80,shoulder:24,land:30},
  hole:{length:20,width:28,height:26},sleeve:{length:25,outer:26},
  gear:{length:16,module:2,teeth:20},bearing:{length:24,outer:26},base:{length:50,width:26}
};
export function drawing(kind='shaft'){
  accepts(shapes.includes(kind));
  return {kind,basic:20,limit:20,...dimensions[kind]};
}
// [low, high, increment]. Length constraints also bound the desk's envelope.
export const limits={
  length:[10,150,1],basic:[19,30,.1],limit:[1,100,1],
  shoulder:[21,45,.1],land:[2,135,1],height:[21,55,1],width:[15,55,1],outer:[21,55,.1],
  module:[1,3,.25],teeth:[16,40,1],
  allowance:[.15,1,.01],offset:[-100,100,1],taper:[-40,40,1],
  station:[0,100,1],temperature:[0,100,1],samples:[1,20,1],zero:[-25,25,1],repeat:[0,20,1],
  shaftTemp:[0,200,1],boreTemp:[0,200,1],rpm:[0,3000,1],load:[0,5000,1],
  torque:[0,400,1],mu:[0,1,.001],tauLimit:[1,300,1],powerLimit:[1,1000,1],maxGap:[1,200,1]
};
export function validateDrawing(plan){
  accepts(exact(plan,Object.keys(drawing(plan?.kind))));
  for(const key of Object.keys(plan))if(key!=='kind')range(plan[key],...limits[key]);
  const {kind,length,basic,shoulder,land,width,height,outer,module,teeth}=plan;
  if(kind==='stepped')accepts(land<=length-5&&shoulder>=basic+2,'shoulder');
  if(kind==='hole')accepts(Math.min(width,height)>=basic+3,'wall');
  if(kind==='gear')accepts(module*teeth>=basic+3,'wall');
  if(['sleeve','bearing'].includes(kind))accepts(outer>=basic+3,'wall');
}
export const frustum=(length,d0,d1)=>Math.PI*length*(d0*d0+d0*d1+d1*d1)/12;
const cyl=(length,d)=>frustum(length,d,d);
const body=(kind,length,values,volume,width,height=width)=>({
  kind,length,...values,volume,box:[length,height,width]
});
export function blank(plan,volume) {
  validateDrawing(plan);
  const {kind,length}=plan;
  let g;
  // Equivalent solid billets have the requested axial length. No metal is added.
  if(kind==='base'||kind==='hole'){
    const ratio=plan.width/(kind==='hole'?plan.height:plan.basic);
    const width=Math.sqrt(volume*ratio/length),height=volume/(length*width);
    g=body(kind,length,{width,height,d0:kind==='hole'?0:height,d1:kind==='hole'?0:height},
      volume,width,height);
  }else{
    const outer=Math.sqrt(4*volume/(length*Math.PI));
    const d=bores.includes(kind)?0:outer;
    g=body(kind,length,{outer,d0:d,d1:d},volume,outer);
  }
  accepts(g.box.every(v=>Number.isFinite(v)&&v>=1&&v<=320),'envelope');
  // Ensure even the smallest supported finishing cut can fit this blank.
  const minimum=profile(plan,bores.includes(kind)?-.15:.15,0);
  accepts(fits(g,minimum),'stock');
  return g;
}
export function profile(plan,offsetMm,taperMm){
  const {kind,length,basic,land}=plan;
  const extra=offsetMm;
  const d0=basic+extra-taperMm/2,d1=basic+extra+taperMm/2;
  const data={d0,d1},maxD=Math.max(d0,d1);
  if(kind==='base')return body(kind,length,{...data,width:plan.width},plan.width*length*(d0+d1)/2,plan.width,maxD);
  if(kind==='stepped'){
    const shoulder=plan.shoulder;
    return body(kind,length,{...data,shoulder,land},cyl(land,shoulder)+frustum(length-land,d0,d1),shoulder);
  }
  if(kind==='shaft')return body(kind,length,data,frustum(length,d0,d1),maxD);
  const voidVolume=frustum(length,d0,d1);
  if(kind==='hole'){
    const {width,height}=plan;
    return body(kind,length,{...data,width,height},width*height*length-voidVolume,width,height);
  }
  // Gear: mass of the equivalent annulus at pitch diameter, without individual teeth.
  const outer=kind==='gear'?plan.module*plan.teeth:plan.outer;
  return body(kind,length,{...data,outer},cyl(length,outer)-voidVolume,outer);
}
function fits(before,after){
  const sign=bores.includes(before.kind)?-1:1;
  return after.volume>0 && after.volume<=before.volume+1e-7 &&
    after.box.every((v,i)=>v<=before.box[i]+1e-9)&&
    ['d0','d1'].every(k=>sign*(after[k]-before[k])<=1e-9);
}
export function machine(plan,prior,op){
  const rough=op.op==='rough';
  accepts(exact(op,rough?['op','allowance']:['op','offset','taper'])&&(rough||op.op==='finish'));
  const delta=rough?range(op.allowance,...limits.allowance)*(bores.includes(plan.kind)?-1:1):
    range(op.offset,...limits.offset)/1000;
  const next=profile(plan,delta,rough?0:range(op.taper,...limits.taper)/1000);
  accepts(fits(prior,next),'addition');
  accepts(prior.volume-next.volume>1e-8,'noCut');
  return next;
}
export const activeLength=g=>g.length-(g.land??0);
export const stationAt=(g,percent)=>g.d0+(g.d1-g.d0)*percent/100;
export const good=(x,plan)=>Math.abs((x-plan.basic)*1000)<=plan.limit+1e-8;
export const onDrawing=(g,plan)=>good(g.d0,plan)&&good(g.d1,plan);
export const allowance=(g,plan)=>((g.d0+g.d1)/2-plan.basic)*(bores.includes(g.kind)?-1:1);
