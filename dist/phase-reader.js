import {equilibrium,CONST,slowCooled} from './science.js';
import {lines} from './phase-map.js';
import {knowledge,knowledgeAt,crossing,sideFields,fieldSymbols,references,lineById} from './phase-knowledge.js';
import {mode,pair} from './i18n.js';
import {say} from './phase-dictionary.js';
import {button,element,number} from './guide-plot.js';
import {placeTooltip} from './chart-position.js';

const text=v=>pair(...v);
const point=([c,t])=>number(c,5)+' wt% C · '+number(t,3)+' °C';
const phases=state=>state.supported?state.phases.map(p=>p.symbol).join(' + '):say('outer',true);
const pairFields=(item,at)=>sideFields(item,at).map(([id,state])=>say(id,true)+' '+phases(state)).join('   ·   ');
const label=info=>info.symbol+'  '+text(info.name);
const direction=info=>say('cooling',true)+'  '+text(info.cooling)+'\n'+say('heating',true)+'  '+text(info.heating);

function shortReading(tip,hit){
  const info=knowledgeAt(hit.item,hit.at);
  const symbol=hit.overlay?say(hit.overlay,true):info?.symbol??phases(equilibrium(...hit.at));
  tip.replaceChildren();
  element(tip,'strong',symbol+' · '+point(hit.at));
  if(info&&info.kind!=='region'&&!hit.overlay){
    const arrows={upper:'↑',lower:'↓',lean:'←',rich:'→'};
    element(tip,'span',sideFields(hit.item,hit.at).map(([id,state])=>
      arrows[id]+' '+(state.supported?phases(state):'—')).join('   ·   '));
  }
}

function content(hit){
  const info=knowledgeAt(hit.item,hit.at);
  const coord=point(hit.at);
  const [c,t]=hit.at;
  if(hit.overlay){
    const note=hit.overlay==='tie'?number(hit.tie.left,5)+' ↔ '+number(hit.tie.right,5)+' wt% C':
      say(hit.overlay+'Note');
    return [say(hit.overlay),coord,phases(equilibrium(c,t)),note];
  }
  if(!info)return [phases(equilibrium(c,t)),coord];
  const detail=[label(info),coord];
  if(info.kind==='region')detail.push(text(info.meaning));
  else{
    detail.push(pairFields(hit.item,hit.at));
    if(info.endpoint)detail.push(text(info.mistake));
    else detail.push(direction(info));
  }
  return detail;
}

function mass(c,t){
  const state=equilibrium(c,t);
  if(!state.supported)return say('outer');
  const values=state.phases.map(p=>p.symbol+(p.fraction===null?'':' '+number(100*p.fraction,3)+'%')).join(' · ');
  if(state.invariant)return values+' · '+say('indeterminate');
  const ideal=t<CONST.T_EUTECTOID&&t>=CONST.T_EUTECTOID-1?slowCooled(c):null;
  return values+(ideal?.pearliteFraction>0?' · '+say('pearlite')+' '+number(100*ideal.pearliteFraction,2)+'%':'');
}

function detail(parent,key,value){
  const row=element(parent,'div','','pd-statement');
  element(row,'strong',say(key));
  element(row,'span',value);
  return row;
}

function investigate(host,info){
  detail(host,'basis',text(info.thermodynamics));
  detail(host,'practice',text(info.application));
  detail(host,'misconception',text(info.mistake));
  detail(host,'scope',[info.kinetics,info.scope].map(text).join(' '));
  const formula=element(host,'div','','pd-equation');
  if(info.reaction)element(formula,'span',info.reaction);
  const lever=info.kind==='boundary'||info.kind==='region'&&info.symbol.includes('+');
  if(lever){
    // Static MathML. Variables and numerical readouts use textContent.
    formula.innerHTML+='<math xmlns="http://www.w3.org/1998/Math/MathML"><msub><mi>w</mi><mi>R</mi></msub><mo>=</mo>'+
      '<mfrac><mrow><msub><mi>C</mi><mn>0</mn></msub><mo>−</mo><msub><mi>C</mi><mi>L</mi></msub></mrow>'+
      '<mrow><msub><mi>C</mi><mi>R</mi></msub><mo>−</mo><msub><mi>C</mi><mi>L</mi></msub></mrow></mfrac></math>';
    element(formula,'small',say('lineNote'));
  }else element(formula,'span',info.formula);
  element(formula,'small',say('precision'));
  const reading=element(host,'div','','pd-reading');
  element(reading,'strong',say('sources'));
  for(const id of info.references){
    const [citation,url]=references[id];
    const link=element(reading,'a',citation);
    link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  }
  function chapter(id,title){
    const a=element(reading,'a',title);
    a.dataset.chapter=id;
    a.href='#guide/'+id;
  }
  if(info.concept==='Curie')chapter('pure-iron',say('read'));
  else {
    if(lever)chapter('atlas-3/model-lever',say('leverDerivation'));
    else if(info.reaction)
      chapter('atlas-3/model-phase',say('phaseDerivation'));
    chapter('atlas-4/topic-'+(info.reaction?'9':'7'),say('read'));
  }
}

