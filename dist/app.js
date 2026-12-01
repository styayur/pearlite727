import { Workshop, byId, tick } from './workshop.js';
import { createBench } from './bench-view.js';
import { Popover } from './popover.js';
import { createMenus } from './menus.js';
import { constituents } from './materials.js';

const $=s=>document.querySelector(s), canvas=$('#bench'), reader=$('#reader'), hover=$('#hover');
const world=new Workshop(), bench=createBench(canvas), pop=new Popover($('#menu'),canvas);
const redraw=()=>bench.draw(world.scene);
let pointer=[innerWidth/2,innerHeight/2], hit=null, moving=null, reading=false;
let disposeGuide,guideFocus,noticeTimer,longTimer,helpTimer,gesture,pinchDistance,pinchUsed=false;
const fingers=new Map();
let keyboardSelection=false,audio;
function impactSound(kind) {
  if(world.scene.muted!==false || !audio)return;
  const tone=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  tone.frequency.setValueAtTime(kind==='punch'?360:190,now);
  tone.frequency.exponentialRampToValueAtTime(82,now+.09);
  gain.gain.setValueAtTime(.04*world.scene.effort,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.12);
  tone.connect(gain).connect(audio.destination);tone.onended=()=>{tone.disconnect();gain.disconnect()};tone.start();tone.stop(now+.13);
}
function note(message) {
  clearTimeout(noticeTimer);$('#notice').textContent=message;
  noticeTimer=setTimeout(()=>$('#notice').textContent='',3200);
}
function point(x,y,selection) {
  keyboardSelection=selection!==undefined;
  pointer=[x,y];hit=selection===undefined?bench.pick(x,y):selection;
  bench.highlight(hit);
  const p=hit&&byId(world.scene,hit.part||hit.id);
  hover.hidden=!p||pop.open||reading||!!gesture;
  if(!hover.hidden) {
    const name=hit.feature&&p.thermal?constituents(p).find(f=>f.id===hit.feature)?.name:null;
    hover.textContent=name||p.name;
    hover.style.left=Math.min(innerWidth-hover.offsetWidth-4,x+15)+'px';hover.style.top=Math.max(3,y-28)+'px';
  }
}
function close() {clearTimeout(helpTimer);pop.close();hover.hidden=true;hit=null;keyboardSelection=false;bench.highlight(null)}
function act(action,p) {
  try {
    const id=world.run(action,p);close();redraw();
    if(action==='take')note(byId(world.scene,id).kind==='stock'?'点台面空处放下':'点另一件材料的上表面使用工具');
    if(['slow','heat','quench','temper'].includes(action)&&world.scene.paused)note('处理已就绪，台面时间已暂停');
    return true;
  } catch(e) {
    if(pop.open)pop.error(e.message);else note(e.message);
    return false;
  }
}
function interrupt() {
  bench.cancelStrike();clearTimeout(longTimer);clearTimeout(helpTimer);
  gesture=null;pinchUsed=false;fingers.clear();
}
async function guide(key='index',p=null,sampleIndex,source) {
  if(reading)return;
  interrupt();
  reading=true;guideFocus=source?.closest('button,input,select')??document.activeElement;hover.hidden=true;
  reader.hidden=false;pop.host.inert=true;canvas.inert=true;
  function leave() {
    disposeGuide?.();disposeGuide=null;reading=false;reader.hidden=true;reader.replaceChildren();
    pop.host.inert=false;canvas.inert=false;
    history.replaceState(history.state,'',location.pathname+location.search);
    last=performance.now();
    if(!pop.open || menus.ensure())(guideFocus?.isConnected?guideFocus:canvas).focus({preventScroll:true});
  }
  try {
    const {openGuide,anchorFor}=await import('./guide.js');
    disposeGuide=openGuide(reader,{anchor:anchorFor(key),item:p,sampleIndex,onClose:leave});
  } catch(e) {leave();note(e.message)}
}
const menus=createMenus({world,pop,act,close,note,guide,redraw,bench,move:id=>{moving=id;close();note('点台面放置，Esc 取消')}});
function menuAt(x,y,selection) {
  if(reading)return;
  interrupt();
  moving=null;hover.hidden=true;$('#hint').hidden=true;
  const picked=selection===undefined?bench.pick(x,y):selection;
  bench.highlight(picked);hit=picked;menus.open(picked,x,y,bench.ground(x,y));
}
function tap(x,y) {
  if(bench.striking)return;
  const h=bench.pick(x,y),pos=bench.ground(x,y).map(n=>Math.max(-50,Math.min(50,n)));
  if(moving) {act('move',{id:moving,position:pos});moving=null;return}
  const held=byId(world.scene,world.scene.held);
  if(held&&h&&h.id!==held.id&&held.kind!=='stock') {
    if(h.surface!=='top') {note('请点材料外表面的上侧，剖面仅供观察');return}
    const started=bench.strike(h,binding=>{
      if(reading || pop.open || !binding.valid(world.scene))return null;
      try {world.run('strike',binding.point)} catch(e) {note(e.message);return null}
      try {impactSound(binding.kind)} catch {note('此设备暂时无法播放接触提示音')}
      return world.scene;
    });
    if(!started)note('请用完全凝固的工具加工另一件固态材料的上表面');
    else if(world.scene.muted===false && window.AudioContext) {
      try {
        audio??=new AudioContext();
        if(audio.state==='suspended')audio.resume().catch(()=>{});
      } catch {note('此设备暂时无法播放接触提示音')}
    }
  } else if(held&&!h)act('drop',{id:held.id,position:pos});
  else menuAt(x,y,h);
}
function distance() {const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.addEventListener('pointerdown',e=>{
  if(pop.open) {close();return}
  if(reading||e.button!==0)return;
  $('#hint').hidden=true;canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(fingers.size===2) {pinchUsed=true;pinchDistance=distance();gesture=null;clearTimeout(longTimer);return}
  gesture={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,drag:false,duringStrike:bench.striking};
  if(e.pointerType!=='mouse')longTimer=setTimeout(()=>menuAt(e.clientX,e.clientY),480);
});
canvas.addEventListener('pointermove',e=>{
  if(pop.open||reading)return;
  if(fingers.has(e.pointerId))fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(fingers.size===2) {const d=distance();if(pinchDistance>1)bench.zoom(d/pinchDistance);pinchDistance=d;return}
  if(gesture) {
    if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>5) {gesture.drag=true;clearTimeout(longTimer);hover.hidden=true}
    if(gesture.drag)bench.orbit(e.clientX-gesture.lastX,e.clientY-gesture.lastY);
    gesture.lastX=e.clientX;gesture.lastY=e.clientY;
  } else if(!pinchUsed)point(e.clientX,e.clientY);
});
canvas.addEventListener('pointerup',e=>{
  clearTimeout(longTimer);fingers.delete(e.pointerId);const g=gesture;gesture=null;
  if(!pop.open&&!reading&&g&&!g.drag&&!g.duringStrike&&!pinchUsed)tap(e.clientX,e.clientY);
  if(!fingers.size)pinchUsed=false;
});
canvas.addEventListener('pointercancel',e=>{clearTimeout(longTimer);gesture=null;fingers.delete(e.pointerId);if(!fingers.size)pinchUsed=false});
canvas.addEventListener('pointerleave',()=>{if(!pop.open&&!gesture){hover.hidden=true;bench.highlight(null);hit=null}});
canvas.addEventListener('contextmenu',e=>{e.preventDefault();if(!pop.open&&!reading)menuAt(e.clientX,e.clientY)});
canvas.addEventListener('wheel',e=>{e.preventDefault();if(!reading&&!pop.open){bench.zoom(Math.exp(-Math.sign(e.deltaY)*.12));point(e.clientX,e.clientY)}},{passive:false});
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
window.addEventListener('keydown',e=>{
  if(reading||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='Escape') {e.preventDefault();interrupt();if(pop.open){pop.back();if(!pop.open)close()}else if(moving){moving=null;note('已取消移位')}return}
  if(e.target.closest?.('input[type=text],input[type=search],textarea,[contenteditable=true]'))return;
  const k=e.key.toLowerCase();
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
if(matchMedia('(pointer:coarse)').matches)$('#hint').textContent='长按物品操作 · 双指缩放 · 拖动转台';
window.addEventListener('resize',()=>pop.place());
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();last=performance.now()});
window.addEventListener('pagehide',interrupt);
const deepLink=()=>{if(location.hash.startsWith('#guide/'))guide(location.hash.slice(7))};
window.addEventListener('hashchange',deepLink);
redraw();deepLink();
let last=performance.now(), elapsed=0;
function frame(now) {
  if(!reading&&!document.hidden&&!world.scene.paused) {
    elapsed+=Math.min(100,now-last)*world.scene.speed;
    let changed=false;
    while(elapsed>=50) {elapsed-=50;changed=tick(world.scene)||changed}
    if(changed) {if(pop.open)menus.ensure();redraw()}
  } else elapsed=0;
  last=now;requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
