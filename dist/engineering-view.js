import {mountLab} from './lab-kit.js';
import {button,control,element,select} from './guide-plot.js';
import {plans,defaults,controls,sourceEligible,simulate,objectives} from './engineering.js';
import {local,modelNotes,processLabel,reportRun} from './engineering-report.js';
import {section,chart,plotData,plotScale,plotFraction,probePoint} from './engineering-figures.js';
import {modelProbe} from './chart-probe.js';

const sheetURL=new URL('./engineering.css',import.meta.url).href;
const aims={shaft:'aimShaft',gear:'aimGear',bearing:'aimBearing',base:'aimBase'};
const card=(parent,cls='')=>element(parent,'div','',cls);
const text=(parent,s)=>element(parent,'p',s);
const row=parent=>card(parent,'eng-row');
const choices=keys=>keys.map(key=>[key,local(key)]);
const round=(v,d=3)=>v==null?'—':Math.abs(v)>0&&Math.abs(v)<10**-d?v.toExponential(2):String(+v.toFixed(d));
const value=(r,key,source=r.results)=>{
  const unit=r.units[key]??'';
  return round(source[key],key==='yieldStrain'?5:3)+(unit&&unit!=='1'?' '+unit:'');
};
function tool(parent,key,run){
  const b=button(parent,local(key),run);
  b.dataset.action=key;
  return b;
}
function show(parent,entries){
  const list=element(parent,'dl','','eng-data');
  for(const [label,item] of entries){
    const cell=card(list);
    element(cell,'dt',label);
    element(cell,'dd',item);
  }
  return list;
}
const samples=[];
function comparison(host,run,load){
  host.replaceChildren();
  const others=samples.filter(record=>record.id===run.id);
  if(!others.length)return;
  element(host,'h3',local('samples'));
  text(host,local('sameCase')+' '+local('restoreNote'));
  const keys=[...plans[run.id].compare,'cost','time','weighted'];
  const viewport=card(host,'eng-scroll');
  viewport.tabIndex=0;viewport.setAttribute('role','region');viewport.setAttribute('aria-label',local('samples'));
  const table=element(viewport,'table');
  const header=element(element(table,'thead'),'tr');
  for(const key of ['caseLabel',...keys,'proof']){
    const th=element(header,'th',local(key,run.id));th.scope='col';
  }
  const body=element(table,'tbody');
  for(const r of [run,...others.slice().reverse()]){
    const tr=element(body,'tr'),th=element(tr,'th');
    th.scope='row';
    if(r===run)th.textContent=local('thisRun');
    else{
      const b=button(th,local('loadSample')+' '+(samples.indexOf(r)+1),()=>load(r.params));
      b.disabled=!!r.initial.source&&r.initial.source!==run.initial.source;
    }
    for(const key of keys){
      const weighted=objectives(r.state.cost,r.state.time,run.params.costWeight);
      element(tr,'td',key==='weighted'?round(weighted,2):value(r,key));
    }
    element(tr,'td',local(r.pass?'verified':'failed'));
  }
}
function attachPlot(host,run,kind,at,onChange){
  const data=plotData(run,kind);
  const title=local(kind);
  const graph=card(host,'eng-chart'),output=card(host,'eng-probe');
  const cursor=control(host,local('plotX'),0,1000,1,Math.round(at*1000),v=>probe(v/1000));
  cursor.input.name='plotX';
  graph.innerHTML=chart(data,title,at);
  const svg=graph.firstElementChild,scale=plotScale(data);
  const line=svg.querySelector('.eng-reading line'),marker=svg.querySelector('.eng-reading circle');
  const yLabel={curve:'σ',path:'T',sn:'D'}[kind],unit={curve:' MPa',path:' °C',sn:''}[kind];
  const reading=({x,y})=>data.x+' = '+round(x,5)+'   ·   '+yLabel+' = '+round(y)+unit;
  const clear=modelProbe(svg,marker,x=>{
    const value=Math.round(1000*Math.max(0,Math.min(1,plotFraction(x))))/1000;
    const sample=probePoint(data,value);
    return {x:scale.x(sample.x),y:scale.y(sample.y),text:reading(sample),value};
  },probe);
  function probe(fraction){
    clear();
    const u=Math.max(0,Math.min(1,fraction));
    const {x,y,j}=probePoint(data,u);
    marker.setAttribute('cx',scale.x(x));
    marker.setAttribute('cy',scale.y(y));
    line.setAttribute('x1',scale.x(x));
    line.setAttribute('x2',scale.x(x));
    const description=kind==='curve'?(u===1?'rupture':j===1?'elastic':j===2?'plastic':'necking'):kind==='path'?'schedule':'snScope';
    const measurement=reading({x,y});
    const detail=local(description);
    if(output.textContent!==detail)output.textContent=detail;
    cursor.update(Math.round(1000*u),measurement);
    cursor.input.setAttribute('aria-valuetext',measurement+' · '+output.textContent);
    onChange(u);
  }
  probe(at);
}
function references(host,id){
  const {refs,formulas,limitations}=modelNotes(id);
  const details=element(host,'details');
  element(details,'summary',local('theory'));
  const math=element(details,'ul','','eng-formulas');
  for(const formula of formulas)element(math,'li',formula);
  const notes=element(details,'ul');
  for(const s of limitations)element(notes,'li',s);
  element(details,'h3',local('sourceList'));
  for(const ref of refs){
    const link=element(details,'a',ref.title+' · '+ref.authors.join(', ')+(ref.year?' ('+ref.year+')':''));
    Object.assign(link,{href:ref.url,target:'_blank',rel:'noopener noreferrer'});
  }
}

