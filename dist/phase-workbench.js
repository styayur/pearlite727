import {mapLesson} from './phase-lesson.js';
import {phaseReader} from './phase-reader.js';
import {historyTrack} from './history-track.js';
import {mode,pair,setLanguage} from './i18n.js';
import { CONST, PHASES, coolingPath, equilibrium, reactionEnds, reactions, slowCooled } from './science.js';
import { button, element, number } from './guide-plot.js';
import { views, mountChart } from './phase-view.js';
import { isIronCarbon } from './material-recipes.js';
import { isReference } from './kinetics.js';
import { batchOf } from './material-flow.js';
import { createSampler } from './metallogenesis.js';

const english = {
  alpha:'Ferrite', gamma:'Austenite', delta:'δ ferrite', liquid:'Liquid', cementite:'Cementite',
  peritectic:'Peritectic', eutectic:'Eutectic', eutectoid:'Eutectoid',
  'proeutectoid-ferrite':'Proeutectoid ferrite', 'proeutectoid-cementite':'Proeutectoid cementite',
  ferrite:'Ferrite', pearlite:'Pearlite',
};
const chapters = {alpha:'ferrite',gamma:'austenite',delta:'delta-ferrite',liquid:'solidification',cementite:'cementite'};
const pct = f=>f>0 && f<.00005 ? '<0.01%' : f<1 && f>.99995 ? '>99.99%' : number(f*100,2)+'%';
const symbols = id=>id.split('+').map(k=>PHASES[k].symbol).join(' + ');
const precisions = n=>number(n,6);

export function specimenFor(item) {
  const sample=item?.container ? batchOf(item) : item;
  const t=sample?.thermal?.temperature;
  return sample?.recipe && !isReference(sample) && isIronCarbon(sample.recipe) &&
    Number.isFinite(t) && t>=CONST.MIN_T && t<=CONST.MAX_T ? sample : null;
}

// A read-only slice in the specimen's own normalized material coordinates.
// Keep this independent of the hypothetical point being swept on the chart.
function fieldProbe(parent,item,coordinate,tr,onProbe) {
  const [a,b]=item.domain??[0,1];
  let point=coordinate??[(a+b)/2,.5,.5];
  let sample=createSampler(item);
  const details=element(parent,'details','','pd-probe');
  details.open=!!coordinate;
  const caption=element(details,'summary');
  const row=element(details,'div');
  const canvas=element(row,'canvas');
  canvas.width=192; canvas.height=104;
  const desc=element(row,'div');
  const follow=coordinate && onProbe && button(details,'',()=>onProbe(point));
  const ctx=canvas.getContext('2d');
  let pixels;
  function draw() {
    if (!details.open) return;
    const {width:w,height:h}=canvas;
    if (!pixels) {
      for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
        const v=sample([a+(b-a)*(x+.5)/w,1-(y+.5)/h,point[2]]);
        ctx.fillStyle=v.color;
        ctx.fillRect(x,y,1,1);
        ctx.fillStyle='rgba(25,43,35,'+Math.max(0,1.16-v.tone)+')';
        ctx.fillRect(x,y,1,1);
      }
      pixels=ctx.getImageData(0,0,w,h);
    } else ctx.putImageData(pixels,0,0);
    ctx.beginPath();
    ctx.arc((point[0]-a)/(b-a)*w,(1-point[1])*h,3,0,2*Math.PI);
    ctx.strokeStyle='white';ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle='#253932';ctx.lineWidth=1;ctx.stroke();
  }
  details.ontoggle=draw;
  let current;
  function show(state,c) {
    current={state,c};
    const v=sample(point);
    const phase=tr(v.name,english[v.phase]??v.phase);
    const structure=tr(({pearlite:'珠光体',tempered:'回火马氏体',martensite:'马氏体',ledeburite:'低温莱氏体',
      'proeutectoid-ferrite':'先共析铁素体','proeutectoid-cementite':'先共析渗碳体',
      'primary-cementite':'初生渗碳体','primary-austenite-products':'初生奥氏体的转变区'})[v.structure]??v.name,
      english[v.structure]??v.structure);
    caption.textContent=tr('现场材料场 · 只读剖面','Specimen · read-only section')+' · '+v.field;
    canvas.setAttribute('aria-label',tr('点选晶粒，读取现场相与组织','Pick a grain to inspect the specimen'));
    if(follow) {
      follow.textContent=tr('在三维视图定位','Locate in 3D');
      follow.disabled=c!==item.recipe.carbon;
    }
    const matches=state.phases.some(p=>p.id===v.phase);
    const comparison=c!==item.recipe.carbon ? tr('成分已改变，暂停对照。','Composition changed. Comparison paused.')
      : v.phase==='unresolved' || item.thermal.solidFraction===null ? tr('现场比例或局部相未定。','Local phase or solid fraction unknown.')
      : matches ? tr('样点平衡相中也有此相。','Also present among the possible equilibrium phases.')
      : tr('样点平衡相中无此相。','Absent from the selected equilibrium field.');
    desc.textContent=[v.grain??v.field,point.map(n=>number(n,4)).join(', '),phase===structure?phase:phase+' / '+structure,
      comparison,tr('按现场热历史取样，图像面积不能换算相比例。','Uses specimen history. Area does not measure phase fractions.')].join(' · ');
    desc.dataset.grain=v.grain??'';
    desc.dataset.phase=v.phase;
  }
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    point=[a+(b-a)*(e.clientX-r.left)/r.width,1-(e.clientY-r.top)/r.height,point[2]];
    draw();show(current.state,current.c);
  };
  show.setItem=next=>{item=next;sample=createSampler(next);pixels=null;draw()};
  show.locate=id=>{
    for(let y=0;y<52;y++)for(let x=0;x<96;x++) {
      const pos=[a+(b-a)*(x+.5)/96,1-(y+.5)/52,point[2]];
      if(sample(pos).phase!==id)continue;
      point=pos;details.open=true;draw();show(current.state,current.c);return;
    }
    details.open=true;desc.textContent=tr('当前剖面未见所选相','No selected phase in this section');
  };
  return show;
}

