import {CONST,PHASES,equilibrium,reactions,reactionEnds,coolingPath} from './science.js';
import {fields,lines,landmarks} from './phase-map.js';
import {concepts,labels} from './phase-dictionary.js';
import {english} from './i18n.js';

export const fieldSymbols=id=>id.split('+').map(k=>PHASES[k].symbol).join(' + ');
const both=s=>[s,english(s)];
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const unique=a=>[...new Set(a)];
const map=new Map();
const area={};
// At all six outer endpoints only a single phase can have non-zero mass.
// This holds whether selected directly or through an incident isotherm.
const endpointData={endpoint:true,formula:'w = 1',thermodynamics:labels.endpoint,meaning:labels.endpointTip,
  reaction:undefined,application:labels.endpointTrial,mistake:labels.endpointTip,
  cooling:labels.endpointTip,heating:labels.endpointTip};
const record=(item,data)=>{
  const {id,symbol,name,concept,kind,geometry,adjacent}=data;
  const [,cooling,heating,application,mistake]=concepts[concept]??[];
  const core=concept==='Curie'?'magnet':['A','G','N','D'].includes(concept)?'pure':
    reactions.some(r=>r.id===concept)?'reaction':'thermo';
  const approach=core==='reaction'?'F = C − P + 1 = 0':core==='magnet'?'G = H − TS':
    core==='pure'?'Gₘ(I) = Gₘ(II)':'wᵣ = (C₀ − Cₗ) / (Cᵣ − Cₗ)';
  const scope=labels.limit;
  const references=core==='magnet'?['rees']:core==='pure'?['okamoto']:['okamoto','heat','steel'];
  const base={
    id,symbol,name,standard:name[1],aliases:unique([symbol,symbol.normalize('NFKC'),item.id,...name]),
    kind,geometry,endpoints:geometry,adjacent,thermodynamics:labels[core],
    kinetics:core==='magnet'?labels.magTime:labels.time,scope,references,
    formula:approach,application,mistake,cooling,heating,
    experiment:{type:item.start?'boundary':'sample',at:item.at},
    ...data
  };
  map.set(item,base);
};

// Traditional point labels are names, not a second coordinate table. Recover
// the coordinates from each source segment (low-T/start, high-T/end).
const anchors={PQ:['Q','P'],GP:['P','G'],GS:['S','G'],ES:['S','E'],HN:['N','H'],
  JN:['N','J'],JE:['E','J'],BC:['C','B'],CD:['C','D'],AH:['H','A'],AB:['B','A']};
const byPoint={};
for(const line of lines){
  const letters=anchors[line.id.split(' ')[0]];
  if(letters) [byPoint[letters[0]],byPoint[letters[1]]]=[line.start,line.end];
}
[byPoint.base,byPoint.K,byPoint.F]=lines.filter(l=>l.id==='Fe₃C').map(l=>l.start);
byPoint.Curie=landmarks.find(p=>p.id==='Curie').at;
const pointKey=at=>Object.keys(byPoint).find(key=>same(at,byPoint[key]));
const {MIN_T,MAX_T,MAX_C}=CONST;
const polygon=s=>[...s].map(k=>byPoint[k]);
area.alpha=[[0,MIN_T],...polygon('QPG')];
area.gamma=polygon('GSEJN');
area.delta=polygon('NHA');
area.liquid=[...polygon('ABCD'),[MAX_C,MAX_T],[0,MAX_T]];
area.cementite=[byPoint.base,...polygon('KFD')];
const fieldEdges=new Map();
for(const item of lines){
  if(reactions.some(r=>r.id===item.id))continue;
  const [c,t]=item.at;
  const adjacent=[c-.000001,Math.min(MAX_C,c+.000001)].map(v=>equilibrium(v,t).regionId);
  const region=adjacent.find(v=>v.includes('+'));
  if(!fieldEdges.has(region))fieldEdges.set(region,[]);
  fieldEdges.get(region).push(item);
}
for(const [region,[left,right]] of fieldEdges){
  area[region]=[left.start,left.end,right.end,right.start].filter((p,i,a)=>a.findIndex(q=>same(p,q))===i);
}

const lineNames={eutectoid:'PSK · A₁',eutectic:'ECF',peritectic:'HJB'};
for(const line of lines){
  const r=reactions.find(r=>r.id===line.id);
  const compound=line.id==='Fe₃C';
  const geometry=[line.start,line.end], codes=geometry.map(pointKey);
  const code=compound?'theta':line.id.split(' ')[0];
  const symbol=compound?'Fe₃C · '+codes.map(v=>v==='base'?'θ₂₀':v).join('–'):lineNames[line.id]??line.id;
  let adjacent;
  if(r){
    const [a,b,d]=reactionEnds(r).map(p=>p.carbon);
    // Test both sides of the inner vertex, including the narrow single-phase
    // wedge touching only that vertex on the other side of the isotherm.
    adjacent=unique([(a+b)/2,b,(b+d)/2].flatMap(c=>
      [-.01,.01].map(dt=>equilibrium(c,r.temperature+dt).regionId)));
  }else{
    const [c,t]=line.at;
    adjacent=[c-.000001,Math.min(MAX_C,c+.000001)].map(v=>equilibrium(v,t).regionId);
  }
  const id=compound?'theta-'+codes.join('-'):code;
  record(line,{id:'line/'+id,symbol,name:concepts[code][0],kind:r?'extent':'boundary',
    concept:code,geometry,adjacent,meaning:both(line.note),reaction:r?.equation});
}