export function mountEngineering(host,ctx={}){
  const doc=host.ownerDocument;
  if(![...doc.querySelectorAll('link[rel=stylesheet]')].some(l=>l.href===sheetURL)){
    const css=doc.createElement('link');css.rel='stylesheet';css.href=sheetURL;doc.head.append(css);
  }
  host.classList.add('eng-lab');
  const original=ctx.initial?structuredClone(ctx.initial):null;
  let id=ctx.resume?.id??'shaft',p=structuredClone(ctx.resume?.params??defaults(id,original));
  let index=p.route.length,group='stock',insert=plans[id].ops[0],chartType='curve',cursor=.5;
  let timer=null,transferred=false;
  const previous=[],future=[];
  const remember=()=>{
    previous.push(structuredClone(p));if(previous.length>32)previous.shift();
    future.length=0;
  };
  const stop=()=>{clearInterval(timer);timer=null};
  function render(refresh){
    stop();
    let run;
    const all=controls(id,original);
    const top=row(host);
    const caseSelect=select(top,local('caseLabel'),choices(Object.keys(plans)),id,v=>{
      id=v;group='stock';insert=plans[id].ops[0];chartType='curve';cursor=.5;
      previous.length=future.length=0;
      reset(defaults(id,original));
    });
    caseSelect.id='engineering-case';
    const undo=tool(top,'undo',()=>{future.push(p);reset(previous.pop())});
    const redo=tool(top,'redo',()=>{previous.push(p);reset(future.pop())});
    tool(top,'reset',()=>{remember();reset(defaults(id,original))});
    function reset(params){
      p=structuredClone(params);index=p.route.length;refresh();
    }
    const warning=element(host,'p',local(aims[id]),'eng-aim');
    if(original&&!sourceEligible(original))warning.append(' '+local('incompatible'));
    const tag=card(host,'eng-tag');tag.setAttribute('role','status');tag.id='engineering-verdict';
    const workspace=card(host,'eng-workspace');
    const left=card(workspace,'eng-drawing');
    const illustration=card(left,'eng-image'),caption=element(left,'figcaption',local('sketch'));
    const stateSummary=card(left,'eng-values');
    const right=card(workspace,'eng-inputs');
    const groupSelect=select(right,local('edit'),choices(Object.keys(all)),group,v=>{
      group=v;
      if(['thermal','fatigue','tension'].includes(group))chartType=group==='thermal'?'path':group==='fatigue'?'sn':'curve';
      refresh();
    });
    groupSelect.id='engineering-group';
    const form=card(right,'eng-fields');
    for(const [key,spec] of Object.entries(all[group])){
      if((key==='carbon'&&p.material!=='custom')||(key==='condition'&&p.material==='source')||
        (key==='depth'&&!['carburise','induction'].includes(p.cycle)))continue;
      const label=local(key,id);
      if(spec.options){
        const c=select(form,label,choices(spec.options),p[key],v=>{
          stop();remember();p[key]=v;index=p.route.length;
          if(key==='material'||key==='cycle')refresh();else update();
        });
        c.id='eng-'+key;c.name=key;
      }else{
        let dragging=false;
        const range=control(form,label,spec.min,spec.max,spec.step,p[key],v=>{
          stop();
          if(!dragging){remember();dragging=true}
          p[key]=v;index=p.route.length;display();update();
        });
        range.input.name=key;range.input.id='eng-'+key;
        range.input.onchange=()=>{dragging=false};
        function display(){
          const unit=spec.unit?' '+spec.unit:'';
          range.update(p[key],p[key]+unit);
          range.input.setAttribute('aria-valuetext',p[key]+unit);
        }
        display();
      }
    }
    const scope=card(right,'eng-scope');
    const scopeLabel=local(['tension','indentation','fatigue'].includes(group)?'testScope':group==='thermal'?'heatScope':group==='loading'?'costScope':group==='foundry'?'baseScope':group==='cutting'?'resultNote':'auto');
    if(group==='thermal'){
      scope.id='eng-heat-note';
      for(const field of form.querySelectorAll('#eng-peakT,#eng-hold'))field.setAttribute('aria-describedby',scope.id);
    }else scope.textContent=scopeLabel;
    const nav=card(host,'eng-nav');
    const stepChooser=row(nav);
    const step=select(stepChooser,local('stage'),[],index,v=>seek(Number(v)));
    step.id='engineering-stage';
    const back=tool(stepChooser,'back',()=>seek(index-1));
    const next=tool(stepChooser,'next',()=>seek(index+1));
    const play=tool(stepChooser,'replay',()=>{
      if(timer){stop();stage();return}
      index=0;stage();
      timer=setInterval(()=>{
        index++;
        if(index>=p.route.length)stop();
        stage();
      },1250);
      play.textContent=local('stop');
    });
    const last=tool(stepChooser,'final',()=>seek(p.route.length));
    const timeline=card(nav,'eng-route');
    timeline.setAttribute('role','group');timeline.setAttribute('aria-label',local('route'));
    const stepText=card(nav,'eng-description');
    function seek(i){stop();index=Math.min(p.route.length,Math.max(0,i));stage()}
    function arrange(fn){stop();remember();fn();update(true)}
    function move(delta){
      arrange(()=>{const [op]=p.route.splice(index-1,1);index+=delta;p.route.splice(index-1,0,op)});
    }
    const edit=row(nav);
    const up=tool(edit,'left',()=>move(-1)),down=tool(edit,'right',()=>move(1));
    const remove=tool(edit,'remove',()=>arrange(()=>{p.route.splice(index-1,1);index--}));
    const fork=tool(edit,'cutRoute',()=>arrange(()=>{p.route.length=index}));
    const addRow=row(nav);
    const pick=select(addRow,local('operation'),choices(plans[id].ops),insert,v=>{insert=v});
    pick.id='engineering-insert';
    const add=tool(addRow,'insert',()=>arrange(()=>{p.route.splice(index,0,insert);index++}));
    text(nav,local('routeHelp')+' '+local('routeLimit'));
    const validation=card(host,'eng-validation');
    const record=row(host);
    const snapshot=tool(record,'snapshot',()=>{
      stop();seek(p.route.length);
      const saved=reportRun(run);
      const accepted=ctx.report?.(saved)??false;
      samples.push(saved);if(samples.length>8)samples.shift();
      feedback.textContent=local(accepted?'snapshotDone':'snapshotFailed');
      comparison(compare,run,branch);
    });
    snapshot.id='engineering-save';
    if(ctx.compare)tool(record,'compare',()=>ctx.compare());
    const write=tool(record,'write',()=>{
      stop();seek(p.route.length);
      transferred=ctx.apply(reportRun(run));
      write.disabled=transferred;
      feedback.textContent=local(transferred?'applied':'noWrite');
    });
    write.id='engineering-apply';
    const transfer=card(host,'eng-scope'),feedback=card(host,'eng-feedback');
    feedback.setAttribute('role','status');
    const compare=card(host,'eng-comparison');
    function branch(params){
      remember();reset(params);host.querySelector('#engineering-case')?.focus();
    }
    const info=element(host,'details');element(info,'summary',local('readings'));
    const detailed=card(info);
    const chartRow=row(host);
    const plots=p.route.includes('heat')?['curve','path','sn']:['curve','sn'];
    const graphMode=select(chartRow,local('plot'),choices(plots),chartType,v=>{chartType=v;plot()});
    graphMode.id='engineering-plot';
    const chartArea=card(host,'eng-graph');
    function plot(){
      const kinds=run.thermal.length>1?['curve','path','sn']:['curve','sn'];
      if(!kinds.includes(chartType))chartType='curve';
      if(kinds.join()!==[...graphMode.options].map(o=>o.value).join()){
        graphMode.replaceChildren();
        for(const k of kinds)element(graphMode,'option',local(k)).value=k;
      }
      graphMode.value=chartType;
      chartArea.replaceChildren();
      attachPlot(chartArea,run,chartType,cursor,v=>{cursor=v});
    }
    element(host,'small',local('probe'));
    const coupons=card(host,'eng-coupons');
    references(host,id);
    element(host,'small',local('warning'));
    function stage(){
      const selected=run.steps[index-1],s=selected?.state??run.initial;
      const title=local(selected?.op??'raw');
      step.value=String(index);
      up.disabled=index<2;down.disabled=!index||index>=p.route.length;
      remove.disabled=!index;fork.disabled=index>=p.route.length;add.disabled=p.route.length>=20;
      back.disabled=!index;next.disabled=last.disabled=index>=p.route.length;
      play.disabled=!p.route.length;play.textContent=local(timer?'stop':'replay');
      for(const [i,b] of [...timeline.children].entries()){
        if(i===index)b.setAttribute('aria-current','step');
        else b.removeAttribute('aria-current');
      }
      const summary=selected?processLabel(selected):local(s.material);
      const label=local(id)+' · '+title;
      illustration.innerHTML=section(run,s,label);
      caption.textContent=local('sketch');
      stepText.textContent=summary;stepText.dataset.warning=String(!!selected?.reason);
      const final=index===p.route.length;
      tag.dataset.state=final?(run.pass?'pass':'fail'):'review';
      const verdict=(final?local(run.pass?'verified':'failed'):local('intermediate'))+' · '+index+' / '+p.route.length+' · '+title;
      if(tag.textContent!==verdict)tag.textContent=verdict;
      stateSummary.replaceChildren();
      const entries=[];
      if(id==='gear'||id==='shaft'){
        entries.push([local('structure'),local(s.structure)],[local('surface'),local(s.surface)]);
      }
      for(const key of [...plans[id].compare,'outer','reading']){
        const values=final?run.results:s;
        if(Number.isFinite(values[key]))entries.push([local(key,id),value(run,key,values)]);
      }
      if(!entries.length)entries.push([local('material'),local(s.material)]);
      show(stateSummary,entries);
    }
    function update(routeChange=false){
      run=simulate(id,p,original);feedback.textContent='';
      if(group==='thermal'){
        const unresolved=run.problems.includes('unresolvedHeating');
        const gamma=run.state.peakGamma;
        const peak=gamma===undefined?'':local('peakGamma')+' '+round(gamma,5)+' · ';
        scope.dataset.warning=String(unresolved);
        scope.textContent=peak+(unresolved?local('unresolvedHeating'):scopeLabel);
      }
      undo.disabled=!previous.length;redo.disabled=!future.length;
      if(routeChange||!timeline.childElementCount){
        timeline.replaceChildren();step.replaceChildren();
        for(const [i,op] of ['raw',...p.route].entries()){
          const title=i+' · '+local(op);
          element(step,'option',title).value=i;
          const b=button(timeline,title,()=>seek(i));
          b.dataset.index=i;
        }
      }
      for(const [i,b] of [...timeline.children].entries())b.dataset.rejected=String(!!run.steps[i-1]?.reason);
      stage();
      validation.replaceChildren();
      if(!run.pass){
        element(validation,'h3',local('issues'));
        const list=element(validation,'ul');
        for(const reason of run.problems)element(list,'li',local(reason));
        if(ctx.diagnose&&run.failures.length){
          const diagnosis=element(validation,'details');
          element(diagnosis,'summary',local('proof'));
          diagnosis.append(ctx.diagnose(run.failures));
        }
      }
      write.hidden=!ctx.apply||!run.operations.length;
      write.disabled=transferred;
      transfer.textContent=run.initial.source?run.initial.source+' · '+local('sourceScope')+
        (write.hidden?'':' '+local('writeScope')+' '+run.operations.map(o=>local(o.op)).join(' → ')):'';
      comparison(compare,run,branch);
      detailed.replaceChildren();
      const mechanical=['peak','work','yieldStrain','hardness','impact','damage','freeExtension','restrainedStress'];
      const keys=Object.keys(run.results).filter(k=>!mechanical.includes(k));
      const initial=run.initial;
      const entries=[];
      if(initial.carbon!=null)entries.push([local('carbonBasis'),round(initial.carbon,5)+' wt% C'],[local('grains'),local(run.state.grains)]);
      if(initial.source)entries.push([local('sourceId'),initial.source],[local('massG'),round(initial.massG)+' g'],
        [local('sizeCm'),initial.sizeCm.map(x=>round(x)).join(' × ')+' cm'],[local('temperatureC'),round(initial.temperatureC)+' °C']);
      show(detailed,[...entries,...keys.map(k=>[local(k,id),value(run,k)])]);
      text(detailed,local('resultNote'));
      const explanations=element(detailed,'ul');
      for(const key of run.observations)element(explanations,'li',local(key));
      plot();
      coupons.replaceChildren();element(coupons,'h3',local('coupons'));
      show(coupons,mechanical.map(k=>[local(k),value(run,k)]));
      text(coupons,local('testScope'));
      if(Math.abs(run.results.restrainedStress)>=p.yieldMPa)text(coupons,local('beyondYield'));
    }
    update();
  }
  return mountLab(host,render,stop);
}
