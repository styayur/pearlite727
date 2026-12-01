import { CONST, equilibrium, pureIronState, reactions, slowCooled } from './science.js';
import { simulateCooling } from './thermal.js';
import { button, control, element, number, percent, plot, select } from './guide-plot.js';
import { structureFigure } from './guide-structures.js';

const feRecipe = item => ['iron', 'low', 'medium', 'high'].includes(item?.recipe?.id);
const allowed = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const fractionList = rows => rows.map(row => row.name + ' ' + percent(row.fraction)).join('，');
const plotArea = parent => element(parent, 'div', '', 'pg-plot');
const toolbar = parent => element(parent, 'div', '', 'pg-controls');
const readout = parent => element(parent, 'p', '', 'pg-readout');
const desc = (parent, label) => element(parent, 'figcaption', label);
function chapter(parent, id, text) {
  const a = element(parent,'a',text);
  a.dataset.chapter=id;
  a.href='#guide/'+id;
}
const sourcePoint = item => feRecipe(item) && allowed(item.recipe.carbon, 0, CONST.MAX_C)
  && allowed(item.thermal?.temperature, CONST.MIN_T, CONST.MAX_T);

function phaseFigure(host, item) {
  const hasPoint = sourcePoint(item);
  let c = hasPoint ? item.recipe.carbon : CONST.C_EUTECTOID;
  let t = hasPoint ? item.thermal.temperature : CONST.T_EUTECTOID;
  desc(host, (hasPoint ? '由现场成分与温度定位。' : '独立铁碳示例。') + '点图选样，或在反应点上下各走 1 °C。');
  const graph = plotArea(host);
  const choices = toolbar(host);
  for (const r of reactions) button(choices, r.name, () => update(r.carbon,r.temperature));
  button(choices, '低 1 °C', () => update(c, Math.max(20,t-1)));
  button(choices, '高 1 °C', () => update(c, Math.min(1600,t+1)));
  if (hasPoint) button(choices, '定位现场', () => update(item.recipe.carbon,item.thermal.temperature));
  const carbon = control(host, '碳质量百分比',0,6.67,.001,c,v => update(v,t));
  const temp = control(host, '样点温度',20,1600,1,t,v => update(c,v));
  const result = readout(host);
  const atlas = element(host,'div','','pg-links');
  const reaction = element(host,'p');
  const slow = element(host,'p');
  function update(nextC,nextT) {
    c = nextC; t = nextT;
    carbon.update(c, number(c,3) + ' wt%C');
    temp.update(t, number(t) + ' °C');
    const state = equilibrium(c,t);
    result.textContent = state.supported ? state.region + '　' + fractionList(state.phases) + '（质量分数）' : state.note;
    atlas.replaceChildren();
    const anchors={alpha:'ferrite',gamma:'austenite',delta:'delta-ferrite',liquid:'solidification',cementite:'cementite'};
    for (const phase of state.phases) chapter(atlas, anchors[phase.id], '观察'+phase.name);
    const r = reactions.find(p => Math.abs(c-p.carbon)<.0001 && Math.abs(t-p.temperature)<=1.001);
    reaction.textContent = r ? r.name + '　' + r.equation + '。' + r.description + '　各相碳含量（wt%C）' +
      [...r.reactants,...r.products].map(p=>({alpha:'α',delta:'δ',gamma:'γ',cementite:'Fe₃C',liquid:'L'}[p.id])+' '+p.carbon).join('，') : '';
    const ideal = slowCooled(c);
    slow.textContent = '同成分理想缓冷至 727 °C 刚下方　' +
      (ideal.supported ? fractionList(ideal.constituents) + '（组织质量分数）' : ideal.note);
    plot(graph,{ xRange:[0,6.67], yRange:[20,1600], xticks:[0,.76,2.14,4.3,6.67], yticks:[20,727,1147,1538],
      xlabel:'碳含量 / wt%C', ylabel:'温度 / °C', label:'铁碳亚稳相图，点图或用滑块选样',
      pick:(a,b)=>update(+a.toFixed(3),Math.round(b)),
      draw:({x,y,line,dot,labelAt})=>{
        const boundaries=[
          [[0,1538],[.53,1493],[4.3,1147]],[[0,1538],[.09,1493],[0,1394],[.16,1493],[2.14,1147]],
          [[.09,1493],[.53,1493]],[[0,912],[.76,727],[2.14,1147],[6.67,1147]],
          [[0,912],[.022,727],[.008,20]],[[.022,727],[6.67,727]],[[6.67,20],[6.67,1147]],
        ];
        return '<rect class="pg-gap" x="'+x(4.3)+'" y="'+y(1538)+'" width="'+(x(6.67)-x(4.3))+'" height="'+(y(1147)-y(1538))+'"/>'+
          boundaries.map(p=>line(p)).join('') + labelAt(.76,1030,'γ') + labelAt(1.2,1370,'γ + L') +
          labelAt(2.9,1510,'L') + labelAt(4.2,900,'γ + Fe₃C') + labelAt(3.1,420,'α + Fe₃C') +
          labelAt(5.5,1340,'未覆盖') + line([[c,20],[c,1600]],'pg-cursor') +
          reactions.map(p=>dot(p.carbon,p.temperature,2.6)).join('') + dot(c,t,5);
      },
    });
  }
  update(c,t);
}

