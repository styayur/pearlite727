import {mode,pair} from './i18n.js';
import {topics} from './guide-content.js';
import {handbook} from './guide-en.js';
import paths from './textbook-routes.json' with {type:'json'};
import {chapterLink,listenLanguage} from './textbook-practice.js';

const storage='pearlite727.curriculum.v1';
const steps=new Set(paths.flatMap(p=>p.steps.map(s=>p.id+'/'+s.target)));
const titles=new Map(topics.map(t=>[t.id,[t.title,handbook[t.id][0]]]));
const tr=text=>pair(...text,true);
export function mount(host,{snapshot}={}){
  const doc=host.ownerDocument;
  const el=(tag,text='',cls='')=>{
    const n=doc.createElement(tag);
    if(Array.isArray(text)&&mode==='bi'&&tag!=='option'){
      for(const [i,value] of text.entries()){
        const span=doc.createElement('span');
        span.lang=i?'en':'zh-CN';
        span.textContent=value;
        n.append(span);
      }
    }else n.textContent=typeof text==='string'?text:tr(text);
    if(cls)n.className=cls;
    return n;
  };
  let saved;
  try {saved=JSON.parse(doc.defaultView.localStorage.getItem(storage))} catch {}
  const state=saved??snapshot;
  let route=paths.find(p=>p.id===state?.id)??paths[0];
  const done=new Set(Array.isArray(state?.done)?state.done.filter(id=>steps.has(id)):[]);
  const read=()=>({id:route.id,done:[...done]});
  const save=()=>{
    try{doc.defaultView.localStorage.setItem(storage,JSON.stringify(read()))}catch{}
  };
  function render(){
    const body=el('div','','tb-route');
    const picker=el('label',['选择学习路径','Study path']);
    const select=el('select');
    for(const path of paths){
      const option=el('option',path.title);
      option.value=path.id;
      select.append(option);
    }
    select.value=route.id;
    picker.append(select);
    const heading=el('h2',route.title);
    const count=el('output');
    const list=el('ol');
    const stepId=s=>route.id+'/'+s.target;
    const update=()=>{
      const n=route.steps.filter(s=>done.has(stepId(s))).length;
      count.textContent=n+' / '+route.steps.length+' · '+tr(['已完成','Complete']);
    };
    update();
    body.append(picker,heading,el('p',route.goal),count,list);
    for(const [i,step] of route.steps.entries()){
      const row=el('li');
      const [id,section='']=step.target.split('/');
      const suffix=section==='practice'?['练习','Exercises']:
        section.startsWith('model-')?['试算','Model']:
        section.startsWith('topic-')?['小节','Section'].map(s=>s+'\u00a0'+section.slice(6)):null;
      const title=titles.get(id).map((s,j)=>suffix?s+' · '+suffix[j]:s);
      const visit=chapterLink(el,step.target,title);
      visit.setAttribute('aria-describedby','tb-step-'+i);
      const task=el('p',step.task);
      task.id='tb-step-'+i;
      const checkbox=el('input');
      checkbox.type='checkbox';
      checkbox.checked=done.has(stepId(step));
      const check=el('label',['已完成','Complete']);
      checkbox.setAttribute('aria-describedby',task.id);
      check.prepend(checkbox);
      checkbox.onchange=()=>{
        const id=stepId(step);
        if(checkbox.checked)done.add(id);
        else done.delete(id);
        update();
        save();
      };
      row.append(visit,task,check);
      list.append(row);
    }
    body.append(el('small',['勾选表示自评，进度会尝试保存在此浏览器。','Checks are self-assessments. Progress is saved in this browser when storage is available.']));
    host.replaceChildren(body);
    select.onchange=()=>{
      route=paths.find(p=>p.id===select.value);
      save();
      render();
      host.querySelector('select').focus({preventScroll:true});
    };
  }
  render();
  const dispose=listenLanguage(host,'label,h2,output,a,p',render);
  dispose.snapshot=read;
  return dispose;
}
