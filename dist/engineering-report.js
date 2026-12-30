import {pair} from './i18n.js';
import {words} from './engineering-terms.js';
import {section,plotData,chart} from './engineering-figures.js';
import {engineeringReferences} from './engineering-references.js';
import {legacyVersion} from './engineering-input.js';

const titles={base:{outer:'actualThickness',reading:'plateReading',bias:'faceBias',basic:'thickness',length:'baseLength'},gear:{length:'width'}};
export function local(key,id){
  const name=titles[id]?.[key]??key;
  if(!Object.hasOwn(words,name))throw RangeError('Missing engineering label '+name);
  return pair(...words[name],true);
}
export function processLabel(step){
  const phrase=step.reason?[local('refuse'),local(step.reason)]:step.evidence.map(k=>local(k));
  return [local(step.op),...phrase].join(' · ');
}
const commonFormulas=[
  'σ = F/A₀, ε = ΔL/L₀, εᵧ = σᵧ/E, W = ∫σ dε (1 MPa = 1 MJ/m³)',
  'HV ≈ 0.1891 F/d² (N, mm), ΔU = mg(h₁ − h₂), g = 9.80665 m/s²',
  'D = n₁/N₁ + n₂/N₂',
  'ΔL = αL₀ΔT, σᵣ = −EαΔT (1 GPa = 10³ MPa, 1 µm/(m·K) = 10⁻⁶ K⁻¹)',
  'u = δ/√12',
  'J = wC + (1 − w)t, w = costWeight/100'
];
const partFormulas={
  shaft:['τ = 16T/(πd³), τₗ = Kₜτ (T × 1000 N·mm, d mm)'],
  gear:['dₚ = mz, Fₜ = 2T/dₚ (T × 1000 N·mm, dₚ mm)','δ = max(0, δ₀ − Δδ)'],
  bearing:['v = πdn/60000 (mm, rpm → m/s), F = μN, P = Fv'],
  base:['V [cm³] = h [mm] × L² [mm²] / 2000, s [1] = s [%] / 100',
    'ΔV = max(0, V − (V + Vᶠ)(1 − s)), Vᶠₘᵢₙ = Vs/(1 − s)',
    'R = 2(I + a/2) µm, R′ = R + I(1 + F/(5000 N)) µm']
};
const specific={shaft:['torsion','jominy','heat-cycle','temper'],gear:['carburising','jominy','temper'],bearing:['bearing'],base:['defects']};
export function modelNotes(id){
  const keys=['impact','stressstrain','vickers','expansion','fatigue',...specific[id]];
  const formulas=[...partFormulas[id],...commonFormulas];
  if(id!=='base')formulas.splice(1,0,'g = D₀(1 + αᵦΔTᵦ) − d₀(1 + αₛΔTₛ) (α [K⁻¹], 1 mm = 10³ µm)');
  const notes=['warning',id+'Scope','fitScope','machiningScope','costScope','testScope','mechanical'];
  if(['shaft','gear'].includes(id))notes.splice(2,0,'metalScope','heatScope','schedule','gapFormula');
  return {formulas,limitations:notes.map(k=>local(k)),refs:engineeringReferences.filter(r=>keys.includes(r.id))};
}
export function reportRun(run){
  const {id,params,state}=run;
  const {formulas,limitations,refs}=modelNotes(id);
  const observations=[local(run.pass?'verified':'failed'),...run.problems.map(k=>local(k)),
    ...run.observations.map(k=>local(k))];
  if(run.model===legacyVersion&&run.steps.some(s=>s.op==='heat'&&!s.reason&&
    (s.state.peakGamma!==1||params.hold<2)))observations.unshift(local('legacyHeating'));
  if(Math.abs(run.results.restrainedStress)>=params.yieldMPa)observations.push(local('beyondYield'));
  const title=local(id);
  const figure=section(run,state,title);
  const trace=chart(plotData(run,'curve'),local('curve'));
  const labels=Object.fromEntries([...new Set([...Object.keys(run.params),...Object.keys(run.results)])].map(key=>[key,local(key,id)]));
  const steps=run.steps.map(step=>({...step,description:processLabel(step)}));
  // The starting specimen has no completed operations. Omit the internal
  // progress flags so the "teeth" boolean cannot be read as a tooth count.
  const initial=Object.fromEntries(Object.entries(run.initial).filter(([,v])=>typeof v!=='boolean'));
  return {...run,initial,title,labels,time:run.time??new Date().toISOString(),seed:params.seed,
    steps,observations,formulas,limitations,sources:refs.map(ref=>ref.url),
    workpieceId:state.source??('trial-'+id+'-'+params.seed+(run.serial?'-r'+run.serial:'')),
    svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 424">'+
      figure.replace('<svg ','<svg width="500" height="212" ')+
      trace.replace('<svg ','<svg y="212" width="500" height="212" ')+'</svg>'};
}
