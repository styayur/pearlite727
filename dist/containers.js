// All dimensions are cm. Refractory properties are explicit sandbox assumptions.
export const containerVersion='foundry-container-1';
export const containerKinds=Object.freeze({
  crucible:{name:'坩埚',cavity:[6,5,5]},
  block:{name:'方锭模',cavity:[5,5,4]},
  rod:{name:'长条模',cavity:[10,3,2]},
  sheet:{name:'平板模',cavity:[8,1.5,6]},
  tray:{name:'接收托盘',cavity:[10,1.2,8]}
});
export function containerSpec(kind) {
  const entry=containerKinds[kind];
  if(!entry)throw Error('未知容器');
  const cavity=[...entry.cavity],wall=.4,base=.6;
  const outer=[cavity[0]+2*wall,cavity[1]+base,cavity[2]+2*wall];
  const capacity=cavity.reduce((a,b)=>a*b,1);
  return {...entry,cavity,outer,wall,base,capacity,
    ownMass:(outer.reduce((a,b)=>a*b,1)-capacity)*3,
    material:'教学耐火陶瓷',maxTemperature:1600,evidence:'illustrative'};
}
export function containerBoxes(item) {
  const {cavity:[l,h,w],outer,wall,base}=containerSpec(item.container.kind);
  const y=base/2;
  return [
    {size:[outer[0],base,outer[2]],offset:[0,-outer[1]/2+base/2,0]},
    ...[-1,1].map(sign=>({size:[wall,h,outer[2]],offset:[sign*(l+wall)/2,y,0]})),
    ...[-1,1].map(sign=>({size:[l,h,wall],offset:[0,y,sign*(w+wall)/2]}))
  ];
}
export function rotateVector([x,y,z,w],[a,b,c]) {
  const tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a);
  return [a+w*tx+y*tz-z*ty,b+w*ty+z*tx-x*tz,c+w*tz+x*ty-y*tx];
}
export function worldPoint(item,local) {
  return rotateVector(item.motion.rotation,local).map((v,i)=>v+item.motion.position[i]);
}
export function cavityFloor(item) {
  const spec=containerSpec(item.container.kind);
  return -spec.outer[1]/2+spec.base;
}
export function fillSize(container,batch,density) {
  const [l,,w]=containerSpec(container.container.kind).cavity;
  return [l,batch.flow.mass/density/(l*w),w];
}
// Exact CDF of a linear coordinate over a rectangular volume. Dropping zero
// coefficients handles upright and axis-aligned poses without singularities.
export function liquidPlane(size,normal,fraction) {
  const spans=size.map((v,i)=>Math.abs(v*normal[i])).filter(v=>v>1e-7);
  const extent=spans.reduce((a,b)=>a+b,0),n=spans.length;
  const divisor=spans.reduce((a,b)=>a*b,1)*[1,1,2,6][n];
  function volume(t) {
    let sum=0;
    for(let bits=0;bits<(1<<n);bits++) {
      let shift=0,sign=1;
      for(let i=0;i<n;i++)if(bits&(1<<i)){shift+=spans[i];sign=-sign}
      sum+=sign*Math.max(0,t-shift)**n;
    }
    return sum/divisor;
  }
  let lo=0,hi=extent;
  for(let i=0;i<36;i++) {
    const mid=(lo+hi)/2;
    if(volume(mid)<fraction)lo=mid;else hi=mid;
  }
  return (lo+hi-extent)/2;
}
// A clipped six-face prism and one gravity-normal cap. At most 22 triangles.
export function liquidMesh(size,normal,fraction,offset=[0,0,0]) {
  const [l,h,w]=size.map(v=>v/2),d=liquidPlane(size,normal,Math.max(0,Math.min(1,fraction)));
  const dot=p=>p.reduce((s,v,i)=>s+v*normal[i],0)-d;
  const faces=[
    [[-l,-h,-w],[l,-h,-w],[l,-h,w],[-l,-h,w]],
    [[-l,h,w],[l,h,w],[l,h,-w],[-l,h,-w]],
    [[-l,-h,w],[l,-h,w],[l,h,w],[-l,h,w]],
    [[l,-h,-w],[-l,-h,-w],[-l,h,-w],[l,h,-w]],
    [[l,-h,w],[l,-h,-w],[l,h,-w],[l,h,w]],
    [[-l,-h,-w],[-l,-h,w],[-l,h,w],[-l,h,-w]]
  ],triangles=[],cap=[];
  function append(poly) {
    for(let i=2;i<poly.length;i++)triangles.push({side:'top',
      points:[poly[0],poly[i-1],poly[i]].map(p=>p.map((v,a)=>v+offset[a]))});
  }
  for(const face of faces) {
    const poly=[];
    let a=face.at(-1),da=dot(a);
    for(const b of face) {
      const db=dot(b);
      if((da<=0)!==(db<=0)) {
        const p=a.map((v,i)=>v+(b[i]-v)*da/(da-db));
        poly.push(p);cap.push(p);
      }
      if(db<=0)poly.push(b);
      a=b;da=db;
    }
    append(poly);
  }
  if(cap.length>=3) {
    const center=[0,1,2].map(i=>cap.reduce((s,p)=>s+p[i],0)/cap.length);
    const axis=Math.abs(normal[0])<.8?[1,0,0]:[0,0,1];
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const u=cross(axis,normal),v=cross(normal,u);
    const angle=p=>Math.atan2(p.reduce((s,x,i)=>s+(x-center[i])*v[i],0),p.reduce((s,x,i)=>s+(x-center[i])*u[i],0));
    cap.sort((a,b)=>angle(a)-angle(b));append(cap);
  }
  return triangles;
}