// A compact editable reading also lets the user enter very small carbon
// contents that are difficult to reach with a full-scale touch slider.
function axisControl(parent,label,unit,min,max,step,change) {
  const row=element(parent,'div',label,'pg-slider');
  const meter=element(row,'span');
  const field=element(meter,'input');
  Object.assign(field,{type:'number',min,max,step:'any',inputMode:'decimal'});
  meter.append(' '+unit);
  const input=element(row,'input');
  Object.assign(input,{type:'range',min,max,step});
  input.oninput=()=>change(input.valueAsNumber);
  field.onchange=()=>{
    if (Number.isFinite(field.valueAsNumber) && field.validity.valid) change(field.valueAsNumber);
    else field.value=field.defaultValue;
  };
  field.onkeydown=e=>{if(e.key==='Enter') field.blur()};
  return {
    label(name) {
      input.setAttribute('aria-label',name);
      field.setAttribute('aria-label',name+' · '+unit);
    },
    update(v) {
      input.value=v;
      field.defaultValue=number(v,6);
      if (field!==field.ownerDocument.activeElement) field.value=field.defaultValue;
    },
  };
}

export function phaseFigure(host,item,coordinate,onProbe,saved) {
  const doc=host.ownerDocument, win=doc.defaultView;
  host.dataset.localized='';
  const tr=(zh,en)=>pair(zh,en,zh.length<12);
  const specimen=specimenFor(item);
  let c=saved?.c??specimen?.recipe.carbon??CONST.C_EUTECTOID;
  let t=saved?.t??specimen?.thermal.temperature??CONST.T_EUTECTOID;
  let path, pathC, frame=0, last, holdUntil=0;
  const bar=element(host,'div','','pd-bar');
  const reset=button(bar,'',()=>chart.draw(views.full));
  const preset=element(bar,'select');
  const minus=button(bar,'−',()=>chart.zoom(.65)), plus=button(bar,'+',()=>chart.zoom(1.55));
  const locate=specimen && button(bar,'',()=>{
    track.reset();probe.setItem(specimen);selectPoint(specimen.recipe.carbon,specimen.thermal.temperature);
  });
  const lang=button(bar,'',()=>setLanguage(mode==='en'?'zh':'en'));
  const graph=element(host,'div','','pg-plot pd-plot');
  let locked=saved?.locked;
  const chart=mountChart(graph,'Fe–Fe₃C',selectPoint,view=>{
    preset.value=Object.keys(views).find(k=>views[k]===view)??'custom';
  },hit=>reader.preview(hit));
  preset.onchange=()=>chart.draw(views[preset.value]);
  const controls=element(host,'div','','pd-actions');
  const buttons=reactions.map(r=>button(controls,'',()=>selectPoint(r.carbon,r.temperature)));
  const down=button(controls,'',()=>trial(c,Math.max(CONST.MIN_T,t-1)));
  const up=button(controls,'',()=>trial(c,Math.min(CONST.MAX_T,t+1)));
  const play=button(controls,'',toggle);
  const sliders=element(host,'div','','pd-sliders');
  const carbon=axisControl(sliders,'C','wt% C',0,CONST.MAX_C,.001,v=>trial(v,t));
  const temp=axisControl(sliders,'T','°C',CONST.MIN_T,CONST.MAX_T,1,v=>trial(c,v));
  sliders.addEventListener('focusin',stop);
  const result=element(host,'p','','pg-readout');
  result.setAttribute('role','status');
  const detail=element(host,'div','','pd-detail');
  const lesson=mapLesson(host,graph,selectPoint);
  const reader=phaseReader(host,graph,chart,trial,selectPoint,()=>{locked=null;update()});
  const probe=specimen && fieldProbe(host,specimen,coordinate,tr,onProbe);
  const track=specimen && historyTrack(host,()=>specimen,frame=>{
    probe.setItem(frame);selectPoint(frame.recipe.carbon,frame.thermal.temperature);
  });
  const journey=element(host,'div','','pd-path');
  const slow=element(host,'div','','pd-slow');
  const atlas=element(host,'div','','pg-links');
  const note=element(host,'figcaption');
  function localize() {
    host.lang=mode==='en'?'en':'zh-CN';
    previousRegion=pathC=undefined;
    lang.textContent=mode==='en'?'中文':'EN';
    reset.textContent=tr('全图','Reset');
    if (locate) locate.textContent=tr('定位现场','Specimen');
    minus.setAttribute('aria-label',tr('缩小','Zoom out'));
    plus.setAttribute('aria-label',tr('放大','Zoom in'));
    preset.setAttribute('aria-label',tr('局部视图','Local view'));
    const prev=preset.value;
    preset.replaceChildren();
    for (const [key,name] of Object.entries({full:tr('局部视图','Local view'),steel:tr('钢与共析','Steel'),ferrite:tr('铁素体','Ferrite'),
      peritectic:tr('包晶区','Peritectic'),eutectic:tr('共晶与高碳','Eutectic'),custom:tr('自定视图','Custom')})) {
      const opt=element(preset,'option',name);
      opt.value=key;opt.disabled=key==='custom';
    }
    preset.value=prev||'full';
    graph.firstChild.setAttribute('aria-label',tr('铁碳亚稳相图，点图或用滑块选样','Fe–Fe₃C phase diagram. Pick a point or use the sliders.'));
    reactions.forEach((r,i)=>buttons[i].textContent=tr(r.name,english[r.id]));
    down.textContent=tr('低 1 °C','−1 °C'); up.textContent=tr('高 1 °C','+1 °C');
    carbon.label(tr('碳质量百分比','Carbon wt%'));
    temp.label(tr('样点温度','Sample temperature'));
    note.textContent=tr('虚线 CD 采用 1252 °C 亚稳估值。冷却播放只沿温度轴移动，无时间标定，不预测淬火、CCT 或体积分数。',
      'Dashed CD uses an estimated metastable endpoint of 1252 °C. Playback follows temperature only. No time calibration, CCT, quenching or volume predictions.')+
      ' · '+CONST.DATASET;
    playLabel();
  }
  function playLabel() {
    result.setAttribute('aria-live',frame?'off':'polite');
    play.textContent=frame ? tr('暂停','Pause') : tr('连续冷却','Cool');
    play.setAttribute('aria-pressed',String(!!frame));
  }
  function stop() {
    win.cancelAnimationFrame(frame);frame=0;playLabel();
  }
  function toggle() {
    if (frame) return stop();
    locked=null;
    if (t===CONST.MIN_T) t=CONST.MAX_T;
    last=win.performance.now();holdUntil=0;
    frame=win.requestAnimationFrame(advance);
    chart.reveal(c,t);playLabel();update();
  }
  function advance(now) {
    const step=Math.min(50,now-last)*.14;
    last=now;
    if (now>=holdUntil) {
      const crossing=path.find(p=>p.temperature<t && p.temperature>=t-step);
      t=crossing?.temperature??Math.max(CONST.MIN_T,t-step);
      if (crossing) holdUntil=now+(crossing.state.invariant?800:260);
      chart.reveal(c,t);update();
    }
    if (t<=CONST.MIN_T) stop();
    else frame=win.requestAnimationFrame(advance);
  }
  function trial(nextC,nextT) {
    stop(); c=nextC; t=nextT;chart.reveal(c,t);update();
  }
  function selectPoint(nextC,nextT,item,hits=[],overlay=null) {
    locked=item&&!graph.classList.contains('pd-clean')?{item,at:[nextC,nextT],hits,overlay}:null;
    trial(nextC,nextT);
  }
  let previousRegion;
  function update() {
    const state=equilibrium(c,t);
    carbon.update(c);
    temp.update(t);
    down.disabled=t<=CONST.MIN_T;up.disabled=t>=CONST.MAX_T;
    chart.mark(c,t,state,specimen);
    result.dataset.region=state.regionId;
    result.dataset.carbon=c;
    result.dataset.temperature=t;
    const phaseNames=state.phases.map(p=>p.symbol+' '+tr(p.name,english[p.id])+(state.invariant?'':' '+pct(p.fraction)));
    result.textContent=tr('平衡相 · 质量分数　','Equilibrium · mass fractions  ')+phaseNames.join('  /  ')+
      (state.invariant?tr('　未定，需反应进度',' · indeterminate without reaction progress'):'');
    const reaction=reactions.find(r=>Math.abs(t-r.temperature)<=1 && c>reactionEnds(r)[0].carbon && c<reactionEnds(r).at(-1).carbon);
    let text='';
    if (state.tieLine) {
      const [a,b]=state.phases;
      const x=precisions(a.carbon), y=precisions(b.carbon);
      text=tr('系线','Tie line')+' · '+a.symbol+' '+x+' ↔ '+b.symbol+' '+y+' wt% C · '+
        'w('+b.symbol+') = ('+precisions(c)+' − '+x+') / ('+y+' − '+x+') ≈ '+pct(b.fraction);
    }
    if (reaction) text+=(text?'\n':'')+tr(reaction.name,english[reaction.id])+' · '+reaction.temperature+' °C · '+reaction.equation+' · '+
      reactionEnds(reaction).map(p=>PHASES[p.id].symbol+' '+p.carbon).join(' / ')+' wt% C';
    if (state.regionId==='cementite-melting') text=tr('Fe₃C 亚稳同成分熔化估值','Estimated congruent melting of metastable Fe₃C');
    detail.textContent=text;
    reader.update(locked);
    lesson.update(c,t,state,locked?.at[0]===c&&locked.at[1]===t?locked.item:null);
    probe?.(state,c);
    if (pathC!==c || journey.lang!==host.lang) {
      path=coolingPath(c);pathC=c;
      journey.lang=host.lang;
      journey.replaceChildren();
      element(journey,'span',tr('定成分冷却 · 点击转折温度','Fixed composition · select a crossing'));
      for (const {temperature,below} of path) {
        button(journey,number(temperature,2)+'°',()=>selectPoint(c,temperature));
        if (below) element(journey,'span',symbols(below));
      }
      const ideal=slowCooled(c);
      slow.textContent=tr('理想缓冷组织 · 727 °C 刚下方　','Slow-cooled constituents just below 727 °C · ')+
        (ideal.supported?ideal.constituents.map(p=>tr(p.name,english[p.id])+' '+pct(p.fraction)).join(' / ')+tr('（质量）',' by mass')
          :tr('白口铸铁路径含转变莱氏体，组织比例未定量。','White iron path with transformed ledeburite. Constituent fractions unknown.'));
    }
    if (previousRegion!==state.regionId || atlas.lang!==host.lang) {
      atlas.lang=host.lang;previousRegion=state.regionId;atlas.replaceChildren();
      for (const p of state.phases) {
        const a=element(atlas,'a',tr('观察'+p.name,'Inspect '+english[p.id]));
        if(probe)button(atlas,tr('按相定位','Locate phase')+' '+p.symbol,()=>probe.locate(p.id));
        a.dataset.chapter=chapters[p.id];a.href='#guide/'+a.dataset.chapter;
      }
    }
  }
  const hidden=()=>{if (doc.hidden) stop()};
  doc.addEventListener('visibilitychange',hidden);
  const refresh=()=>{localize();update()};
  doc.addEventListener('pearlite-language',refresh);
  refresh();
  if(saved){
    chart.draw(saved.view);
    reader.restore(saved.reader);
    lesson.restore(saved.lesson);
  }
  function dispose(){
    reader.dispose();lesson.dispose();track?.dispose();stop();
    doc.removeEventListener('pearlite-language',refresh);
    doc.removeEventListener('visibilitychange',hidden);
    chart.dispose();
  }
  // Retain only values and stable phase-map records for the current guide
  // session. Never resume a cooling timer or keep a detached figure alive.
  dispose.snapshot=()=>({c,t,locked,view:chart.view,reader:reader.snapshot(),lesson:lesson.snapshot()});
  return dispose;
}
