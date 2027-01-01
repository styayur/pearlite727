// Dimensions are converted at each model boundary. No implicit conversion of
// strings or recovery by substituting an example after an invalid input.
export const {PI:pi,sin,cos,hypot,sqrt,abs}=Math;
export const rad=pi/180;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function requireValue(ok,code='input'){
  if(!ok)throw new RangeError('marine/'+code);
}
export function number(x,min,max,key){
  requireValue(Number.isFinite(x)&&x>=min&&x<=max,key);
  return x;
}
export function inputs(defaults,raw,limits){
  const x={...defaults,...raw};
  for(const [key,[lo,hi]] of Object.entries(limits))number(x[key],lo,hi,key);
  // Suppress false zero power or infinite pressure ratios when a tiny
  // but nonzero physical input underflows in a squared speed.
  if(Object.hasOwn(limits,'rpm'))requireValue(!x.rpm||x.rpm>=1e-6,'rpm');
  if(Object.hasOwn(limits,'speed'))requireValue(!x.speed||x.speed>=1e-9,'speed');
  return x;
}
export function increasingRoot(f,low,high,count=44){
  requireValue(f(low)<=1e-10&&f(high)>=-1e-10,'bracket');
  for(let k=0;k<count;k++){
    const m=(low+high)/2;
    if(f(m)>0)high=m;
    else low=m;
  }
  return (low+high)/2;
}
export const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
