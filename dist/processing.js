import {supportsQuench} from './material-recipes.js';
import {deform} from './plasticity.js';

// Effort, response and the recovery scale are illustrative, never calibrated loads or times.
export const routes=Object.freeze({
  forge:'局部锻造',roll:'平轧',draw:'轴向拉伸',compress:'轴向压缩',straighten:'矫直',trim:'切削并保留余料',
  anneal:'退火',normalize:'正火',harden:'奥氏体化与淬火',temper:'回火'
});
const forming=['forge','roll','draw','compress','straighten'];
const peak=r=>r.id==='aluminium'?360:r.id==='copper'?550:r.carbon===0?760:900;
const steel=r=>r.carbon>=.08 && r.carbon<=1;
export const hotThreshold=r=>r.id==='aluminium'?260:r.id==='copper'?420:650;
export function optionsFor(item) {
  const r=item.recipe;
  if(!r||r.carbon>1||item.fixture||item.parent||item.parts?.length||!item.thermal)return [];
  return Object.keys(routes).filter(op=>{
    if(op==='normalize')return steel(r);
    if(op==='harden')return supportsQuench(r);
    if(op==='temper')return supportsQuench(r)&&['martensite','tempered'].includes(item.thermal.structure);
    return true;
  });
}
export function thermalPath(op,r) {
  if(op==='temper')return [{mode:'temper',target:500,cooling:1}];
  return [{mode:'heat',target:op==='anneal'?peak(r):900,cooling:1},
    {mode:op==='harden'?'quench':'slow',target:20,cooling:op==='anneal'?.25:op==='normalize'?2:4}];
}
export function validCycle(item,p) {
  const c=p.cycle;
  if(c===undefined)return true;
  if(!c || !['anneal','normalize','harden','temper'].includes(c.op)||
    !optionsFor({...item,parent:null}).includes(c.op)||![0,1].includes(c.index)||
    !Number.isFinite(c.work)||c.work<0||c.work>1||c.evidence!=='illustrative')return false;
  const step=thermalPath(c.op,item.recipe)[c.index];
  return step && Object.entries(step).every(([k,v])=>p[k]===v);
}
export function validGrains(g) {
  return g===undefined || !!g && g.evidence==='illustrative' &&
    ['anneal','normalize'].includes(g.route) && Number.isInteger(g.epoch) && g.epoch>=1 && g.epoch<=1e9 &&
    Array.isArray(g.metric)&&g.metric.length===3&&g.metric.every(x=>Number.isFinite(x)&&x>=.2&&x<=5) &&
    Math.abs(g.metric.reduce((a,b)=>a*b,1)-1)<1e-8;
}
export function advanceCycle(item,p,start) {
  const s=item.thermal,c=p.cycle;
  if(!c || s.process)return;
  if(c.index===0 && c.op!=='temper') {
    // A new grain family is committed at the peak only after sufficient work,
    // or for the separate grain refinement illustration in normalizing.
    if(c.op==='normalize'||c.op==='anneal'&&c.work>=.04) {
      s.grains={route:c.op,epoch:(s.grains?.epoch??0)+1,metric:[...(item.plastic?.scale??[1,1,1])],evidence:'illustrative'};
    }
    const spec=thermalPath(c.op,item.recipe)[1];
    start(item,spec.mode,spec).cycle={...c,index:1};
  }
}
export function formingState(item) {
  const s=item.thermal;
  return [s.temperature>=hotThreshold(item.recipe)?'热加工区间':'冷加工区间',
    s.coldWork>=.25?'冷作积累较多':s.coldWork>0?'存在冷作':'无当前冷作',
    s.grains?.route==='normalize'?'正火细化示意':s.grains?'再结晶示意':null,
    s.structure==='tempered'?'回火碳化物析出示意':s.structure==='martensite'?'碳过饱和固溶示意':null].filter(Boolean);
}
export function processItem(item,{op,effort=.6,station=.5},engine) {
  const s=item.thermal;
  if(!optionsFor(item).includes(op))throw Error('该工艺超出当前材料或状态范围');
  if(s.solidFraction!==1||s.process||s.front)throw Error('请先完成热过程并确认材料已凝固');
  if(!Number.isFinite(effort)||effort<.1||effort>1||!Number.isFinite(station)||station<.1||station>.9)
    throw Error('加工输入超出范围');
  const info=[s.temperature+' °C','illustrative'];
  if(forming.includes(op)) {
    const hot=s.temperature>=hotThreshold(item.recipe);
    const amount=Math.min(.22,.18*effort/engine.resistance(item));
    const mode=op==='forge'?'contact':op==='compress'?'press':op;
    deform(item,{mode,axis:op==='compress'||op==='draw'?0:1,amount,point:[station,1,.5]});
    engine.applyColdWork(item,amount*(hot?.15:1));
    info.push(hot?'热加工区间':'冷加工区间',Math.round(effort*100)+'%',station.toFixed(2));
  } else if(op==='trim')info.push(station.toFixed(2));
  else {
    const path=thermalPath(op,item.recipe);
    const first=path[0];
    engine.startThermal(item,first.mode,first).cycle={op,work:s.coldWork,index:0,evidence:'illustrative'};
    info.push(path.map(x=>x.target+' °C').join(' → '));
  }
  return {action:routes[op],detail:info.join(' · '),cut:op==='trim'?station:null};
}
export const studies={
  carbon:['碳含量与缓冷',['low','medium','high'],'三根钢棒分别加热到 900 °C，再以相同强度缓冷。进入材料内部，比较先共析相和珠光体。'],
  treatment:['中碳钢的热处理',['medium','medium','medium'],'三根钢棒分别正火、淬火、淬火后回火。待每段降到室温，再比较组织与压入阻力。'],
  recovery:['冷作与退火',['copper','copper'],'对两根铜棒各平轧两次。只给一根退火，比较冷作记录和晶界，再以相同力度轧制。'],
  ductility:['相同力度下的塑性',['iron','high','copper','aluminium'],'以相同力度拉伸四种材料。比较长度变化，尝试预热并重复。模型不预测断裂。'],
  melt:['从配料到再加工',['low','high'],'分别熔清两根钢棒，在坩埚内混合，向模具浇注。缓冷至室温，脱模后平轧或切削。']
};
