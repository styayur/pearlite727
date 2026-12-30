// Symmetric regular solution, one substitutional lattice at constant p.
// Reference: separated pure A and B at the specified T,p. Energies per mole.
export const R=8.31446261815324;
export const bounds={T:[350,2000],omega:[-12000,32000],x:[0,1]};
export const referenceMass=[40,80]; // fictitious g/mol, not elemental data
function check(key,n) {
  const [lo,hi]=bounds[key];
  if(!Number.isFinite(n)||n<lo||n>hi)throw new RangeError(key+' outside model domain');
}
const RT=(T,omega)=>{check('T',T);check('omega',omega);return R*T};
export function freeEnergy(x,T,omega) {
  check('x',x);
  const rt=RT(T,omega);
  if(x===0||x===1)return 0;
  return rt*(x*Math.log(x)+(1-x)*Math.log1p(-x))+omega*x*(1-x);
}
export function homogeneous(x,T,omega) {
  const G=freeEnergy(x,T,omega),rt=R*T;
  const muA=rt*Math.log1p(-x)+omega*x*x;
  const muB=rt*Math.log(x)+omega*(1-x)**2;
  return {G,muA,muB,slope:muB-muA,curvature:rt/(x*(1-x))-2*omega};
}

// Lower convex envelope of a *sampled* graph. Multiple distinct skipped
// intervals may coexist. Never certify a continuous tangent from a grid.
export function lowerHull(values) {
  if(!Array.isArray(values)||values.length<2)throw new RangeError('Two or more samples required');
  const stack=[];
  for(const [i,p] of values.entries()) {
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||i&&p[0]<=values[i-1][0])
      throw new RangeError('Increasing finite coordinates required');
    while(stack.length>=2) {
      const a=values[stack.at(-2)],b=values[stack.at(-1)];
      if((b[1]-a[1])*(p[0]-b[0])<(p[1]-b[1])*(b[0]-a[0]))break;
      stack.pop();
    }
    stack.push(i);
  }
  return stack;
}

// u = atanh(1-2x). The non-trivial contact solves u/tanh(u) = Ω/2RT.
// Subtract the constant analytically near zero to avoid losing the gap.
function excess(u) {
  if(u>=.03)return u/Math.tanh(u)-1;
  const z=u*u;
  return z*(1/3+z*(-1/45+z*(2/945-z/4725)));
}
export function coexistence(T,omega) {
  const rt=RT(T,omega),tc=omega>0?omega/(2*R):null;
  if(!tc||T>=tc)return {tc,critical:T===tc,contacts:null,spinodal:null};
  const k=tc/T;
  const delta=(tc-T)/T;
  let low=0,high=k;
  for(let i=0;i<68;i++){
    const u=(low+high)/2;
    if(excess(u)<delta)low=u;else high=u;
  }
  const left=1/(1+Math.exp(low+high)),right=1-left;
  const s=.5/(k*(1+Math.sqrt(delta/k)));
  // Symmetry gives horizontal support. For k>1 the only interior stationary
  // points are these two equal minima and 1/2 (a maximum). Check the latter
  // and both endpoints explicitly before accepting the candidate.
  const G=freeEnergy(left,T,omega);
  const residual=Math.max(...[left,right].map(x=>Math.abs(homogeneous(x,T,omega).slope)));
  const tol=2e-10*rt;
  if(G>Math.min(0,freeEnergy(.5,T,omega))+tol || residual>tol ||
    Math.abs(freeEnergy(right,T,omega)-G)>tol)throw new Error('Global support check failed');
  return {tc,critical:false,contacts:[left,right],spinodal:[s,1-s],G,residual};
}
export function boundaries(x,omega) {
  check('x',x);check('omega',omega);
  if(omega<=0)return null;
  const t=omega/(2*R),m=Math.abs(1-2*x);
  // 1-2x rounds to 1 near a dilute endpoint. Evaluate the log ratio
  // from the original fraction there and keep atanh near the centre.
  const z=Math.min(x,1-x);
  const binodal=!z?0:!m?t:m>.9?2*t*m/(Math.log1p(-z)-Math.log(z)):t*m/Math.atanh(m);
  return {binodal,spinodal:4*t*x*(1-x)};
}
export function equilibrium({T,omega,x}) {
  const curve=homogeneous(x,T,omega);
  const gap=coexistence(T,omega);
  const two=gap.contacts&&x>gap.contacts[0]&&x<gap.contacts[1];
  const atCritical=gap.critical&&x===.5;
  const curvature=curve.curvature;
  const spin=two&&Math.abs(curvature)<1e-9;
  const regime=atCritical?'critical':!two?'stable':spin?'spinodal':curvature<0?'unstable':'metastable';
  const f=two?(x-gap.contacts[0])/(gap.contacts[1]-gap.contacts[0]):0;
  const [ma,mb]=referenceMass;
  const mass=y=>ma*(1-y)+mb*y;
  const phases=(two?gap.contacts:[x]).map((composition,i)=>{
    const mole=i?f:1-f;
    return {x:composition,mole,weight:mole*mass(composition)/mass(x),wB:mb*composition/mass(composition)};
  });
  const G=two?gap.G:curve.G;
  return {T,x,omega,curve,gap,phases,regime,G,benefit:Math.max(0,curve.G-G),wB:mb*x/mass(x),
    muA:two?G:curve.muA,muB:two?G:curve.muB};
}
