import {Workshop,freshScene} from './workshop.js';
import {specimens,describe} from './comparison.js';
import {notes} from './dossier.js';
import {label,pair} from './i18n.js';
import {tr,terms,mechanisms,dimensions,findings,reference,replay,makeReport,exportReport} from './dossier-report.js';
import {sourceEligible} from './engineering-input.js';
import {download} from './storage.js';
import {local} from './engineering-report.js';

function add(parent,tag,value='',css=''){
  const e=document.createElement(tag);
  if(css)e.className=css;
  e.textContent=value;
  parent.append(e);
  return e;
}
const group=parent=>add(parent,'div','','ds-actions');
function action(parent,key,fn,disabled=false){
  const b=add(parent,'button',tr(key));
  b.type='button';b.dataset.record=key;b.disabled=disabled;b.onclick=fn;
  return b;
}
function details(parent,text){
  const d=add(parent,'details');
  add(d,'summary',text);
  return d;
}
function line(dl,title,v){
  const row=add(dl,'div');
  add(row,'dt',title);add(row,'dd',v);
}
function choose(parent,key,options,current,fn){
  const wrapper=add(parent,'label',tr(key));
  const e=add(wrapper,'select');
  e.dataset.record=key;
  for(const [v,title] of options)e.add(new Option(title,v));
  e.value=current;
  e.onchange=()=>fn(e.value);
  return e;
}
function diagnose(ids){
  const container=document.createElement('div');
  container.className='ds-diagnosis';
  container.dataset.localized='';
  add(container,'small',tr('caution'));
  const keys=[...new Set(ids)];
  findings(keys).forEach(([name,...entries],i)=>{
    const detail=details(container,name);
    const dl=add(detail,'dl','','ds-data');
    entries.forEach((v,j)=>line(dl,tr(dimensions[j]),v));
    const ref=reference(keys[i]);
    const link=add(detail,'a',ref.title);
    link.href=ref.url;link.target='_blank';link.rel='noopener noreferrer';
  });
  return container;
}
function session(desk){
  if(!desk.world){
    desk.local=true;
    desk.world=new Workshop({...freshScene(),items:[]});
  }
  return desk.world;
}
// A teaching design can never install its drawing dimensions, inspection
// readings or property estimates as measured attributes of an actual stock.
export function contextFor(desk,figure){
  const world=session(desk);
  const initial=desk.initial;
  const resume=desk.resume;
  desk.resume=null;
  function keep(run,commit){
    try{
      const source=run.params.material==='source'?initial:null;
      const input={id:run.id,params:run.params,time:run.time,source};
      if(commit){
        if(!source || !run.pass || !run.operations.length)return false;
        if(!confirm(source.id+' · '+run.operations.map(s=>terms(s.op)).join(' → ')+'\n\n'+tr('apply')))return false;
        input.operations=run.operations;
      }
      world.run(commit?'applyRoute':'archive',input);
      desk.current=world.scene.casebook.runs.at(-1).serial;
      if(commit){desk.initial=null;desk.onCommit?.()}
      return true;
    }catch(e){
      const status=add(figure,'output',tr('nochange')+' · '+label(e.message));
      status.setAttribute('role','alert');
      status.scrollIntoView({block:'nearest'});
      return false;
    }
  }
  return {initial,resume,diagnose,report:run=>keep(run,false),
    apply:initial&&!desk.local?run=>keep(run,true):null,compare:()=>desk.go('dossier')};
}
const mime={json:'application/json',csv:'text/csv',svg:'image/svg+xml',md:'text/markdown',html:'text/html'};
const decimal=(n,d=3)=>Number.isFinite(n)?String(+n.toFixed(d)):'—';
const text=p=>label(p.name||p.recipe?.name||p.id,true);
function specimenInfo(parent,entry){
  const p=entry.item,s=describe(entry);
  const dl=add(parent,'dl','','ds-data');
  const ids=[...(p.lineage??(p.origin?[p.origin]:[])),s.id];
  line(dl,tr('origin'),ids.join(' → ')+' · '+s.field);
  line(dl,tr('mass'),decimal(s.mass,5)+' g · '+s.size.map(x=>decimal(x)).join(' × ')+' cm · '+tr('balance'));
  if(p.fabrication){
    const {plan,steps,geometry:g}=p.fabrication;
    line(dl,pair('加工主尺寸','Manufactured size'),decimal(g.d0)+' → '+decimal(g.d1)+' mm');
    line(dl,pair('成形与加工','Manufacturing'),plan.kind+' · '+steps.length+' · '+decimal(g.volume/1000)+' cm³');
    add(parent,'small',pair('上方长、高、宽为碰撞包络。精确直径与检验见制造履历。',
      'The dimensions above are collision bounds. See the manufacturing log for diameters and inspection.'));
  }
  if(s.evidence==='measured'){
    line(dl,'MC-2-2',s.hold+' °C · '+s.seconds+' s · '+decimal(100*s.bainite)+' %');
    return;
  }
  line(dl,tr('composition'),[text(p),s.recipe.carbon==null?'':s.recipe.carbon+' wt% C',
    s.elements?'Fe '+decimal(s.elements.iron,6)+' g · C '+decimal(s.elements.carbon,6)+' g':''].filter(Boolean).join(' · '));
  line(dl,tr('temperature'),decimal(s.temperature,2)+' °C · '+s.constituents.map(c=>label(c.name,true)).join(' + '));
  line(dl,tr('equilibrium'),s.equilibrium?.map(x=>x.symbol+' '+(x.fraction==null?'—':decimal(x.fraction*100)+'%')).join(' · ')||'—');
  line(dl,tr('work'),s.work.map(x=>label(x,true)).join(' · ')+' · '+tr('estimate'));
  const src=details(parent,tr('source')+' · '+tr('recorded'));
  for(const q of s.sources)add(src,'p',q.id+' · '+q.field+' · '+decimal(q.grams,6)+' g');
  if(s.history.length){
    const d=details(parent,tr('timeline'));
    const slider=add(d,'input');
    slider.type='range';slider.min=0;slider.max=s.history.length-1;slider.value=slider.max;
    slider.setAttribute('aria-label',tr('timeline'));
    const v=add(d,'output');
    slider.oninput=()=>{
      const h=s.history[+slider.value];
      v.textContent='τ '+h.t+' · '+decimal(h.T,1)+' °C · '+h.structure;
    };
    slider.oninput();
  }
  const steps=add(details(parent,tr('history')+' · '+s.operations.length),'ol');
  for(const e of s.operations)add(steps,'li',label(e.action,true)+' '+label(e.detail,true));
}
function table(parent,runs){
  const wrap=add(parent,'div','','ds-scroll');
  wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',tr('compare'));
  const grid=add(wrap,'table');
  const header=add(add(grid,'thead'),'tr');
  add(header,'th',tr('metric')).scope='col';
  const body=add(grid,'tbody');
  for(const r of runs)add(header,'th','#'+r.serial+' · '+terms(r.id)).scope='col';
  const keys=new Set(['identity','phase','cost','time','weighted']);
  for(const r of runs)for(const key of Object.keys(r.results))keys.add(key);
  for(const key of keys){
    const row=add(body,'tr');
    add(row,'th',['identity','phase'].includes(key)?tr(key):local(key)).scope='row';
    for(const r of runs) {
      const v=r.results[key],u=r.units[key];
      const result=key==='identity'?r.initial.source??'trial-'+r.id+'-'+r.params.seed+'-r'+r.serial:
        key==='phase'?tr(r.pass?'pass':'fail'):v==null?'—':decimal(v,6)+(u&&u!=='1'?' '+u:'');
      add(row,'td',result);
    }
  }
}
function editor(host,record,desk,refresh,notify,branch){
  const world=desk.world;
  const saved=makeReport(record);
  const preview=add(host,'div','','ds-preview');
  const image=add(preview,'img');
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(saved.run.svg);
  image.alt=saved.run.title+' · σ–ε';
  const facts=add(preview,'section');
  add(facts,'h3',saved.run.title+' · '+saved.run.workpieceId);
  add(facts,'small',record.time+' · '+tr(record.committed?'commit':'trial'));
  add(facts,'p',saved.run.observations.join(' · '));
  const list=add(details(facts,tr('steps')),'ol');
  for(const step of saved.run.steps)add(list,'li',step.description);
  if(saved.run.failures.length)facts.append(diagnose(saved.run.failures));
  action(facts,'fork',()=>branch(record.source,{id:record.id,params:record.params}));
  const title=add(host,'h3',tr('writeup'));
  const fields=add(host,'div','','ds-fields');
  const getDraft=()=>desk.drafts.get(record)??record.memo;
  for(const key of notes){
    const l=add(fields,'label',tr(key));
    const field=add(l,key==='name'?'input':'textarea');
    field.maxLength=1200;field.name=key;field.value=getDraft()[key];
    field.oninput=()=>desk.drafts.set(record,{...getDraft(),[key]:field.value});
  }
  title.id='ds-notes';
  const actions=group(host);
  action(actions,'save',()=>{
    try{
      world.run('annotate',{serial:record.serial,memo:getDraft()});
      refresh();notify(tr(desk.local?'savedLocal':'saved'));
      host.querySelector('[data-record=save]')?.focus({preventScroll:true});
    }catch(e){notify(label(e.message))}
  });
  action(actions,'remove',()=>{
    if(confirm(tr('confirm'))){world.run('removeRecord',{serial:record.serial});refresh()}
  });
  add(host,'h3',tr('downloads'));
  const output=group(host);
  const file=fmt=>exportReport({...record,memo:getDraft()},fmt);
  for(const fmt of ['md','csv','json','html','svg']){
    const b=add(output,'button',fmt==='md'?'Markdown':fmt.toUpperCase());
    b.dataset.export=fmt;
    b.onclick=()=>download('Praxis-'+record.id+'-'+record.serial+'.'+fmt,new Blob([file(fmt)],{type:mime[fmt]+';charset=utf-8'}));
  }
  action(output,'print',()=>{
    const frame=add(host,'iframe');
    frame.title=tr('title');frame.className='ds-print';
    frame.onload=()=>{
      const win=frame.contentWindow;
      win.onafterprint=()=>frame.remove();
      win.print();
    };
    frame.srcdoc=file('html');
  });
  add(host,'small',tr('safety'));
}
export function mountDossier(host,desk){
  const world=session(desk);
  desk.drafts??=new WeakMap();
  host.classList.add('ds-workbench');host.dataset.localized='';
  let status;
  const notify=message=>{status.textContent=message;status.scrollIntoView({block:'nearest'})};
  function branch(source,resume=null){
    desk.initial=structuredClone(source);desk.resume=resume;desk.go('engineering');
  }
  function draw(){
    const {scene}=world;
    const entries=specimens(scene),runs=scene.casebook?.runs??[];
    const selected=entries.find(x=>x.key===desk.selected)??entries[0];
    host.replaceChildren();
    if(desk.local)add(host,'small',tr('desk'));
    const tools=group(host);
    const change=(cmd,params)=>{
      try{
        if(cmd==='undo'||cmd==='redo')world[cmd]();
        else world.run(cmd,params);
        desk.onCommit?.();draw();
      }catch(e){notify(label(e.message))}
    };
    if(selected){
      const p=selected.item;
      const options=entries.map(e=>[e.key,(e.index==null?'':'◆ '+(e.index+1)+' · ')+e.root.id+' · '+text(e.item)]);
      choose(tools,'workpiece',options,selected.key,key=>{desk.selected=key;draw()});
      choose(tools,'previous',[['',tr('none')],...options.filter(([id])=>id!==selected.key)],desk.other??'',key=>{desk.other=key;draw()});
      if(selected.index==null)action(tools,'pin',()=>change('checkpoint',{id:selected.key}));
      else action(tools,'removePin',()=>{desk.selected=selected.root.id;change('unpin',{index:selected.index})});
      const grid=add(host,'div','','ds-pair');
      specimenInfo(add(grid,'section'),selected);
      const other=entries.find(e=>e.key===desk.other&&e!==selected);
      if(other)specimenInfo(add(grid,'section'),other);
      add(host,'small',tr('field')+' '+tr('unmeasured'));
      const linked=runs.filter(r=>r.source?.id===p.id||p.lineage?.includes(r.source?.id));
      if(linked.length)add(host,'p',tr('records')+' · '+linked.map(r=>'#'+r.serial).join(', '));
    }
    const bar=group(host);
    if(selected){
      const ok=sourceEligible(selected.item);
      action(bar,'clone',()=>branch(selected.item),!ok);
      if(selected.index==null&&selected.item.kind==='stock'&&!selected.item.stored&&selected.item.thermal){
        const link=add(bar,'a',pair('从毛坯到装配','From stock to assembly'));
        link.dataset.chapter='continuity';
        link.href='#guide/continuity';
        link.addEventListener('click',()=>{desk.selected=selected.item.id});
      }
      if(!selected.item.fabrication)add(host,'small',tr(ok?'note':'unsupported'));
    }
    action(bar,'blank',()=>branch(null));
    action(bar,'undo',()=>change('undo'),!world.previous);
    action(bar,'redo',()=>change('redo'),!world.future.length);
    add(host,'h3',tr('compare'));
    add(host,'small',tr('reveal'));
    status=add(host,'output');status.setAttribute('role','status');
    if(!runs.length)add(host,'p',tr('empty'));
    else{
      const r=runs.find(r=>r.serial===desk.current)??runs.at(-1);
      choose(host,'pick',runs.map(x=>[x.serial,'#'+x.serial+' · '+(x.memo.name||terms(x.id))]),r.serial,
        v=>{desk.current=Number(v);draw()});
      table(host,runs.map(x=>({...replay(x),serial:x.serial})));
      editor(host,r,desk,draw,notify,branch);
    }
    details(host,tr('all')).append(diagnose(mechanisms));
  }
  draw();
  document.addEventListener('pearlite-language',draw);
  return ()=>document.removeEventListener('pearlite-language',draw);
}
