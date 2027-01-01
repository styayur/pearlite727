import {check,gearProfile,heights,validateGeometry} from './tech-geometry.js';
import {geometryMesh,auditMesh,cross,difference} from './tech-geometry-mesh.js';

const tau=2*Math.PI;
const ring=(r,y=0,z=0)=>Array.from({length:120},(_,i)=>[y+r*Math.cos(tau*i/120),z+r*Math.sin(tau*i/120)]);
const fmt=n=>String(+n.toFixed(6));
export function envelope(g){
  const d=Math.max(...g.sections.flatMap(s=>[s.d0,s.d1]));
  const shift=g.relief?-Math.min(...g.relief.depths)/2:0;
  return {length:g.length,width:g.block?.width??d,height:d+2*shift,centreZ:shift};
}
function intercept(points,angle){
  const s=Math.sin(angle),c=Math.cos(angle);
  let [u,v]=points.at(-1);
  for(const [y,z] of points){
    const before=c*v-s*u,after=c*z-s*y;
    if(before<=0&&after>=0&&after>before){
      const t=-before/(after-before);
      return c*(u+t*(y-u))+s*(v+t*(z-v));
    }
    u=y;v=z;
  }
  throw RangeError('geometry/section');
}
// A mathematical section at y=0. It is independent of camera, pixels and
// triangle visibility. Gear teeth use polygon/axis intersections.
export function sections(g){
  validateGeometry(g);
  if(g.block){
    const n=g.relief?.nx??1,paths=[];
    let top=[],bottom=-g.block.height/2;
    function close(){
      if(top.length)paths.push([...top,[top.at(-1)[0],bottom],[top[0][0],bottom]]);
      top=[];
    }
    for(let i=0;i<n;i++){
      const x=i*g.length/n,u=(i+1)*g.length/n,h=heights(g,(x+u)/2,0);
      if(!h){close();continue}
      top.push([x,h[1]],[u,h[1]]);
    }
    close();
    return paths;
  }
  const tooth=g.gear?gearProfile(g):null;
  const paths=[];
  for(const sign of [1,-1]){
    const outer=[],inner=[];
    for(const s of g.sections){
      const gear=tooth?intercept(tooth,sign*Math.PI/2):0;
      outer.push([s.x0,sign*(gear||s.d0/2)]);
      const k=g.keyway;
      if(sign===1&&k&&s.x0<k.x0&&s.x1>k.x1){
        const z=s.d0/2;
        outer.push([k.x0,z],[k.x0,z-k.depth],[k.x1,z-k.depth],[k.x1,z]);
      }
      outer.push([s.x1,sign*(gear||s.d1/2)]);
      inner.push([s.x0,sign*s.b0/2],[s.x1,sign*s.b1/2]);
    }
    paths.push([...outer,...inner.reverse()]);
  }
  for(const h of g.holes??[]){
    if(Math.abs(h.y)>=h.r)continue;
    const dz=Math.sqrt(h.r*h.r-h.y*h.y);
    paths.push([[0,h.z-dz],[g.length,h.z-dz],[g.length,h.z+dz],[0,h.z+dz]]);
  }
  return paths;
}
export function endView(g){
  validateGeometry(g);
  const {width:w,height:h}=envelope(g);
  if(g.relief){
    const {nx,ny,depths}=g.relief,rows=[],bottom=-g.block.height/2;
    // The end silhouette takes the highest remaining cell along each X ray.
    let current=[];
    function close(){
      if(current.length)rows.push([...current,[current.at(-1)[0],bottom],[current[0][0],bottom]]);
      current=[];
    }
    for(let j=0;j<ny;j++){
      const z=g.block.height/2-Math.min(...depths.slice(nx*j,nx*(j+1)));
      if(z===bottom){close();continue}
      current.push([(j/ny-.5)*w,z],[((j+1)/ny-.5)*w,z]);
    }
    close();return rows;
  }
  if(g.block)return [[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]];
  const r=Math.min(...g.sections.flatMap(s=>[s.b0,s.b1]))/2;
  return [g.gear?gearProfile(g):ring(w/2),...r?[ring(r)]:[],...(g.holes??[]).map(q=>ring(q.r,q.y,q.z))];
}
function edges(paths){
  const result=[];
  for(const path of paths){
    let a=path.at(-1);
    for(const b of path){
      if(Math.hypot(a[0]-b[0],a[1]-b[1])>1e-8)result.push([a,b]);
      a=b;
    }
  }
  return result;
}
// DXF AC1015 modelspace. LINE entities only. Separate section and axis layers.
export function dxfDrawing(g){
  const lines=[];
  const put=(...pairs)=>lines.push(...pairs);
  put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  let handle=256;
  function line([x,y],[u,v],layer){
    put(0,'LINE',5,(++handle).toString(16).toUpperCase(),100,'AcDbEntity',8,layer,100,'AcDbLine',
      10,x,20,y,30,0,11,u,21,v,31,0);
  }
  const seen=new Set();
  for(const [a,b] of edges(sections(g))){
    const key=[a.join(','),b.join(',')].sort().join('/');
    if(!seen.has(key))line(a,b,'SECTION');
    seen.add(key);
  }
  if(!g.block)line([-.06*g.length,0],[1.06*g.length,0],'CENTER');
  put(0,'ENDSEC',0,'EOF');
  return lines.join('\r\n')+'\r\n';
}
// The SVG is a print drawing. Its physical viewBox is in mm, with a separate
// frontal section and end projection. It contains no arbitrary user markup.
export function svgDrawing(g){
  const {length:L,height:H,width:W,centreZ}=envelope(g);
  const u=Math.max(L,H,W)/50,pad=u*8;
  const all=sections(g),right=endView(g);
  const path=loops=>loops.map(loop=>'M'+loop.map(([x,y])=>fmt(x)+' '+fmt(centreZ-y)).join('L')+'Z').join(' ');
  const w=L+W+pad*3,h=H+pad*2.5,centre=L+pad+W/2;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+fmt(w)+'mm" height="'+fmt(h)+'mm" viewBox="'+
    [-pad,-H/2-pad,w,h].map(fmt).join(' ')+'"><title>X–Z · y = 0 mm / Y–Z</title>'+
    '<defs><pattern id="h" width="'+u+'" height="'+u+'" patternUnits="userSpaceOnUse"><path d="M0 '+u+' L'+u+' 0" stroke="#769786" stroke-width="'+.105*u+'"/></pattern></defs>'+
    '<g stroke="#1f3e39" stroke-width="'+.14*u+'" fill-rule="evenodd">'+
    '<path fill="url(#h)" d="'+path(all)+'"/><path transform="translate('+centre+' 0)" fill="#e1ede5" d="'+path(right)+'"/>'+
    '<path stroke-dasharray="'+[u*2,u*.4,u*.4,u*.4].join(' ')+'" d="M'+(-pad/2)+' 0H'+(centre+W/2+pad/2)+
    ' M'+centre+' '+(-H/2-pad/2)+'v'+(H+pad)+'"/>'+
    '<path fill="none" d="M0 '+(H/2+u)+'v'+(u*4)+'m0 '+(-u)+'h'+L+'m0 '+u+'v'+(-u*4)+'"/></g>'+
    '<g fill="#1f3e39" font-size="'+(2.3*u)+'" font-family="sans-serif" text-anchor="middle">'+
    '<text x="'+(L/2)+'" y="'+(H/2+8*u)+'">'+fmt(L)+' mm</text><text x="'+(L/2)+'" y="'+(-H/2-2*u)+'">A–A · y = 0</text>'+
    '<text x="'+centre+'" y="'+(H/2+8*u)+'">'+(g.block?'W ':'Ø ')+fmt(W)+' mm</text></g></svg>';
}
// STL does not carry a unit declaration. Use millimetres by convention and
// refuse quantizations that collapse distinct vertices or invalidate normals.
export function binarySTL(g){
  const mesh=geometryMesh(g);
  const keys=new Set();
  for(const p of mesh.vertices){
    for(let k=0;k<3;k++)p[k]=Math.fround(p[k]);
    keys.add(p.join(','));
  }
  check(keys.size===mesh.vertices.length,'precision');
  const status=auditMesh(mesh);
  check(status.closed&&status.oriented,'mesh');
  const bytes=new ArrayBuffer(84+50*mesh.faces.length),view=new DataView(bytes);
  new Uint8Array(bytes).set(new TextEncoder().encode('Pearlite727 | millimetres | no material or parametric history'));
  view.setUint32(80,mesh.faces.length,true);
  let pos=84;
  for(const face of mesh.faces){
    const [a,b,c]=face.map(j=>mesh.vertices[j]);
    const normal=cross(difference(b,a),difference(c,a)),len=Math.hypot(...normal);
    for(const v of [normal.map(x=>x/len),a,b,c])for(const x of v){
      view.setFloat32(pos,x,true);pos+=4;
    }
    pos+=2;
  }
  return bytes;
}
