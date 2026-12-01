// Pose arithmetic uses centimetres and unit [x,y,z,w] quaternions throughout.
export const mix = (a,b,t) => a+(b-a)*t;
export const smooth = t => t*t*(3-2*t);
export const identity = [0,0,0,1];

export function multiply([x,y,z,w],[a,b,c,d]) {
  return [w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c];
}
export function yaw(angle) {return [0,Math.sin(angle/2),0,Math.cos(angle/2)]}
export function tilt(angle) {return [0,0,Math.sin(angle/2),Math.cos(angle/2)]}

export function interpolatePose(a,b,t) {
  if(t<=0)return a;
  if(t>=1)return b;
  const q=a.rotation, r=b.rotation;
  const dot=q.reduce((sum,x,i)=>sum+x*r[i],0);
  const angle=Math.acos(Math.min(1,Math.abs(dot)));
  const small=angle<.001;
  const u=small ? 1-t : Math.sin((1-t)*angle)/Math.sin(angle);
  const v=(dot<0?-1:1)*(small ? t : Math.sin(t*angle)/Math.sin(angle));
  const rotation=q.map((x,i)=>x*u+r[i]*v);
  const norm=Math.hypot(...rotation);
  return {position:a.position.map((x,i)=>mix(x,b.position[i],t)),rotation:rotation.map(x=>x/norm)};
}

// Compile the rigid transform once per body so vertices and hit points share it.
export function worldTransform({position,rotation:[x,y,z,w]}) {
  const xx=1-2*(y*y+z*z), xy=2*(x*y-w*z), xz=2*(x*z+w*y);
  const yx=2*(x*y+w*z), yy=1-2*(x*x+z*z), yz=2*(y*z-w*x);
  const zx=2*(x*z-w*y), zy=2*(y*z+w*x), zz=1-2*(x*x+y*y);
  const [px,py,pz]=position;
  return (a,b,c)=>[px+xx*a+xy*b+xz*c,py+yx*a+yy*b+yz*c,pz+zx*a+zy*b+zz*c];
}

export function offsetPose(pose,offset,rotation=identity) {
  return {position:worldTransform(pose)(...offset),rotation:multiply(pose.rotation,rotation)};
}