function trial(host,item,at,apply,second){
  const info=knowledge(item);
  const field=element(host,'div','','pd-trial');
  const [c,t]=at;
  const label=element(field,'label',say(item.start?'atCarbon':'next'));
  const meter=element(label,'span');
  const input=element(meter,'input');
  const [a,b]=item.start?[item.start[0],item.end[0]]:[c,c];
  const vertical=a===b;
  Object.assign(input,{type:'number',inputMode:'decimal',min:vertical?0:Math.min(a,b),
    max:vertical?CONST.MAX_C:Math.max(a,b),step:'any',value:number(c,8),required:true});
  input.readOnly=vertical;
  meter.append(' wt% C');
  const rows=element(field,'div','','pd-steps');
  function snap(x,y){
    return button(anchors,point([x,y]),()=>{input.value=cursor=x;show();apply(x,y)});
  }
  const anchors=element(field,'div','','pd-endpoints');
  if(item.start&&!second){
    snap(...item.start);
    snap(...item.at);
    snap(...item.end);
  }
  let cursor=c;
  function show(){
    rows.replaceChildren();
    if(!input.validity.valid){element(rows,'span',say('off'));return}
    const temp=vertical?t:crossing(item,cursor);
    if(temp===null){element(rows,'span',say('off'));return}
    const row=(x,y)=>{
      const r=element(rows,'div');
      const label=x===cursor?number(y,3)+' °C':number(x,4)+' wt% C';
      const b=button(r,label,()=>apply(x,y));
      b.disabled=!equilibrium(x,y).supported;
      element(r,'span',mass(x,y));
    };
    if(info.concept==='theta'&&item.start){
      element(rows,'small',say('along'));
      row(cursor-.1,temp);
    }
    for(const dt of [1,0,-1])row(cursor,temp+dt);
  }
  input.oninput=()=>{cursor=input.valueAsNumber;show()};
  show();
}

