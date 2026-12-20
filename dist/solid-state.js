import {CONST,equilibrium,slowCooled} from './science.js';

// Front travel in material space, never a phase, volume or mass fraction.
// The three fronts are ordered. Only material swept by austenite may
// subsequently be consumed by a proeutectoid constituent or pearlite.
export const frontVersion='illustrative-fronts-1';
export const frontsOf=item=>item.thermal?.history?.at(-1)?.fronts;
const clamp=x=>Math.min(1,Math.max(0,x));
const steel=c=>c>CONST.C_FERRITE_EUTECTOID && c<CONST.C_AUSTENITE_MAX;
export function advanceFronts(item,mode) {
  const {recipe:{carbon:c},thermal:s}=item;
  if(!steel(c)||s.solidFraction!==1||!['heat','slow'].includes(mode) ||
    !['austenite','equilibrium','slow-cooled'].includes(s.structure))return;
  const last=s.history.at(-1), old=last?.fronts;
  const eq=equilibrium(c,s.temperature);
  if(eq.phases.some(x=>['delta','liquid'].includes(x.id)))return;
  let a=old?.a??(last?.structure==='austenite'||last?.solidFraction<1?1:0);
  let pro=old?.pro??0, colony=old?.colony??0;
  const heating=mode==='heat', above=s.temperature>CONST.T_EUTECTOID;
  const limit=eq.phases.find(p=>p.id==='gamma')?.fraction??0;
  const hypo=c<CONST.C_EUTECTOID;
  const product=hypo?'proeutectoid-ferrite':'proeutectoid-cementite';
  const ideal=slowCooled(c).constituents.find(p=>p.id===product)?.fraction??0;
  if(!heating && !old && eq.regionId==='gamma' && last?.T>1000)a=1;
  if(heating && above) {
    if(eq.regionId==='gamma' && last?.structure==='equilibrium' && !old &&
      last.T>1000)a=1;
    a=Math.max(a,Math.min(limit,a+.32));
    colony=Math.max(0,colony-.32);
    pro=Math.max(0,pro-.32);
  } else if(!heating && a>0) {
    if(above && limit===1) a=1;
    // Relative distance from the grain boundary. A square-root mapping
    // keeps even a thin cementite network legible at the teaching scale.
    const width=Math.sqrt(above?Math.min(ideal,1-limit):ideal)*.72;
    if(ideal>0 && s.temperature!==CONST.T_EUTECTOID)pro=Math.max(pro,Math.min(width,pro+.11));
    if(s.temperature<CONST.T_EUTECTOID)colony=clamp(colony+.075);
  }
  if(a===0)return;
  return {version:frontVersion,a,pro,colony,product,start:old?.start??s.tick+1,
    stage:heating&&above?'heating':colony>0?'pearlite':pro>0?'boundary':'parent'};
}

export function validFronts(row,c) {
  const f=row.fronts;
  return f===undefined || !!f && f.version===frontVersion && steel(c) &&
    row.solidFraction===1 && ['austenite','equilibrium','slow-cooled'].includes(row.structure) &&
    ['heating','pearlite','boundary','parent'].includes(f.stage) &&
    Number.isSafeInteger(f.start) && f.start>0 && f.start<=row.t &&
    [f.a,f.pro,f.colony].every(x=>Number.isFinite(x)&&x===clamp(x)) &&
    f.product===(c<CONST.C_EUTECTOID?'proeutectoid-ferrite':'proeutectoid-cementite');
}

// Normalised distance to the bisector of the two closest nuclei, plus
// a small deterministic incubation delay for each parent grain.
export function localProduct(f,site,near,initial) {
  const d1=Math.sqrt(near.distance),d2=Math.sqrt(near.second);
  const gap=Number.isFinite(d2)?(d2-d1)/(d2+d1||1):1;
  const travel=Math.min(.999999,.85*Math.sqrt(Math.max(0,gap))+.15*site.rank);
  if(travel>=f.a)return initial;
  if(travel<f.pro)return f.product;
  if(f.colony>0 && travel<f.pro+(1-f.pro)*f.colony)return 'pearlite';
  return 'gamma';
}

export function progressText(item) {
  const f=frontsOf(item);
  if(!f)return '';
  const [name,x]=({heating:['奥氏体化前沿',f.a],parent:['母相奥氏体',f.a],
    boundary:['先共析前沿',f.pro],pearlite:['珠光体前沿',f.colony]})[f.stage];
  return name+' · '+Math.round(x*100)+' / 100 · '+ '示意行程，非相比例';
}

// Replay only the current generation. Older material domains are not
// reconstructed from present-day geometry or attributed to new grains.
export function replayRows(item) {
  const rows=item.thermal?.history??[];
  return rows.slice(Math.max(0,rows.findLastIndex(r=>r.solidFraction===0)));
}
export function snapshot(item,row) {
  const s=item.thermal;
  if(!row || row===s.history.at(-1))return item;
  const index=s.history.indexOf(row);
  if(index<0 || !replayRows(item).includes(row))throw RangeError('超出范围');
  return {...item,thermal:{...s,temperature:row.T,tick:row.t,solidFraction:row.solidFraction,
    nuclei:row.nuclei,grains:row.grains,structure:row.structure,temperProgress:row.dose??0,history:s.history.slice(0,index+1)}};
}
