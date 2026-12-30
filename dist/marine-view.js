import {pair} from './i18n.js';
import {cases,defaults,fields,research,simulate,version} from './marine.js';
import {drawing} from './marine-drawing.js';
import {element as el,chapterLink,numeric,saveFile,fmt,explain} from './lab-ui.js';
import {engineeringReferences} from './engineering-references.js';

const tr=a=>pair(...a);
const names=[['材料与工艺','Material and process'],['工况试验','Service trial'],['检验与改进','Inspection and revision']];
const casesById=Object.fromEntries(cases.map(c=>[c.id,c]));
const related={
  shaft:['对照传动轴的扭转','Compare drive-shaft torsion'],
  bearing:['对照滑动轴承间隙','Compare plain-bearing clearance'],
  base:['对照机座铸造缺陷','Compare casting defects in the base'],
  gear:['对照齿轮表层处理','Compare gear surface treatment']
};
const sources=new Map([...research.sources,...engineeringReferences].map(r=>[r.id,r]));
const demo=['课堂假设值。不能用于设计、检验签发、维修放行或安全操作。',
  'Classroom assumptions only. Never use for design, inspection, maintenance release or safe operation.'];
export function mount(host,{snapshot,desk}) {
  const st=snapshot??{id:'crank',stage:0,records:{}};
  function render(focus=false) {
    const c=casesById[st.id],id=st.id;
    const record=st.records[id]??={params:defaults(id),notes:'',reference:null};
    const p=record.params;
    const model=research.outputs.find(o=>o.id==='sea-'+id);
    const body=el('section',null,'sea-lab');
    const select=el('select');
    select.id='sea-case';
    select.setAttribute('aria-label',pair('选择零件','Component'));
    cases.forEach((item,i)=>select.add(new Option('M'+(i+1)+' · '+tr(item.name),item.id)));
    select.value=id;
    select.onchange=()=>{st.id=select.value;st.stage=0;render();host.querySelector('#sea-case').focus({preventScroll:true})};
    const command=(container,name,action)=>{
      const b=el('button',tr(name));b.onclick=action;container.append(b);return b;
    };
    const steps=el('div',null,'sea-steps');
    names.forEach((key,i)=>{
      const b=command(steps,key,()=>{st.stage=i;render(true)});
      b.dataset.stage=String(i);
      if(st.stage===i)b.setAttribute('aria-current','step');
    });
    const layout=el('div',null,'sea-layout');
    const drawingBox=el('div',null,'sea-drawing'),art=el('div');
    const readout=el('div',null,'sea-reading'),comparison=el('p');
    drawingBox.append(art,el('small','P · '+tr(c.part)+' · '+pair('示意，局部放大','Schematic with local enlargement')),readout,comparison);
    const controls=el('div',null,'sea-controls'),fieldsBox=el('div',null,'sea-fields');
    layout.append(drawingBox,controls);
    const reason=el('div',null,'sea-reason');
    const calculation=el('div'),bar=el('div',null,'sea-bar');
    const top=el('div',null,'sea-top');top.append(select,steps);
    body.append(top,layout,reason,bar,calculation);
    const opts=(field,title)=>{
      const select=el('select'),label=el('label',tr(title));
      select.dataset.sea=field;
      c[field].forEach(([name],i)=>select.add(new Option(tr(name),i)));
      select.value=String(p[field]);
      select.onchange=()=>{p[field]=Number(select.value);update()};
      label.append(select);controls.append(label);
    };
    if(st.stage===0){
      controls.append(el('p',tr(c.purpose)),el('p',tr(c.material)));
      opts('process',['制造方案','Process']);
      controls.append(el('p',tr(c.trial),'sea-trial'));
    }else if(st.stage===1){
      opts('environment',['服役线索','Service evidence']);
      for(const [key,value] of Object.entries(p)){
        if(['process','environment'].includes(key))continue;
        const [zh,en,units,min,max,step]=fields[key];
        fieldsBox.append(numeric({key,name:pair(zh,en,true),units,min,max,step,value,
          onInput:n=>{p[key]=n;update()}}).root);
      }
      controls.append(fieldsBox);
    }else{
      controls.append(el('strong',pair('优先查什么','What to inspect')),el('p',tr(c.inspect)),
        el('strong',pair('怎样修正假设','Revise the hypothesis')),el('p',tr(c.improve)));
      const note=el('label',pair('你的判断与证据','Your conclusion and evidence'));
      const input=el('textarea');
      input.rows=3;input.maxLength=1200;input.value=record.notes;
      input.oninput=()=>record.notes=input.value;
      note.append(input);controls.append(note);
    }
    const jump=command(bar,st.stage<2?names[st.stage+1]:['回到工况','Return to trial'],()=>{
      st.stage=st.stage===2?1:st.stage+1;render(true);
      host.querySelector('.sea-steps [aria-current]').scrollIntoView({block:'nearest'});
    });
    jump.className='sea-next';
    const pin=command(bar,['保留对照','Keep reference'],()=>{record.reference={...p};update()});
    const restore=command(bar,['恢复对照','Restore reference'],()=>{record.params={...record.reference};render(true)});
    command(bar,['复位参数','Reset inputs'],()=>{record.params=defaults(id);render(true)});
    const exportButton=command(bar,['导出案例 JSON','Export case JSON'],()=>{
      const run=simulate(id,p);
      const rows=Object.entries(p).filter(([k])=>fields[k]).map(([k,value])=>({key:k,name:fields[k].slice(0,2),unit:fields[k][2],value}));
      const note={version,language:'zh/en',notice:demo,origin:'hypothetical classroom inputs',component:c.name,
        settings:rows,material:c.material,process:c.process[p.process],service:c.environment[p.environment],
        result:run,model,diagnosis:'L1',inspection:c.inspect,revision:c.improve,notes:record.notes,
        reference:record.reference?simulate(id,record.reference):null,references:run.sources.map(k=>sources.get(k))};
      saveFile('marine-'+id+'.json',JSON.stringify(note,null,2),'application/json');
    });
    const links=el('div',null,'sea-links');
    const study={crank:'shaft',liner:'base',ring:'gear',valve:'gear',propeller:'base',stern:'bearing',tube:'base',pump:'bearing'}[id];
    const manufacturing=chapterLink('engineering',...related[study]);
    manufacturing.dataset.case=study;
    manufacturing.onclick=e=>{
      if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey)desk.resume={id:study};
    };
    links.append(chapterLink('continuity','追溯毛坯与装配','Trace stock and assembly'),' · ',
      manufacturing,' · ',
      chapterLink('atlas-12','工程实践','Engineering practice'));
    body.append(links,el('p',tr(demo),'sea-notice'));
    host.replaceChildren(body);
    const display=result=>result.blocked?pair('壁厚耗尽，停止计算','No wall remaining. Calculation stopped.'):
      fmt(result.value,4)+' '+(result.unit==='1'?'':result.unit);
    function valid(){
      const invalid=!!fieldsBox.querySelector('[aria-invalid=true]');
      for(const b of [jump,pin,exportButton,...steps.children])b.disabled=invalid;
      return !invalid;
    }
    fieldsBox.addEventListener('input',valid);
    function update(){
      const result=simulate(id,p);
      const ref=record.reference?simulate(id,record.reference):null;
      art.replaceChildren(drawing(c,p));
      readout.replaceChildren(el('span',tr(model.name)),el('strong',display(result)));
      readout.setAttribute('data-condition',result.blocked?'blocked':String(result.condition));
      comparison.textContent=ref?pair('对照','Reference')+' · '+display(ref)+' · '+tr(ref.reason):'';
      restore.hidden=!ref;
      const proof=el('div');
      proof.append(el('strong',pair('待核实的线索 · L1','Hypotheses to test · L1')),el('p',tr(result.reason)),
        el('p',tr(result.processing)),el('p',tr(result.exposure)));
      if(ref)proof.append(el('p',pair('对照工艺和工况','Reference route and service')+' · '+
        tr(c.process[ref.params.process][0])+' · '+tr(c.environment[ref.params.environment][0])));
      reason.replaceChildren(proof);
      const known=result.sources.map(id=>sources.get(id));
      const shown=calculation.querySelector('details')?.open;
      const inputs=Object.keys(c.values).map(k=>pair(fields[k][0],fields[k][1])+' = '+p[k]+' '+fields[k][2]).join('\n');
      const detail=explain({level:model.level,formula:[model.formula,...result.conversions,...result.extra.map(o=>
        tr(o.name)+' · '+o.formula+' = '+fmt(o.value,5)+' '+o.unit)].join('\n'),inputs,
        scope:tr(result.scope)+' '+pair('数值由给定条件决定。工艺和工况线索只改变待查机制。','Only numeric inputs drive the equations. Process and service clues change the inspection hypotheses.'),
        validation:tr(model.validation),repeat:tr(c.trial),source:known[0].title,href:known[0].url});
      detail.open=!!shown;
      for(const s of known.slice(1)){
        const a=el('a',s.title);
        a.href=s.url;a.rel='noopener noreferrer';a.target='_blank';
        detail.append(el('br'),a);
      }
      calculation.replaceChildren(detail);
      valid();
    }
    update();
    if(focus)steps.querySelector('[aria-current]').focus({preventScroll:true});
  }
  render();
  const language=()=>render(false);
  document.addEventListener('pearlite-language',language);
  const dispose=()=>document.removeEventListener('pearlite-language',language);
  dispose.snapshot=()=>structuredClone(st);
  return dispose;
}