export function phaseReader(host,graph,chart,apply,lock,release) {
  const doc=host.ownerDocument;
  const panel=element(host,'section','','pd-knowledge');
  panel.hidden=true;
  const index=host.querySelector('.pd-index')??graph;
  index.after(panel);
  const tip=element(graph,'div','','pd-hover');
  tip.hidden=true;
  tip.setAttribute('role','tooltip');
  const guide=element(graph,'div','','pd-instruction');
  guide.id='pd-instruction';
  const live=element(graph,'div','','chart-announcement');
  live.setAttribute('role','status');
  const svg=graph.querySelector('svg');
  svg.setAttribute('aria-describedby','pd-instruction');
  const toggle=button(host,'',()=>{
    quiet=!quiet;
    chart.quiet(quiet);
    if(quiet){dismiss();release()}
    localize();
  });
  toggle.className='pd-toggle';
  host.querySelector('.pd-bar button:last-child').before(toggle);
  let pending,delay,frame,quiet=false,previous,language,second,ready=false;
  function localize(){
    language=mode;
    guide.textContent=quiet?'':say('move');
    toggle.textContent=say('clean',true);
    toggle.setAttribute('aria-pressed',String(quiet));
    panel.setAttribute('aria-label',say('locked'));
  }
  function dismiss(){
    clearTimeout(delay);delay=undefined;
    cancelAnimationFrame(frame);frame=null;
    pending=null;tip.hidden=true;ready=false;
    if(live.textContent)live.textContent='';
  }
  function render(){
    frame=null;
    if(!pending||quiet)return;
    const [title,...lines]=content(pending);
    const brief=graph.clientWidth<460||mode==='bi'||svg.clientHeight<300;
    tip.replaceChildren();
    element(tip,'strong',title);
    for(const line of lines.slice(0,brief?2:3))element(tip,'span',line);
    if(!brief)element(tip,'small',say('click'));
    tip.hidden=false;
    const [x,y]=pending.xy;
    const dot=svg.querySelector('.pg-dot');
    const avoid=dot?[Number(dot.getAttribute('cx')),Number(dot.getAttribute('cy'))]:null;
    placeTooltip(tip,svg,x,y,avoid,()=>shortReading(tip,pending));
    // Keep pointer motion silent. A keyboard step is announced once, with
    // the full explanation even if the visible tooltip has been condensed.
    if(pending.keyboard){
      const message=[title,...lines.slice(0,2)].join(' · ');
      if(message!==live.textContent)live.textContent=message;
    }
  }
  function preview(hit){
    if(!hit||quiet){dismiss();return}
    pending=hit;
    if(ready||hit.keyboard){
      if(!frame)frame=requestAnimationFrame(render);
    }else if(!delay){
      delay=setTimeout(()=>{ready=true;render()},100);
    }
  }
  function selectOther(holder,info){
    const label=element(holder,'label',say('compare'));
    const menu=element(label,'select');
    menu.add(new Option(say('counter'),''));
    const output=element(holder,'div','','pd-compared');
    for(const line of lines){
      const row=knowledge(line);
      if(row.id!==info.id)menu.add(new Option(row.symbol+' · '+text(row.name),row.id));
    }
    if(second&&knowledge(second).id!==info.id)menu.value=knowledge(second).id;
    function compare(){
      second=lineById(menu.value);
      chart.emphasize(previous.item,second);
      output.replaceChildren();
      if(!second)return;
      const other=knowledge(second);
      element(output,'strong',other.symbol+' · '+point(second.at));
      element(output,'div',pairFields(second,second.at));
      element(output,'div',direction(other));
      trial(output,second,second.at,apply,true);
    }
    menu.onchange=compare;
    compare();
  }
  function snapshot(){
    return {
      quiet,comparison:panel.querySelector('select')?.value,
      trial:[...panel.querySelectorAll('.pd-trial input')].map(input=>input.value),
      expanded:panel.querySelector('details')?.open
    };
  }
  function restore(saved){
    if(quiet!==saved.quiet){
      quiet=saved.quiet;
      chart.quiet(quiet);
      localize();
    }
    const menu=panel.querySelector('select');
    if(!menu)return;
    if(saved.comparison && menu.value!==saved.comparison){
      menu.value=saved.comparison;
      menu.onchange();
    }
    panel.querySelectorAll('.pd-trial input').forEach((input,i)=>{
      if(input.readOnly||input.value===saved.trial[i])return;
      input.value=saved.trial[i];
      input.oninput();
    });
    panel.querySelector('details').open=!!saved.expanded;
  }
  function update(selected){
    if(language===mode&&selected===previous)return;
    const retain=selected&&selected===previous?snapshot():null;
    if(language!==mode){localize();dismiss()}
    if(selected!==previous)second=undefined;
    previous=selected;
    panel.hidden=!selected;
    chart.emphasize(selected?.item);
    panel.replaceChildren();
    if(!selected){delete panel.dataset.selection;return}
    const {item,at,hits,overlay}=selected;
    const info=knowledgeAt(item,at);
    if(!info){panel.hidden=true;return}
    panel.dataset.selection=info.id;
    const head=element(panel,'header');
    const title=element(head,'h2',say('locked')+' · '+label(info));
    title.tabIndex=-1;
    button(head,say('closeUp'),()=>chart.focus(...at));
    button(head,say('clear'),()=>{release();svg.focus({preventScroll:true})});
    if(overlay)element(panel,'div',[say(overlay),say(overlay==='tie'?'two':overlay+'Note')].join(' · '));
    const alternatives=hits.filter(h=>h.item!==item);
    for(const id of info.kind==='location'?info.lines:[]){
      const line=lineById(id);
      if(!alternatives.some(h=>h.item===line))alternatives.push({item:line,at});
    }
    if(alternatives.length){
      const row=element(panel,'div','','pd-neighbours');
      element(row,'span',say('choose'));
      for(const h of alternatives){
        button(row,knowledge(h.item).symbol,()=>{
          lock(...h.at,h.item,hits);
          panel.querySelector('h2')?.focus({preventScroll:true});
        });
      }
    }
    element(panel,'div',point(at)+(info.kind==='region'?'':'   ·   '+pairFields(item,at)),'pd-crossing');
    if(item.start&&!info.endpoint)element(panel,'div',text(info.meaning));
    detail(panel,'adjacent',info.adjacent.map(fieldSymbols).join('   /   '));
    if(!info.endpoint){
      detail(panel,'cooling',text(info.cooling));
      detail(panel,'heating',text(info.heating));
    }else element(panel,'div',text(info.mistake));
    if(info.reaction&&!info.endpoint)element(panel,'small',say('progress'));
    const experiments=element(panel,'div','','pd-experiments');
    trial(experiments,item,at,apply,false);
    const parallel=element(experiments,'div','','pd-second');
    selectOther(parallel,info);
    const mechanism=element(panel,'details');
    element(mechanism,'summary',say('model'));
    investigate(mechanism,info);
    if(retain)restore(retain);
  }
  function escape(e){
    if(e.key!=='Escape'||e.isComposing||(!pending&&!previous))return;
    if(!doc.contains(host)||host.closest('.pg-browsing')||e.target.closest?.('.pg-nav'))return;
    e.preventDefault();e.stopPropagation();
    if(pending){chart.clear();dismiss()}
    else {release();svg.focus({preventScroll:true})}
  }
  doc.addEventListener('keydown',escape,true);
  return {preview,update,snapshot,restore,dispose(){dismiss();doc.removeEventListener('keydown',escape,true)}};
}
