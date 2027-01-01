import {pi,sin,cos,sqrt,abs,rad,number,requireValue,inputs,series} from './t-marine-math.js';

// Slider displacement is measured downwards from top dead centre. Positive
// crank angle runs clockwise on the drawing, measured from the upward radius.
export const engineDefaults={radius:160,rod:650,angle:45,rpm:420,mass:85,bore:220,compression:16,cutoff:2,pressureRatio:1,
  inlet:101.325,ambient:300,gamma:1.4,engine:'trunk',point:.5};
const limits={radius:[1,1500],rod:[2,10000],angle:[-72000,72000],rpm:[0,15000],mass:[.01,100000],
  bore:[10,2000],compression:[2,50],cutoff:[1,10],pressureRatio:[1,5],inlet:[20,1000],ambient:[150,1200],gamma:[1.05,1.67],point:[0,1]};
export function slider(raw={}){
  const p=inputs(engineDefaults,raw,limits);
  requireValue(['trunk','crosshead'].includes(p.engine),'engine');
  const {radius:r,rod:l}=p;
  requireValue(l>r,'rod');
  const a=p.angle*rad,S=p.angle%180===0?0:sin(a),C=(p.angle-90)%180===0?0:cos(a),w=p.rpm*pi/30,k=r/l;
  const D=sqrt((l-r*S)*(l+r*S)),A=r*r*S*C;
  const first=r*(1-C),second=r*k/4*(1-cos(2*a));
  const position=first+r*r*S*S/(l+D);
  const velocity=(r*S+A/D)*w/1000;
  const acceleration=(r*C+r*r*(C*C-S*S)/D+A*A/D**3)*w*w/1000;
  const beta=Math.asin(k*S);
  const angular=r*C*w/D;
  const angularAcc=-r*S*(l-r)*(l+r)*w*w/D**3;
  const pinX=r*S,pinY=r*C,sliderY=pinY+D;
  const pointX=pinX*(1-p.point),pointY=pinY+p.point*D;
  return {position,velocity,acceleration,angle:p.angle,beta:beta/rad,angular,angularAcc,omega:w,k,first,second,
    inertia:-p.mass*acceleration,pinX,pinY,sliderY,pointX,pointY,
    pointVX:(1-p.point)*r*C*w/1000,pointVY:-(1-p.point)*r*S*w/1000-p.point*velocity,
    pointAX:-(1-p.point)*pinX*w*w/1000,pointAY:-(1-p.point)*pinY*w*w/1000-p.point*acceleration,
    approx:first+second,approxV:r*w*(S+k*S*C)/1000,approxA:r*w*w*(C+k*cos(2*a))/1000};
}
export function motionSeries(raw={},n=180){
  requireValue(Number.isInteger(n)&&n>=12&&n<=1440);
  const field=series(n+1,i=>slider({...raw,angle:i*360/n}));
  const maxDiff=(u,v)=>Math.max(...field.map(row=>abs(row[u]-row[v])));
  return {field,error:maxDiff('position','approx'),errorV:maxDiff('velocity','approxV'),errorA:maxDiff('acceleration','approxA')};
}
// Air-standard dual cycle. pressureRatio=1 gives Diesel, cutoff=1 gives Otto.
// Heat, pressure work and ideal gas states are computed via separate balances.
export function cycle(raw={}){
  const p=inputs(engineDefaults,raw,limits);
  requireValue(['trunk','crosshead'].includes(p.engine),'engine');
  const {compression:c,cutoff:b,pressureRatio:a,gamma:k}=p;
  requireValue(b<c&&(a>1||b>1),'heat');
  const V=pi*(p.bore/2000)**2*(2*p.radius/1000),v2=V/(c-1),v1=c*v2;
  const R=287.05,cv=R/(k-1),cp=k*cv,m=p.inlet*1e3*v1/(R*p.ambient);
  const state=(v,t)=>({volume:v*1000,pressure:m*R*t/v/1000,temp:t});
  const A=state(v1,p.ambient),B=state(v2,A.temp*c**(k-1)),C=state(v2,a*B.temp);
  const D=state(v2*b,b*C.temp),E=state(v1,D.temp*(b/c)**(k-1));
  // Avoid loss of significance near the zero-heat limit. In particular,
  // do not subtract two almost equal temperatures after compression.
  const heat=m*B.temp*(cv*(a-1)+cp*a*(b-1));
  const rejected=m*cv*A.temp*((a-1)+a*Math.expm1(k*Math.log(b)));
  const work=heat-rejected;
  const pv=t=>t.volume*t.pressure; // L × kPa = J
  const boundary=(pv(B)-pv(A)+pv(E)-pv(D))/(1-k)+D.pressure*(D.volume-C.volume);
  return {states:[A,B,C,D,E],charge:m,heat,rejected,work,efficiency:work/heat,boundary,
    thermalResidual:boundary-work,volume:V*1000,imep:work/(V*1000)};
}
export function diesel(raw={}){
  const x=slider(raw),q=cycle(raw);
  return {...x,...q,error:x.position-x.approx,errorV:x.velocity-x.approxV,errorA:x.acceleration-x.approxA};
}
export const mechanismDefaults={radius:45,rod:120,rocker:90,base:135,angle:45,rpm:24,side:1};
export function fourBar(raw={}){
  const p=inputs(mechanismDefaults,raw,{radius:[1,1000],rod:[1,2000],base:[1,2000],rocker:[1,2000],angle:[-72000,72000],rpm:[0,20000]});
  requireValue([1,-1].includes(p.side),'side');
  const a=p.angle*rad,w=p.rpm*pi/30,bx=p.radius*cos(a),by=p.radius*sin(a),dx=p.base-bx,dy=-by;
  const d=Math.hypot(dx,dy);
  requireValue(d>abs(p.rod-p.rocker)&&d<p.rod+p.rocker,'toggle');
  const f=(d*d+p.rod*p.rod-p.rocker*p.rocker)/(2*d),h=p.side*sqrt(Math.max(0,p.rod*p.rod-f*f));
  const cx=bx+(f*dx-h*dy)/d,cy=by+(f*dy+h*dx)/d;
  const ux=cx-bx,uy=cy-by,vx=cx-p.base,vy=cy;
  const det=uy*vx-ux*vy;
  requireValue(abs(det)>1e-8*p.rod*p.rocker,'toggle');
  // J·[ω₂,ω₃]ᵀ = -v_B, J=[R₉₀ u, -R₉₀ v]. Same Jacobian
  // after differentiation, with the centripetal accelerations on the RHS.
  const solve=(x,y)=>[(-vx*x-vy*y)/det,(-ux*x-uy*y)/det];
  const [rodW,rockerW]=solve(w*by,-w*bx);
  const [rodA,rockerA]=solve(w*w*bx+rodW**2*ux-rockerW**2*vx,w*w*by+rodW**2*uy-rockerW**2*vy);
  return {bx,by,cx,cy,rodW,rockerW,rodA,rockerA,rockerAngle:Math.atan2(vy,vx)/rad,
    ratio:w?rockerW/w:null,velocity:abs(rockerW)*p.rocker/1000,transmission:Math.asin(Math.min(1,abs(det)/(p.rod*p.rocker)))/rad};
}
export function cam(raw={}){
  const p=inputs({lift:15,rise:120,dwell:40,fall:120,angle:0,rpm:60},raw,
    {lift:[.01,300],rise:[5,360],dwell:[0,340],fall:[5,360],angle:[-72000,72000],rpm:[0,20000]});
  requireValue(p.rise+p.fall+p.dwell<=360,'cam');
  const a=(p.angle%360+360)%360,w=p.rpm*pi/30;
  const rise=a<p.rise,start=p.rise+p.dwell;
  if(!rise&&(a<start||a>=start+p.fall))return {lift:a<start?p.lift:0,velocity:0,acceleration:0};
  const b=rise?p.rise:p.fall,u=(rise?a:a-start)/b,sign=rise?1:-1;
  return {lift:p.lift*((rise?0:1)+sign*(u-sin(2*pi*u)/(2*pi))),
    velocity:p.lift*sign*(1-cos(2*pi*u))*w/(b*rad)/1000,
    acceleration:p.lift*sign*2*pi*sin(2*pi*u)*(w/(b*rad))**2/1000};
}