const ironPath = [[0,1600],[1,1538],[1.7,1538],[3.2,1394],[3.7,1394],[6.7,912],[7.3,912],[8.2,770],[11,300]];
function ironAt(x) {
  const i = ironPath.findIndex(([time])=>time>=x);
  if (i<=0) return ironPath[i===0?0:ironPath.length-1][1];
  const [ta,a] = ironPath[i-1], [tb,b] = ironPath[i];
  return Math.round(a+(b-a)*(x-ta)/(tb-ta));
}

function curveFigure(host,item,onlyIron,sampleIndex) {
  const history = (item?.thermal?.history ?? []).filter(p=>Number.isFinite(p.t) && Number.isFinite(p.T));
  let mode = !onlyIron && history.length ? 'item' : 'iron';
  const modes = [['iron','纯铁 · 理想慢冷']];
  if (history.length) modes.unshift(['item','现场物品 · 热历史']);
  const sub = element(host,'div');
  if (!onlyIron) select(sub,'曲线来源',modes,mode, v=>{mode=v; build();});
  const body = element(host,'div');
  function build() {
    body.replaceChildren();
    const real = mode==='item';
    desc(body, real ? '按模拟步保存的现场温度。点曲线回看对应记录。' : '纯铁慢冷 · 平台宽度与横轴均为示意。点曲线，或选择转变位置。');
    const graph = plotArea(body);
    const choices = toolbar(body);
    const end = real ? history.length-1 : 11;
    let cursor = real ? (Number.isInteger(sampleIndex) && allowed(sampleIndex,0,end) ? sampleIndex : end) : 7;
    const time = control(body,'曲线位置',0,end,real?1:.01,cursor,update);
    const result = readout(body);
    const explanation = element(body,'p');
    const links = element(body,'div','','pg-links');
    if (real) {
      button(choices,'最早记录',()=>update(0));
      button(choices,'最新记录',()=>update(end));
    } else {
      for (const [v,label] of [[1.35,'凝固'],[3.45,'δ → γ'],[7,'γ → α'],[8.2,'居里点']]) button(choices,label,()=>update(v));
    }
    function update(v) {
      cursor=v;
      const points=real?history.map(p=>[p.t,p.T]):ironPath;
      const sample=real?history[cursor]:null;
      const a=real?sample.t:cursor, b=real?sample.T:ironAt(cursor);
      const start=points[0][0], finish=points.at(-1)[0];
      const low=real?Math.floor(Math.min(...points.map(p=>p[1]))/100)*100:300;
      const high=real?Math.max(low+100,Math.ceil(Math.max(...points.map(p=>p[1]))/100)*100):1600;
      plot(graph,{xRange:[start,Math.max(start+1,finish)],yRange:[low,high],xticks:finish===start?[start]:[start,finish],
        yticks:real?[low,(low+high)/2,high]:[300,770,912,1394,1538],xlabel:real?'时间 / 模拟步':'冷却先后 / 示意单位',ylabel:'温度 / °C',
        label:real?'当前物品保存的温度记录':'常压纯铁慢冷曲线',
        draw:({line,dot})=>line(points)+line([[a,low],[a,b]],'pg-cursor')+dot(a,b),
        pick:x=>update(real ? history.reduce((best,p,i)=>Math.abs(p.t-x)<Math.abs(history[best].t-x)?i:best,0) : +x.toFixed(2)),
      });
      time.update(v,real?'第 '+sample.t+' 步':number(v,2)+' 示意单位');
      links.replaceChildren();
      if(real) {
        result.textContent=number(b)+' °C · 固相比例 '+percent(sample.solidFraction)+' · 晶核数 '+number(sample.nuclei,0);
        explanation.textContent=Number.isFinite(sample.tau)?'本步对应凝固模型时间 τ = '+number(sample.tau,2)+'。':'此处显示保留的热状态；晶核数仅在计算形核的路径上有值。';
        const route={martensite:['quenching','淬火形成的马氏体'],tempered:['tempering','回火马氏体组织'],quenching:['quenching','正在快速冷却的母相'],
          'slow-cooled':['slow-cooling','缓冷组织'],austenite:['austenite','奥氏体'],equilibrium:['phase-diagram','亚稳平衡示意'],
          unresolved:['boundaries','组织待定'],liquid:['solidification','液相与形核']};
        if (Object.hasOwn(route,sample.structure)) chapter(links,...route[sample.structure]);
        else if (sample.structure==='elemental') {
          if (feRecipe(item)) chapter(links,'pure-iron','对照纯铁理想路径');
          else chapter(links,'fcc','观察铜、铝的固相晶格');
        }
        if (Number.isFinite(sample.tau)) {
          const segment=solidStage(sample);
          chapter(links,segment.id,segment.label);
        }
      } else {
        const state=pureIronState(b);
        result.textContent=number(b)+' °C · '+state.name+' · '+(state.lattice || '无周期晶格')+(state.magnetic?' · '+state.magnetic:'');
        explanation.textContent=state.invariant?'平台上两相共存：'+state.phases.map(p=>p.name+'（'+(p.lattice||'液态')+'）').join('、')+'。平台长度未经时间标定。':
          b===770?'居里点两侧均为 α 铁（BCC），磁性有序程度发生变化。':state.note;
        for (const phase of state.phases) chapter(links,({liquid:'solidification',alpha:'ferrite',gamma:'austenite',delta:'delta-ferrite'})[phase.id],'观察'+phase.name);
      }
    }
    update(cursor);
  }
  build();
}

