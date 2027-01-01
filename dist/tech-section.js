import {diameter} from './tech-geometry.js';

// Centroidal *area* moments at one station, mm^4. A gear's envelope,
// a keyway or a milled section cannot be replaced by a circle for this.
export function areaMoments(g,x=g.length/2){
  if(g.gear||g.keyway||g.holes||g.relief)return null;
  if(g.block){
    const {width:b,height:h}=g.block;
    return {x,Iy:b*h**3/12,Iz:h*b**3/12,Jp:b*h*(b*b+h*h)/12};
  }
  const d=diameter(g,x),b=diameter(g,x,true);
  const I=Math.PI*(d-b)*(d+b)*(d*d+b*b)/64;
  return {x,Iy:I,Iz:I,Jp:2*I};
}
