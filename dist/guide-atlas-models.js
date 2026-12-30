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

// Keep indices, fractions, operators and exponents structural for MathML.
// The linear expression used by copy and aria-label stays independent of layout.
const term=t=>Array.isArray(t)?t:[typeof t==='number'?'mn':'mi',String(t)];
const op=t=>['mo',t];
const row=(...terms)=>['mrow',...terms.map(term)];
const frac=(a,b)=>['mfrac',term(a),term(b)];
const power=(a,b)=>['msup',term(a),term(b)];
const root=a=>['msqrt',term(a)];
const sub=(a,b)=>['msub',term(a),term(b)];
const difference=(a,b)=>row(a,op('−'),b);
const index={lever:'γ',balance:'C',uncertainty:'c',hall:'y',true:'t',rolling:1,
  mixture:'∥',chain:'min',fit:'min'};
function model(chapter,id,refs,lhs,rhs,plain,x,xUnit,yUnit,min,max,step,start,fn) {
  const symbol=index[id]?sub(lhs[0],index[id]):id==='fick'?frac('∂c','∂t'):
    id==='nucleus'?power('r',op('*')):term(lhs);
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
  model(1,'packing','chem physical','APF',frac(row(4,'π','N',power('r',3)),row(3,power('a',3))),'4πNr³/(3a³)','N','','',2,4,2,2,n=>{
    if(n!==2&&n!==4)throw RangeError('packing');
    return packing(n);
  }),
  model(1,'density','chem constants','ρ',frac(row('N','M'),row(sub('N','A'),power('a',3))),
    'NM/(N_A a³)','a','nm','g/cm³',.25,.35,.0001,.2866,density),
  model(2,'flux','kinetic','J',row(op('−'),'D',frac('Δc','Δx')),
    '−D Δc/Δx','Δc','mol/m³','mol/(m²·s)',-100,100,1,-50,dc=>-1e-10*dc/.001),
  model(2,'fick','kinetic','∂c/∂t',row('D',frac(row(power('∂',2),'c'),row('∂',power('x',2)))),
    'D ∂²c/∂x²','∂²c/∂x²','mol/m⁵','mol/(m³·s)',-2e8,2e8,1e7,1e8,q=>1e-10*q),
  model(2,'arrhenius','kinetic constants','D',row(sub('D',0),power('e',row(op('−'),frac('Q',row('R','T'))))),
    'D₀ exp(−Q/(RT))','T','K','m²/s',700,1200,5,1000,T=>1e-5*Math.exp(-80000/(R*T))),
  model(2,'hall','hall ms-takaki','σ_y',row(sub('σ',0),op('+'),frac('k',root('d'))),
    'σ₀ + k/√d','d','µm','MPa',4,100,1,25,d=>100+600/Math.sqrt(d)),
  model(3,'phase','thermo','F',row(difference('C','P'),op('+'),1),'C − P + 1','P','','',1,3,1,3,p=>3-p),
  model(3,'balance','thermo','m_C',frac(row('m',sub('C',0)),100),
    'm C₀/100','C₀','wt% C','g',0,2,.01,.45,x=>balance(200,x)),
  model(3,'lever','thermo steel diagram','wγ',
    frac(difference(sub('C',0),sub('C','α')),difference(sub('C','γ'),sub('C','α'))),
    '(C₀ − Cα)/(Cγ − Cα)','C₀','wt% C','',ca,ce,.001,.45,x=>(x-ca)/(ce-ca)),
  model(4,'nucleus','kinetic','r*',frac(row(2,'γ'),row(op('|'),sub('Δg','v'),op('|'))),
    '2γ/|Δgᵥ|','|Δgᵥ|','MJ/m³','nm',20,200,2,100,g=>2*.2/(g*1e6)*1e9),
  model(5,'jmak','physical data','X',difference(1,power('e',row(op('−'),'k',power('t','n')))),
    '1 − exp(−ktⁿ)','t','s','',0,30,.1,10,t=>-Math.expm1(-.01*t*t)),
  model(6,'diffusion','kinetic carburising','ℓ',root(row(2,'D','t')),
    '√(2Dt)','t','s','µm',0,7200,20,1800,t=>Math.sqrt(2*1e-12*t)*1e6),
  model(7,'stress','stressstrain','σ',frac('F',sub('A',0)),'F/A₀','F','N','MPa',0,4000,25,2000,F=>F/20),
  model(7,'strain','stressstrain','ε',frac(difference('L',sub('L',0)),sub('L',0)),
    '(L − L₀)/L₀','L','mm','',50,60,.01,50.5,L=>(L-50)/50),
  model(7,'hooke','mechanics','σ',row('E','ε'),'E ε','ε','µε','MPa',-1000,1000,10,500,x=>200000*x*1e-6),
  model(7,'true','stressstrain','σₜ',row('σ',op('('),1,op('+'),'ε',op(')')),
    'σ (1 + ε)','ε','','MPa',0,.2,.005,.1,x=>300*(1+x)),
  model(7,'expand','expansion','ΔL',row('α',sub('L',0),'ΔT'),
    'α L₀ ΔT','ΔT','K','mm',-50,100,1,50,dT=>12e-6*100*dT),
  model(7,'hardness','vickers astm','HV',frac(row(.1891,'F'),power('d',2)),
    '0.1891 F/d²','d','mm','HV',.20,.60,.005,.30,d=>.1891*98.07/d**2),
  model(8,'mixture','classes mechanics','E∥',
    row(sub('V','f'),sub('E','f'),op('+'),op('('),difference(1,sub('V','f')),op(')'),sub('E','m')),
    'V_f E_f + (1 − V_f) E_m','V_f','','GPa',0,1,.01,.5,v=>70*v+4*(1-v)),
  model(9,'rolling','make','L₁',frac(row(sub('L',0),sub('h',0)),sub('h',1)),
    'L₀ h₀/h₁','h₁','mm','mm',6,10,.05,8,h=>100*10/h),
  model(10,'cut','machine make','v',frac(row('π','D','n'),1000),
    'π D n/1000','n','r/min','m/min',0,2000,10,1000,n=>Math.PI*30*n/1000),
  model(11,'chain','iso selection','gₘᵢₙ',difference(sub('A','min'),sub('B','max')),
    'Aₘᵢₙ − Bₘₐₓ','Aₘᵢₙ','mm','mm',19.8,20.1,.01,19.9,minimum),
  model(11,'fit','iso grades','Sₘᵢₙ',difference(sub('D','min'),sub('d','max')),
    'Dₘᵢₙ − dₘₐₓ','dₘₐₓ','mm','µm',24.97,25.03,.001,24.99,d=>Math.round((25-d)*1e9)/1e6),
  model(11,'uncertainty','nist','u_c',root(row(power(sub('u',1),2),op('+'),power(sub('u',2),2))),
    '√(u₁² + u₂²)','u₂','µm','µm',0,10,.1,4,u=>Math.hypot(3,u)),
  model(12,'miner','fatigue','D',row(frac(sub('n',1),sub('N',1)),op('+'),frac(sub('n',2),sub('N',2))),
    'n₁/N₁ + n₂/N₂','n₁','','',0,100000,1000,20000,n=>n/100000+5000/20000)
];

// Evidence for this plotted output under its stated assumptions. Reading
// depth (L1–L4) is an independent UI preference.
export function evidenceLevel(id) {
  if(!exercises.some(m=>m.id===id))throw new RangeError('Unknown formula: '+id);
  return ['jmak','miner','hall'].includes(id)?1:2;
}
