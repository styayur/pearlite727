// node tools/kinetics-research/v0100/holdout.mjs path/to/MC-2-3_c.json
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const bytes=readFileSync(process.argv[2]);
const hash=createHash('sha256').update(bytes).digest('hex');
assert.equal(hash,'8e01fe313f02563cb53b7f8a718b1160e06800d17ad389b70b278e016be793cf');
const {TTT,CCT,...steel}=JSON.parse(bytes);
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function hold(T) {
  const c=TTT[T],i=c.T_C.findIndex(v=>Math.abs(v-T)<.6);
  assert.ok(i>=0);
  return c.t_s.slice(i).map((t,j)=>[t-c.t_s[i],c.f[i+j]]);
}
function fit(T) {
  const rows=hold(T),F=Math.max(...rows.map(r=>r[1]));
  const points=rows.filter(([t,f])=>t>0&&f/F>.05&&f/F<.95)
    .map(([t,f])=>[Math.log(t),Math.log(-Math.log1p(-f/F))]);
  const x=mean(points.map(r=>r[0])),y=mean(points.map(r=>r[1]));
  const n=mean(points.map(([a,b])=>(a-x)*(b-y)))/mean(points.map(([a])=>(a-x)**2));
  assert.ok(n>0 && Number.isFinite(n));
  return {T,F,n,logK:x-y/n};
}
const training=[375,400,425,500,510].map(fit);
function parameters(T) {
  const a=training.findLast(p=>p.T<=T),b=training.find(p=>p.T>=T);
  if(!a||!b)return null;
  const p=(T-a.T)/(b.T-a.T||1);
  const at=k=>a[k]+p*(b[k]-a[k]);
  return {F:at('F'),n:at('n'),k:Math.exp(at('logK'))};
}
function advance(f,dt,p) {
  if(!p||f>=p.F)return f;
  const elapsed=(-Math.log1p(-f/p.F))**(1/p.n);
  return -p.F*Math.expm1(-((elapsed+dt/p.k)**p.n));
}
function validation(T) {
  const test=hold(T),p=parameters(T);
  const nearest=training.toSorted((a,b)=>Math.abs(a.T-T)-Math.abs(b.T-T))[0].T;
  const ref=hold(nearest);
  let i=0,clamped=0;
  const baseline=mean(test.map(([t,f])=>{
    while(i+1<ref.length && ref[i+1][0]<=t)i++;
    const [t0,x]=ref[i];
    if(i===ref.length-1){if(t>t0)clamped++;return Math.abs(x-f)}
    const [t1,y]=ref[i+1];
    return Math.abs(x+(t-t0)/(t1-t0)*(y-x)-f);
  }));
  const mae=mean(test.map(([t,f])=>Math.abs(advance(0,t,p)-f)));
  return {T,count:test.length,mae,nearest,baseline,clamped,pass:mae<=.05&&mae<baseline};
}
function continuous([rate,{t_s:t,T_C:T,f}]) {
  const predicted=[f[0]];
  let outside=0;
  for(let i=1;i<t.length;i++) {
    const p=parameters((T[i]+T[i-1])/2);
    if(!p)outside++;
    predicted.push(advance(predicted.at(-1),t[i]-t[i-1],p));
  }
  const arrival=(a,h)=>t[a.findIndex(v=>v>=h)]-t[0];
  const mae=mean(f.map((v,i)=>Math.abs(v-predicted[i])));
  const plateau=Math.abs(f.at(-1)-predicted.at(-1));
  const onset=Math.abs(arrival(f,.02)-arrival(predicted,.02));
  const half=Math.abs(arrival(predicted,predicted.at(-1)/2)/arrival(f,f.at(-1)/2)-1);
  return {rate,count:t.length,outside,mae,plateau,onset,half,pass:mae<=.05&&plateau<=.05&&onset<=10&&half<=.2};
}
const isothermal=[450,475].map(validation),continuousCooling=Object.entries(CCT).map(continuous);
assert.equal(continuousCooling.length,2);
const passed=[...isothermal,...continuousCooling].every(r=>r.pass);
console.log(JSON.stringify({hash,steel,training,isothermal,continuousCooling,passed},null,2));
