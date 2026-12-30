import {element,chapterLink,fmt,explain} from './lab-ui.js';
import {equilibrium} from './science.js';
import {modelLimit,name,warn,t} from './continuity-terms.js';
import {describeReading,describeService,metrics} from './continuity-report.js';
import {materialBudget,statusOf,stillFits} from './continuity-model.js';
import {stationAt,onDrawing,allowance} from './continuity-geometry.js';
import {diagram,legend,stationFrom} from './continuity-section.js';
import research from './continuity-research.json' with {type:'json'};

export function put(parent,tag,text='',css=''){
  const item=element(tag,text,css);parent.append(item);return item;
}
export function group(parent,key,title,opened=false){
  const d=put(parent,'details');
  d.dataset.ctPanel=key;d.open=opened;
  put(d,'summary',title);
  return d;
}
export function row(parent,label,value,metric){
  const line=put(parent,'div');
  put(line,'dt',label);
  const field=put(line,'dd',value);
  if(metric)field.dataset.ctValue=metric;
  return field;
}
export function table(parent,columns,rows,title){
  const area=put(parent,'div','','ct-scroll');
  area.tabIndex=0;area.setAttribute('role','region');area.setAttribute('aria-label',title);
  const grid=put(area,'table'),header=put(put(grid,'thead'),'tr');
  for(const label of columns)put(header,'th',label).scope='col';
  const body=put(grid,'tbody');
  for(const values of rows){
    const line=put(body,'tr');
    values.forEach((v,i)=>put(line,i?'td':'th',v));
  }
}
export function specimen(host,item,state,station,selectStation){
  host.replaceChildren();
  const g=state?.geometry,p=state?.plan;
  const drawing=put(host,'div','','ct-section');
  drawing.innerHTML=diagram(item,state,station);
  if(g&&g.d0&&selectStation){
    const svg=drawing.querySelector('svg');
    svg.classList.add('ct-probe');
    svg.onclick=e=>{
      const rect=svg.getBoundingClientRect();
      selectStation(stationFrom(g,(e.clientX-rect.left)/rect.width));
    };
  }
  const material=state?name(item.recipe.id):'';
  const carbon=item.recipe.carbon==null?'':fmt(item.recipe.carbon)+' wt% C';
  put(host,'small',[material,carbon,legend(state)].filter(Boolean).join(' · '),'ct-caption');
  const dl=put(host,'dl','','ct-grid ct-stockdata');
  const {grams,density}=materialBudget(item);
  row(dl,name('mass'),fmt(grams,4)+' g','mass');
  row(dl,name('volume'),fmt(grams/density,4)+' cm³','volume');
  if(state){
    row(dl,name('chips'),fmt(state.frames.at(-1).scrap,4)+' g','scrap');
    row(dl,name('surface'),name(state.surface));
    row(dl,name('target'),fmt(p.basic)+' mm ± '+p.limit+' µm','nominal');
    row(dl,name('actual')+' · '+station+'%',g.d0?fmt(stationAt(g,station),5)+' mm':'—','actual');
    row(dl,t('左端 → 右端','Left → right'),g.d0?fmt(g.d0,5)+' → '+fmt(g.d1,5)+' mm':'—');
    row(dl,name('allowance'),fmt(allowance(g,p),5)+' mm');
    if(p.kind==='gear')row(dl,t('等效直径','Pitch diameter'),p.module+' × '+p.teeth+' = '+p.module*p.teeth+' mm');
    if(g.land)row(dl,t('轴肩段长','Shoulder length'),g.land+' mm');
    if(g.kind==='hole')row(dl,t('外形高 × 宽','Outside H × W'),fmt(g.height)+' × '+fmt(g.width)+' mm');
  }
  row(dl,name('structure'),name(item.thermal.structure),'structure');
  row(dl,t('冷作指数','Cold work index'),fmt(item.thermal.coldWork));
}
const showVerdict=(host,pass,label)=>{
  const output=put(host,'strong',label,'ct-verdict');
  output.dataset.ctVerdict=pass?'pass':'fail';
};
export function outcome(host,state,scene){
  if(!state)return;
  const {fit,service,inspection:r,geometry:g,plan}=state,latest=state.frames.at(-1);
  if(fit){
    const current=stillFits(scene,fit);
    const result=service??fit;
    showVerdict(host,current&&result.pass,(service?name('service'):name('assemble'))+
      ' · '+fit.mate.id+' · '+(current?name(result.pass?'pass':'fail'):name('stale')));
    if(!current)put(host,'p',warn('changed'),'ct-alert');
    const dl=put(host,'dl','','ct-grid');
    for(const [key,label,unit] of metrics)if(key in result)
      row(dl,name(label),result[key]==null?'—':fmt(result[key],4)+' '+unit,key);
    if(service)row(dl,name('contact'),name(service.contact));
    for(const key of result.problems)put(host,'p',warn(key),'ct-alert');
    if(latest.diagnosis){
      put(host,'strong',name('cause')+' · '+(latest.diagnosis.causes.length?
        t('从本次工序核查','Check these steps'):t('未触发阈值，不能排除其他失效','No threshold crossed. Other failures remain possible.')));
      put(host,'p',name('finish')+' #'+(latest.diagnosis.cut??'—')+' · '+name('measure')+' #'+(latest.diagnosis.inspection??'—')+
        ' · '+name('assembly')+' '+fit.mate.id);
    }
  }else if(r){
    showVerdict(host,r.pass&&onDrawing(g,plan),name('reading')+' · '+name(r.pass?'pass':'fail')+' / '+
      name(onDrawing(g,plan)?'onDrawing':'offDrawing'));
    const dl=put(host,'dl','','ct-grid');
    row(dl,name('measured')+' · '+r.temperature+' °C',fmt(r.actual,6)+' mm','measured');
    if(r.indications){
      row(dl,name('toolStep'),fmt(r.step*1000)+' µm','resolution');
      row(dl,name('reading')+' · '+t('平均','Mean'),fmt(r.indicated,6)+' mm','indicated');
      row(dl,name('error'),fmt(r.error,4)+' µm','error');
      row(dl,name('corrected'),fmt(r.corrected,6)+' mm','corrected');
      row(dl,name('u'),r.uc===null?'—':fmt(r.uc,4)+' µm','uc');
      put(host,'small',name(r.tool)+' · '+r.indications.map(x=>fmt(x,5)).join(' / ')+' mm'+
        (r.tool==='dial'?t('，相对图纸的偏差',' relative to nominal'):''));
      put(host,'small','uA '+fmt(r.uA)+' · uB '+fmt(r.uB)+' · uT '+fmt(r.uT)+' µm · #'+r.seed);
      if(r.uc===null)put(host,'small',t('只有一次读数。请增加重复次数以估算 A 类分量。','Increase repeats to estimate the Type A component.'));
    }else row(dl,name(r.tool),'GO '+(r.go?'✓':'×')+' · NO-GO '+(r.noGo?'✓':'×'));
    if(r.pass!==onDrawing(g,plan))put(host,'p',t('局部示值与全段几何结论不同。复查两端、分辨率与零偏。',
      'The local result differs from the full section. Check both ends, resolution and zero bias.'),'ct-alert');
  }else{
    const invalid=state.measurements.filter(x=>x.invalidatedAt).length;
    if(invalid)put(host,'p',name('stale')+' × '+invalid+' · '+t('已保留历史读数，请重新测量。','Earlier readings retained. Measure again.'),'ct-alert');
    if(latest.op==='finish')showVerdict(host,latest.inTolerance,name(latest.inTolerance?'onDrawing':'offDrawing'));
    if(latest.peak)put(host,'strong',name(latest.op)+' · '+latest.peak+' °C → '+latest.temperature+' °C · '+name(latest.structure));
  }
}
export function trace(host,item,state){
  const d=group(host,'material',t('材料、热历史与切屑去向','Material, thermal history and chips'));
  const dl=put(d,'dl','','ct-grid');
  const {grams,density,elements}=materialBudget(item);
  row(dl,name('lineage'),[...(item.lineage??(item.origin?[item.origin]:[])),item.id].join(' → '));
  row(dl,t('组织场','Microstructure field'),item.micro.owner+'@'+item.micro.generation);
  row(dl,t('基准密度','Density'),density+' g/cm³');
  row(dl,t('温度','Temperature'),item.thermal.temperature+' °C');
  if(elements){
    row(dl,'Fe',fmt(elements.iron,6)+' g');row(dl,'C',fmt(elements.carbon,6)+' g');
    const eq=equilibrium(item.recipe.carbon,item.thermal.temperature);
    if(eq.supported)row(dl,t('平衡参考，非淬火实测','Equilibrium reference only'),
      eq.phases.map(x=>x.symbol+' '+(x.fraction==null?'—':fmt(100*x.fraction)+'%')).join(' / '));
  }
  if(state){
    const lost=state.frames.at(-1).scrap;
    put(d,'p',fmt(state.initial.grams,6)+' g = '+fmt(grams,6)+' g + '+fmt(lost,6)+' g · '+
      t('切屑独立记账，未作为新毛坯加入台面。','Chips are tracked separately from stock on the bench.'));
    for(const c of state.chips)put(d,'small','#'+c.step+' · '+fmt(c.grams,6)+' g'+
      (c.elements?' · Fe '+fmt(c.elements.iron,6)+' g · C '+fmt(c.elements.carbon,6)+' g':''));
    const original=item.fabrication.source;
    put(d,'small',t('成形前的外包络与压痕数量','Initial envelope and imprint count')+' · '+
      original.size.map(v=>fmt(v*10)).join(' × ')+' mm · '+original.marks.length);
  }
  if(item.provenance)for(const source of item.provenance.sources)put(d,'small',source.item+' · '+source.field+' · '+fmt(source.mass,6)+' g');
  put(d,'p',t('最近的热历史按示意步记录。平衡比例不代表淬火后的实际组织。',
    'Recent thermal history uses illustrative steps. Equilibrium fractions do not describe the quenched state.'));
  const range=put(d,'input');range.type='range';range.min=0;
  const h=item.thermal.history;
  range.max=Math.max(0,h.length-1);range.value=range.max;range.setAttribute('aria-label',t('热历史','Thermal history'));
  const indicator=put(d,'output');
  range.oninput=()=>{
    const point=h[+range.value];
    indicator.textContent=point?'#'+point.t+' · '+fmt(point.T)+' °C · '+name(point.structure):'—';
  };
  range.oninput();
  d.append(chapterLink('grains','追问组织与强化','Explore grains and strengthening'),
    chapterLink('diffusion','追问扩散与渗碳','Explore diffusion and carburising'));
}
export function results(host,state,other){
  const compare=other?statusOf(other):null;
  if(compare){
    const labels=[name('actual')+' / mm',name('mass')+' / g',name('chips')+' / g',name('structure'),
      name('clearance')+' / µm',name('running')+' / µm',name('tau')+' / MPa',name('power')+' / W',name('result')];
    const vals=x=>[fmt(stationAt(x.geometry,50)),fmt(x.grams),fmt(x.frames.at(-1).scrap),name(x.part.thermal.structure),
      fmt(x.fit?.coldGap),fmt(x.service?.hotGap),fmt(x.service?.tau),fmt(x.service?.power),
      (x.service??x.fit)?.problems.map(warn).join(' ')||((x.service??x.fit)?.pass?name('pass'):'—')];
    const a=vals(compare),b=vals(state);
    table(host,[t('比较','Compare'),other.id,state.part.id],labels.map((label,i)=>[label,a[i],b[i]]),t('两条工艺路线','Routes compared'));
  }
  const attempts=state.frames.filter(x=>x.fit||x.service);
  if(attempts.length)table(host,[name('step'),name('clearance')+' / µm',name('running')+' / µm',name('tau')+' / MPa',name('power')+' / W',name('result')],
    attempts.map(x=>['#'+x.step,fmt((x.fit??x.service).coldGap),fmt(x.service?.hotGap),fmt(x.service?.tau),fmt(x.service?.power),
      x.pass?name('pass'):x.problems.map(warn).join(' ')]),name('service'));
  const details=group(host,'all',name('history')+' · '+state.frames.length);
  const seq=put(details,'ol');
  for(const f of state.frames){
    const line=put(seq,'li',name(f.op)+' · '+fmt(f.grams,4)+' g · '+name(f.structure)+' · '+fmt(f.geometry.d0)+' → '+fmt(f.geometry.d1)+' mm');
    if(f.reading)put(line,'small',describeReading(f.reading));
    if(f.service||f.fit)put(line,'small',describeService(f.service??f.fit));
  }
}
function substitution(key,state){
  if(!state)return t('选择毛坯并成形后可复算。','Form a blank to reproduce the calculation.');
  const {geometry:g,frames,fit,service:s,inspection:r}=state;
  const f=frames.findLast(x=>x.service)?.input;
  const empty=t('尚无该工序的本件读数。','No reading for this operation yet.');
  switch(key){
    case 'ct-volume':{
      const shape=g.outer?'Ø '+fmt(g.outer):g.width?'W '+fmt(g.width)+' · H '+fmt(g.height??g.box[1]):
        g.land?'Ø '+fmt(g.shoulder)+' × '+g.land:'';
      return 'L '+g.length+' · d₀ '+fmt(g.d0)+' · d₁ '+fmt(g.d1)+' · '+shape+' mm → '+fmt(g.volume,4)+' mm³';
    }
    case 'ct-mass':return fmt(state.density)+' g/cm³ × '+fmt(g.volume/1000,6)+' cm³ → '+fmt(state.grams,6)+' g';
    case 'ct-heat':return frames.filter(x=>x.peak).map(x=>name(x.op)+' · '+x.peak+' °C → '+name(x.structure)).join('\n')||empty;
    case 'ct-uncertainty':return r?.indications?describeReading(r)+' · α '+state.alpha+' µm/(m·K)':empty;
    case 'ct-gap':return fit?'Ø '+fmt(fit.bore)+' − Ø '+fmt(fit.diameter)+' mm → '+fmt(fit.coldGap)+' µm'+
      (s?'\nαᵦ '+fit.mate.alpha+' · αₛ '+state.alpha+' µm/(m·K) · ΔTᵦ '+(f.boreTemp-20)+' K · ΔTₛ '+(f.shaftTemp-20)+' K\n'+
        fmt(s.boreHot,7)+' − '+fmt(s.shaftHot,7)+' mm → '+fmt(s.hotGap,4)+' µm':''):empty;
    case 'ct-torsion':return s?'T '+f.torque+' N·m · d '+fmt(s.minD,6)+' mm → '+fmt(s.tau,4)+' MPa':empty;
    case 'ct-pressure':return s?.pressure!=null?f.load+' N / ('+fmt(s.boreHot,6)+' × '+
      fmt(fit.mate.length*(1+fit.mate.alpha*(f.boreTemp-20)*1e-6),6)+' mm²) → '+fmt(s.pressure,4)+' MPa':empty;
    case 'ct-loss':return s?.power!=null?'Ø '+fmt(s.shaftHot,6)+' mm · '+f.rpm+' rpm → '+fmt(s.velocity,6)+' m/s\n'+
      f.mu+' × '+f.load+' N × '+fmt(s.velocity,6)+' m/s → '+fmt(s.power,4)+' W':empty;
  }
}
export function reference(host,state){
  const section=group(host,'science',name('evidence'));
  put(section,'small',modelLimit());
  for(const r of research.outputs){
    const ref=research.sources.find(s=>s.id===r.refs[0]);
    const detail=explain({level:r.level,formula:r.formula,inputs:substitution(r.id,state),
      scope:t(...r.scope),source:ref.title+' · '+ref.chapter,href:ref.url,validation:t(...r.validation),
      repeat:t('从历史节点分支，改变单个输入并比较。','Branch from a recorded step and vary one input.')});
    detail.dataset.ctPanel=r.id;
    detail.querySelector('summary').prepend(t(...r.name)+' · ');
    for(const id of r.refs.slice(1)){
      const s=research.sources.find(x=>x.id===id);
      const link=put(detail,'a',s.title+' · '+s.chapter);
      link.href=s.url;link.target='_blank';link.rel='noopener noreferrer';
    }
    section.append(detail);
  }
}
