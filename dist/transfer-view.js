// Loaded only when the user requests a transfer. The preview works from a
// private snapshot. Nothing enters either workshop until the user accepts.
import {benchCarrier,benchEnvelope,checkTransfer,partPacket,transferBytes} from './geometry-transfer.js';
import {apply,fromBench,validateTransferredPart} from './tech-project.js';
import {properties,diameter,base} from './tech-geometry.js';
import {geometryMesh} from './tech-geometry-mesh.js';
import {renderSolid} from './tech-geometry-render.js';
import {buildMesh} from './bench-mesh.js';
import {el,btn,fmt,download} from './tech-ui.js';
import {tr} from './tech-process-labels.js';
import {copyForSandbox,copyForWorkshop} from './workpiece-copy.js';
import {digest} from './archive.js';
const style=document.createElement('link');
style.rel='stylesheet';style.href=new URL('./transfer.css',import.meta.url);
document.head.append(style);
// Translate built-in Sandbox labels only. Preserve user names and source data.
function displayName(t,p){
  const m=p.material;
  if(!m||m.name!==p.name)return p.name;
  const names={iron:['纯铁','Iron'],medium:['中碳钢','Medium-carbon steel'],low:['低碳钢','Low-carbon steel'],
    high:['高碳钢','High-carbon steel'],copper:['铜','Copper'],aluminium:['铝','Aluminium']};
  const key=Object.hasOwn(names,m.id)?names[m.id]:null;
  if(key&&key[0]===p.name)return t(...key);
  for(const [zh,en] of [['自配铁碳','Custom Fe–C'],['混合铁碳','Blended Fe–C']]){
    if(p.name.startsWith(zh+' · '))return t(zh,en)+p.name.slice(zh.length);
  }
  return p.name;
}
function issue(t,e){
  const key=String(e.message);
  if(key==='transfer/hash')return t('工件文件的校验值不符。请重新导出并选择完整文件。','The workpiece checksum does not match. Export again and select the complete file.');
  if(key==='transfer/bounds')return t('台面可接收的外廓各边为 1–320 mm。可先导出工件，原尺寸不变。','Each bench extent must be 1–320 mm. Export the workpiece to retain its dimensions.');
  if(key==='transfer/size')return t('工件副本上限为 12 MiB，现场上限为 32 MB。请先导出工程。','A workpiece copy can hold 12 MiB and a scene 32 MB. Export the project first.');
  if(key==='transfer/conflict')return t('工件已更改或正在拿持，请放下并重新预览。','The workpiece changed or is being held. Put it down and preview again.');
  if(key.startsWith('process-'))return tr(t,key);
  return t('未导入。请检查工件格式、质量和历史版本。','Import stopped. Check the workpiece format, mass and revision history.');
}
function modal(t,title){
  const origin=document.activeElement;
  const dialog=el(document.body,'dialog',null,'geometry-transfer');
  dialog.dataset.localized='';dialog.setAttribute('aria-labelledby','transfer-title');
  const head=el(dialog,'header');el(head,'h2',title).id='transfer-title';
  const cancel=btn(head,'transfer-cancel',t('取消','Cancel'),()=>dialog.close());
  const body=el(dialog,'div',null,'gt-body');
  const notice=el(dialog,'p',null,'gt-error');
  notice.setAttribute('role','alert');
  const actions=el(dialog,'footer');
  const watch=[];
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('close',()=>{
    for(const fn of watch)fn();
    dialog.remove();
    if(origin?.isConnected)origin.focus({preventScroll:true});
  },{once:true});
  function action(host,id,label,run,main=false){
    return btn(host,id,label,async e=>{
      const b=e.currentTarget;
      if(b.disabled)return;
      b.disabled=true;notice.textContent='';
      try{if(await run())dialog.close()}
      catch(error){notice.textContent=issue(t,error)}
      finally{b.disabled=false}
    },main);
  }
  return {body,actions,dialog,notice,watch,action,show(){dialog.showModal();cancel.focus({preventScroll:true})}};
}
function snapshotMesh(item,L){
  const vertices=[],faces=[];
  for(const {points} of buildMesh(item,false,112)){
    faces.push(points.map(([x,y,z])=>vertices.push([x*10+L/2,-z*10,y*10])-1));
  }
  return {vertices,faces};
}
function render(view,t,spec,source){
  const g=spec.actual;
  const models=el(view.body,'div',null,'gt-models');
  const state={view:'iso',angle:.49,elevation:.38,zoom:1,panX:0,panY:0,station:.5};
  const panels=[];
  function panel(title,mesh,body=g){
    const fig=el(models,'figure');
    el(fig,'figcaption',title);
    const canvas=el(fig,'canvas');
    // Keep the layout independent of the device-pixel backing store while
    // the lazy stylesheet is in flight, or if it never arrives.
    canvas.style.width='100%';
    canvas.style.height='clamp(145px,25dvh,230px)';
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title);
    panels.push({canvas,mesh,body});
  }
  const comparing=source&&spec.source?.approximate;
  if(comparing){
    const [length,height,width]=source.fabrication?.geometry.box??[];
    // End-view dimensions must describe the original rectangle, including
    // corners that will be removed by a round-wall approximation.
    const body=length?base(length,width,height):g;
    panel(t('台面原形','Original on bench'),snapshotMesh(source,g.length),body);
  }
  panel(comparing?t('转入后的形状','Proposed geometry'):t('工件实形','As manufactured'),geometryMesh(g,g.sections.length>60?24:64));
  const controls=el(view.body,'div',null,'gt-views');
  const draw=()=>{for(const {mesh,canvas,body} of panels)renderSolid(canvas,mesh,body,state,spec.material.id)};
  const buttons=[];
  const views=[['iso',t('轴测','3D')],['top',t('俯视','Top')],['side',t('端面','End')]];
  if(!comparing)views.push(['section',t('剖视','Section')]);
  for(const [key,text] of views){
    const b=btn(controls,'transfer-'+key,text,()=>{
      state.view=key;for(const a of buttons)a.setAttribute('aria-pressed',String(a===b));draw();
    });
    b.setAttribute('aria-pressed',String(key==='iso'));buttons.push(b);
  }
  const turn=el(controls,'input');turn.type='range';turn.min=-180;turn.max=180;turn.value=28;
  turn.setAttribute('aria-label',t('旋转预览','Rotate preview'));
  turn.oninput=()=>{state.angle=turn.valueAsNumber*Math.PI/180;buttons[0].click()};
  // Writes to a canvas in ResizeObserver can synchronously resize its grid
  // in WebKit. Track the rendered size and paint at most once per frame.
  let frame=0,last='';
  const schedule=()=>{
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(!view.dialog.open||!models.clientWidth||!models.clientHeight)return;
      const key=[devicePixelRatio,...panels.flatMap(({canvas})=>[canvas.clientWidth,canvas.clientHeight])].join(',');
      if(key===last)return;
      last=key;draw();
    });
  };
  const observer=new ResizeObserver(schedule);
  observer.observe(models);
  for(const {canvas} of panels)observer.observe(canvas);
  view.watch.push(()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame)});
}
function describe(view,t,spec,item){
  const {actual:g,source:s,material:m}=spec,p=spec.resume??spec;
  const q=properties(g),dims=benchEnvelope(g).map(x=>fmt(x*10)).join(' × ');
  const volume=q.volume,mass=volume*m.density*(1-(p.structure?.porosity??0))/1000;
  const method=s?.method;
  const methods={
    turned:['回转轮廓','Turned profile'],prism:['矩形原截面','Original rectangular section'],
    pitchRing:['按台面节圆圆环保留，原件无逐齿数据','Original pitch ring. Individual teeth were never defined.'],
    annulus:['保留轴向内孔。矩形外廓改为等面积圆环，边角丢失。','Axial bore retained. A round outer wall of equal area replaces the rectangular corners.'],
    taperPlate:['楔形板用 64 段等体积台阶近似。','A tapered plate is approximated by 64 steps of equal local volume.'],
    heightField:['压痕和凸缘按格积分。小于格距的形状会变平。','Cell averages preserve displaced volume. Fine details can be smoothed.'],
    flattened:['弯曲底面展开至同一平面。局部厚度与外缘按格近似。','Bent undersides are flattened. Local thickness and edges use a sampled grid.']
  };
  const approx=Boolean(item&&s?.approximate);
  const title=method&&item&&Object.hasOwn(methods,method)?t(...methods[method]):t('保留参数、截面与表面网格','Parameters, sections and surface grid retained');
  el(view.body,'p',title,approx?'gt-loss':'gt-label');
  const rows=el(view.body,'dl');
  const row=(k,v)=>{el(rows,'dt',k);el(rows,'dd',v)};
  row(t('长 × 高 × 宽','L × H × W'),dims+' mm');
  row(t('质量','Mass'),fmt(mass,6)+' g');
  row(t('体积','Volume'),fmt(volume,5)+' mm³');
  row(t('质心 x, y, z','Centroid x, y, z'),[q.cx,q.cy,q.cz].map(v=>fmt(v,5)).join(', ')+' mm');
  row(t('成分','Composition'),Object.entries(m.composition).map(([k,v])=>k+' '+fmt(v,6)).join(' · ')+' wt%');
  if(approx){
    const {dx,dy,flatten,correction,sampledSurface,width,height}=s.errors;
    if(sampledSurface!=null)row(t('最大采样表面偏差','Max sampled face deviation'),fmt(sampledSurface,5)+' mm');
    if(dx)row(t('格距','Grid pitch'),fmt(dx,5)+' × '+fmt(dy,5)+' mm');
    if(flatten)row(t('采样底面最大偏移','Max sampled underside shift'),fmt(flatten,5)+' mm');
    if(correction)row(t('修正格高上限','Max cell correction'),fmt(correction,7)+' mm');
    if(height!=null)row(width==null?t('最大厚度误差','Max thickness error'):t('宽、高变化','Width, height change'),
      (width==null?'':fmt(width,6)+', ')+fmt(height,6)+' mm');
    row(t('体积变化','Volume change'),fmt(volume-s.volume,8)+' mm³');
    row(t('质量变化','Mass change'),fmt(mass-s.mass,8)+' g');
  }
  if(p.history)row(t('版本与履历','Revision and events'),'r'+p.revision+' · '+p.history.length);
  if(approx&&s.errors.sampledSurface!=null){
    el(view.body,'p',t('采样覆盖 257 × 129 点和特征边界，其他位置的偏差可能更大。','Samples cover a 257 × 129 grid and feature boundaries. Larger errors can occur elsewhere.'),'gt-loss');
  }
  if(item&&!item.transfer){
    el(view.body,'p',t('保留热史、变形与原表面记录。工坊在 20 °C 取样，台面晶粒位置不逐点映射。','Thermal, deformation and surface records are retained. Sampling is at 20 °C. Individual grain positions are not mapped.'));
  }else{
    el(view.body,'p',t('保留局部组织、测量和工艺履历。装配留在原工程。台面按外接盒碰撞，不判断孔内配合。','Local structure, readings and operations are retained. Assemblies remain in the source project. Sandbox collisions use the enclosing box, including bores.'));
  }
  if(approx){
    const label=el(view.body,'label',null,'gt-confirm');
    const consent=el(label,'input');consent.type='checkbox';consent.dataset.transfer='consent';
    el(label,'span',t('接受上述近似，保留原件','Accept these approximations and keep the original'));
    return consent;
  }
}
function show(view,t,part,item,label,callback){
  el(view.body,'h3',displayName(t,part));
  render(view,t,part,item);
  const consent=describe(view,t,part,item);
  const save=view.action(view.actions,'transfer-accept',label,()=>callback()!==false,true);
  if(consent){save.disabled=true;consent.onchange=()=>{save.disabled=!consent.checked}}
  view.show();
}
export function previewBench(item,t,commit){
  const spec=fromBench(item,{allowApproximation:true});
  const view=modal(t,t('转入制造工坊','Copy to Workshop'));
  show(view,t,spec,item,t('创建工件副本','Create workpiece copy'),()=>commit(spec));
}
export function toWorkshop(item,t,lang){
  const copy=structuredClone(item);
  previewBench(copy,t,()=>copyForWorkshop(copy,lang));
}
async function exportFile(packet){
  const raw=JSON.stringify(packet);
  const data={type:'workpiece',sha256:await digest(raw),packet};
  download('part-'+packet.part.id+'-r'+packet.revision+'.json',JSON.stringify(data),'application/json');
}
async function readFile(raw){
  if(typeof raw!=='string'||new Blob([raw]).size>transferBytes+1024)throw Error('transfer/size');
  const data=JSON.parse(raw);
  if(data.type!=='workpiece'||data.sha256!==await digest(JSON.stringify(data.packet)))throw Error('transfer/hash');
  const packet=checkTransfer(data.packet);
  validateTransferredPart(packet.part);
  return packet;
}
export async function previewPacketFile(raw,t,commit){
  let packet;
  try{packet=await readFile(raw)}catch(error){throw Error(issue(t,error))}
  const p=packet.part,view=modal(t,t('导入工件副本','Import workpiece copy'));
  const source={kind:'file',projectId:packet.projectId,partId:p.id,revision:p.revision,at:packet.at};
  show(view,t,p,null,t('导入副本','Import copy'),()=>commit({resume:p,source}));
}
function offerFile(view,t,packet){
  view.action(view.actions,'transfer-file',t('导出工件 JSON','Export workpiece JSON'),()=>exportFile(packet));
}
export function sendToBench(project,part,t,lang){
  const packet=partPacket(project,part);
  const view=modal(t,t('返回自由台面','Return to Sandbox'));
  let reason;
  try{benchCarrier(packet)}catch(e){reason=issue(t,e)}
  offerFile(view,t,packet);
  show(view,t,part,null,t('在新台面打开','Open on new bench'),()=>copyForSandbox(packet,lang));
  if(reason){
    view.actions.querySelector('[data-action=transfer-accept]').disabled=true;
    view.notice.textContent=reason;
  }
}

