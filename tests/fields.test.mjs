import test from 'node:test';
import assert from 'node:assert/strict';
import {equilibriumDefaults as plan,potentials,gibbs,slope,envelope,equilibriumAt,invariant,externalTable} from '../dist/fields-equilibrium.js';
import {createField,initial,probe,diagnostics,advance,checkpoint,resume} from '../dist/fields-transport.js';

const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const solve=(kind,changes={},start)=>createField(kind,{...initial[kind],...changes},start);

test('three-phase supports solve the continuous tangent and lie below all candidates',()=>{
  for(const mode of ['eutectic','eutectoid'])for(const omega of [-4000,0,4000])for(const asym of [-1400,1100,1400]){
    const p={mode,omega,asym};
    const triple=invariant(p);
    assert.ok(triple.T>600&&triple.T<1400);
    for(const T of [600,triple.T-1,triple.T,triple.T+1,1045,1150,1450,1700]){
      const model=envelope({...p,T});
      const {phases,ties}=model;
      for(const {m,contacts} of ties){
        const intercept=contacts[0].intercept;
        for(const {phase,x} of contacts){
          const c=phases.find(v=>v.name===phase);
          near(gibbs(c,x),intercept+x*m,1e-7);
          near(slope(c,x),m,1e-7);
        }
        for(const c of phases)for(let i=0;i<=160;i++){
          const x=i/160;
          assert.ok(gibbs(c,x)>=intercept+x*m-1e-7);
        }
      }
      for(const x of [0,.03,.2,.4,.5,.75,.99,1]){
        const eq=equilibriumAt(model,x);
        if(eq.fractions){
          near(eq.fractions.reduce((a,b)=>a+b),1);
          near(eq.contacts.reduce((sum,c,i)=>sum+eq.fractions[i]*c.x,0),x);
          near(eq.contacts.reduce((sum,c,i)=>sum+eq.fractions[i]*gibbs(phases.find(v=>v.name===c.phase),c.x),0),eq.G,1e-7);
        }
      }
    }
    const eq=equilibriumAt(envelope({...p,T:triple.T}),triple.contacts[1].x);
    assert.equal(eq.fractions,null);
    assert.equal(eq.contacts.length,3);
    assert.deepEqual(eq.contacts.map(c=>c.phase),['α',mode==='eutectic'?'L':'γ','β']);
  }
});

test('pure endpoints, asymmetry and forbidden extrapolation',()=>{
  assert.equal(equilibriumAt(envelope({...plan,T:1420}),0).fractions,null);
  assert.equal(equilibriumAt(envelope({...plan,T:1570}),1).fractions,null);
  const q=potentials(plan)[1],v=potentials({...plan,asym:0})[1];
  near(gibbs(q,.3)-gibbs(v,.3),gibbs(v,.7)-gibbs(q,.7));
  for(const p of [{mode:'steel'},{T:NaN},{T:599},{omega:4001},{asym:Infinity}])
    assert.throws(()=>envelope({...plan,...p}),RangeError);
  assert.throws(()=>equilibriumAt(envelope(plan),NaN),RangeError);
});

test('external equilibrium values are inert, bounded, untrusted and isolated',()=>{
  const d={format:'binary-equilibrium-1',engine:'example',version:'1',license:'CC0',sha256:'a'.repeat(64),
    components:['A','B'],rows:[{T_K:1000,xB:.4,G_J_mol:0,phase:'L',ignored:'external'}]};
  assert.equal(externalTable(d).rows[0].ignored,undefined);
  for(const changed of [{format:'x'},{sha256:'bad'},{license:''},{rows:[]},{components:['A','A']},{rows:Array(5001).fill(d.rows[0])}])
    assert.throws(()=>externalTable({...d,...changed}));
  for(const change of [{T_K:-1},{G_J_mol:Infinity},{phase:'<img onload>'},{xB:1.1}])
    assert.throws(()=>externalTable({...d,rows:[{...d.rows[0],...change}]}));
});

test('interface flux uses series resistance, equal and opposite at adjacent cells',()=>{
  const s=solve('diffusion',{shape:'couple',ratio:.02,cfl:1,n:16});
  const q=probe(s,7,4).qx;
  near(q,s.D*2*.02/1.02*(s.p.high-s.p.low)/s.dx,1e-16);
  advance(s);
  near(9-s.u[7],s.u[8]-1);
  near(9-s.u[7],q*s.dt/s.dx);
  near(probe(s,15,7).qx,0);
  const cooler=solve('diffusion',{T:1100});
  assert.ok(cooler.D<s.D);
});

test('left and right material zones, full boundary budget and maximum principle',()=>{
  for(const kind of ['diffusion','heat'])for(const boundary of kind==='heat'?['sealed','periodic','fixed','film']:['sealed','periodic','fixed']){
    for(const ratio of [.01,1,100])for(const dimension of kind==='heat'?[1,2]:[2]){
      const s=solve(kind,{n:13,boundary,ratio,dimension,cfl:1,shape:'noise'});
      const a=diagnostics(s);
      advance(s,200);
      const b=diagnostics(s);
      const closed=['sealed','periodic'].includes(boundary);
      assert.ok(b.low>=(closed?a.low:s.p.reservoir)-1e-9&&b.high<=a.high+1e-9&&b.low>=0);
      near(b.balance/s.total,0,5e-14);
      if(closed)near(b.transferred,0);
      else assert.ok(b.transferred<0);
    }
  }
});

