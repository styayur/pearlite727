// Lengths are mm at the geometry boundary. The only SI conversions are in finish().
const pi=Math.PI, tau=2*pi;
export const minimum=1e-4;
export function check(ok,reason='dimension'){
  if(!ok)throw new RangeError('geometry/'+reason);
}
const length=x=>Number.isFinite(x)&&x>=minimum&&x<=100000;
const close=(a,b)=>Math.abs(a-b)<1e-8;
export function segment(x0,x1,d0,d1=d0,b0=0,b1=b0){
  return {x0,x1,d0,d1,b0,b1};
}
export function cylinder(d,length,bore=0){
  return validateGeometry({length,sections:[segment(0,length,d,d,bore)]});
}
export function base(length,width,height){
  return validateGeometry({...cylinder(height,length),block:{width,height}});
}
export function gear(module,z,angle=20,length=12,bore=0){
  return validateGeometry({...cylinder(module*(z+2),length,bore),gear:{module,z,angle}});
}
export function gearRadii(g){
  const {module:m,z,angle}=g.gear,pitch=m*z/2;
  return {root:pitch-1.25*m,pitch,base:pitch*Math.cos(angle*pi/180),tip:pitch+m};
}
const inv=a=>Math.tan(a)-a;
export function gearProfile(g,samples=12){
  const {angle,z}=g.gear,{root,base,tip}=gearRadii(g);
  check(Number.isInteger(samples)&&samples>=2&&samples<=80);
  const half=pi/(2*z)+inv(angle*pi/180);
  const start=Math.acos(base/Math.max(base,root)),end=Math.acos(base/tip);
  const flank=[];
  for(let k=0;k<=samples;k++){
    const a=start+(end-start)*k/samples;
    flank.push([base/Math.cos(a),half-inv(a)]);
  }
  // A short inclined transition from the root avoids a zero-width radial
  // sector at the involute onset, including the solid centre cap.
  const points=[],rootAngle=flank[0][1]+(root<base ? .02*(pi/z-flank[0][1]):0),tipAngle=flank.at(-1)[1];
  check(tipAngle>0&&rootAngle<pi/z,'undercut');
  for(let i=0;i<z;i++){
    const theta=tau*i/z;
    const push=(r,a)=>points.push([r*Math.cos(a+theta),r*Math.sin(a+theta)]);
    if(root<base)push(root,-rootAngle);
    for(const [r,a] of flank)push(r,-a);
    push(tip,0);
    for(let j=samples;j>=0;j--)push(...flank[j]);
    if(root<base)push(root,rootAngle);
    for(let k=1;k<=3;k++)push(root,rootAngle+(tau/z-2*rootAngle)*k/4);
  }
  return points;
}
function at(g,x){
  check(Number.isFinite(x)&&x>=-1e-8&&x<=g.length+1e-8,'station');
  return g.sections.find(s=>x<s.x1)??g.sections.at(-1);
}
const lerp=(s,x,inside)=>inside?s.b0+(s.b1-s.b0)*(x-s.x0)/(s.x1-s.x0):
  s.d0+(s.d1-s.d0)*(x-s.x0)/(s.x1-s.x0);
