import {CONST, coexistence, equilibrium, reactionEnds, reactions} from './science.js';

// Boundary coordinates are references to the very edges used by equilibrium().
const descriptions={
  PQ:"α 固溶线 · 降温使铁素体能容纳的碳减少，越线析出渗碳体。",
  GP:"α 侧相界 · 向低碳侧走，最后的 γ 消失，剩下的碳都能溶在 α 里。",
  GS:"A₃ · 降温时 γ 开始析出 α，排出的碳使其余 γ 富碳。",
  ES:"Acm · 降温使 γ 的溶碳上限降低，富余的碳进入渗碳体。",
  HN:"δ 侧相界 · 冷却进入 δ + γ。碳较易溶入新生的 γ。",
  JN:"A₄ · 缓冷时最后的 δ 变成 γ，面心立方结构更稳定。",
  JE:"固相线 · 缓冷时最后的富碳液体消失，此温度以下 γ 可以容纳全部碳。",
  AH:"固相线 · 缓冷时最后的液体消失，δ 的溶碳能力已足够。",
  AB:"液相线 · 降温使固态更有利，先析出贫碳的 δ，熔体富碳。",
  BC:"液相线 · 降温开始析出 γ。碳在液体中更集中，剩余液成分向共晶移动。",
  CD:"估算液相线 · 富碳熔体冷却时渗碳体先析出，余液含碳量下降。",
  'Fe₃C':"化合物端界 · Fe₃C 按固定成分处理。向左减少碳，须有另一种贫碳相，右侧超出模型。",
  eutectoid:"A₁ · γ 冷却分解，碳扩散到相邻渗碳体，贫碳处长出铁素体，形成珠光体层片。",
  peritectic:"包晶等温线 · 冷却时富碳液体与贫碳 δ 在界面生成 γ。穿过 γ 层的扩散会限制实际反应。",
  eutectic:"共晶等温线 · 剩余液体冷却时同时长出 γ 和渗碳体。两相协作分配碳，构成莱氏体。",
  Curie:"居里点 · 越过时磁有序性改变，热扰动打乱自发磁化，体心立方晶格不变。",
};
const fieldNotes={
  alpha:"稀碳的体心立方固溶体。越过溶解极限就需第二相来容纳碳。",
  gamma:"面心立方固溶体。冷却越过 A₃ 或 Acm 后，碳重新分配给两相。",
  delta:"高温体心立方固溶体。降温后 γ 更有利，可发生晶格转变或包晶反应。",
  liquid:"原子可流动。降到液相线后出现首批固体，降低体系自由能。",
  cementite:descriptions['Fe₃C']
};
const edges=coexistence.flatMap(f=>f.edges);
export const lines=[
  ...edges.map(({id,start,end})=>({id,start,end,note:descriptions[id.split(' ')[0]]})),
  ...reactions.map(r=>{
    const ends=reactionEnds(r);
    return {id:r.id,start:[ends[0].carbon,r.temperature],end:[ends.at(-1).carbon,r.temperature],note:descriptions[r.id]};
  })
].map(line=>({...line,at:line.start.map((v,i)=>(v+line.end[i])/2)}));
const points=new Map();
for(const edge of lines)for(const at of [edge.start,edge.end]){
  const key=at.join('/');
  if(!points.has(key))points.set(key,{id:key,at,notes:new Set()});
  points.get(key).notes.add(edge.note);
}
for(const r of reactions)points.get([r.carbon,r.temperature].join('/')).notes.add(descriptions[r.id]);
export const landmarks=[...points.values()].map(({id,at,notes})=>({id,at,notes:[...notes]}));
landmarks.push({id:'Curie',at:[0,CONST.T_CURIE],notes:[descriptions.Curie]});
export const fields=[
  [0,500],[.5,1020],[0,1510],[3,1570],[CONST.MAX_C,900],
  ...coexistence.map(({low,high,edges:[a,b]})=>{
    const t=(low+high)/2;
    return [(a.at(t)+b.at(t))/2,t];
  })
].map(at=>({at,id:equilibrium(...at).regionId}));

export function fieldNote(state) {
  return fieldNotes[state.regionId]??descriptions[state.regionId.split('-')[0]]??
    (state.invariant?"两相在此温度自由能相等，移过这一点后较稳定的相改变。":
      "两相共存可降低自由能。沿等温线向某端移动，该端相增多，越过端点后另一相消失。");
}

// Distances are CSS pixels. Keep the whole hit list so a junction can be
// disambiguated even at low zoom. Tolerance never scales with device pixels.
export function candidates(p,[x,y],limit=7) {
  const hits=[];
  for(const item of [...landmarks,...lines]){
    const [a,b]=item.start??item.at,[c,d]=item.end??item.at;
    const u=p.x(a),v=p.y(b),dx=p.x(c)-u,dy=p.y(d)-v;
    const r=Math.min(1,Math.max(0,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)));
    const dist=Math.hypot(u+dx*r-x,v+dy*r-y);
    if(dist>limit)continue;
    // Preserve endpoints exactly, especially 0 and 6.67 where the topology
    // changes at the limit and extrapolation must not be used.
    const at=r===0?[a,b]:r===1?[c,d]:[a+(c-a)*r,b+(d-b)*r];
    hits.push({item,at,dist});
  }
  const score=h=>h.dist+(h.item.notes&&h.dist<4?-4:0);
  return hits.sort((a,b)=>score(a)-score(b));
}

export function nearest(p,at,previous,limit=7){
  const hits=candidates(p,at,limit), first=hits[0];
  if(!first)return;
  const last=hits.find(h=>h.item===previous);
  // A small Schmitt band between neighbours, except on direct point hits
  // or when going from a landmark to the interior of a segment.
  if(last?.item.start&&first.item.start&&first.dist>.75&&last.dist<first.dist+1.5)return last;
  return first;
}

// Fraction of the maximum possible reaction at the chosen overall carbon.
// Interpolate the two mass-balanced limiting states, never physical time.
export function reactionFrame(r,c,progress) {
  if(!reactions.includes(r)||!Number.isFinite(progress)||progress<0||progress>1||!Number.isFinite(c))throw RangeError('reaction');
  const [a,b,d]=reactionEnds(r);
  if(c<a.carbon||c>d.carbon)throw RangeError('carbon');
  const mixed=(c-a.carbon)/(d.carbon-a.carbon);
  const converted=Math.min((c-a.carbon)/(b.carbon-a.carbon),(d.carbon-c)/(d.carbon-b.carbon));
  const mid=converted*(r.id==='peritectic'?progress:1-progress);
  const right=mixed-mid*(b.carbon-a.carbon)/(d.carbon-a.carbon);
  return [a,b,d].map((p,i)=>({...p,fraction:Math.max(0,[1-mid-right,mid,right][i])}));
}
