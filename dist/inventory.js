import { presets, recipe } from './materials.js';
import { byId, shapes, inventoryUsage, activeLimit, collectionLimit } from './workshop.js';
import { el, numeric, select, field } from './popover.js';
import { castingMolds } from './casting.js';
import { containerKinds, containerSpec } from './containers.js';

const shapeNames={block:'金属块',rod:'方棒',sheet:'薄片'};
const tabs={materials:'材料',tools:'工具',shapes:'形状',personal:'个人收藏'};
const custom={material:'medium',carbon:.72,shape:'block',size:shapes.block,temperature:20};
const sheetURL=new URL('./inventory.css',import.meta.url).href;
const thumbs=new Map();

// Orthographic box silhouettes share cached bitmaps across openings and cards.
function thumbnail(kind,size,color,handle,cavity) {
  const key=JSON.stringify([kind,size,color,handle,cavity]);
  if(thumbs.has(key)) return thumbs.get(key);
  const canvas=document.createElement('canvas');
  canvas.width=144;canvas.height=88;
  const ctx=canvas.getContext('2d'), faces=[];
  function prism([l,h,w],along,tint) {
    const point=(x,y,z)=>[(x*l-(along+z*w))*.85,(x*l+along+z*w)*.37-y*h];
    const a=point(-.5,.5,-.5), b=point(.5,.5,-.5), c=point(.5,.5,.5), d=point(-.5,.5,.5);
    const e=point(.5,-.5,-.5),f=point(.5,-.5,.5),g=point(-.5,-.5,.5);
    faces.push([[a,b,c,d],tint,1.14],[[b,e,f,c],tint,.76],[[d,c,f,g],tint,.92]);
  }
  prism(size,0,color);
  if(cavity) {
    const [l,h,w]=cavity;
    const point=(x,y,z)=>[(x-z)*.85,(x+z)*.37-y];
    const rim=[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]];
    const opening=rim.map(([x,z])=>point(x,size[1]/2,z));
    const floor=rim.map(([x,z])=>point(x,size[1]/2-h,z));
    // Clip the inner walls to the opening so the front rim occludes the well.
    faces.push([opening,color,.43],
      [[opening[0],opening[1],floor[1],floor[0]],color,.66,opening],
      [[opening[0],floor[0],floor[3],opening[3]],color,.84,opening]);
  }
  if(handle) {
    const [l,h,w]=handle.size;
    prism([w,h,l],(size[2]+l)/2,handle.color);
  }
  const points=faces.flatMap(([vertices,,,clip])=>clip??vertices);
  const bounds=[0,1].map(i=>[Math.min(...points.map(p=>p[i])),Math.max(...points.map(p=>p[i]))]);
  const scale=Math.min(116/(bounds[0][1]-bounds[0][0]),68/(bounds[1][1]-bounds[1][0]));
  ctx.translate(72,44);ctx.scale(scale,scale);
  ctx.translate(-(bounds[0][0]+bounds[0][1])/2,-(bounds[1][0]+bounds[1][1])/2);
  for(const [vertices,tint,light,clip] of faces) {
    ctx.save();
    if(clip) {
      ctx.beginPath();clip.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip();
    }
    ctx.beginPath();vertices.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    const rgb=tint.match(/[\da-f]{2}/gi).map(v=>Math.min(255,Math.round(parseInt(v,16)*light)));
    ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.fill();
    ctx.restore();
  }
  if(thumbs.size>=256) thumbs.delete(thumbs.keys().next().value);
  const url=canvas.toDataURL();thumbs.set(key,url);return url;
}