function operations(g){
  if(g.holes||g.keyway)return ['heat'];
  if(g.block)return ['slot','plane','flatGrind','heat'];
  const hole=diameter(g,0,true)>0?'bore':'drill';
  return g.gear?[hole,'heat']:['turn','finish','grind',hole,'face','heat'];
}
function processForm(view,part,t,applyChange){
  const g=part.actual,inputs=el(view.body,'div',null,'gt-fields');
  const choose=el(el(inputs,'label',t('继续加工','Continue processing')),'select');
  choose.dataset.transfer='operation';
  for(const type of operations(g))choose.add(new Option(tr(t,type),type));
  const label=el(inputs,'label'),caption=el(label,'span'),num=el(label,'input');
  num.type='number';num.step='any';num.dataset.transfer='value';
  const expected=el(view.body,'p');expected.setAttribute('role','status');
  let op;
  const preview=()=>{
    const copy=structuredClone(part);
    const next={...op.op,[op.key]:num.valueAsNumber};
    try{
      const result=apply({parts:[copy],active:copy.id,assemblies:[]},'process',next);
      benchCarrier({...applyChange.packet,part:copy,revision:copy.revision});
      expected.textContent=t('预计余重','Estimated mass')+' '+fmt(result.mass,5)+' g · '+t('去除','Removed')+' '+fmt(result.beforeMass-result.mass,5)+' g';
      expected.className='';confirm.disabled=false;
    }catch(error){
      expected.textContent=issue(t,error);expected.className='gt-loss';confirm.disabled=true;
    }
  };
  function init(){
    const type=choose.value;
    const d=diameter(g,g.length/2);
    const bore=Math.max(...g.sections.flatMap(s=>[s.b0,s.b1]));
    const high=part.material.family==='aluminium'?400:part.material.family==='copper'?600:850;
    if(type==='heat')op={op:{type,cooling:'air'},key:'temperature',value:high};
    else if(g.block||type==='face')op={op:{type},key:'depth',value:Math.min(1,(g.block?.height??g.length)/4)};
    else op={op:{type},key:'diameter',value:type==='drill'?d/4:type==='bore'?bore+.1:d-.5};
    caption.textContent=tr(t,op.key)+(type==='heat'?' · °C · '+tr(t,'air'):' · mm');
    num.value=fmt(op.value,6);preview();
  }
  const confirm=view.action(view.actions,'transfer-cut',t('执行工序','Apply operation'),()=>{
    const copy=structuredClone(part);
    apply({parts:[copy],active:copy.id,assemblies:[]},'process',{...op.op,[op.key]:num.valueAsNumber});
    validateTransferredPart(copy);
    return applyChange.write({...applyChange.packet,part:copy,revision:copy.revision,at:new Date().toISOString()});
  },true);
  choose.onchange=init;num.oninput=preview;init();
}
export function manageTransfer(ctx,id,t,lang){
  const item=ctx.world.scene.items.find(p=>p.id===id);
  if(!item)throw Error('transfer/conflict');
  const packet=checkTransfer(item.transfer),part=validateTransferredPart(packet.part);
  const view=modal(t,t('台面工件','Workbench part'));
  el(view.body,'h3',displayName(t,part)+' · '+id+' · r'+part.revision);
  render(view,t,part);
  const after=fn=>{view.dialog.addEventListener('close',fn,{once:true});return true};
  if(ctx.world.scene.held!==id){
    processForm(view,part,t,{packet,write:transfer=>{
      if(!ctx.act('receivePart',{transfer,id,expected:part.revision})){
        view.notice.textContent=t('未能执行，请检查场景容量及工件版本。','Operation stopped. Check scene capacity and the part revision.');
        return false;
      }
      return after(()=>manageTransfer(ctx,id,t,lang));
    }});
  }else el(view.body,'p',t('请先放下再加工。','Put this part down to process it.'));
  describe(view,t,part);
  const log=el(view.body,'details');
  el(log,'summary',t('来源和加工记录','Source and operations'));
  el(log,'p',packet.projectId+' · '+part.id);
  for(const h of [...part.history].reverse()){
    const op=h.op?.type??h.action;
    el(log,'p','r'+h.revision+' · '+tr(t,op)+' · '+h.at+(h.state?' · '+fmt(h.state.mass,5)+' g':''));
  }
  if(ctx.world.previous?.items.find(p=>p.id===id)?.transfer?.revision===part.revision-1){
    view.action(view.actions,'transfer-undo',t('撤销上步','Undo last step'),()=>{
      ctx.world.undo();ctx.rebuild();
      return after(()=>manageTransfer(ctx,id,t,lang));
    });
  }
  offerFile(view,t,packet);
  view.action(view.actions,'transfer-back',t('转入制造工坊','Copy to Workshop'),()=>{copyForWorkshop(item,lang);return true});
  view.show();
}
export function toSandbox(packet,ctx,t,lang){
  const {part}=checkTransfer(packet);
  validateTransferredPart(part);benchCarrier(packet);
  const view=modal(t,t('添加到台面','Add to Sandbox'));
  offerFile(view,t,packet);
  show(view,t,part,null,t('保留现场并添加','Add without replacing scene'),()=>{
    if(!ctx.act('receivePart',{transfer:packet})){
      view.notice.textContent=t('未添加工件。请检查可用台面空间和现场容量。','The part was not added. Check free bench space and scene capacity.');
      return false;
    }
    const id=ctx.world.scene.items.at(-1).id;
    view.dialog.addEventListener('close',()=>manageTransfer(ctx,id,t,lang),{once:true});
    return true;
  });
}
export async function loadBenchFile(blob,ctx,t,lang){
  if(blob.size>transferBytes+1024)throw Error(issue(t,Error('transfer/size')));
  try{toSandbox(await readFile(await blob.text()),ctx,t,lang)}
  catch(e){throw Error(issue(t,e))}
}
