import {watchVersion} from './revision.js';
import {workspaces,helpShortcut,explainHere} from './workspaces.js';
import {engineering,activePart,apply,fork,freshProject,validateProject,materials,summary} from './tech-project.js';
import {missionCommand} from './tech-missions.js';
import {el,note,btn,fmt,link,download} from './tech-ui.js';

const $=id=>document.getElementById(id);
const params=new URL(location.href);
const refreshSpaces=workspaces($('top'),'workshop');
helpShortcut($('info'));
let edited;
$('info').onpointerdown=()=>{
  edited=document.activeElement.closest('main')?document.activeElement:null;
};
$('info').onpointercancel=()=>{edited=null};
const tabs={design:['设计','Design'],process:['加工','Cut'],structure:['组织','Grains'],measure:['计量','Gauge'],
  assembly:['装配','Fit'],missions:['任务','Tasks'],store:['工件库','Library'],record:['履历','History'],research:['研究','Research']};
const library=()=>import('./tech-library.js');
const stations={design:async()=>(await import('./tech-geometry-design.js')).mountDesign,process:async()=>(await import('./tech-process-view.js')).mountProcess,
  structure:async()=>(await import('./tech-structure-view.js')).mountStructure,measure:async()=>(await import('./tech-measure-view.js')).mountMeasure,
  assembly:async()=>(await import('./tech-assembly-view.js')).mountAssembly,missions:async()=>(await import('./tech-mission-view.js')).mountMissions,
  store:async()=>(await library()).mountLibrary,record:async()=>(await library()).mountRecord,research:async()=>(await import('./tech-exchange.js')).mountResearch};
const names={low:['低碳钢','Mild steel'],medium:['中碳钢','Medium carbon steel'],high:['高碳钢','High carbon steel'],
  aluminium:['铝','Aluminium'],copper:['铜','Copper'],iron:['纯铁','Iron'],bronze:['锡青铜','Tin bronze'],brass:['黄铜','Brass'],castIron:['铸铁','Cast iron']};