import {languageControl} from './i18n.js';
export function createInventory({world,act,close,guide,notice,onClose=close}) {
  if(![...document.querySelectorAll('link[rel=stylesheet]')].some(l=>l.href===sheetURL)) {
    document.head.append(el('link','',{rel:'stylesheet',href:sheetURL}));
  }
  const host=el('section','',{id:'inventory',className:'inventory',hidden:true});
  host.setAttribute('role','dialog');host.setAttribute('aria-modal','true');host.setAttribute('aria-label','创造物品栏');
  const panel=el('div','',{className:'inv-panel'}), heading=el('header'), nav=el('nav');
  const body=el('div','',{className:'inv-body'});
  const error=el('p','',{className:'inv-error'});error.setAttribute('role','alert');
  host.append(panel);panel.append(heading,nav,error,body);document.body.append(host);
  let tab='materials', configuring=false, focused=null, hovered=null, opener=null, drag=null, blockedClick=null;
  function dismiss() {
    if(host.hidden) return;
    host.hidden=true;cancelPress();drag=null;hovered=focused=blockedClick=null;body.replaceChildren();
    onClose?.();
    if(opener?.isConnected && !opener.closest('[inert]')) opener.focus({preventScroll:true});
  }
  function invoke(action,p) {
    if(host.hidden || host.inert) return;
    try {
      if(act(action,p)!==false) {dismiss();return}
      const usage=inventoryUsage(world.scene);
      if(usage.active>=activeLimit && ['supply','copy','retrieve'].includes(action))
        error.textContent='台面已有 '+activeLimit+' 件物品，请在个人收藏中先收起或回收一件。';
      else if(action==='undoRecycle') error.textContent='请先腾出台面或收藏空间，再恢复原件。';
      else if(action==='store') error.textContent='收藏空间不足，请先取出一件藏品。';
      else error.textContent='操作未完成，请检查材料、尺寸和可用空间。';
    } catch(e) {error.textContent=e.message;notice?.(e.message)}
  }
  function control(label,key,run,cls='') {
    const b=el('button',label,{type:'button',className:cls});
    b.dataset.help=key;b.onclick=run;return b;
  }
  function contextNode() {
    return [hovered,focused].find(node=>node && host.contains(node));
  }
  function topic() {return contextNode()?.closest('[data-help]')?.dataset.help??'inventory'}
  function explain() {
    if(host.hidden) return;
    const source=contextNode();
    if(source) focused=source;
    guide?.(topic(),source?.item??null,undefined,source);
  }
  function restoreFocus() {
    if(!host.hidden && !host.inert)
      (focused && host.contains(focused)?focused:nav.querySelector('[aria-current]')).focus({preventScroll:true});
  }
  function card(grid,{title,detail,kind='stock',size,color,handle,cavity,action='supply',args={},key='create',item}) {
    const shell=el('div','',{className:'inv-slot'});
    const take=()=>invoke(action,{...args,hold:true});
    const b=control('',key,take,'inv-card');
    b.item=item;b.pickup=take;
    b.append(el('img','',{src:thumbnail(kind,size,color,handle,cavity),alt:'',draggable:false}),el('strong',title));
    if(detail) b.append(el('small',detail));
    shell.append(b);grid.append(shell);
    return shell;
  }
  function configCards(grid) {
    for(const r of world.scene.recipes) {
      const mix=recipe(r.material,r.carbon);
      const shell=card(grid,{title:mix.name,detail:r.size.join(' × ')+' cm · '+r.temperature+' °C',
        size:r.size,color:mix.color,args:r,key:'recipe',item:{recipe:mix,name:mix.name}});
      shell.append(control('移除配方','recipe',()=>invoke('forgetRecipe',{recipe:r}),'inv-secondary'));
    }
  }
  function form() {
    const f=el('form','',{className:'inv-form'});f.dataset.help='recipe';
    const material=field(f,'材料',select(presets.map(p=>[p.id,p.name]),custom.material));
    const carbon=field(f,'碳含量（wt%）',numeric(custom.carbon,0,6.67));
    const shape=field(f,'形状',select(Object.entries(shapeNames),'block'));
    const dims=el('div','',{className:'inv-dims'});f.append(dims);
    const size=['长','高','宽'].map((label,i)=>field(dims,label+'（cm）',numeric(custom.size[i],.4,18)));
    const amount=field(f,'取材依据',select([['size','尺寸'],['mass','质量']],'size'));
    const grams=field(f,'取材质量（g）',numeric(150,.001,100000));
    grams.parentElement.hidden=true;grams.disabled=true;
    amount.onchange=()=>{
      grams.disabled=amount.value!=='mass';grams.parentElement.hidden=grams.disabled;
    };
    const temp=field(f,'取出温度（°C）',numeric(20,20,1600));
    material.onchange=()=>{
      const p=presets.find(p=>p.id===material.value);
      carbon.disabled=p.family!=='steel';carbon.parentElement.hidden=carbon.disabled;carbon.value=p.carbon??0;
    };
    shape.onchange=()=>size.forEach((n,i)=>n.value=shapes[shape.value][i]);
    const submit=el('button','取用并保留配方',{type:'submit',className:'inv-submit'});
    f.append(submit);f.onsubmit=e=>{
      e.preventDefault();
      invoke('supply',{material:material.value,carbon:carbon.disabled?undefined:carbon.valueAsNumber,shape:shape.value,
        size:size.map(n=>n.valueAsNumber),mass:grams.disabled?undefined:grams.valueAsNumber,
        temperature:temp.valueAsNumber,remember:true,hold:true});
    };
    body.append(f);material.focus();
  }
  function render() {
    hovered=null;error.textContent='';
    heading.replaceChildren(el('h2','物品栏'),languageControl(),control('关闭','inventory',dismiss));
    nav.replaceChildren();body.replaceChildren();
    for(const [value,title] of Object.entries(tabs)) {
      const b=control(title,value==='personal'?'store':'inventory',()=>{
        tab=value;configuring=false;render();nav.querySelector('[aria-current]').focus();
      });
      if(value===tab) b.setAttribute('aria-current','page');
      nav.append(b);
    }
    if(configuring) {form();return}
    const grid=el('div','',{className:'inv-grid'});body.append(grid);
    if(tab==='materials') {
      for(const p of presets) card(grid,{title:p.name,size:shapes.block,color:p.color,args:{material:p.id},
        item:{name:p.name,recipe:recipe(p.id)}});
      const mix=recipe(custom.material,custom.carbon);
      const shell=card(grid,{title:'自配铁碳',detail:'0.72 wt%C',size:custom.size,color:mix.color,args:custom,key:'recipe',item:{name:mix.name,recipe:mix}});
      shell.append(control('配置配方','recipe',()=>{configuring=true;render()},'inv-secondary'));
      configCards(grid);
    } else if(tab==='tools') {
      for(const [kind,spec] of Object.entries(containerKinds)) card(grid,{
        title:spec.name,detail:containerSpec(kind).capacity+' cm³',
        kind:'container',size:containerSpec(kind).outer,color:'#9d9283',
        cavity:containerSpec(kind).cavity,
        args:{kind:'container',container:kind},key:'foundry',item:{name:spec.name}});
      body.append(el('small','容器采用教学耐火陶瓷，上限 1600°C。'));
      card(grid,{title:'组合锤',kind:'hammer',size:[3.5,2,2],color:recipe('medium').color,handle:{size:[5.5,.8,.8],color:recipe('low').color},args:{kind:'hammer'},key:'assemble',item:{kind:'hammer',name:'组合锤'}});
      card(grid,{title:'平端压头',kind:'punch',size:[10,1,1],color:recipe('medium').color,args:{kind:'punch'},key:'punch',item:{kind:'punch',name:'平端压头'}});
      card(grid,{title:'平面压具',kind:'punch',size:[2.5,3,3],color:recipe('medium').color,args:{kind:'press'},key:'press',item:{kind:'punch',name:'平面压具'}});
      card(grid,{title:'弯折支承',size:[5.5,3,5],color:recipe('medium').color,args:{kind:'support',hold:false},key:'support',item:{name:'弯折支承'}});
      const molten=world.scene.items.filter(p=>!p.parent && !p.stored && p.thermal?.solidFraction===0 &&
        !p.thermal.process && !p.thermal.front);
      if(molten.length) {
        const casting=el('div','',{className:'inv-manage'});
        casting.dataset.help='cast';
        const which=select(molten.map(p=>[p.id,p.name+' · '+p.id]));
        const mold=select(Object.entries(castingMolds).map(([key,m])=>[key,m.name]));
        which.setAttribute('aria-label','熔清材料');mold.setAttribute('aria-label','模具');
        casting.append(which,mold,control('浇入模具','cast',()=>invoke('cast',{id:which.value,mold:mold.value})));
        body.append(casting);
      }
    } else if(tab==='shapes') {
      for(const [shape,size] of Object.entries(shapes)) card(grid,{title:shapeNames[shape],detail:'中碳钢',size,color:recipe('medium').color,args:{shape},key:'shape'});
    } else {
      const scene=world.scene, usage=inventoryUsage(scene);
      const stored=scene.items.filter(p=>p.stored);
      for(const p of stored) {
        const head=p.parts.length?byId(scene,p.parts[0]):p,handle=byId(scene,p.parts[1]);
        const shell=card(grid,{title:p.name,detail:p.id,kind:p.kind,size:head.size,color:head.recipe?.color??'#9d9283',
          cavity:p.container?containerSpec(p.container.kind).cavity:undefined,
          handle:handle&&{size:handle.size,color:handle.recipe.color},args:{id:p.id},action:'retrieve',key:'retrieve',item:p});
        const copy=control('取出副本','copy',()=>invoke('copy',{id:p.id,hold:true}),'inv-secondary');
        copy.item=p;shell.append(copy,control('回收原件','recycle',()=>invoke('recycle',{id:p.id}),'inv-secondary'));
      }
      if(!stored.length) body.prepend(el('p','收藏为空。可在下方选择台面物品收起。'));
      const manage=el('div','',{className:'inv-manage'});
      manage.append(el('small','台面 '+usage.active+' / '+activeLimit+' · 收藏（含部件） '+usage.stored+' / '+collectionLimit));
      const roots=scene.items.filter(p=>!p.parent && !p.stored);
      if(roots.length) {
        const which=select(roots.map(p=>[p.id,p.name+' · '+p.id]),scene.held??roots[0].id);
        which.setAttribute('aria-label','台面物品');which.dataset.help='store';
        manage.append(which,control('收起','store',()=>invoke('store',{id:which.value})),
          control('回收原件','recycle',()=>invoke('recycle',{id:which.value})));
      }
      manage.append(el('small','回收移除原件和部件。基础材料仍可无限取用。'));
      if(world.recycled)manage.append(control('撤销最近回收','recycle',()=>invoke('undoRecycle')));
      body.append(manage);
    }
  }
  function open() {
    if(!host.hidden) {restoreFocus();return}
    opener=document.activeElement;focused=null;configuring=false;
    host.hidden=false;render();restoreFocus();
  }
  let press=null,pressTimer;
  function cancelPress() {clearTimeout(pressTimer);press=null}
  window.addEventListener('blur',cancelPress);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelPress()});
  host.addEventListener('focusin',e=>{focused=e.target.closest('button,input,select')??e.target;hovered=null});
  host.addEventListener('pointermove',e=>{
    if(press && Math.hypot(e.clientX-press.x,e.clientY-press.y)>7)cancelPress();
    hovered=e.target.closest('[data-help]');
    if(drag?.id===e.pointerId && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7) drag.moved=true;
  });
  host.addEventListener('pointerleave',()=>{hovered=null});
  host.addEventListener('pointerdown',e=>{
    cancelPress();blockedClick=null;
    const topicButton=e.target.closest('button[data-help]');
    if(e.pointerType!=='mouse' && e.isPrimary && topicButton) {
      press={x:e.clientX,y:e.clientY};
      pressTimer=setTimeout(()=>{
        if(host.hidden || host.inert || !topicButton.isConnected)return;
        blockedClick=topicButton;drag=null;hovered=topicButton;explain();
      },540);
    }
    const source=e.target.closest('.inv-card');
    if(source && e.button===0 && e.isPrimary) {
      drag={source,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
      source.setPointerCapture(e.pointerId);
    }
  });
  host.addEventListener('pointerup',e=>{
    cancelPress();if(drag?.id!==e.pointerId) return;
    const {source,moved}=drag;drag=null;
    if(!moved) return;
    blockedClick=source;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) source.pickup();
  });
  host.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId) drag=null});
  host.addEventListener('pointercancel',()=>{cancelPress();drag=null});
  host.addEventListener('pointerleave',cancelPress);
  host.addEventListener('contextmenu',e=>{if(e.target.closest('button'))e.preventDefault()});
  host.addEventListener('click',e=>{
    if(blockedClick && e.detail && blockedClick.contains(e.target)) {
      e.stopImmediatePropagation();e.preventDefault();
    } else if(e.target===host) dismiss();
    blockedClick=null;
  },true);
  host.addEventListener('keydown',e=>{
    if(e.key!=='Tab') return;
    hovered=null;
    const nodes=[...host.querySelectorAll('button,input,select')].filter(n=>!n.disabled && n.getClientRects().length);
    if(e.shiftKey && document.activeElement===nodes[0] || !e.shiftKey && document.activeElement===nodes.at(-1)) {
      e.preventDefault();nodes[e.shiftKey?nodes.length-1:0].focus();
    }
  });
  return {root:host,host,open,close:dismiss,isOpen:()=>!host.hidden,restoreFocus,topic,explain};
}
