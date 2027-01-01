import {pair} from './i18n.js';
import {generate,grade,variants} from './textbook-problems.js';

const names={
  concept:['概念判断','Concept check'],calculation:['基础计算','Calculation'],
  graph:['图表分析','Read a plot'],lab:['综合实验','Experiment'],
  decision:['开放工程问题','Engineering decision']
};
const verdict={
  invalid:['请输入有限数值。单位已列在输入框旁。','Enter a finite number. Units are shown with the field.'],
  match:['数值符合三位有效数字的精度。请再核对单位和过程。','Within three-significant-figure precision. Check units and working.'],
  retry:['结果需要复核。保留中间位数，检查单位或展开提示后再试。','Check units, keep intermediate digits or open a hint and try again.']
};
const label=a=>pair(...a,true);
// Reflow in parallel reading mode may double the length above the current
// paragraph. Keep the first visible landmark at the same article offset.
export function listenLanguage(host,selector,render){
  const doc=host.ownerDocument;
  let anchor;
  function before(event){
    if(event.target?.matches?.('select[data-language]'))anchor=preserveReading(host,selector);
  }
  function translate(){
    const restore=anchor??preserveReading(host,selector);
    anchor=null;
    render();
    restore?.();
  }
  doc.addEventListener('change',before,true);
  doc.addEventListener('pearlite-language',translate);
  return ()=>{
    doc.removeEventListener('change',before,true);
    doc.removeEventListener('pearlite-language',translate);
  };
}
function preserveReading(host,selector){
  const article=host.closest('article');
  if(!article?.clientHeight)return;
  const top=article.getBoundingClientRect().top;
  if(host.getBoundingClientRect().top>top+12)return;
  const old=[...host.querySelectorAll(selector)];
  const index=old.findIndex(node=>{
    // Chromium may report a layout box for descendants of closed details.
    const parent=node.tagName==='SUMMARY'?node.parentElement.parentElement:node.parentElement;
    if(parent.closest('details:not([open])'))return false;
    const r=node.getBoundingClientRect();
    return r.height>0&&r.bottom>top+18;
  });
  if(index<0)return;
  const offset=old[index].getBoundingClientRect().top-top;
  return ()=>{
    const current=host.querySelectorAll(selector)[index];
    if(current?.getClientRects().length){
      const distance=current.getBoundingClientRect().top-article.getBoundingClientRect().top;
      article.scrollTop+=distance-offset;
    }
  };
}
export function chapterLink(el,target,text){
  const a=el('a',text);
  a.dataset.chapter=target.split('/')[0];
  a.dataset.target=target;
  a.href='#guide/'+target;
  return a;
}

export function practice(book,{el,button},state){
  const area=el('details','','tb-practice');
  const title=el('summary',['练习与实验','Exercises and investigations']);
  const picker=el('label',['选择题型','Question type']);
  const select=el('select');
  select.className='tb-kind';
  for(const [kind,n] of Object.entries(names)){
    const option=el('option',label(n));
    option.value=kind;
    select.append(option);
  }
  select.value=state.kind;
  picker.append(select);
  const content=el('div','','tb-question');
  const note=el('small',['作答只在本次手册会话中保留。开放题请对照解题要点自评。','Drafts last for this handbook session. Use the worked reasoning to self-assess open answers.']);
  area.append(title,picker,content,note);
  const rememberFolds=[];
  function render(){
    // The browser queues toggle events. Save the old question before it
    // is detached, even if the learner switches twice in the same task.
    for(const remember of rememberFolds)remember();
    rememberFolds.length=0;
    const task=state.kind==='calculation'?generate(book.id,state.variant):
      book.questions.find(q=>q.kind===state.kind);
    const key=task.id||task.kind;
    const draft=state.drafts[key]??={};
    const numeric=task.kind==='calculation';
    content.replaceChildren();
    if(numeric){
      const line=el('div','','tb-variants');
      const cases=el('select');
      const choose=el('label',['题组','Case']);
      for(let i=0;i<variants;i++){
        const opt=el('option',(i+1)+' · '+(i<3?pair('正算','Forward',true):pair('反求','Inverse',true)));
        opt.value=String(i);
        cases.append(opt);
      }
      cases.value=String(state.variant);
      cases.onchange=()=>{
        state.variant=Number(cases.value);
        render();
        content.querySelector('select').focus({preventScroll:true});
      };
      choose.append(cases);
      line.append(choose,el('small',['教学给定值按精确输入，结果写三位有效数字。','Treat the teaching inputs as exact. Report three significant figures.']));
      content.append(line);
    }
    const prompt=el('p',task.prompt,'tb-prompt');
    const unit=task.unit==='cycles'?pair('次','cycles',true):
      task.unit==='1'?pair('无量纲','dimensionless',true):task.unit;
    const labelText=numeric?pair('作答','Answer',true)+' · '+unit:['我的推理','My reasoning'];
    const answer=el('label',labelText,'tb-answer');
    const input=el(numeric?'input':'textarea');
    input.maxLength=numeric?64:1600;
    if(numeric&&book.id!=='atlas-2')input.inputMode='decimal';
    input.value=draft.text??'';
    const message=el('p','','tb-message');
    message.setAttribute('role','status');
    function status(value){
      draft.verdict=value;
      input.setAttribute('aria-invalid',String(value==='invalid'));
      message.textContent=value?label(verdict[value]):'';
      message.dataset.result=value??'';
    }
    if(draft.verdict)status(draft.verdict);
    input.oninput=()=>{
      draft.text=input.value;
      status();
    };
    answer.append(input);
    content.append(prompt,answer);
    if(numeric){
      message.id=book.id+'-check';
      input.setAttribute('aria-describedby',message.id);
      const check=button(['核对数值','Check value'],()=>status(grade(task,input.value)));
      check.className='tb-check';
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();check.click()}};
      content.append(check,message);
    }
    function fold(caption,field){
      const box=el('details','','tb-'+field);
      box.open=!!draft[field];
      const remember=()=>{draft[field]=box.open};
      rememberFolds.push(remember);
      box.ontoggle=()=>{if(box.isConnected)remember()};
      box.append(el('summary',caption),el('p',task[field]));
      content.append(box);
      return box;
    }
    fold(['提示一','Hint one'],'first');
    fold(['提示二','Hint two'],'next');
    const solved=fold(numeric?['解答与单位','Solution and units']:['参考解答','Worked reasoning'],'solution');
    const caution=el('p',task.error,'at-limit');
    caution.prepend(el('strong',pair('易错处','Pitfall',true)+' · '));
    solved.append(caution);
    const self=task.route.startsWith(book.id+'/model-');
    const link=chapterLink(el,task.route,self?['查看关联试算','Inspect the model']:['前往关联实验','Open the experiment']);
    content.append(link);
  }
  select.onchange=()=>{state.kind=select.value;render()};
  render();
  return area;
}
