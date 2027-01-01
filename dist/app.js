import {entryURL,watchVersion} from './revision.js';
import {installLearning} from './learning.js';
import {installLanguage,languageControl,localize,mode,pair} from './i18n.js';
import { Workshop, byId, tick } from './workshop.js';
import { Popover } from './popover.js';
import { microFeatures, clearMicroCache } from './metallogenesis.js';

import { createInventory } from './inventory.js';
import { createSound } from './sound.js';
import { bindStrike } from './strike-action.js';
import { batchOf } from './material-flow.js';
import { createPouring } from './pouring.js';
import { isReference } from './kinetics.js';

const $=s=>document.querySelector(s), canvas=$('#bench'), reader=$('#reader'), hover=$('#hover');
performance.mark('app-start');
installLanguage();
watchVersion();
const switcher=languageControl();
switcher.id='bench-language';
document.body.append(switcher);
let bench,menus;
const world=new Workshop(), pop=new Popover($('#menu'),canvas);
const sound=createSound(()=>world.scene);
let processing=[];
let alpha=1, synced=null, holdHeight=4, gripOffset=[0,0];
let pouring,physics;
// Defer the reader graph until a lesson is requested. Keep one successful module instance.
let readerModule;
function readGuide(key){
  // Fetch the requested lesson alongside the directory. Unknown paths cannot
  // become module URLs. The mounted figure owns retries and error reporting.
  const chapter=String(key).split('/')[0];
  if(!readerModule && chapter==='validation')import('./validation-view.js').catch(()=>{});
  if(!readerModule && /^atlas-(?:[1-9]|1[0-2])$/.test(chapter))
    import('./guide-atlas.js').catch(()=>{});
  if(!readerModule){
    performance.mark('guide-start');
    readerModule=import('./guide.js').catch(()=>import('./guide.js?retry'))
      .then(api=>{performance.mark('guide-ready');return api})
      .catch(error=>{readerModule=null;throw error});
  }
  return readerModule;
}
const thermalOf=p=>p.container?batchOf(p)?.thermal:p.thermal;
const busyItem=p=>thermalOf(p)?.process || (isReference(p)&&p.kinetics.phase==='holding');
function sync(reset=false, geometryChanged=false) {
  if(reset || geometryChanged || synced!==world.scene) {
    physics.sync(world.scene,{reset});
    synced=world.scene;
    processing=world.scene.items.filter(p=>busyItem(p) && !p.stored &&
      (!p.parent || !byId(world.scene,p.parent)?.stored));
  }
}
// Keep physics and grip queries synchronous. Submit at most one visible scene
// for a burst of inventory edits, flushing early for a pointer hit test.
let pendingDraw=false;
function redraw() {pendingDraw=false;sync();bench.draw(world.scene)}
function pick(...args) {
  if(pendingDraw)redraw();
  return bench.pick(...args);
}
function rebuild() {
  interrupt();clearMicroCache();gripOffset=[0,0];sync(true);
  const restored=physics.pose(world.scene.held,1);
  if(restored)holdHeight=restored.position[1];
}
for(const event of ['pointerdown','keydown','click'])document.addEventListener(event,()=>sound.unlock(),{capture:true});
let pointer=[innerWidth/2,innerHeight/2], hit=null, reading=false, micro=null;
const microHost=$('#micro-reader');
let disposeGuide,guideFocus,noticeTimer,longTimer,helpTimer,gesture,pinchDistance,pinchUsed=false;
const fingers=new Map();
let keyboardSelection=false;
function note(message) {
  clearTimeout(noticeTimer);$('#notice').textContent=message;
  noticeTimer=setTimeout(()=>$('#notice').textContent='',3200);
}
function point(x,y,selection) {
  keyboardSelection=selection!==undefined;
  pointer=[x,y];hit=selection===undefined?pick(x,y):selection;
  bench.highlight(hit);
  const p=hit&&byId(world.scene,hit.part||hit.id);
  hover.hidden=!p||pop.open||reading||!!gesture;
  if(!hover.hidden) {
    const name=hit.feature&&p.thermal?microFeatures(p).find(f=>f.id===hit.feature)?.name:null;
    hover.textContent=name||p.name;
    localize(hover);
    hover.style.left=Math.min(innerWidth-hover.offsetWidth-4,x+15)+'px';hover.style.top=Math.max(3,y-28)+'px';
  }
}
function close() {clearTimeout(helpTimer);pop.close();hover.hidden=true;hit=null;keyboardSelection=false;bench.highlight(null)}
function act(action,p) {
  try {
    pouring.stop();
    const id=world.run(action,p);
    micro?.update(true);
    close();
    if(action==='supply' || action==='recycle') {sync();pendingDraw=true}
    else redraw();
    if(['recycle','store','undoRecycle'].includes(action))clearMicroCache();
    const selected=byId(world.scene,id);
    if(world.scene.held && ['take','supply','retrieve','copy'].includes(action)) {
      const pose=physics.pose(world.scene.held,1);
      gripOffset=[0,0];holdHeight=Math.min(80,(pose?.position[1]??1)+3);
    }
    sound.play(action,selected);
    if(action==='recycle')note('已回收原件 · 台面或个人收藏可撤销最近回收');
    if(action==='study')note('试样已放在台面，选择物品后进入加工工艺');
    if(action==='craft')note(selected?.thermal?.process?'热处理已启动，可在材料内部观察':'加工已完成，可查看材料和加工历史');
    if(action==='undoRecycle')note('已恢复原件和部件');
    if(action==='take')note('移动指针把玩 · Q / R 转动 · 滚轮升降 · 点空处放手');
    if(world.scene.paused && (['slow','heat','quench','temper','kinetics'].includes(action) || action==='craft'&&selected?.thermal?.process))note('处理已就绪，热过程已暂停');
    return true;
  } catch(e) {
    if(pop.open)pop.error(e.message);else note(e.message);
    return false;
  }
}
function interrupt() {
  pouring.stop();
  physics.cancelStrike();clearTimeout(longTimer);clearTimeout(helpTimer);
  gesture=null;pinchUsed=false;
  for(const id of fingers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  fingers.clear();
}
function observeMicro(id) {
  const subject=()=>{const root=byId(world.scene,id);return root?.container?batchOf(root):root};
  const item=subject();
  if(item?.fixture || (!item?.thermal && !isReference(item)))return;
  micro?.dispose();
  micro=null;
  interrupt();hover.hidden=true;
  const camera=bench.getCamera(),focus=document.activeElement;
  bench.setCamera(camera);
  pop.host.inert=canvas.inert=true;
  function leave() {
    micro?.dispose();micro=null;
    pop.host.inert=canvas.inert=inventory.isOpen();
    bench.setCamera(camera);last=performance.now();redraw();
    if(!pop.open || menus.ensure())(focus?.isConnected?focus:canvas).focus({preventScroll:true});
  }
  micro=openMicro(microHost,{
    getItem:subject,onClose:leave,
    onGuide:(key,coordinate)=>guide(key,subject(),undefined,undefined,coordinate),onInventory:openInventory,
    onPause:()=>world.run('time',{paused:!world.scene.paused}),
    isPaused:()=>world.scene.paused
  });
}
async function guide(key='index',p=null,sampleIndex,source,coordinate) {
  if(reading)return;
  if(physics)interrupt();
  const camera=bench?.getCamera();
  if(camera)bench.setCamera(camera);
  reading=true;guideFocus=source?.closest('button,input,select')??document.activeElement;hover.hidden=true;
  reader.hidden=false;pop.host.inert=true;inventory.host.inert=true;canvas.inert=true;microHost.inert=true;
  function leave() {
    disposeGuide?.();disposeGuide=null;reading=false;reader.hidden=true;reader.replaceChildren();
    pop.host.inert=!!micro||inventory.isOpen();inventory.host.inert=false;canvas.inert=!!micro||inventory.isOpen();
    microHost.inert=inventory.isOpen();
    history.replaceState(history.state,'',location.pathname+location.search);
    if(camera)bench.setCamera(camera);
    last=performance.now();
    if(!pop.open || menus.ensure()) {
      const previous=guideFocus?.isConnected && guideFocus!==document.body && !guideFocus.closest('[inert]') ? guideFocus : null;
      const fallback=micro?microHost.querySelector('header button'):inventory.isOpen()?inventory.host.querySelector('button'):canvas;
      ($('#bench-offline a')??previous??fallback)?.focus({preventScroll:true});
    }
  }
  try {
    const {openGuide}=await readGuide(key);
    disposeGuide=openGuide(reader,{anchor:key,item:p,scene:world.scene,world,
      onCommit:()=>{if(physics){rebuild();redraw();micro?.update(true)}},sampleIndex,coordinate,onProbe:point=>micro?.locate(point),onClose:leave});
  } catch(e) {leave();note(e.message)}
}
const inventory=createInventory({world,act,close,guide,notice:note,onClose:restoreInventoryOpener});
function openInventory() {
  interrupt();hover.hidden=true;$('#hint').hidden=true;
  pop.host.inert=true;canvas.inert=true;microHost.inert=true;inventory.open();
}
function closeInventory() {
  inventory.close();
}
function restoreInventoryOpener() {
  pop.host.inert=canvas.inert=!!micro;microHost.inert=false;
  if(micro){micro.update(true);microHost.querySelector('button')?.focus();return}
  if(pop.open)pop.render();else canvas.focus({preventScroll:true});
}
function turn(axis,radians) {
  physics.turn(axis,radians);close();
}
function lift(delta) {
  const pose=physics.pose(world.scene.held,1);
  if(!pose)return;
  holdHeight=Math.max(.1,Math.min(80,holdHeight+delta));
  physics.target([pose.position[0],holdHeight,pose.position[2]]);
}
function follow(x,y) {
  if(!world.scene.held || physics.striking || pouring.active)return;
  const [gx,gz]=bench.ground(x,y);
  physics.target([gx+gripOffset[0],holdHeight,gz+gripOffset[1]]);
}
async function compare(id) {
  if(reading)return;
  interrupt();close();reading=true;
  const leave=()=>{reading=false;last=performance.now();redraw();canvas.focus({preventScroll:true})};
  try {
    const {openLab}=await import('./notebook.js');
    openLab(world,id,leave);
  } catch(e) {if(reading)leave();note(e.message)}
}
function menuAt(x,y,selection) {
  if(reading||micro||inventory.isOpen())return;
  interrupt();
  hover.hidden=true;$('#hint').hidden=true;
  const picked=selection===undefined?pick(x,y):selection;
  bench.highlight(picked);hit=picked;menus.open(picked,x,y,bench.ground(x,y));
}
function tap(x,y) {
  if(physics.striking)return;
  const held=byId(world.scene,world.scene.held);
  const h=pick(x,y,!!held);
  if(held && h && h.id!==held.id && ['hammer','punch'].includes(held.kind)) {
    if(isReference(byId(world.scene,h.id))) {note('实验参考钢不参与敲击与塑变');return}
    const binding=bindStrike(world.scene,h);
    if(!binding || !h.worldPoint) {note('请选择另一件固态材料的实体表面');return}
    const started=physics.strike(held.id,h.id,h.part??h.id,h.worldPoint,h.normal,()=>{
      if(reading || pop.open || document.hidden || !binding.valid(world.scene))return false;
      try {world.run('strike',binding.point);sound.play(binding.kind,binding.target,world.scene.effort);return true}
      catch(error) {note(error.message);return false}
    },held.workMode??binding.kind);
    if(!started)note('请移动工具，让接触面能够靠近落点');
  } else if(held)act('drop',{id:held.id});
  else if(h && act('take',{id:h.id})) {
    const pose=physics.pose(h.id), [gx,gz]=bench.ground(x,y);
    gripOffset=[pose.position[0]-gx,pose.position[2]-gz];
  } else menuAt(x,y,h);
}
function distance() {const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
let last=performance.now(), elapsed=0, physicsTime=0, wasActive=false;
installLearning((key,source)=>guide(key,null,undefined,source));
// A direct lesson edits the real Workshop, even before Rapier is ready.
// Bind the latest scene on the first sync. The standalone reader and Research
// never enter this path. Do not let an unavailable lesson block the bench.
if(location.hash.startsWith('#guide/')){
  await guide(location.hash.slice(7));
  if(reading)await new Promise(resolve=>{
    const observer=new MutationObserver(check);
    const fallback=setTimeout(done,3000);
    function done(){
      observer.disconnect();clearTimeout(fallback);resolve();
    }
    function check(){
      if(!reading||!reader.querySelector('figure[aria-busy]'))done();
    }
    observer.observe(reader,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-busy']});
    check();
  });
}
// A direct lesson has its real editable scene. Delay canvas allocation,
// menu storage and simulation dependencies until its first figure is usable.
const modules=await Promise.all([
  import('./physics.js'),import('./bench-view.js'),import('./menus.js'),import('./micro-view.js')
]).catch(unavailableBench);
const openMicro=modules?.[3].openMicro;
if(modules)await startBench(modules);

// Navigating away from a direct lesson can abort a background module load.
// A live reader must remain usable if the same failure occurs while offline.
// Failed imports are cached per document. Do not discard the editable scene.
function unavailableBench(error){
  const box=document.createElement('section'),why=document.createElement('p');
  const retry=document.createElement('a'),save=document.createElement('button');
  box.id='bench-offline';
  why.setAttribute('role','alert');
  why.textContent=pair('台面组件未载入。本页保留当前现场。','The bench could not load. This page keeps the current scene.');
  retry.href=entryURL('./',mode);
  retry.target='_blank';
  retry.rel='noopener';
  retry.textContent=pair('在新窗口重试台面','Retry the bench in a new tab');
  save.textContent=pair('导出现场 JSON','Export scene JSON');
  save.onclick=async()=>{
    try{
      const {encodeScene,download}=await import('./storage.js');
      download('pearlite727-scene.json',encodeScene(world.scene));
    }catch(e){note(e.message)}
  };
  $('#hint').hidden=true;
  box.append(why,retry,save);
  canvas.parentElement.append(box);
  if(!reading)retry.focus({preventScroll:true});
  console.warn('Bench module unavailable',error);
}

async function startBench([{createPhysics},{createBench},{createMenus}]){
  bench=createBench(canvas);
  menus=createMenus({world,compare,pop,act,close,note,guide,redraw,bench,rebuild,openInventory,observeMicro,turn,lift,
    pour:(source,target,grams)=>{
      try {pouring.start(source,target,grams);close();note('正在对准与倾转 · Esc 停止并保留已转移物料')}
      catch(error){pop.error(error.message)}
    },move:id=>act('take',{id})});

  performance.mark('physics-start');
  physics=await createPhysics({
    onDrop(){pouring?.stop();hover.hidden=true;note('碰到阻挡，已脱手')},
    onContact(event){sound.play('contact',byId(world.scene,event?.id),event?.strength??.35)}
  });
  performance.mark('physics-ready');
  bench.setPoseSource(id=>physics.pose(id,alpha));
  pouring=createPouring({getScene:()=>world.scene,physics,onStop(message){
    const pose=physics.pose(world.scene.held,1);
    if(pose)holdHeight=pose.position[1];
    if(message)note(message);
  }});
  canvas.addEventListener('pointerdown',e=>{
    if(pop.open) {close();return}
    if(reading||e.button!==0)return;
    $('#hint').hidden=true;canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size>2){interrupt();return}
    if(fingers.size===2) {pinchUsed=true;pinchDistance=distance();gesture=null;clearTimeout(longTimer);return}
    gesture={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,drag:false,duringStrike:physics.striking};
    if(e.pointerType!=='mouse')longTimer=setTimeout(()=>menuAt(e.clientX,e.clientY),480);
  });
  canvas.addEventListener('pointermove',e=>{
    if(pop.open||reading)return;
    if(fingers.has(e.pointerId))fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size===2) {const d=distance();if(pinchDistance>1)bench.zoom(d/pinchDistance);pinchDistance=d;return}
    if(gesture) {
      if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>5) {gesture.drag=true;clearTimeout(longTimer);hover.hidden=true}
      if(gesture.drag) {
        if(world.scene.held)follow(e.clientX,e.clientY);
        else bench.orbit(e.clientX-gesture.lastX,e.clientY-gesture.lastY);
      }
      gesture.lastX=e.clientX;gesture.lastY=e.clientY;
    } else if(!pinchUsed){point(e.clientX,e.clientY);follow(e.clientX,e.clientY)}
  });
  canvas.addEventListener('pointerup',e=>{
    clearTimeout(longTimer);fingers.delete(e.pointerId);const g=gesture;gesture=null;
    if(!pop.open&&!reading&&g&&!g.drag&&!g.duringStrike&&!pinchUsed)tap(e.clientX,e.clientY);
    if(!fingers.size)pinchUsed=false;
  });
  for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
    if(fingers.has(e.pointerId))interrupt();
  });
  window.addEventListener('blur',interrupt);
  canvas.addEventListener('pointerleave',()=>{if(!pop.open&&!gesture){hover.hidden=true;bench.highlight(null);hit=null}});
  canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(!pop.open&&!reading)menuAt(e.clientX,e.clientY)});
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(!reading&&!pop.open){if(world.scene.held)lift(-Math.sign(e.deltaY)*.7);else bench.zoom(Math.exp(-Math.sign(e.deltaY)*.12));point(e.clientX,e.clientY)}},{passive:false});
  let helpHandled=false,helpStart=null,keyboardHelp=false;
  pop.host.addEventListener('pointermove',e=>{
    keyboardHelp=false;
    if(helpStart && Math.hypot(e.clientX-helpStart[0],e.clientY-helpStart[1])>6)clearTimeout(helpTimer);
  });
  pop.host.addEventListener('pointerdown',e=>{
    clearTimeout(helpTimer);keyboardHelp=false;helpHandled=false;helpStart=[e.clientX,e.clientY];
    const b=e.target.closest('[data-help]');
    if(e.isPrimary && e.pointerType!=='mouse'&&b)helpTimer=setTimeout(()=>{
      if(!reading && pop.host.contains(b)){helpHandled=true;menus.explain(b)}
    },540);
  });
  for(const event of ['pointerup','pointercancel','pointerleave'])pop.host.addEventListener(event,()=>{helpStart=null;clearTimeout(helpTimer)});
  pop.host.addEventListener('click',e=>{
    if(helpHandled && e.detail>0){e.preventDefault();e.stopImmediatePropagation()}
    helpHandled=false;
  },true);
  pop.host.addEventListener('contextmenu',e=>{e.preventDefault();const b=e.target.closest('[data-help]');if(b&&!reading){helpHandled=true;menus.explain(b)}});
  canvas.setAttribute('aria-keyshortcuts','E B I Control+S Meta+S');
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||reading||e.isComposing||e.altKey||document.querySelector('dialog[open]'))return;
    if(e.ctrlKey||e.metaKey){
      if(!e.shiftKey&&e.key.toLowerCase()==='s'&&!micro&&!inventory.isOpen()&&!pop.open){
        e.preventDefault();
        if(!e.repeat){interrupt();hover.hidden=true;menus.saveMenu(true)}
      }
      return;
    }
    if(e.key==='Escape') {e.preventDefault();interrupt();if(inventory.isOpen()){closeInventory();return}if(pop.open){pop.back();if(!pop.open)close()}return}
    if(e.target.closest?.('input,textarea,select,[contenteditable=true]') && !['i','b'].includes(e.key.toLowerCase()))return;
    if(e.target.closest?.('input[type=text],input[type=search],textarea,[contenteditable=true]'))return;
    if(e.target.closest?.('#learning,#resume-guide,#model-info') && ['Enter',' '].includes(e.key))return;
    const k=e.key.toLowerCase();
    if(k==='b' && !e.repeat) {e.preventDefault();if(inventory.isOpen())closeInventory();else openInventory();return}
    if(inventory.isOpen()) {
      if(k==='i'){e.preventDefault();inventory.explain()}
      return;
    }
    if(!pop.open && world.scene.held && ['q','r','pageup','pagedown',' '].includes(k)) {
      e.preventDefault();
      pouring.stop();
      if(k===' ')act('drop',{id:world.scene.held});
      else if(k==='pageup'||k==='pagedown')lift(k==='pageup'?.8:-.8);
      else physics.turn(k==='q'?'y':'x',(e.shiftKey?-1:1)*Math.PI/12);
      return;
    }
    if(k==='i') {
      e.preventDefault();
      if(pop.open) {
        const hovered=keyboardHelp?null:[...pop.host.querySelectorAll(':hover')].at(-1);
        menus.explain(hovered??document.activeElement);
      } else menus.explain(null,hit);
    } else if(k==='e'&&!pop.open) {e.preventDefault();menuAt(...pointer,keyboardSelection?hit:undefined)}
    else if(!pop.open&&['arrowleft','arrowright'].includes(k)) {
      e.preventDefault();const all=[null,...world.scene.items.filter(p=>!p.parent&&!p.stored)];
      const current=all.findIndex(p=>p?.id===hit?.id),dir=k==='arrowleft'?-1:1;
      const next=all[(current+dir+all.length)%all.length];point(innerWidth/2,innerHeight/2,next?{id:next.id}:null);
    } else if(pop.open&&e.key==='Tab') {
      keyboardHelp=true;
      const nodes=[...pop.host.querySelectorAll('button,input,select')].filter(b=>!b.disabled&&b.offsetParent!==null);
      if((e.shiftKey&&document.activeElement===nodes[0])||(!e.shiftKey&&document.activeElement===nodes.at(-1))) {
        e.preventDefault();nodes[e.shiftKey?nodes.length-1:0]?.focus();
      }
    }
  });
  if(matchMedia('(pointer:coarse)').matches)$('#hint').textContent='点物品拿起 · 长按操作 · 双指缩放';
  document.addEventListener('pearlite-language',()=>pop.place());
  window.addEventListener('resize',()=>pop.place());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();last=performance.now()});
  window.addEventListener('pagehide',e=>{interrupt();if(!e.persisted){micro?.dispose();physics.dispose();bench.destroy()}});
  window.addEventListener('pageshow',()=>{last=performance.now()});
  const deepLink=()=>{if(location.hash.startsWith('#guide/'))guide(location.hash.slice(7))};
  window.addEventListener('hashchange',deepLink);
  last=performance.now();
  performance.mark('draw-start');
  redraw();canvas.dataset.ready='true';performance.mark('bench-ready');deepLink();
  function frame(now) {
    const dt=Math.min(.08,Math.max(0,(now-last)/1000));
    if(!reading && !inventory.isOpen() && !document.hidden) {
      let changed=false;
      sync();
      const active=!micro&&(physics.active||pouring.active);
      if(active) {
        physicsTime+=dt;
        while(physicsTime>=1/60) {
          physics.step(1/60);pouring.step(1/60);sync();physicsTime-=1/60;
        }
        alpha=physicsTime*60;changed=true;
      } else {physicsTime=0;alpha=1;changed=wasActive}
      wasActive=active;
      if(processing.length && !world.scene.paused) {
        elapsed+=dt*1000*world.scene.speed;
        while(elapsed>=50) {
          elapsed-=50;
          // Only complete melting can level a marked stock surface and change its collider.
          const surfaces=processing.filter(p=>p.marks.length || p.plastic);
          changed=tick(world.scene,processing)||changed;
          if(processing.some(p=>!busyItem(p)))processing=processing.filter(busyItem);
          physics.updateLoads();
          if(surfaces.some(p=>!p.marks.length && !p.plastic))sync(false,true);
        }
      } else elapsed=0;
      if(micro)micro.update();
      else if(pendingDraw || changed || bench.animating()){if(pop.open)menus.ensure();redraw()}
    } else {physicsTime=0;elapsed=0}
    last=now;requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // A one-use channel imports a separate part. Never restore or replace the
  // current scene in response to a URL. The preview owns the acceptance step.
  if(new URL(location.href).searchParams.has('copy')){
    const url=new URL(location.href),token=url.searchParams.get('copy');
    url.searchParams.delete('copy');history.replaceState(history.state,'',url);
    try{
      const {takeCopy}=await import('./workpiece-copy.js');
      const {workpiece}=await takeCopy(token);
      const [{toSandbox},{pair,mode}]=await Promise.all([import('./transfer-view.js'),import('./i18n.js')]);
      toSandbox(workpiece,{world,act,rebuild:()=>{sync(true);redraw()}},pair,mode);
    }catch(error){note(error.message)}
  }
}
