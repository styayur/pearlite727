// A sweep about the local x axis. Each convex angular cell is clipped against
// the bench section plane separately, so a bore stays empty in a cutaway.
const minus=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const center=ps=>[0,1,2].map(i=>ps.reduce((s,p)=>s+p[i],0)/ps.length);
function distinct(points){
  const result=[];
  for(const p of points)if(!result.some(q=>p.every((v,i)=>Math.abs(v-q[i])<1e-9)))result.push(p);
  return result;
}
export function turnedMesh(g,section,axis,sectionHeight){
  const result=[], [l,h,w]=g.box.map(mm=>mm/10);
  const plane=([x,y,z])=>y-h*sectionHeight(x/l+.5,z/w+.5,Number(section),axis);
  function face(points,side,inside){
    const a=distinct(points);
    for(let i=2;i<a.length;i++){
      const p=a[0],q=a[i-1],r=a[i],n=cross(minus(q,p),minus(r,p));
      if(dot(n,n)<1e-24)continue;
      result.push({side,points:dot(n,minus(p,inside))>0?[p,q,r]:[p,r,q]});
    }
  }
  function cell(points,sides){
    const inside=center(points),cut=[];
    for(const [side,...ids] of sides){
      if(!section){
        if(side)face(ids.map(k=>points[k]),side,inside);
        continue;
      }
      const clipped=[];
      let a=points[ids.at(-1)],da=plane(a);
      for(const id of ids){
        const b=points[id],db=plane(b);
        if((da>0)!==(db>0)){
          const p=a.map((v,i)=>v+(b[i]-v)*da/(da-db));
          clipped.push(p);cut.push(p);
        }
        if(db<=0)clipped.push(b);
        a=b;da=db;
      }
      if(side)face(clipped,side,inside);
    }
    if(cut.length>=3){
      const mid=center(cut),angle=p=>Math.atan2(p[2]-mid[2],p[0]-mid[0]);
      face(cut.sort((a,b)=>angle(a)-angle(b)),'section',[mid[0],mid[1]-1,mid[2]]);
    }
  }
  if(g.kind==='base'){
    const ends=[[-l/2,g.d0/20],[l/2,g.d1/20]];
    const points=ends.flatMap(([x,y])=>[[x,-y,-w/2],[x,y,-w/2],[x,y,w/2],[x,-y,w/2]]);
    cell(points,[['end',0,1,2,3],['end',4,5,6,7],['top',1,2,6,5],['bottom',0,3,7,4],
      ['side',0,1,5,4],['side',2,3,7,6]]);
    return result;
  }
  const rectangle=g.kind==='hole';
  const tube=rectangle||['bearing','sleeve','gear'].includes(g.kind);
  const angles=Array.from({length:49},(_,i)=>i*Math.PI/24);
  if(rectangle){
    const corner=Math.atan2(w,h);
    angles.push(corner,Math.PI-corner,Math.PI+corner,Math.PI*2-corner);
    angles.sort((a,b)=>a-b);
  }
  const point=(x,r,angle)=>[x,r*Math.cos(angle),r*Math.sin(angle)];
  function strip(start,end,outer0,outer1,inner0,inner1,openLeft=false){
    for(let i=1;i<angles.length;i++){
      const a=angles[i-1],b=angles[i];
      if(b-a<1e-9)continue;
      const ring=(x,r,inside)=>{
        const edge=t=>rectangle?Math.min(h/Math.abs(Math.cos(t)),w/Math.abs(Math.sin(t)))/2:r;
        return [point(x,inside,a),point(x,edge(a),a),point(x,edge(b),b),point(x,inside,b)];
      };
      const points=[...ring(start,outer0,inner0),...ring(end,outer1,inner1)];
      const visible=[openLeft?null:'end',0,1,2,3];
      cell(points,[visible,['end',4,5,6,7],['side',1,2,6,5],['side',0,3,7,4],
        [null,0,1,5,4],[null,2,3,7,6]]);
    }
  }
  if(tube)strip(-l/2,l/2,h/2,h/2,g.d0/20,g.d1/20);
  else if(g.land){
    const joint=-l/2+g.land/10;
    strip(-l/2,joint,g.shoulder/20,g.shoulder/20,0,0);
    strip(joint,l/2,g.d0/20,g.d1/20,0,0);
  }else strip(-l/2,l/2,g.d0/20,g.d1/20,0,0);
  return result;
}