test('convective half-cell resistance, 1D heat units and adiabatic limit',()=>{
  const s=solve('heat',{dimension:1,length:60,n:12});
  const q=(s.p.high-s.p.reservoir)/(1/s.p.h+s.dx/(2*s.p.k));
  near(s.D,s.p.k/(s.p.cp*s.p.rho),1e-15);
  near(probe(s,11,0).qx/q,1);
  assert.equal(probe(s,4,0).qy,undefined);
  advance(s);
  near(s.transferred/(-2*q*s.dt),1);
  const sealed=solve('heat',{h:0,high:780});
  advance(sealed,200);
  near(diagnostics(sealed).mean,780);
  near(probe(sealed,4,0).converted,1-Math.exp(-.55*sealed.time));
  const cool=solve('heat',{h:0,high:298});
  advance(cool,200);
  assert.ok(diagnostics(cool).converted<diagnostics(sealed).converted);
});

test('second-order space convergence for 2D periodic and sealed heat and diffusion waves',()=>{
  for(const kind of ['diffusion','heat'])for(const boundary of ['periodic','sealed']){
    const errors=[12,24,48,96].map(n=>{
      const s=solve(kind,{shape:'wave',boundary,cfl:.2,ratio:1,n,low:1,high:3});
      advance(s,n*n/4);
      const decay=Math.exp(-8*Math.PI**2*s.D*s.time/(n*s.dx)**2);
      return Math.max(...s.u.map((v,i)=>Math.abs(v-(2+(s.start[i]-2)*decay))));
    });
    for(let i=1;i<errors.length;i++)assert.ok(errors[i-1]/errors[i]>3.85,errors.join(', '));
  }
});

test('fixed boundary matches a homogeneous sine mode at cell centres',()=>{
  const errors=[16,32,64].map(n=>{
    const wave=Array.from({length:n*n},(_,i)=>Math.sin((i%n+.5)*Math.PI/n)*Math.sin((Math.floor(i/n)+.5)*Math.PI/n));
    const s=solve('diffusion',{boundary:'fixed',cfl:.2,ratio:1,n},wave);
    advance(s,n*n);
    const factor=Math.exp(-2*Math.PI**2*s.D*s.time/(s.dx*n)**2);
    return Math.max(...s.u.map((v,i)=>Math.abs(v-wave[i]*factor)));
  });
  assert.ok(errors[0]/errors[1]>3.9&&errors[1]/errors[2]>3.9);
});

test('discrete Allen–Cahn energy descends without clipping, mean is not constrained',()=>{
  for(const boundary of ['sealed','periodic'])for(const kappa of [.00001,.0006,.02]){
    const s=solve('phase',{n:19,kappa,cfl:1,boundary,low:-1,high:1});
    let prev=diagnostics(s);
    for(let i=0;i<220;i++){
      advance(s);
      const d=diagnostics(s);
      assert.ok(d.energy<=prev.energy+1e-13);
      assert.ok(d.low>=-1-1e-14&&d.high<=1+1e-14);
      prev=d;
    }
  }
  const stable=solve('phase',{shape:'uniform',high:-1});
  advance(stable,300);
  near(diagnostics(stable).energy,0);
  const errors=[1,2,4,8].map(r=>{
    const s=solve('phase',{shape:'uniform',n:16,high:.25,cfl:.4/r});
    advance(s,r*10);
    const exact=1/Math.sqrt(1+15*Math.exp(-2*s.time*s.p.W));
    assert.ok(diagnostics(s).mean>.25);
    return Math.abs(diagnostics(s).mean-exact);
  });
  assert.ok(errors[3]<errors[0]/6,errors.join(', '));
});

test('seeded checkpoint, partial runs, cancellation and replay',()=>{
  for(const kind of Object.keys(initial)){
    const s=solve(kind,{shape:'noise',seed:42,n:24});
    const original=checkpoint(s);
    const stop=new AbortController();stop.abort();
    assert.equal(advance(s,80,stop.signal),false);
    assert.deepEqual(checkpoint(s),original);
    advance(s,12);
    const frozen=checkpoint(s);
    const copy=resume(JSON.parse(JSON.stringify(frozen)));
    advance(s,40);advance(copy,40);
    assert.deepEqual(checkpoint(s),checkpoint(copy));
    const fresh=solve(kind,{seed:42,shape:'noise',n:24});
    advance(fresh,52);
    assert.deepEqual(checkpoint(s),checkpoint(fresh));
    assert.notDeepEqual(frozen,checkpoint(s));
    assert.throws(()=>resume({...frozen,u:[NaN]}));
  }
});

test('reject invalid modes, nonfinite data, oversized grids and unstable timesteps',()=>{
  for(const kind of Object.keys(initial)){
    for(const p of [{shape:'other'},{n:7},{n:129},{n:13.5},{length:0},{cfl:1.1},{cfl:0},{seed:-1},{boundary:'open'}])
      assert.throws(()=>solve(kind,p),RangeError);
    for(const key of Object.keys(initial[kind]))assert.throws(()=>solve(kind,{[key]:NaN}),RangeError);
    assert.throws(()=>solve(kind,{n:8},Array(64).fill(Infinity)));
    const s=solve(kind);
    for(const v of [-1,NaN,100001,1.5])assert.throws(()=>advance(s,v),RangeError);
    assert.throws(()=>probe(s,s.p.n,0),RangeError);
  }
});
