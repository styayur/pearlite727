import {entryURL,watchVersion} from './revision.js';
import {workspaces,helpShortcut} from './workspaces.js';
import {el,btn,link,download,row,fold} from './tech-ui.js';
import {takeCopy} from './workpiece-copy.js';
import {freshProject,activePart,validateProject} from './tech-project.js';

const $=id=>document.getElementById(id),refresh=workspaces($('top'),'thalassa');
const routes={
  courses:['课程','Courses',()=>import('./t-course.js'),'./t-course.css'],
  fits:['互换性','Fits',()=>import('./t-draft-fits.js'),'./t-draft.css','draft-f1'],
  drawing:['制图','Drawing',()=>import('./t-draft-drawing.js'),'./t-draft.css','draft-d1'],
  stress:['应力','Stress',()=>import('./t-mech-stress.js'),'./t-mech.css','mech-section'],
  fem:['有限元','FEM',()=>import('./t-mech-fem.js'),'./t-mech.css','mech-element'],
  materials:['船材','Materials',()=>import('./t-materials.js'),'./t-field.css','mat-cell'],
  bearing:['润滑','Bearings',()=>import('./t-marine-bearing.js'),'./t-marine.css','marine-bearing'],
  shaft:['轴系','Shafts',()=>import('./t-marine-shaft.js'),'./t-marine.css','marine-shaft'],
  diesel:['柴油机','Diesel',()=>import('./t-marine-diesel.js'),'./t-marine.css','marine-diesel'],
  flow:['流体','Flow',()=>import('./t-marine-flow.js'),'./t-marine.css','marine-flow'],
  failure:['调查','Failure',()=>import('./t-failure.js'),'./t-field.css','mat-fracture'],
  evidence:['实证','Evidence',()=>import('./t-evidence.js'),'./t-field.css','mat-ndt'],
  voyage:['综合任务','Voyage',()=>import('./t-voyage.js'),'./t-field.css','mat-datum']
};
const url=new URL(location.href),token=url.searchParams.get('copy');
let lang=['bi','en'].includes(url.searchParams.get('lang'))?url.searchParams.get('lang'):'zh';
const t=(zh,en)=>lang==='zh'?zh:lang==='en'?en:zh+' · '+en;
const name=k=>t(...routes[k]);
let book,controller,dispose,key,sub,opener,pointed,previous,latest;
const current=()=>activePart(book.project);
const mate=()=>book.project.parts.find(p=>p.id===book.sleeve&&p!==current())??null;
const label=p=>p.name+' · '+p.id.slice(0,8)+' / r'+p.revision;
const warn=s=>{$('warning').hidden=!s;$('warning').textContent=s||''};
const plain=p=>({project:p,labs:{},reports:[],sleeve:null});
const close=()=>{
  const saved=opener;
  $('folio').close();
  if(saved?.isConnected)saved.focus({preventScroll:true});
};
$('folio').oncancel=e=>{e.preventDefault();close()};
$('dismiss').onclick=close;
function dialog(title){
  if(!$('folio').open)opener=pointed??document.activeElement;
  pointed=null;
  $('heading').textContent=title;
  const box=$('inside');box.replaceChildren();
  $('folio').showModal();$('folio').scrollTop=0;
  return box;
}
function go(route){
  if(location.hash==='#'+route)render(true);
  else location.hash=route;
}
function menu(){
  document.documentElement.lang=lang==='en'?'en':'zh-CN';
  $('locale').value=lang;
  refresh(lang);
  const title=t('工程实验','Engineering labs');
  $('station').setAttribute('aria-label',title);
  $('stations').setAttribute('aria-label',title);
  $('stations').replaceChildren();$('station').replaceChildren();
  $('logbook').textContent=t('工程','Project');
  $('dismiss').setAttribute('aria-label',t('关闭','Close'));
  $('info').setAttribute('aria-label',t('说明','Help'));
  $('primaryName').textContent=t('工件','Part');
  $('mateName').textContent=t('配件','Mate');
  for(const id of Object.keys(routes)){
    const a=el($('stations'),'a',name(id));a.href='#'+id;
    $('station').add(new Option(name(id),id));
    if(id===key){a.setAttribute('aria-current','page');$('station').value=id}
  }
  document.title=name(key)+' · Thalassa · Pearlite727';
  const read=routes[key][4];
  $('piece').hidden=!read;
  $('mate').hidden=!['shaft','fits','bearing','drawing'].includes(key);
  if(read){
    $('lesson').textContent=t('阅读原理','Read theory')+' ↗';$('lesson').href='#read/'+read;
    const p=book.project;
    $('part').replaceChildren();$('sleeve').replaceChildren(new Option(t('未选','None'),''));
    for(const q of p.parts){
      $('part').add(new Option(label(q),q.id));
      if(q!==current())$('sleeve').add(new Option(label(q),q.id));
    }
    $('part').value=p.active;$('sleeve').value=mate()?.id||'';
  }
}
const styleCache=new Map();
function style(path){
  if(!styleCache.has(path))styleCache.set(path,new Promise((resolve,reject)=>{
    const s=el(document.head,'link');s.rel='stylesheet';s.href=path;
    s.onload=resolve;s.onerror=()=>{s.remove();styleCache.delete(path);reject(Error(path))};
  }));
  return styleCache.get(path);
}
async function render(focus=false){
  controller?.abort();dispose?.();dispose=latest=null;
  controller=new AbortController();
  const {signal}=controller;
  const [page,arg='']=location.hash.slice(1).split('/');
  key=Object.hasOwn(routes,page)?page:'courses';
  sub=/^[a-zA-Z0-9_-]{1,64}$/.test(arg)?arg:'';
  warn();menu();
  const area=$('experiment');
  area.replaceChildren();area.setAttribute('aria-busy','true');
  if(focus){scrollTo(0,0);area.focus({preventScroll:true})}
  const host=el(area,'div');host.dataset.lab=key;
  const [,,load,css]=routes[key],project=book.project;
  const ctx={key,sub,page,signal,lang,t,project,part:current(),sleeve:mate(),parts:project.parts,
    state:book.labs[key]??={},labs:book.labs,go,notice:s=>{if(!signal.aborted)warn(s)},
    commit(next,mateId){
      if(key!=='voyage'||signal.aborted||next.id!==project.id)throw Error('Project mismatch');
      Object.assign(project,validateProject(next));
      book.sleeve=mateId??null;menu();
    },
    record(data){
      if(signal.aborted)return;
      const raw=JSON.stringify(data,(k,v)=>{
        if(typeof v==='number'&&!Number.isFinite(v))throw Error('Non-finite result');
        return v;
      });
      if(raw.length>131072)throw Error('128 KiB');
      latest={station:key,at:new Date().toISOString(),project:project.id,selection:[current(),mate()].filter(Boolean).map(({id,revision})=>({id,revision})),data:JSON.parse(raw)};
    }};
  try{
    const [{mount}]=await Promise.all([load(),style(css),page==='read'&&sub.startsWith('draft-')?style('./t-draft.css'):page==='read'&&sub.startsWith('mech-')?style('./t-mech.css'):null]);
    if(signal.aborted)return;
    const clean=await mount(host,ctx);
    if(typeof clean==='function'){
      if(signal.aborted)clean();else dispose=clean;
    }
    if(!signal.aborted)host.dataset.ready='';
  }catch(e){
    if(signal.aborted)return;
    console.error(e);host.replaceChildren();
    el(host,'p',t('载入失败。工程保留在本页，可备份后重试。','Load failed. Back up this tab before retrying.')+' '+e.message);
    btn(host,'retry',t('重试','Retry'),()=>render());
    btn(host,'reset',t('只重置此实验','Reset this lab'),()=>{delete book.labs[key];render()});
  }finally{if(!signal.aborted)area.removeAttribute('aria-busy')}
}
$('station').onchange=()=>go($('station').value);
$('locale').onchange=()=>{
  lang=$('locale').value;
  const u=new URL(location.href);u.searchParams.set('lang',lang);
  history.replaceState(null,'',u);render();
};
$('part').onchange=()=>{
  book.project.active=$('part').value;book.sleeve=mate()?.id||null;render();
};
$('sleeve').onchange=()=>{book.sleeve=$('sleeve').value||null;render()};
$('info').onpointerdown=()=>{pointed=$('experiment').contains(document.activeElement)?document.activeElement:null};
$('info').onpointercancel=()=>{pointed=null};
$('info').onclick=()=>{
  const host=dialog(name(key));
  el(host,'strong',book.project.name+' / '+label(current()));
  const f=opener?.closest('main')?opener:null;
  const readout=f?.getAttribute('aria-valuetext')||f?.getAttribute('aria-label')||f?.labels?.[0]?.firstChild?.nodeValue;
  if(readout)el(host,'p',readout);
  el(host,'p',t('在制造工坊的工件库发送副本，或在工程中导入 ZIP。选定工件后，在实验里明确采用实物尺寸。手动参数与工件分开保留。','Send a copy from the Technē library or open a ZIP in Project. Select a part and explicitly apply its dimensions in the lab. Manual settings remain separate.'));
  el(host,'p',t('建议先写下预期，再改变一个量。查阅原理后用浏览器后退。按 i 或 Alt+I 查看说明，Esc 返回原控件。','Predict the change, then vary one input. Go back after reading theory. Use i or Alt+I for help and Esc to return to your control.'));
  el(host,'p',t('计算与示意仅供教学。请在工程中归档结果并下载副本，关闭标签页会丢失未导出的修改。','For study only. Record a result and download a backup under Project. Closing the tab loses unexported changes.'));
  el(host,'p','Pearlite727 v0.18.0 · Thalassa · AGPL-3.0-only');
  link(host,t('对应源码','Corresponding source'),'https://github.com/styayur/pearlite727/tree/'+(new URL(import.meta.url).searchParams.get('rev')??'main'));
};
helpShortcut($('info'));
function swap(next){
  previous=book;book=next;close();render(true);
}
function logbook(){
  const host=dialog(t('工程与实验记录','Project and lab records'));
  const problem=el(host,'p');problem.setAttribute('role','alert');
  const attempt=async fn=>{try{await fn()}catch(e){problem.textContent=e.message}};
  const p=book.project;
  el(host,'strong',p.name+' · '+p.parts.length+' '+t('件','parts'));
  el(host,'p',t('在本页独立操作。备份包含工件、个人研究附件、已答习题和当前各实验参数，分享前请核对授权。','This tab uses its own copy. Backups include parts, attached studies, answers and lab inputs. Check permissions before sharing.'));
  const actions=row(host);
  btn(actions,'archive',t('记录本次计算','Keep this result'),()=>{
    if(book.reports.length>=100){problem.textContent=t('记录已满，请先导出。','Record limit reached. Export first.');return}
    book.reports.push(latest);logbook();
  }).disabled=!latest||book.reports.includes(latest);
  btn(actions,'backup',t('导出工程 ZIP','Backup ZIP'),()=>attempt(async()=>{
    const {pack}=await import('./t-archive.js');
    download('Thalassa.zip',await pack(book));
  }),true);
  btn(actions,'json',t('记录 JSON','Records JSON'),()=>download('records.json',JSON.stringify(book.reports,null,2))).disabled=!book.reports.length;
  if(previous)btn(actions,'undo',t('切换回上一个工程','Return to previous project'),()=>swap(previous));
  const input=el(el(host,'label',t('读取 Technē 或 Thalassa 副本','Open a Technē or Thalassa copy')),'input');
  input.type='file';input.accept='.zip';input.id='open-project';
  const review=el(host,'div');let token=0;
  input.onchange=()=>attempt(async()=>{
    const id=++token,file=input.files[0];input.value='';review.replaceChildren();problem.textContent='';
    if(!file)return;
    const {unpack}=await import('./t-archive.js');
    const next=await unpack(file);
    if(id===token&&host.contains(review)){
      el(review,'p',next.project.name+' · '+next.project.parts.map(label).join(' / '));
      btn(review,'accept',t('切换到此副本','Switch to copy'),()=>swap(next));
    }
  });
  if(latest)el(fold(host,t('当前结果','Current result')+' · '+latest.data.title),'pre',JSON.stringify(latest,null,2));
  el(host,'h3',t('保留的记录','Saved records')+' · '+book.reports.length);
  for(const [i,r] of book.reports.entries()){
    const f=fold(host,(i+1)+' · '+r.data.title);
    if(r.selection.some(q=>p.parts.find(a=>a.id===q.id)?.revision!==q.revision)){
      el(f,'p',t('历史快照。工件已加工，请按记录的修订号核对。','Historical snapshot. A part has changed since this result.'));
    }
    el(f,'pre',JSON.stringify(r,null,2));
    btn(f,'remove',t('移除此条','Remove this record'),()=>{book.reports.splice(i,1);logbook()});
  }
  link(host,t('打开制造工坊','Open Technē'),entryURL('./techne.html',lang,'store'));
}
$('logbook').onclick=logbook;
async function start(){
  watchVersion();
  book=plain(freshProject());
  if(token){
    url.searchParams.delete('copy');history.replaceState(null,'',url);
    try{
      const copy=await takeCopy(token);
      const p=validateProject(copy.workpiece.project);
      book=plain(p);
    }catch(e){await render();warn(e.message);return}
  }
  await render();
}
addEventListener('hashchange',()=>render(true));
start();
