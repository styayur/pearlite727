import {labs,record,fresh,branch,persist,list,restore,remove,pack,unpack,migrateObservations} from './project.js';
import {add,button,download,link} from './research-ui.js';
import {setLanguage} from './i18n.js';
import {active,limit,serialize} from './specimens.js';
import {entryURL,watchVersion} from './revision.js';
import {workspaces,helpShortcut,explainHere} from './workspaces.js';

const $=s=>document.getElementById(s);
const refreshSpaces=workspaces($('lab-head'),'research');
helpShortcut($('info'));
const titles={datasets:['实验数据','Data'],personal:['实验台','Laboratory'],metal:['数字金相','Metallography'],
  calibration:['模型标定','Calibration'],fields:['数值实验','Simulation'],reliability:['轮机研究','Marine']};
const recovered=new Set();
const modules={
  datasets:()=>import('./datasets-view.js'),personal:()=>import('./personal-view.js'),
  metal:()=>import('./metal-view.js'),calibration:()=>import('./calibration-view.js'),
  fields:()=>import('./fields-view.js'),reliability:()=>import('./reliability-view.js')
};
const url=new URL(location.href);
let lang=url.searchParams.get('lang');
if(!lang)try{lang=localStorage.getItem('pearlite727.lang')}catch{}
lang=lang==='bi'||lang==='both'?'both':lang==='en'?'en':'zh';
const t=(zh,en)=>lang==='zh'?zh:lang==='en'?en:zh===en?en:zh+' · '+en;
const work=$('work'),modal=$('drawer'),content=$('drawer-content'),projects=$('projects');
document.body.dataset.localized='';
let pointerFocus;
let current,project=fresh(),hash=null,controller,dispose,saveTimer,dirty=0,chain=Promise.resolve(),opener;
const route=()=>labs.includes(location.hash.slice(1))?location.hash.slice(1):'datasets';
const error=e=>{
  const node=modal.open?$('dialog-risk'):$('risk');
  node.hidden=false;node.dataset.failure='true';
  node.textContent=t('操作未完成。请检查输入或存储空间，可另存 ZIP。','Action failed. Check input or storage. Save a ZIP backup.')+' '+e.message;
  if(modal.open)node.scrollIntoView({block:'nearest'});
  if(modal.open&&dirty){
    $('risk').hidden=false;$('risk').dataset.failure='true';$('risk').textContent=node.textContent;
  }
};
const attempt=fn=>async()=>{try{await fn()}catch(e){error(e)}};
function caption(){
  const title=t('项目','Project');
  projects.textContent=lang==='both'?title.split(' · ')[0]:title;
  if(lang==='both')add(projects,'span',' · '+title.split(' · ')[1],'project-long');
  if(project.title!=='Empiria')add(projects,'span',' · '+project.title,'project-long');
  projects.setAttribute('aria-label',title+(project.title==='Empiria'?'':' · '+project.title));
  projects.title=project.title;
  specimenCaption();
  projects.toggleAttribute('data-dirty',!!dirty);
}
function specimenCaption(){
  const sample=active(project),item=sample.experiments.find(e=>e.id===sample.active[current]);
  const label=t('试样','Specimen')+' · '+sample.code;
  $('specimens').textContent=label;
  $('specimens').setAttribute('aria-describedby','active-experiment');
  $('compare').textContent=t('对照','Compare');
  $('active-experiment').textContent=[sample.treatment,item?.title||(sample.experiments.filter(e=>e.key===current).length>1?item?.id.slice(0,8):'')].filter(Boolean).join(' · ');
}
function commit(){
  clearTimeout(saveTimer);
  const ref=project;
  const task=chain.then(async()=>{
    if(!dirty||project!==ref)return;
    const seq=dirty;
    hash=await persist(ref,hash);
    if(seq===dirty){dirty=0;caption();if($('risk').dataset.failure)$('risk').hidden=true}
  });
  chain=task.catch(()=>{});
  return task;
}
function change(){
  project.updated=new Date().toISOString();dirty++;caption();clearTimeout(saveTimer);
  saveTimer=setTimeout(attempt(commit),550);
}
function navigation(){
  setLanguage(lang==='both'?'bi':lang);
  document.documentElement.dataset.lang=lang;
  $('locale').value=lang;
  refreshSpaces(lang);
  $('locale').setAttribute('aria-label',t('语言','Language'));
  $('info').title=t('说明与快捷键','Help and shortcuts')+' (I / Alt+I)';
  $('labs').setAttribute('aria-label',t('选择实验','Experiment'));
  $('info').setAttribute('aria-label',t('说明与快捷键','Help and shortcuts'));
  $('dismiss').setAttribute('aria-label',t('关闭','Close'));
  const nav=$('labs'),menu=$('small-labs');
  nav.replaceChildren();menu.replaceChildren();
  for(const key of labs){
    const title=t(...titles[key]),a=add(nav,'a',title);
    a.href='#'+key;
    if(key===current)a.setAttribute('aria-current','page');
    menu.add(new Option(title,key));
  }
  menu.value=current;menu.setAttribute('aria-label',t('选择实验','Experiment'));
  menu.onchange=()=>go(menu.value);
  caption();
}
const loadingStyles=new Map();
function stylesheet(key){
  const url=new URL('./'+key+'-view.css',import.meta.url);
  url.search=new URL(import.meta.url).search;
  if([...document.styleSheets].some(s=>s.href===url.href))return;
  if(loadingStyles.has(key))return loadingStyles.get(key);
  const request=new Promise((resolve,reject)=>{
    const l=document.createElement('link');
    l.href=url;l.rel='stylesheet';l.onload=resolve;
    l.onerror=()=>{l.remove();reject(Error(key+' CSS'))};
    document.head.append(l);
  }).finally(()=>loadingStyles.delete(key));
  loadingStyles.set(key,request);
  return request;
}
async function render(key,payload,retry=false){
  retry=retry||recovered.has(key);
  controller?.abort();dispose?.();dispose=null;
  controller=new AbortController();
  const {signal}=controller;
  current=key;navigation();
  document.title=t(...titles[key])+' · Pearlite727';
  work.removeAttribute('data-ready');work.className='';work.replaceChildren();
  const status=add(work,'p',t('读取实验…','Opening experiment…'));
  status.setAttribute('role','status');
  try{
    const [api]=await Promise.all([retry?import('./'+key+'-view.js?retry'):modules[key](),stylesheet(key)]);
    if(signal.aborted)return;
    status.remove();
    const host=add(work,'div');host.dataset.lab=key;
    let mounted=false;
    const release=await api.mount(host,{lang,t,signal,go,download,payload,
      remaining:()=>limit-new TextEncoder().encode(serialize(project)).length,
      state:structuredClone(project.records[key]?.state??null),
      save(state,options){
        if(signal.aborted)return;
        try{record(project,key,state,options)}
        catch(e){error(e);throw e}
        specimenCaption();
        if(!options?.passive&&(mounted||payload?.workpiece))change();
      }});
    if(signal.aborted){release?.();return}
    if(retry)recovered.add(key);
    mounted=true;dispose=release;work.dataset.ready=key;
  }catch(e){
    if(signal.aborted)return;
    work.replaceChildren();
    add(work,'p',t('无法载入，请核对离线包或项目版本。','Could not load. Check the package or project version.')+' '+e.message,'problem');
    button(work,t('重试','Retry'),()=>render(key,payload,true));
  }
}
function draft(){
  return current==='personal'&&!!(work.querySelector('.pl-import [data-pl=paste]')?.value||
    work.querySelector('.pl-import [data-pl=file]')?.files.length||work.querySelector('.pl-import [data-pl=confirm]'));
}
function leaveDraft(){
  return !draft()||confirm(t('尚未确认导入。离开会舍弃预览和粘贴内容，继续吗？','Discard the unconfirmed import preview and pasted text?'));
}
function go(key,payload,checked=false){
  if(!checked&&!leaveDraft()){$('small-labs').value=current;return}
  if(!labs.includes(key))return;
  if(location.hash!=='#'+key)history.pushState(null,'','#'+key);
  window.scrollTo(0,0);render(key,payload);work.focus({preventScroll:true});
}
let drawerSignal;
function drawer(title){
  drawerSignal?.abort();drawerSignal=new AbortController();
  if(!modal.open)opener=pointerFocus??document.activeElement;
  pointerFocus=null;
  $('drawer-title').textContent=title;
  content.replaceChildren();
  const alert=add(content,'div','','problem');alert.id='dialog-risk';alert.hidden=true;alert.setAttribute('role','alert');
  modal.showModal();modal.scrollTop=0;
}
modal.onclose=()=>{
  if(modal.open)return;
  drawerSignal?.abort();content.replaceChildren();
};
function dismiss(){
  const target=opener;
  modal.close();
  if(target?.isConnected)target.focus({preventScroll:true});
}
modal.oncancel=e=>{e.preventDefault();dismiss()};
$('dismiss').onclick=dismiss;
$('info').onpointerdown=()=>{
  pointerFocus=work.contains(document.activeElement)?document.activeElement:null;
};
$('info').onpointercancel=()=>{pointerFocus=null};
$('info').onclick=()=>{
  drawer(t('研究实验室','Research lab'));
  explainHere(content,current,$('specimens').textContent+' · '+t(...titles[current]),lang,opener);
  add(content,'strong','Pearlite727 · '+document.querySelector('[name=application-version]').content);
  add(content,'p',t('选择数据，核对单位，再打开实验。保留原始值，记录假设、排除原因和处理过程。数值与图像留在浏览器，项目可导出到本机。','Choose data, check units and open a lab. Preserve observations and document exclusions and assumptions. Files stay in this browser. Export a local backup from Project.'));
  add(content,'p',t('Ctrl / ⌘ + S 保存，Esc 关闭。切换实验保留当前项目。新窗口从空项目开始，打开项目可恢复本地记录。','Ctrl / ⌘ + S saves. Esc closes this panel. Labs share a project. New windows start blank. Open a local project to resume.'));
  add(content,'p',t('点试样编号可管理试样、导入多表或建立实验分支。表格自动另存。切换处理方法前先建分支，点对照查看两份读数。','Select the specimen ID to manage samples, import tables or branch an analysis. Tables are kept separately. Branch before changing methods and use Compare to review readings.'));
  add(content,'p',t('L0 示意 · L1 定性 · L2 理论计算 · L3 条件标定 · L4 独立验证。教学结果不得用于工程放行。','L0 illustration · L1 trend · L2 theory · L3 conditional calibration · L4 independent validation. No engineering sign-off.'));
  link(content,t('学习路线','Study routes'),entryURL('./',lang,'guide/curriculum'));
  link(content,t('源码、方法与许可','Source, methods and licences'),'https://github.com/styayur/pearlite727/tree/main');
};
function checkbox(title){
  const label=add(content,'label'),input=add(label,'input');
  input.type='checkbox';label.append(title);return input;
}
async function use(next,expected=null,skip=false,checked=false){
  if(!checked&&!leaveDraft())return;
  const owner=project,session=drawerSignal;
  if(!skip)await commit();
  if(session?.signal.aborted||owner!==project||!modal.open)return false;
  modal.close();clearTimeout(saveTimer);dirty=0;project=next;hash=expected;
  $('risk').hidden=true;delete $('risk').dataset.failure;
  if(!hash&&(project.parent||project.specimens.some(s=>s.experiments.length)))change();
  go(Object.keys(next.records)[0]??'datasets',undefined,true);
  return true;
}
async function manage(){
  drawer(t('本地研究项目','Local research project'));
  const workshop=add(content,'a',t('打开制造工坊','Open manufacturing workshop'));
  workshop.href=entryURL('./techne.html',lang);workshop.target='_blank';workshop.rel='noopener';
  const {signal}=drawerSignal,owner=project;
  const field=(name,key,tag='input')=>{
    const input=add(add(content,'label',name),tag);if(tag==='input')input.type='text';
    input.value=project[key]??'';input.maxLength=tag==='input'?90:8000;
    input.oninput=()=>{project[key]=input.value;change()};
  };
  field(t('项目名','Name'),'title');
  const row=add(content,'div',null,'actions');
  button(row,t('保存','Save'),attempt(async()=>{change();await commit();if(!signal.aborted&&modal.open)await manage()}),'primary');
  button(row,t('新建','New'),attempt(()=>use(fresh())));
  for(const linked of [false,true])button(row,linked?t('分支','Branch'):t('复制','Copy'),attempt(async()=>{
    if(!leaveDraft())return;
    try{await commit()}
    catch(e){
      if(linked||signal.aborted||!modal.open||!confirm(t('原件未保存。是否将当前编辑另存为独立副本？','Original could not be saved. Keep these edits in a separate copy?')+' '+e.message))throw e;
    }
    if(signal.aborted||!modal.open||owner!==project)return;
    await use(branch(project,project.title+(linked?' ↗':' +'),linked),null,true,true);
  }));
  add(content,'small',[project.id,...Object.keys(project.records).map(k=>t(...titles[k]))].join(' · '));
  button(row,t('管理试样','Manage specimens'),()=>samples());
  field(t('研究问题、假设与结论','Question, hypothesis and conclusions'),'notes','textarea');
  field(t('文献、DOI 与许可','References, DOIs and terms'),'references','textarea');
  const section=add(content,'section');
  add(section,'h3',t('实验包 · ZIP','Experiment package · ZIP'));
  const scope=add(add(section,'label',t('导出范围','Export scope')),'select');
  scope.id='zip-scope';
  scope.add(new Option(t('全部试样','Entire project')+' · '+project.specimens.length,''));
  for(const s of project.specimens)scope.add(new Option(s.code,s.id));
  const scopeNote=add(section,'small');
  scope.onchange=()=>{scopeNote.textContent=scope.value?t('单试样包省略整个项目的笔记和文献。','Single-specimen archives omit project notes and references.'):''};
  const raw=checkbox(t('包含原始表格（含列名）、处理步骤和照片文件（可能含 EXIF）','Include raw tables, steps and photos (headers and possible EXIF)'));
  const metadata=checkbox(t('包含名称、试样编号、备注、工件与敏感元数据','Include names, specimen codes, notes, workpiece and sensitive metadata'));
  const annotations=checkbox(t('包含金相标注与处理图层','Include image annotations and processing layers'));
  const figure=checkbox(t('附当前首幅画布（含可见图像和标注）','Attach first visible canvas including visible images and annotations'));
  add(content,'p',t('完整复算请勾选前三项。精简包仍含表单参数、缸径读数、数值场和结果，分享前请核查。','Select the first three options for full replay. Reduced packages still contain parameters, bore readings, fields and results. Review before sharing.'));
  const actions=add(content,'div',null,'actions');
  button(actions,t('导出 ZIP','Export ZIP'),attempt(async()=>{
    if(figure.checked&&scope.value&&scope.value!==project.specimen)
      throw Error(t('请先打开该试样，或取消附图。','Open that specimen first or omit the canvas.'));
    let png;
    if(figure.checked){
      const canvas=[...work.querySelectorAll('canvas')].find(c=>c.getClientRects().length);
      if(!canvas)throw Error(t('当前无可见画布','No visible canvas'));
      png=new Uint8Array(await (await new Promise(resolve=>canvas.toBlob(resolve))).arrayBuffer());
    }
    download('Pearlite727-'+(scope.value||project.id)+'.zip',await pack(project,{specimen:scope.value||undefined,raw:raw.checked,metadata:metadata.checked,annotations:annotations.checked,figure:png}));
  }));
  const input=add(add(content,'label',t('导入项目 ZIP 或 Episteme 热膨胀、疲劳 JSON','Import project ZIP or Episteme thermal or fatigue JSON')),'input');
  input.type='file';input.accept='.zip,.json';input.id='import-project';
  const loading=add(content,'div',null,'actions');
  input.onchange=attempt(async()=>{
    const file=input.files[0];if(!file)return;
    const task=new AbortController(),combined=AbortSignal.any([task.signal,drawerSignal.signal]);
    const progress=add(loading,'progress');
    progress.setAttribute('aria-label',t('读取实验包','Reading project'));progress.value=0;
    button(loading,t('取消','Cancel'),()=>task.abort());
    const frozen=[...content.querySelectorAll('input,select,button,textarea')].filter(el=>!loading.contains(el)&&!el.disabled);
    for(const el of frozen)el.disabled=true;
    try{
      const {project:p,incomplete}=/\.json$/i.test(file.name)?
        {project:await migrateObservations(file),incomplete:[]}:
        await unpack(file,{signal:combined,progress:v=>progress.value=v});
      if(combined.aborted||!modal.open||!leaveDraft())return;
      await commit();
      if(combined.aborted||!modal.open)return;
      await use(p,null,true,true);
      if(incomplete.length){$('risk').hidden=false;$('risk').textContent=t('仅可查看结果，缺原始数据或标注。','Results only, missing originals or annotations.')+incomplete.join(', ')}
    }catch(e){if(!combined.aborted)throw e}
    finally{
      for(const el of frozen)el.disabled=false;
      loading.replaceChildren();input.value='';
    }
  });
  for(const format of ['bib','ris'])button(actions,format==='bib'?'BibTeX':'RIS',()=>{
    const repo='https://github.com/styayur/pearlite727/releases/tag/v0.18.0';
    const source=format==='bib'?'@software{Pearlite727Thalassa, title={Pearlite727: Thalassa}, version={0.18.0}, url={'+repo+'}}':
      'TY  - COMP\nTI  - Pearlite727 · Thalassa\nET  - 0.18.0\nUR  - '+repo+'\nER  - \n';
    download('Pearlite727.'+format,source);
  });
  const stored=add(content,'section');
  add(stored,'h3',t('浏览器存档与上一份快照','Browser records and previous snapshots'));
  const all=await list();
  if(signal.aborted)return;
  for(const item of all.sort((a,b)=>b.updated.localeCompare(a.updated))){
    const group=add(stored,'div',null,'actions');
    add(group,'strong',item.title+' · '+item.updated.replace('T',' ').slice(0,16)+' UTC');
    for(const previous of [false,true])button(group,previous?t('上一份','Previous'):t('打开','Open'),attempt(async()=>{
      await commit();
      if(signal.aborted||owner!==project||!modal.open)return;
      const result=await restore(item.id,previous);
      if(signal.aborted||owner!==project||!modal.open||!await use(result.project,result.hash))return;
      if(result.recovered){$('risk').hidden=false;$('risk').textContent=t('已从上一份快照恢复为副本。','Recovered a copy of the previous snapshot.')}
    }));
    button(group,t('删除','Delete'),attempt(async()=>{
      if(item.id===project.id&&!leaveDraft())return;
      if(!confirm(t('删除项目和快照？','Delete project and snapshot?')+' '+item.title))return;
      if(item.id===project.id)clearTimeout(saveTimer);
      await chain;
      if(signal.aborted||owner!==project||!modal.open){if(dirty)change();return}
      await remove(item.id,item.id===project.id?hash:item.hash);
      if(item.id===project.id){
        hash=null;
        if(signal.aborted||!modal.open){change();return}
        await use(fresh(),null,true,true);
      }else if(!signal.aborted&&modal.open)await manage();
    }),'danger');
  }
}
async function samples(tab){
  drawer(t('试样与实验','Specimens and experiments'));
  const signal=AbortSignal.any([controller.signal,drawerSignal.signal]);
  const status=add(content,'p',t('正在打开试样…','Opening specimens…'));
  status.setAttribute('role','status');
  let workbook;
  try{
    ({workbook}=await import('./specimen-view.js').catch(()=>import('./specimen-view.js?retry')));
  }catch(e){if(!signal.aborted){status.remove();error(e)}return}
  if(signal.aborted||!modal.open)return;
  status.remove();
  workbook(content,{project,t,titles,current,tab,attempt,change,error,
    open(key,mutate){
      if(!leaveDraft())return;
      const next=mutate();
      if(next)project=next;
      change();modal.close();go(key,undefined,true);
    },
    signal,
    manage:attempt(manage)
  });
}
$('specimens').onclick=()=>samples();
$('compare').onclick=()=>samples('compare');
projects.onclick=attempt(manage);
$('locale').onchange=()=>{
  if(!leaveDraft()){$('locale').value=lang;return}
  lang=$('locale').value;
  const url=new URL(location.href);
  url.searchParams.set('lang',lang==='both'?'bi':lang);
  history.replaceState(null,'',url);render(current);
};
window.addEventListener('hashchange',()=>{
  if(!leaveDraft()){history.replaceState(null,'','#'+current);return}
  render(route());
});
window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();change();attempt(commit)()}
});
window.addEventListener('beforeunload',e=>{if(dirty||draft()){e.preventDefault();e.returnValue=true}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)attempt(commit)()});
watchVersion();
const transfer=url.searchParams.get('copy');
const study=url.searchParams.get('study');
if(study){
  url.searchParams.delete('study');history.replaceState(null,'',url);
  try{
    const {receive}=await import('./research-techne.js');
    await receive(study,{t,owner:()=>project,render,change,error});
  }catch(e){error(e);render(route())}
}else if(transfer&&route()==='reliability'){
  url.searchParams.delete('copy');history.replaceState(null,'',url);
  try{
    const {takeCopy}=await import('./workpiece-copy.js');
    await render('reliability',await takeCopy(transfer));
  }catch(e){error(e);render(route())}
}else render(route());
