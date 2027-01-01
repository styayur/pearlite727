import {el,btn,fold,link,field,choose,row,download} from './tech-ui.js';
import {entryURL} from './revision.js';
import {atlasIndex} from './guide-atlas-index.js';

export const tracks={
  materials:['工程材料与金属工艺学','Materials and manufacturing'],
  drawing:['机械制图','Engineering drawing'],fits:['互换性与测量技术','Interchangeability and measurement'],
  statics:['理论力学','Theoretical mechanics'],strength:['材料力学','Strength of materials'],
  design:['机械原理与设计','Mechanisms and design'],computing:['计算力学入门','Computational mechanics'],
  marine:['轮机工程','Marine engineering'],failure:['船舶机械失效分析','Marine failure analysis']
};
const tasks=[
  ['制定轴的工艺规程','Plan shaft production','materials drawing fits','voyage'],
  ['验算装配与强度','Check fit and strength','fits statics strength computing','fem/tube'],
  ['从传动到推进','From drive to propulsion','design marine computing','shaft'],
  ['追查异常与失效','Investigate a failure','failure materials marine','failure']
];
const words=v=>v.split(' ');
export const assignments=l=>[l.task,...(l.tasks||[]),...(l.variants||[])];
const loaders=[()=>import('./t-mat-book.js'),()=>import('./t-draft-book.js'),()=>import('./t-mech-book.js'),()=>import('./t-marine-book.js')];
export async function library(){
  const result=await Promise.allSettled(loaders.map(f=>f()));
  const books=result.filter(r=>r.status==='fulfilled').map(r=>r.value);
  const all=k=>books.flatMap(b=>b[k]||[]);
  return {books,lessons:all('lessons'),sources:all('sources'),ratings:all('ratings'),
    errors:result.filter(r=>r.status==='rejected').map(r=>String(r.reason))};
}
const at=(parent,s,hash)=>{const a=el(parent,'a',s);a.href='#'+hash;return a};
function fraction(x){
  const a=x.trim().split(/e/i)[0].replace(/^[+-]/,'');
  const b=a.replace('.','').replace(/^0+/,'');
  return b.length||a.split('.')[1]?.length||1;
}
export function grade(q,entry){
  if(q.correct!=null)return String(q.correct)===entry.answer?'right':'choice';
  if(q.value==null)return 'open';
  const input=String(entry.answer??'').trim().replace('−','-');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(input)||!Number.isFinite(+input))return 'number';
  if((q.unit||'1').normalize('NFKC')!==String(entry.unit||'').trim().normalize('NFKC'))return 'unit';
  if(Math.abs(+input-q.value)>(q.tolerance??Math.abs(q.value)*.005)+1e-12)return 'number';
  return fraction(input)<(q.digits??3)?'digits':'right';
}
function practice(host,ctx,l,tr){
  const {t,state}=ctx;
  const messages={
    number:t('检查数值、正负号和换算。','Check the value, sign and conversion.'),
    unit:t('核对目标单位，大小写有区别。','Check the requested unit, including case.'),
    digits:t('量值符合，补足有效数字。','Within tolerance. Keep the requested significant digits.'),
    right:t('符合判据。','Meets the criterion.'),
    choice:t('重读题设的边界条件。','Revisit the assumptions.'),
    open:t('按评分依据自评，记录不同方案的代价和证据。','Self-assess against the rubric. Justify alternatives and trade-offs.')
  };
  state.work??={};
  for(const [i,q] of assignments(l).entries()){
    const id=l.id+'-'+i,entry=state.work[id]??={};
    const block=el(host,'section',null,'tc-test');block.dataset.question=id;
    el(block,'h3',(i? t('变式','Variation')+' '+i:t('独立练习','Practice')));
    el(block,'p',tr(q.prompt));
    const form=el(block,'form');
    const update=()=>{delete entry.verdict;answer.textContent=''};
    if(q.options){
      const fieldset=el(form,'fieldset');
      el(fieldset,'legend',t('选择一项','Select one'));
      q.options.forEach((v,j)=>{
        const a=el(fieldset,'label'),b=el(a,'input');b.type='radio';b.name='option';b.value=j;
        b.checked=entry.answer===String(j);
        b.onchange=()=>{entry.answer=b.value;update()};a.append(' '+tr(v));
      });
    }else if(q.value!=null){
      const a=row(form);
      const v=field(a,t('数值','Value')+' · '+(q.digits??3)+' '+t('位有效数字','significant figures'),'answer',entry.answer??'','text');
      const u=field(a,t('单位','Unit')+' / '+(q.unit||'1'),'unit',entry.unit??'','text');
      v.inputMode='decimal';
      v.oninput=()=>{entry.answer=v.value;update()};u.oninput=()=>{entry.unit=u.value;update()};
      if(q.tolerance!=null)el(form,'small',t('绝对容差','Absolute tolerance')+' ±'+q.tolerance+' '+(q.unit||'1'));
    }else{
      const v=el(el(form,'label',t('写下推理、假设和备选解释','Reasoning, assumptions and alternatives')),'textarea');
      v.rows=3;v.maxLength=2200;v.value=entry.answer??'';
      v.oninput=()=>{entry.answer=v.value;update()};
    }
    const actions=row(form);
    const check=el(actions,'button',t('核对','Check'),'tech-main');check.type='submit';
    const answer=el(actions,'output',Object.hasOwn(messages,entry.verdict)?messages[entry.verdict]:'');
    form.onsubmit=e=>{
      e.preventDefault();
      if(!entry.answer?.trim()){answer.textContent=t('请先作答。','Enter an answer first.');return}
      entry.verdict=grade(q,entry);
      answer.textContent=messages[entry.verdict];
      ctx.record({title:tr(l.title),inputs:{question:tr(q.prompt),answer:entry.answer},outputs:{assessment:entry.verdict},
        units:{answer:entry.unit??'text'},level:'L0',scope:t('仅供自测','Self-assessment only')});
    };
    el(fold(block,t('提示一 · 选择关系','Hint 1 · choose a relation')),'p',tr(q.hint));
    el(fold(block,t('提示二 · 排查误区','Hint 2 · check assumptions')),'p',tr(q.mistake??l.mistake));
    const solution=fold(block,t('解答与评分依据','Solution and rubric'));
    el(solution,'p',tr(q.solution));
    if(q.value!=null)el(solution,'code',q.value.toPrecision(Math.max(4,q.digits??3))+' '+(q.unit||'1'));
    el(solution,'p',tr(q.rubric),'tech-note');
  }
}
function directory(host,ctx,lib,tr){
  const {state,t,lang,sub}=ctx;
  const wrap=el(host,'section',null,'tc-index');
  const bar=row(wrap);
  const modes={courses:['课程','Courses'],jobs:['工程任务','Tasks'],explore:['问题与关联','Questions and links']};
  const mode=Object.hasOwn(modes,sub)?sub:'courses';
  for(const [id,pair] of Object.entries(modes)){
    const a=at(bar,tr(pair),'courses/'+id);
    if(mode===id)a.setAttribute('aria-current','page');
  }
  const area=el(wrap,'div',null,'tc-cols'),sidebar=el(area,'section'),content=el(area,'section');
  const course=(id,where)=>{
    const items=lib.lessons.filter(l=>l.course===id);
    if(!items.length)return;
    el(where,'h3',tr(tracks[id]));
    const list=el(where,'ol');
    for(const l of items){
      const li=el(list,'li');
      at(li,tr(l.title),'read/'+l.id);
      if(state.work?.[l.id+'-0']?.answer)el(li,'small',' ✓ '+t('已作答','Attempted'));
    }
  };
  if(mode==='courses'){
    el(sidebar,'h2',t('材料手册','Materials handbook'));
    const atlas=el(sidebar,'ol');
    for(const a of atlasIndex){
      const li=el(atlas,'li');
      link(li,tr([a.title,a.en[0]]),entryURL('./guide.html',lang,'guide/'+a.id));
    }
    el(sidebar,'h2',t('学习路径','Learning paths'));
    for(const id of Object.keys(tracks)){
      const b=btn(sidebar,id,tr(tracks[id]),()=>{state.track=id;open();content.scrollIntoView({block:'nearest'})});
      b.className='tc-pick';
    }
    function open(){
      const id=Object.hasOwn(tracks,state.track)?state.track:'materials';
      for(const b of sidebar.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.action===id));
      content.replaceChildren();course(id,content);
      const first=lib.lessons.find(l=>l.course===id);
      if(first){
        el(content,'p',tr(first.lead));
        at(content,t('进入配套实验','Open linked lab')+' →',first.route||first.lab);
      }
    }
    open();
  }else if(mode==='jobs'){
    el(sidebar,'h2',t('从任务出发','Start with a task'));
    for(const [zh,en,ids,path] of tasks){
      btn(sidebar,path,t(zh,en),()=>show(zh,en,ids,path)).className='tc-pick';
    }
    function show(zh,en,ids,path){
      content.replaceChildren();el(content,'h2',t(zh,en));
      at(content,t('动手实验','Experiment')+' →',path);
      for(const id of words(ids))course(id,content);
    }
    show(...tasks[0]);
  }else{
    el(sidebar,'h2',t('查找问题、公式或术语','Find a question, equation or term'));
    const search=field(sidebar,t('中英检索','Search both languages'),'search',state.query??'','search');
    search.maxLength=72;
    const output=el(sidebar,'output');
    function find(){
      state.query=search.value;
      const includes=data=>JSON.stringify(data).toLowerCase().includes(search.value.trim().toLowerCase());
      content.replaceChildren();
      const list=el(content,'ol');
      for(const l of lib.lessons.filter(includes)){
        const li=el(list,'li');at(li,tr(l.title),'read/'+l.id);
        el(li,'p',tr(l.task.prompt));at(li,t('实验','Lab'),l.route||l.lab);
      }
      for(const a of atlasIndex)for(const [i,pair] of a.terms.entries())if(includes(pair)){
        link(el(list,'li'),tr(pair),entryURL('./guide.html',lang,'guide/'+a.id+'/topic-'+(i+1)));
      }
      output.textContent=' · '+list.children.length+' '+t('个条目','entries');
    }
    search.oninput=find;find();
  }
  const b=row(wrap);
  btn(b,'sources',t('参考文献 JSON','References JSON'),()=>download('sources.json',JSON.stringify(lib.sources,null,2)));
  btn(b,'references',t('引文 BibTeX','Cite with BibTeX'),()=>download('thalassa.bib',lib.sources.map(s=>
    '@misc{'+s.id+',\n  '+['title','author','year','edition','doi','url'].filter(k=>s[k]).map(k=>k+' = {'+String(s[k]).replace(/[{}]/g,'')+'}').join(',\n  ')+'\n}').join('\n')));
}
export async function mount(host,ctx){
  const {state,lang,t,sub,signal}=ctx;
  const tr=v=>Array.isArray(v)?t(...v):String(v??'');
  const lib=await library();
  if(signal.aborted)return;
  if(lib.errors.length)ctx.notice(t('部分课程未载入，检查本地文件或备份后刷新。','Some lessons failed to load. Check local files or back up before refreshing.')+' '+lib.errors.join(' · '));
  const l=lib.lessons.find(a=>ctx.page==='read'&&a.id===sub);
  if(!l)return directory(host,ctx,lib,tr);
  state.track=l.course;
  const track=lib.lessons.filter(a=>a.course===l.course),i=track.indexOf(l);
  const book=el(host,'article',null,'tc-article');
  const head=row(book);
  at(head,tr(tracks[l.course]),'courses');el(head,'small',(i+1)+' / '+track.length);
  at(head,t('对应实验','Experiment')+' →',l.route||l.lab);
  el(book,'h2',tr(l.title));el(book,'p',tr(l.lead),'tc-lead');
  const bar=row(book);
  const levels=[['现象','Observe'],['本科','Study'],['推导','Derive'],['学术','Sources']];
  for(const [n,pair] of levels.entries()){
    const b=btn(bar,'depth-'+n,tr(pair),()=>{state.depth=n;depth()});
    b.dataset.level=n;
  }
  const block=(level,zh,en,body,parent=book)=>{
    const a=fold(parent,t(zh,en));a.dataset.depth=level;
    if(body)el(a,'p',tr(body));
    return a;
  };
  const fn=lib.books.find(b=>b.lessons.includes(l))?.figure;
  const dispose=fn?.(el(book,'div',null,'tc-figure'),l,ctx);
  for(const s of l.sections){
    const a=el(book,'section');el(a,'h3',tr(s.title));el(a,'p',tr(s.text));
    if(s.formula){
      const f=el(a,'div',s.formula,'tc-math');f.tabIndex=0;
      if(s.variables)el(a,'p',tr(s.variables),'tech-note');
    }
    if(s.application)block(1,'工程应用','Application',s.application,a);
    if(s.derivation)block(2,'推演与依据','Reasoning',s.derivation,a);
    if(s.limit)block(2,'成立条件','Conditions',s.limit,a);
    if(s.mistake)block(1,'辨误','Pitfall',s.mistake,a);
  }
  const example=block(1,'例题','Worked example',l.example.question);
  const steps=el(example,'ol');
  for(const step of l.example.steps)el(steps,'li',tr(step));
  el(example,'strong',tr(l.example.answer));
  block(2,'适用范围','Limits',l.boundary);
  block(1,'常见误解','Common misconception',l.mistake);
  const ref=block(3,'学术来源与依据','References and evidence');
  for(const id of l.refs){
    const s=lib.sources.find(a=>a.id===id);
    if(!s)continue;
    const p=el(ref,'p');
    link(p,s.title,s.url);p.append(' · '+[s.author,s.year,s.edition,s.doi].filter(Boolean).join(' · '));
    el(p,'small','\n'+tr(s.scope)+' · '+s.license+' · '+s.checked);
  }
  function depth(){
    const d=[0,1,2,3].includes(state.depth)?state.depth:1;
    for(const a of book.querySelectorAll('details[data-depth]'))a.open=+a.dataset.depth<=d;
    for(const b of bar.children)b.setAttribute('aria-pressed',String(+b.dataset.level===d));
  }
  depth();practice(book,ctx,l,tr);
  const nav=row(book);
  at(nav,t('实验','Experiment')+' →',l.route||l.lab);
  const other=new Set([track[i-1],track[i+1],...lib.lessons.filter(a=>l.related?.includes(a.id)||a.related?.includes(l.id)||a!==l&&a.lab===l.lab&&a.course!==l.course).slice(0,5)]);
  for(const q of other)if(q)at(nav,tr(q.title),'read/'+q.id);
  if(l.atlas)link(nav,t('材料手册','Materials handbook'),entryURL('./guide.html',lang,'guide/'+l.atlas));
  return dispose;
}
