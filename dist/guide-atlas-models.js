// Each single-variable exercise fixes all other inputs to the values printed
// alongside it. Only the teaching coordinate set and measured units are shared.
import {CONST} from './science.js';
import {chain} from './metrology.js';

const {C_EUTECTOID:ce, C_FERRITE_EUTECTOID:ca}=CONST;
const NA=6.02214076e23, R=8.314462618;
const density=a=>2*55.845/(NA*(a*1e-7)**3);
const packing=n=>n*(4*Math.PI/3)*(n===2?Math.sqrt(3)/4:Math.sqrt(2)/4)**3;
const balance=(mass,wt)=>mass*wt/100;
const minimum=a=>chain([{sign:1,min:a,max:20.1},{sign:-1,min:9.95,max:10.05}]).min;

// A closed MathML vocabulary. Labels and expressions are text leaves.
const term=t=>['mi',t];
const op=t=>['mo',t];
const row=(...terms)=>['mrow',...terms];
const frac=(a,b)=>['mfrac',term(a),term(b)];
const power=(a,b)=>['msup',term(a),term(b)];
const root=a=>['msqrt',term(a)];
const div=(a,b)=>['mfrac',term(a),b];
function model(chapter,id,refs,lhs,rhs,plain,x,xUnit,yUnit,min,max,step,start,fn) {
  const subscript={lever:'γ',balance:'C',uncertainty:'c',hall:'y',true:'t'}[id];
  const symbol=subscript?['msub',term(lhs[0]),term(subscript)]:term(lhs);
  const formula=row(symbol,op('='),rhs);
  const value=v=>{
    if(!Number.isFinite(v)||v<min||v>max||((id==='phase'||id==='packing')&&!Number.isInteger(v)))
      throw RangeError(id);
    return fn(v);
  };
  return {chapter:'atlas-'+chapter,id,refs:refs.split(' '),lhs,formula,
    plain:lhs+' = '+plain,x,xUnit,yUnit,min,max,step,start,value};
}

export const exercises=[
  model(1,'packing','chem physical','APF',frac('4πNr³','3a³'),'4πNr³/(3a³)','N','','',2,4,2,2,n=>{
    if(n!==2&&n!==4)throw RangeError('packing');
    return packing(n);
  }),
  model(1,'density','chem constants','ρ',frac('NM','Nₐa³'),'NM/(Nₐa³)','a','nm','g/cm³',.25,.35,.0001,.2866,density),
  model(2,'flux','kinetic','J',frac('−D Δc','Δx'),'−D Δc/Δx','Δc','mol/m³','mol/(m²·s)',-100,100,1,-50,dc=>-1e-10*dc/.001),
  model(2,'fick','kinetic','∂c/∂t',row(term('D'),frac('∂²c','∂x²')),'D ∂²c/∂x²','∂²c/∂x²','mol/m⁵','mol/(m³·s)',-2e8,2e8,1e7,1e8,q=>1e-10*q),
  model(2,'arrhenius','kinetic constants','D',row(term('D₀'),power('e','−Q/(RT)')),'D₀ exp(−Q/(RT))','T','K','m²/s',700,1200,5,1000,T=>1e-5*Math.exp(-80000/(R*T))),
  model(2,'hall','hall','σ_y',row(term('σ₀'),op('+'),div('k',root('d'))),'σ₀ + k/√d','d','µm','MPa',4,100,1,25,d=>100+300/Math.sqrt(d)),
  model(3,'phase','thermo','F',term('C − P + 1'),'C − P + 1','P','','',1,3,1,3,p=>3-p),
  model(3,'balance','thermo','m_C',frac('m C₀','100'),'m C₀/100','C₀','wt% C','g',0,2,.01,.45,x=>balance(200,x)),
  model(3,'lever','thermo steel diagram','wγ',frac('C₀ − Cα','Cγ − Cα'),'(C₀ − Cα)/(Cγ − Cα)','C₀','wt% C','',ca,ce,.001,.45,x=>(x-ca)/(ce-ca)),
  model(4,'nucleus','kinetic','r*',frac('2γ','|Δgᵥ|'),'2γ/|Δgᵥ|','|Δgᵥ|','MJ/m³','nm',20,200,2,100,g=>2*.2/(g*1e6)*1e9),
  model(5,'jmak','physical data','X',row(term('1'),op('−'),power('e','−ktⁿ')),'1 − exp(−ktⁿ)','t','s','',0,30,.1,10,t=>-Math.expm1(-.01*t*t)),
  model(6,'diffusion','kinetic carburising','ℓ',root('2Dt'),'√(2Dt)','t','s','µm',0,7200,20,1800,t=>Math.sqrt(2*1e-12*t)*1e6),
  model(7,'stress','stressstrain','σ',frac('F','A₀'),'F/A₀','F','N','MPa',0,4000,25,2000,F=>F/20),
  model(7,'strain','stressstrain','ε',frac('L − L₀','L₀'),'(L − L₀)/L₀','L','mm','',50,60,.01,50.5,L=>(L-50)/50),
  model(7,'hooke','mechanics','σ',term('E ε'),'E ε','ε','µε','MPa',-1000,1000,10,500,x=>200000*x*1e-6),
  model(7,'true','stressstrain','σₜ',term('σ (1 + ε)'),'σ (1 + ε)','ε','','MPa',0,.2,.005,.1,x=>300*(1+x)),
  model(7,'expand','expansion','ΔL',term('α L₀ ΔT'),'α L₀ ΔT','ΔT','K','mm',-50,100,1,50,dT=>12e-6*100*dT),
  model(7,'hardness','vickers astm','HV',frac('0.1891 F','d²'),'0.1891 F/d²','d','mm','HV',.20,.60,.005,.30,d=>.1891*98.07/d**2),
  model(8,'mixture','classes mechanics','E∥',term('Vᶠ Eᶠ + (1 − Vᶠ) Eₘ'),'Vᶠ Eᶠ + (1 − Vᶠ) Eₘ','Vᶠ','','GPa',0,1,.01,.5,v=>70*v+4*(1-v)),
  model(9,'rolling','make','L₁',frac('L₀ h₀','h₁'),'L₀ h₀/h₁','h₁','mm','mm',6,10,.05,8,h=>100*10/h),
  model(10,'cut','machine make','v',frac('π D n','1000'),'π D n/1000','n','r/min','m/min',0,2000,10,1000,n=>Math.PI*30*n/1000),
  model(11,'chain','iso selection','gₘᵢₙ',term('Aₘᵢₙ − Bₘₐₓ'),'Aₘᵢₙ − Bₘₐₓ','Aₘᵢₙ','mm','mm',19.8,20.1,.01,19.9,minimum),
  model(11,'fit','iso grades','Sₘᵢₙ',term('Dₘᵢₙ − dₘₐₓ'),'Dₘᵢₙ − dₘₐₓ','dₘₐₓ','mm','µm',24.97,25.03,.001,24.99,d=>Math.round((25-d)*1e9)/1e6),
  model(11,'uncertainty','nist','u_c',root('u₁² + u₂²'),'√(u₁² + u₂²)','u₂','µm','µm',0,10,.1,4,u=>Math.hypot(3,u)),
  model(12,'miner','fatigue','D',row(frac('n₁','N₁'),op('+'),frac('n₂','N₂')),'n₁/N₁ + n₂/N₂','n₁','','',0,100000,1000,20000,n=>n/100000+5000/20000)
];