export function diameter(g,x,inner=false){
  return lerp(at(g,x),x,inner);
}
export function heights(g,x,y){
  const {width,height}=g.block;
  if(x<0||x>g.length||Math.abs(y)>width/2)return null;
  let h=height;
  if(g.relief){
    const {depths,nx,ny}=g.relief;
    h-=depths[Math.min(nx-1,Math.floor(x/g.length*nx))+nx*Math.min(ny-1,Math.floor((y/width+.5)*ny))];
  }
  return h<=0?null:[-height/2,h-height/2];
}
// A positive-height cell shares material with its axial/lateral neighbours
// through a face. Corner contact carries no area. All columns start at the
// same base plane, so a four-neighbour flood exactly tests this connectivity.
function connected(relief,height,count){
  const {nx,depths}=relief;
  if(count===depths.length)return;
  const seen=new Uint8Array(depths.length),queue=new Uint16Array(count);
  let end=0;
  function visit(i){
    if(!seen[i]&&depths[i]<height){seen[i]=1;queue[end++]=i}
  }
  visit(depths.findIndex(d=>d<height));
  for(let head=0;head<end;head++){
    const i=queue[head],x=i%nx;
    if(x)visit(i-1);
    if(x+1<nx)visit(i+1);
    if(i>=nx)visit(i-nx);
    if(i+nx<depths.length)visit(i+nx);
  }
  check(end===count,'disconnected');
}
export function validateGeometry(g){
  check(g&&length(g.length)&&Array.isArray(g.sections)&&g.sections.length>0&&g.sections.length<=512,'sections');
  let x=0,previous;
  for(const s of g.sections){
    check(s&&Number.isFinite(s.x0)&&close(s.x0,x)&&length(s.x1-s.x0),'coverage');
    for(const [d,b] of [[s.d0,s.b0],[s.d1,s.b1]]){
      check(length(d)&&Number.isFinite(b)&&(b===0||length(b)),'dimension');
      check((d-b)/2>=minimum,'wall');
    }
    if(previous)check(Math.min(previous.d1,s.d0)-Math.max(previous.b1,s.b0)>=2*minimum,'disconnected');
    x=s.x1; previous=s;
  }
  check(close(x,g.length),'coverage');
  const s=g.sections[0];
  if(g.block||g.gear){
    check(g.sections.length===1&&s.b0===s.b1&&s.d0===s.d1&&!g.keyway&&!g.holes,'combination');
  }
  if(g.block){
    const {width,height}=g.block;
    check(!g.gear&&length(width)&&height===s.d0&&!s.b0,'block');
    if(g.relief){
      const {nx,ny,depths}=g.relief;
      check([nx,ny].every(n=>Number.isInteger(n)&&n>0&&n<=128)&&Array.isArray(depths)&&depths.length===nx*ny,'grid');
      let solid=0;
      for(const d of depths){
        check(Number.isFinite(d)&&(d===height||length(height-d)),'depth');
        if(d<height)solid++;
      }
      check(solid,'empty');
      connected(g.relief,height,solid);
      // A saddle can remain joined at the base while two high diagonal
      // columns touch along a vertical edge above it. That edge would have
      // four incident faces. Equal levels do not create a vertical interval.
      for(let j=1;j<ny;j++)for(let i=1;i<nx;i++){
        const k=j*nx+i,a=depths[k-nx-1],b=depths[k-nx],c=depths[k-1],d=depths[k];
        check(Math.max(a,d)>=Math.min(b,c)&&Math.max(b,c)>=Math.min(a,d),'saddle');
      }
    }
  }else check(!g.relief,'grid');
  if(g.gear){
    const {module:m,z,angle}=g.gear;
    check(length(m)&&Number.isInteger(z)&&z>=8&&z<=240&&Number.isFinite(angle)&&angle>=14&&angle<=30,'gear');
    const {root,base,tip}=gearRadii(g);
    check(s.b0/2+minimum<=root&&close(s.d0,tip*2),'gear');
    const half=pi/(2*z)+inv(angle*pi/180);
    check(half>inv(Math.acos(base/tip))&&half-inv(Math.acos(base/Math.max(root,base)))<pi/z,'undercut');
  }
  if(g.holes){
    check(!g.keyway&&Array.isArray(g.holes)&&g.holes.length>=2&&g.holes.length<=32,'array');
    const {r,y:radius}=g.holes[0];
    check(length(r)&&length(radius)&&radius*Math.sin(pi/g.holes.length)-r>=minimum,'overlap');
    g.holes.forEach((h,i)=>{
      const a=tau*i/g.holes.length;
      check(h.r===r&&close(h.y,radius*Math.cos(a))&&close(h.z,radius*Math.sin(a)),'array');
    });
    for(const p of g.sections)check(radius+r+minimum<=Math.min(p.d0,p.d1)/2&&
      radius-r-minimum>=Math.max(p.b0,p.b1)/2,'overlap');
  }
  if(g.keyway)slotSection(g);
  return g;
}
function slotSection(g){
  const {x0,x1,width,depth}=g.keyway;
  check(x0>=0&&x1<=g.length&&Number.isFinite(x0)&&Number.isFinite(x1)&&length(x1-x0)&&length(width)&&length(depth),'keyway');
  const s=at(g,x0);
  check(x0-s.x0>=minimum&&s.x1-x1>=minimum&&s.d0===s.d1,'keyway');
  const R=s.d0/2,h=R-depth,a=width/2,edge=Math.sqrt(R*R-a*a);
  check(h>Math.max(s.b0,s.b1)/2+minimum&&edge-h>minimum,'keyway');
  const angle=Math.asin(a/R);
  return {R,h,a,edge,angle,area:R*R*angle+a*edge-2*a*h,
    z:a*(R*R-h*h-a*a/3),
    yy:R**4*(angle-Math.sin(4*angle)/4)/4-2*h*a**3/3,
    zz:R**4*(.75*angle+Math.sin(2*angle)/2+Math.sin(4*angle)/16)/3-2*a*h**3/3};
}
// Green's theorem for a simple, counterclockwise polygon in the YZ plane.
export function polygonMetrics(points){
  let area=0,perimeter=0,y=0,z=0,yy=0,zz=0;
  let [a,b]=points.at(-1);
  for(const [c,d] of points){
    const w=a*d-b*c;
    area+=w/2; perimeter+=Math.hypot(a-c,b-d);
    y+=(a+c)*w/6; z+=(b+d)*w/6;
    yy+=(a*a+a*c+c*c)*w/12; zz+=(b*b+b*d+d*d)*w/12;
    a=c;b=d;
  }
  check(area>0,'winding');
  return {area,perimeter,y,z,yy,zz};
}
export function sectionArea(g,x){
  const d=diameter(g,x),b=diameter(g,x,true);
  if(g.block){
    const {width,height}=g.block;
    if(!g.relief)return width*height;
    const {nx,ny,depths}=g.relief;
    const i=Math.min(nx-1,Math.floor(x/g.length*nx));
    let h=0;
    for(let j=0;j<ny;j++)h+=height-depths[j*nx+i];
    return width*h/ny;
  }
  if(g.gear)return polygonMetrics(gearProfile(g)).area-pi*b*b/4;
  let area=pi*(d-b)*(d+b)/4;
  if(g.holes)area-=g.holes.length*pi*g.holes[0].r**2;
  if(g.keyway&&x>=g.keyway.x0&&(x<g.keyway.x1||x===g.length&&x===g.keyway.x1))area-=slotSection(g).area;
  return area;
}
function finish(volume,area,x,y,z,xx,yy,zz,density){
  const cx=x/volume,cy=y/volume,cz=z/volume;
  const X=xx-cx*x,Y=yy-cy*y,Z=zz-cz*z;
  check([volume,area,density].every(v=>Number.isFinite(v)&&v>0));
  // ∫ x² dV in mm^5 multiplied by kg/m³ yields kg·m² after ×10^-15.
  return {volume,area,cx,cy,cz,mass:volume*density*1e-9,
    Ix:(Y+Z)*density*1e-15,Iy:(X+Z)*density*1e-15,Iz:(X+Y)*density*1e-15};
}
function blockProperties(g,density){
  const {width,height}=g.block;
  const {nx,ny,depths}=g.relief??{nx:1,ny:1,depths:[0]};
  const dx=g.length/nx,dy=width/ny;
  let volume=0,area=0,x=0,y=0,z=0,xx=0,yy=0,zz=0;
  for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){
    const h=height-depths[k],v=dx*dy*h;
    const u=(i+.5)*dx,w=(j+.5)*dy-width/2,t=-depths[k]/2;
    volume+=v; x+=v*u; y+=v*w; z+=v*t;
    xx+=v*(u*u+dx*dx/12); yy+=v*(w*w+dy*dy/12); zz+=v*(t*t+h*h/12);
    if(h>0)area+=2*dx*dy;
    area+=dy*((i?Math.abs(depths[k]-depths[k-1]):h)+(i===nx-1?h:0))+
      dx*((j?Math.abs(depths[k]-depths[k-nx]):h)+(j===ny-1?h:0));
  }
  return finish(volume,area,x,y,z,xx,yy,zz,density);
}
export function properties(g,density=7850){
  validateGeometry(g);
  if(g.block)return blockProperties(g,density);
  let volume=0,area=0,x=0,z=0,xx=0,yy=0,zz=0;
  if(g.gear){
    const p=polygonMetrics(gearProfile(g)),r=g.sections[0].b0/2,L=g.length;
    const A=p.area-pi*r*r;
    return finish(A*L,2*A+L*(p.perimeter+tau*r),A*L*L/2,0,0,A*L**3/3,
      (p.yy-pi*r**4/4)*L,(p.zz-pi*r**4/4)*L,density);
  }
  // Three-point Gauss–Legendre exactly integrates radial powers up to degree 5.
  let D=0,B=0;
  for(const s of g.sections){
    const l=s.x1-s.x0;
    for(const [u,w] of [[-.7745966692414834,5/9],[0,8/9],[.7745966692414834,5/9]]){
      const t=s.x0+(1+u)*l/2,R=lerp(s,t,false)/2,r=lerp(s,t,true)/2;
      const v=pi*(R-r)*(R+r)*w*l/2;
      volume+=v;x+=v*t;xx+=v*t*t;yy+=v*(R*R+r*r)/4;
    }
    area+=pi/4*(Math.abs(D*D-s.d0**2)+Math.abs(B*B-s.b0**2))+
      pi/2*((s.d0+s.d1)*Math.hypot(l,(s.d0-s.d1)/2)+(s.b0+s.b1)*Math.hypot(l,(s.b0-s.b1)/2));
    D=s.d1;B=s.b1;
  }
  area+=pi*(D*D-B*B)/4-pi*g.sections[0].b0**2/2;
  zz=yy;
  const subtract=(A,left,right,Qy,Qz,M)=>{
    const l=right-left,v=l*A,mid=(right+left)/2;
    volume-=v;x-=v*mid;xx-=v*(mid*mid+l*l/12);yy-=l*Qy;zz-=l*Qz;z-=l*M;
  };
  if(g.holes)for(const h of g.holes){
    const A=pi*h.r*h.r;
    subtract(A,0,g.length,A*(h.r*h.r/4+h.y*h.y),A*(h.r*h.r/4+h.z*h.z),0);
    area+=tau*h.r*g.length-2*A;
  }
  if(g.keyway){
    const p=slotSection(g),{x0,x1}=g.keyway;
    subtract(p.area,x0,x1,p.yy,p.zz,p.z);
    area+=(x1-x0)*2*(p.a+p.edge-p.h-p.R*p.angle)+p.area*((x0===0?-1:1)+(x1===g.length?-1:1));
  }
  return finish(volume,area,x,0,z,xx,yy,zz,density);
}