let lang=params.searchParams.get('lang');
if(!lang)try{lang=localStorage.getItem('pearlite727.lang')}catch{}
lang=['bi','en'].includes(lang)?lang:'zh';
const t=(zh,en)=>lang==='zh'?zh:lang==='en'?en:zh===en?zh:zh+' · '+en;
const materialName=(id,composition)=>{
  const c=composition?.C;
  if(Number.isFinite(c)&&(id==='alloy'||materials.find(m=>m.id===id)?.composition.C!==c))
    return 'Fe–'+Number(c.toPrecision(7))+' wt% C';
  return Object.hasOwn(names,id)?t(...names[id]):id;
};
let workshop=engineering(undefined,missionCommand),hash=null,dirty=false,writing=false;
let clean,viewport,generation=0,busy,returnFocus,sample=[.5,.1],view={settings:{}};
const currentTab=()=>Object.hasOwn(tabs,location.hash.slice(1))?location.hash.slice(1):'design';
function notice(message){
  const node=$('warning');
  node.replaceChildren();node.hidden=!message;
  if(!message)return;
  el(node,'span',message);btn(node,'clear-warning','×',()=>notice('')).setAttribute('aria-label',t('关闭','Dismiss'));
}
function error(e){
  const info=e?.name==='QuotaExceededError'?t('存储空间不足，请导出 ZIP','Storage full. Export ZIP'):e?.message??String(e);
  notice(t('操作未完成','Action failed')+' · '+info);
}
async function attempt(fn){try{return await fn()}catch(e){error(e)}}
function detail(title,content){
  const d=$('details'),body=$('detail');
  if(!d.open)returnFocus=edited??document.activeElement;
  edited=null;
  body.replaceChildren();$('heading').textContent=title;
  if(typeof content==='function')content(body);
  else el(body,'pre',JSON.stringify(content,null,2));
  if(!d.open)d.showModal();
  d.scrollTop=0;
}
function dismiss(){
  const target=returnFocus;
  $('details').close();
  if(target?.isConnected)target.focus({preventScroll:true});
}
$('details').oncancel=e=>{e.preventDefault();dismiss()};
$('dismiss').onclick=dismiss;
$('info').onclick=()=>detail(t('制造工坊','Manufacturing workshop'),host=>{
  const key=currentTab();
  explainHere(host,key,[$('part').selectedOptions[0]?.textContent,t(...tabs[key])].filter(Boolean).join(' · '),lang,returnFocus);
  for(const [a,b] of [
    ['从工件库取料，或在任务里领取毛坯。设计只改图纸，加工才改变实体。','Prepare stock in Library or start a Task. Design changes the drawing. Cutting changes the workpiece.'],
    ['拖动工件旋转，方向键微调。Ctrl / ⌘ + Z 撤销，Shift + Z 配合 Ctrl / ⌘ 重做。Esc 退出详情。','Drag or use arrow keys to rotate. Ctrl / ⌘ + Z undoes, add Shift to redo. Escape closes details.'],
    ['Ctrl / ⌘ + S 保存工程。工件库可恢复上一份快照，导出 ZIP 可离线重开。新窗口使用独立项目。','Ctrl / ⌘ + S saves here. Restore a snapshot or export ZIP from Library. New windows start separately.'],
    ['尺寸以 20 °C 和 mm 为基准，质量 g，密度 g/cm³。工序、组织、检验和服役均为教学模型，不能用于生产放行。','Geometry at 20 °C in mm, mass in g and density in g/cm³. Simulations and estimates are for education only.'],
    ['在项目中保留个人信息和图片前，确认你有权使用与分享。','Check usage and sharing rights before attaching personal data or photos.']
  ])el(host,'p',t(a,b));
  note(host,'Pearlite727 v0.18.0 · Thalassa · AGPL-3.0-only');
  link(host,t('源码与模型说明','Source and models'),'https://github.com/styayur/pearlite727/blob/'+(new URL(import.meta.url).searchParams.get('rev')??'main')+'/docs/TECHNE.md');
});
function state(){
  $('save').textContent=(lang==='bi'?t('存','Save'):t('保存','Save'))+(dirty?' *':'');
  $('save').disabled=writing||!!busy;
  $('status').textContent=workshop.scene.name+' · '+(dirty?t('未保存','Unsaved'):hash?t('已存本机','Saved locally'):t('新工程','New project'));
}
async function save(){
  if(writing||busy)return;
  writing=true;state();
  const project=workshop.scene;
  try{
    const {saveProject}=await import('./tech-archive.js');
    const next=await saveProject(project,hash);
    if(project.id===workshop.scene.id){
      hash=next;dirty=workshop.scene!==project;
      if(currentTab()==='store')draw();
    }
  }finally{writing=false;state()}
}
$('save').onclick=()=>attempt(save);
const leave=()=>!writing&&(!dirty||confirm(t('当前工程有未保存的改动，仍要离开？','Leave without saving these changes?')));
function open(project,expected=null,copy=true){
  if(!leave())return false;
  workshop=engineering(copy?fork(project):project,missionCommand);
  view={settings:{}};hash=expected;dirty=copy||!hash;sample=[.5,.1];notice('');draw();return true;
}
function committed(){
  dirty=true;notice('');draw();
}
function run(action,payload={}){
  if(busy)return false;
  try{workshop.run(action,payload);committed();return true}catch(e){error(e);return false}
}
function historyMove(method){
  if(busy)return;
  try{workshop[method]();committed()}catch(e){error(e)}
}
async function task(fn){
  if(busy)return;
  const controller=busy=new AbortController();
  const progress=v=>$('task-progress').querySelector('progress').value=v;
  const box=$('task-progress');box.hidden=false;progress(0);state();
  $('stop').onclick=()=>controller.abort();
  try{
    await fn({signal:controller.signal,progress});
    controller.signal.throwIfAborted();
  }catch(e){if(e.name==='AbortError')notice(t('已取消，原工程保持不变。','Cancelled. Project unchanged.'));else error(e)}
  finally{box.hidden=true;busy=null;state()}
}
function execute(){
  task(async({signal,progress})=>{
    const start=workshop.scene,next=structuredClone(start);
    for(const [i,op] of start.route.entries()){
      await new Promise(r=>setTimeout(r,32));signal.throwIfAborted();
      apply(next,'process',op);progress((i+1)/next.route.length);
    }
    if(start!==workshop.scene)throw Error(t('工程已切换','Project changed'));
    next.sequence++;next.updated=new Date().toISOString();validateProject(next);
    signal.throwIfAborted();workshop.restore(next);committed();
  });
}
function go(key){
  if(busy||!Object.hasOwn(tabs,key))return;
  if(currentTab()===key)draw();else location.hash=key;
}
function fixed(){
  document.documentElement.lang=lang==='zh'?'zh-CN':lang==='bi'?'zh-CN':'en';
  document.documentElement.dataset.lang=lang;
  document.title=t('制造工坊','Workshop')+' · Technē · 727';
  $('locale').value=lang;
  refreshSpaces(lang);
  $('mode').setAttribute('aria-label',t('层次','Mode'));
  $('locale').setAttribute('aria-label',t('语言','Language'));
  $('dismiss').setAttribute('aria-label',t('关闭','Close'));
  $('info').title=t('说明与快捷键','Help and shortcuts')+' (I / Alt+I)';
  $('info').setAttribute('aria-label',$('info').title);
  $('mode').replaceChildren();
  for(const [k,a,b] of [['explore','探索','Explore'],['learn','教学','Learn'],['free','自由','Free']])
    $('mode').add(new Option(t(a,b),k));
  $('part-label').textContent=t('工件','Part');
  $('stop').textContent=t('取消','Cancel');
  $('scope').textContent=t('教学模拟 · 尺寸 mm · 质量 g','Teaching simulation · mm · g');
  const nav=$('stations');nav.replaceChildren();nav.setAttribute('aria-label',t('制造流程','Stations'));
  for(const [k,v] of Object.entries(tabs)){
    const b=btn(nav,k,t(...v),()=>go(k));b.dataset.tab=k;
  }
}
$('locale').onchange=e=>{
  lang=e.target.value;
  try{localStorage.setItem('pearlite727.lang',lang)}catch{}
  const url=new URL(location.href);url.searchParams.set('lang',lang);history.replaceState(null,'',url);
  fixed();draw();
};
$('mode').onchange=e=>run('mode',{mode:e.target.value});
$('part').onchange=e=>run('select',{id:e.target.value});
let previousTab;
async function draw(){
  const token=++generation,key=currentTab(),project=workshop.scene,part=activePart(project);
  const same=key===previousTab;previousTab=key;
  const focus=same&&document.activeElement?.dataset?.action;
  const scroll=scrollY;
  document.body.removeAttribute('data-ready');
  if(typeof clean==='function')clean();
  if(typeof viewport==='function')viewport();
  clean=viewport=null;
  const host=$('controls'),adjacent=$('adjacent');
  for(const c of [host,adjacent,$('tools'),$('part'),$('readings'),$('viewport')])c.replaceChildren();
  for(const tab of $('stations').children){
    if(tab.dataset.tab===key)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
  }
  $('mode').value=project.mode;
  for(const item of project.parts)$('part').add(new Option(item.name,item.id));
  $('part').value=part.id;
  $('part').title=part.name;
  $('part').setAttribute('aria-describedby','identity');
  $('identity').textContent=materialName(part.material.id,part.material.composition)+' · r'+part.revision;
  $('identity').title=part.id;
  const tools=$('tools');
  btn(tools,'undo',t('撤销','Undo'),()=>historyMove('undo')).disabled=!workshop.previous;
  btn(tools,'redo',t('重做','Redo'),()=>historyMove('redo')).disabled=!workshop.future.length;
  btn(tools,'branch',t('分支','Branch'),()=>run('branch'));
  const wide=['store','assembly'].includes(key);
  $('object').hidden=wide;$('desk').classList.toggle('wide',wide);
  $('object').classList.toggle('long',['record','process','missions','research'].includes(key));
  const ctx={part,project,t,lang,mode:project.mode,run,go,download,notice,view,materialName,task,execute,
    detail,open,attempt,adjacent,refresh:draw,location:sample[0],depth:sample[1],
    sample(x,d){sample=[x,d]},
    attach(study,original){
      // Undo and then a different cut may reuse the same revision number.
      const solid=a=>a.history.findLast(e=>e.state).state;
      if(JSON.stringify(solid(original))!==JSON.stringify(solid(activePart(workshop.scene)))){
        notice(t('工件已改变，请重新取样。','Workpiece changed. Take a fresh sample.'));
        return false;
      }
      return run('study',study);
    },
    newProject:()=>open(freshProject(),null,false),fork:()=>open(fork(project),null,false),
    preview:g=>viewport?.preview?.(g)};
  state();
  try{
    // A station can change while its module graph is in flight. Never mount
    // the obsolete canvas, listeners or geometry worker into the new station.
    const [mount,viewApi,routes]=await Promise.all([stations[key](),
      wide?null:import('./tech-geometry-view.js'),key==='process'?library():null]);
    if(generation!==token)return;
    if(!wide){
      viewport=viewApi.mountViewport($('viewport'),ctx);
      const s=summary(part);
      for(const [z,n,v] of [['长度','Length',fmt(part.actual.length)+' mm'],[...(part.actual.block?['厚度','Height']:['首段外径','First OD']),fmt(s.diameter)+' mm'],
        ['实际质量','Mass',fmt(s.mass)+' g'],['去除量','Removed',fmt(s.chips)+' g']]){
        const r=el($('readings'),'div');el(r,'small',t(z,n));el(r,'strong',v,v.length>13?'long-value':'');
      }
    }
    clean=mount(host,ctx);
    if(key==='process')routes.mountRoute(adjacent,ctx);
    if(focus)document.querySelector('[data-action="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});
    if(same)scrollTo(0,scroll);else scrollTo(0,0);
    document.body.dataset.ready=key;
  }catch(e){if(generation===token){error(e);console.error(e)}}
}
window.addEventListener('hashchange',draw);
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
window.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||document.querySelector('dialog[open]'))return;
  const key=e.key.toLowerCase();
  if(key==='s'){e.preventDefault();attempt(save)}
  if(key==='z'&&!e.target.closest('textarea,input,[contenteditable]')){
    e.preventDefault();historyMove(e.shiftKey?'redo':'undo');
  }
});
fixed();watchVersion();draw();
if(params.searchParams.has('copy')){
  const token=params.searchParams.get('copy');
  params.searchParams.delete('copy');history.replaceState(null,'',params);
  attempt(async()=>{
    const {takeCopy}=await import('./workpiece-copy.js');
    const {workpiece}=await takeCopy(token);
    const {previewBench}=await import('./transfer-view.js');
    previewBench(workpiece,t,spec=>{
      if(!run('create',spec))return false;
      go('design');return true;
    });
  });
}