const pointConcept={Q:'PQ',P:'eutectoid',S:'eutectoid',K:'eutectoid',E:'eutectic',C:'eutectic',
  F:'eutectic',H:'peritectic',J:'peritectic',B:'peritectic',base:'theta'};
const pointNames={base:'θ₂₀',Curie:'A₂'};
for(const point of landmarks){
  const {at}=point;
  const key=pointKey(at),concept=pointConcept[key]??key;
  const incident=lines.filter(l=>same(l.start,at)||same(l.end,at)||
    (l.id===concept&&at[1]===l.start[1]&&at[0]>=l.start[0]&&at[0]<=l.end[0]));
  const r=reactions.find(v=>v.id===concept),endpoint=!!r&&at[0]!==r.carbon;
  const adjacent=fields.filter(f=>area[f.id].some(x=>same(x,at))).map(f=>f.id);
  if(key==='S')adjacent.push('alpha+cementite');
  if(key==='C')adjacent.push('gamma+cementite');
  if(key==='J')adjacent.push('delta+liquid');
  if(key==='Curie')adjacent.push('alpha');
  const extras=endpoint?{...endpointData}:{meaning:concepts[concept][1]};
  if(key==='Q'||key==='base'){
    extras.cooling=labels.outer;
    extras.heating=labels.one;
    extras.meaning=labels.one;
  }
  record(point,{id:'point/'+key,symbol:pointNames[key]??key,name:labels[key]??concepts[key][0],
    kind:'location',geometry:[at],adjacent,concept,endpoint,
    lines:incident.map(x=>map.get(x).id),reaction:r?.equation,...extras});
}

for(const item of fields){
  const {id,at}=item;
  const ids=id.split('+');
  const bounds=lines.filter(l=>map.get(l).adjacent.includes(id));
  const name=[0,1].map(i=>ids.map(k=>labels[k][i]).join(' + '));
  const adjacent=unique(bounds.flatMap(l=>map.get(l).adjacent)).filter(s=>s!==id);
  const path=coolingPath(at[0]);
  function change(up){
    const next=(up?path.slice().reverse():path).find(row=>up?row.temperature>at[1]:row.temperature<at[1]);
    if(!next||next.temperature===MAX_T||next.temperature===MIN_T)return labels.outer;
    const other=equilibrium(at[0],next.temperature+(up?.001:-.001));
    return both('C₀ = '+at[0].toFixed(4)+' wt% C · '+Number(next.temperature.toFixed(3))+' °C → '+fieldSymbols(other.regionId));
  }
  record(item,{id:'field/'+id,kind:'region',geometry:area[id],adjacent,lines:bounds.map(b=>map.get(b).id),
    symbol:fieldSymbols(id),name,application:ids.length===2?labels.two:labels.trackNote,
    meaning:ids.length===2?labels.two:labels.one,mistake:labels.noArea,cooling:change(false),heating:change(true),
    formula:ids.length===2?'wᵣ = (C₀ − Cₗ) / (Cᵣ − Cₗ)':'w = 1'});
}

export const catalog=[...landmarks,...lines,...fields];
export const knowledge=item=>map.get(item);
export function knowledgeAt(item,at){
  const info=knowledge(item);
  if(info?.kind==='extent'&&info.geometry.some(p=>same(p,at)))return {...info,...endpointData};
  return info;
}
export const fieldAt=(c,t)=>fields.find(f=>f.id===equilibrium(c,t).regionId);
export const lineById=id=>lines.find(l=>map.get(l).id===id);

export function crossing(line,c){
  if(!lines.includes(line)||!Number.isFinite(c))return null;
  const {start:[a,t],end:[b,u]}=line;
  if(c<Math.min(a,b)||c>Math.max(a,b)||a===b)return null;
  if(c===a)return t;
  if(c===b)return u;
  return t+(u-t)*(c-a)/(b-a);
}

export function sideFields(item,[c,t]){
  // Infinitesimal limit for the explanation. A full degree can cross other
  // lines close to junctions. The separate experiment uses exactly ±1 °C.
  const horizontal=item.start&&item.start[0]===item.end[0];
  const point=(k,n)=>[k,equilibrium(c+(horizontal?n:0),t+(horizontal?0:n))];
  const eps=horizontal?.000001:.0001;
  return [point(horizontal?'lean':'upper',horizontal?-eps:eps),
    point(horizontal?'rich':'lower',horizontal?eps:-eps)];
}

export const references={
  okamoto:['H. Okamoto · 1992 · Table 1, p. 550',CONST.SOURCES.assessment],
  heat:['J. G. Speer & R. J. Gaster · 2013 · Fig. 1–2',CONST.SOURCES.phase],
  steel:['H. K. D. H. Bhadeshia · Interpretation of steel microstructure','https://www.phase-trans.msm.cam.ac.uk/2008/Steel_Microstructure/SM.html'],
  rees:['Rees · §1.2.1',CONST.SOURCES.pureIron]
};