function solidStage(p) {
  if (!p.nuclei) return {id:'undercooling',label:'读懂形核前的降温段'};
  if (p.solidFraction<1) return {id:'latent-heat',label:'读懂凝固放热段'};
  return {id:'grain-size',label:'读懂最终晶粒尺度'};
}

function solidFigure(host,item,kind) {
  const front = item?.thermal?.front ?? item?.thermal?.lastSolidification;
  const options = {
    seed:front?.seed ?? item?.seed ?? 727, cooling:front?.cooling ?? 1,
    nucleation:front?.nucleation ?? 'heterogeneous', treatment:front?.treatment ?? 'none',
  };
  desc(host, (front?'沿用现场凝固的种子与条件。':'独立教学试样，熔点参考纯铁。')+'选曲线上的时刻或播放，观察形核和潜热反馈。');
  const controls = toolbar(host);
  select(controls,'形核条件',[['heterogeneous','异质 · 借助界面'],['homogeneous','均质 · 液体内部'],['inoculation','孕育 · 增加异质位置']],
    options.treatment==='inoculation'?'inoculation':options.nucleation,v=>{
      options.nucleation=v==='homogeneous'?v:'heterogeneous'; options.treatment=v==='inoculation'?v:'none'; run();
    });
  select(controls,'散热强度', [...new Set([.25,.5,1,2,4,options.cooling])].sort((a,b)=>a-b).map(n=>[String(n),n+' ×']),String(options.cooling),v=>{options.cooling=Number(v);run();});
  const graph = plotArea(host);
  const buttons = toolbar(host);
  const play = button(buttons,'播放',()=>{
    if(timer){stop();return;}
    if(cursor>=data.samples.length-1) show(0);
    timer=setInterval(()=>{if(!host.isConnected || cursor>=data.samples.length-1)stop();else show(Math.min(cursor+2,data.samples.length-1));},70);
    play.textContent='暂停';
  });
  button(buttons,'首次形核',()=>{stop();show(Math.max(0,data.samples.findIndex(p=>p.nuclei>0)));});
  button(buttons,'凝固完成',()=>{stop();show(data.samples.findIndex(p=>p.solidFraction>=1));});
  const slider = control(host,'凝固时刻',0,320,1,0,n=>{stop();show(n);});
  const bar = element(host,'div','','pg-fraction');
  const fill = element(bar,'span');
  const read = readout(host);
  const mechanismText=element(host,'p');
  const links=element(host,'div','','pg-links');
  const comparison = element(host,'p');
  const compare = button(buttons,'保留本次对照',()=>{baseline=data;show(cursor);});
  let data, baseline, cursor=0, timer;
  function stop(){clearInterval(timer);timer=null;play.textContent='播放';}
  function run() {
    stop();
    const firstRun=!data;
    data=simulateCooling(options);
    slider.input.max=data.samples.length-1;
    if (firstRun && front) {
      cursor=Number.isFinite(front.cursor)?Math.round(front.cursor):
        data.samples.reduce((best,p,i)=>Math.abs(p.t-front.tau)<Math.abs(data.samples[best].t-front.tau)?i:best,0);
    }
    const locate={'first-nucleus':p=>p.nuclei>0,growth:p=>p.solidFraction>=0.5,completion:p=>p.solidFraction>=1};
    show(Object.hasOwn(locate,kind) ? data.samples.findIndex(locate[kind]) : Math.min(cursor,data.samples.length-1));
  }
  function show(i) {
    cursor=Math.max(0,Math.min(Math.round(i),data.samples.length-1));
    const p=data.samples[cursor], max=Math.max(data.stats.duration,baseline?.stats.duration??0);
    plot(graph,{xRange:[0,max],yRange:[1000,1600],xticks:[0,max/2,max],yticks:[1000,1300,1538],
      xlabel:'归一化时间 / τ',ylabel:'温度 / °C',label:'凝固温度曲线与当前时刻',
      draw:({line,dot})=>(baseline?line(baseline.samples.map(s=>[s.t,s.T]),'pg-baseline'):'')+line(data.samples.map(s=>[s.t,s.T]))+line([[p.t,1000],[p.t,p.T]],'pg-cursor')+dot(p.t,p.T),
      pick:x=>{stop();show(Math.round(x/data.stats.duration*(data.samples.length-1)));},
    });
    slider.update(cursor,'τ = '+number(p.t,2));
    fill.style.width=percent(p.solidFraction);
    read.textContent=number(p.T)+' °C · 固相 '+percent(p.solidFraction)+' · 已形成晶核 '+p.nuclei+' 个';
    mechanismText.textContent=p.nuclei===0?'熔体正在散热。形核需要同时满足过冷与等待条件。':p.solidFraction<1?'晶核正在长大。固相比例增加会释放潜热，减缓温降或造成再辉。':'固相已形成，继续散热使温度下降。';
    const stage=solidStage(p);
    links.replaceChildren();
    chapter(links,stage.id,stage.label);
    const summary=d=>'形核过冷 '+number(d.stats.undercooling)+' K，最终晶核数 '+d.stats.finalNuclei+'，相对粒径 '+number(d.stats.characteristicGrainSize,3);
    comparison.textContent='本次（种子 '+data.inputs.seed+'）'+summary(data)+'。'+(baseline?'虚线对照（'+baseline.inputs.cooling+' ×，'+({homogeneous:'均质',heterogeneous:'异质'}[baseline.inputs.effectiveNucleation])+(baseline.inputs.treatment==='inoculation'?'，孕育':'')+'）'+summary(baseline)+'。':'');
    compare.textContent=baseline?'更新对照':'保留本次对照';
  }
  run();
  return stop;
}

export function mountFigure(host, kind, item, sampleIndex) {
  if (kind==='phase') return phaseFigure(host,item);
  if (kind==='curve'||kind==='pure') return curveFigure(host,item,kind==='pure',sampleIndex);
  if (['solid','first-nucleus','growth','completion'].includes(kind)) return solidFigure(host,item,kind);
  if (kind==='lattice' && ['copper','aluminium'].includes(item?.recipe?.id)) return structureFigure(host,'fcc');
  return structureFigure(host,kind);
}
