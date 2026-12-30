import {dot,unit,cross,sub,norm} from './crystal.js';
import {tr} from './microstructure-ui.js';
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));

// Orthographic camera. The view vector is normal to the projection plane.
// A secondary reference axis avoids a singularity looking down c.
export function look(camera,vector){
  const [x,y,z]=unit(vector);
  camera.yaw=Math.atan2(y,x);
  camera.pitch=Math.asin(clamp(z,-1,1));
}

export function paintCrystal(ctx,w,h,scene,camera){
  if(!scene)return [];
  const {yaw,pitch,zoom}=camera;
  const horizon=[-Math.sin(yaw),Math.cos(yaw),0];
  const forward=[Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch)];
  const vertical=cross(forward,horizon);
  const scale=zoom*.43*Math.min(w,h)/scene.radius;
  function project(p){
    const d=sub(p,scene.center);
    return [w/2+scale*dot(horizon,d),h/2-scale*dot(vertical,d),dot(forward,d)];
  }
  const inks={core:'#703923',path:'#124d73',jump:'#a33318',bond:'#8c674a',axis:'#39544e',
    edge:'#628578',direction:'#aa351c'};
  function stroke([x,y],[u,v],kind){
    ctx.beginPath();
    ctx.lineWidth=['jump','direction'].includes(kind)?3:kind==='edge'?1:1.7;
    ctx.strokeStyle=inks[kind];
    ctx.setLineDash(kind==='core'?[4,3]:[]);
    ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    if((kind==='direction'||kind==='jump')&&Math.hypot(u-x,v-y)>7){
      const a=Math.atan2(v-y,u-x);
      ctx.beginPath();ctx.moveTo(u,v);
      for(const side of [-1,1])ctx.lineTo(u-11*Math.cos(a+side*.4),v-11*Math.sin(a+side*.4));
      ctx.fillStyle=inks[kind];ctx.fill();
    }
  }
  const lines=scene.lines.map(l=>({...l,start:project(l.from),end:project(l.to)}));
  for(const l of lines)if(l.kind==='edge'||l.kind==='bond')stroke(l.start,l.end,l.kind);
  if(scene.plane?.length>2){
    ctx.beginPath();ctx.setLineDash([]);
    for(const p of scene.plane){const [x,y]=project(p);ctx.lineTo(x,y)}
    ctx.closePath();ctx.fillStyle='rgba(27,126,146,.19)';ctx.fill();
    ctx.strokeStyle='#14667b';ctx.lineWidth=1.5;ctx.stroke();
  }
  const sprites=scene.atoms.map(atom=>{
    const [x,y,z]=project(atom.p);
    const radius=scale*(atom.radius??.29);
    return {...atom,x,y,z,r:clamp(radius,2,Math.min(w,h)/5)};
  }).sort((a,b)=>a.z-b.z);
  const colors={Fe:['#c7deda','#476b65'],C:['#f7c292','#8a411e'],host:['#cadee1','#477178'],
    lower:['#e3eeec','#93a6a2'],other:['#f8d2a3','#ad6330'],vacant:['#fff','#8d4624'],
    solute:['#f2af89','#9c3923'],moving:['#e6b66b','#965739'],interstitial:['#ebb577','#a74017'],
    obstacle:['#e7be7e','#703923']};
  for(const obj of sprites){
    const {x,y,r,kind}=obj;
    const [light,dark]=colors[kind];
    const isCarbon=kind==='C';
    const gradient=ctx.createRadialGradient(x-r*.32,y-r*.38,r*.06,x,y,r);
    gradient.addColorStop(0,'#fffdf6');gradient.addColorStop(.33,light);gradient.addColorStop(1,dark);
    ctx.beginPath();
    ctx.setLineDash(kind==='vacant'?[3,3]:[]);
    if(kind==='obstacle')ctx.rect(x-r,y-r,2*r,2*r);
    else ctx.arc(x,y,r,0,2*Math.PI);
    if(kind!=='vacant'){ctx.fillStyle=gradient;ctx.fill()}
    ctx.strokeStyle=dark;ctx.lineWidth=.9;ctx.stroke();
    if(isCarbon||kind==='solute'){
      ctx.fillStyle='#532b1c';
      ctx.beginPath();ctx.arc(x,y,Math.max(1,r*.2),0,2*Math.PI);ctx.fill();
    }
  }
  for(const l of lines)if(l.kind!=='edge'&&l.kind!=='bond')stroke(l.start,l.end,l.kind);
  ctx.setLineDash([]);
  const selected=sprites.find(p=>p.focus);
  if(selected){
    ctx.beginPath();ctx.arc(selected.x,selected.y,selected.r+4,0,2*Math.PI);
    ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#0d473b';ctx.lineWidth=2.3;ctx.stroke();
  }
  if(scene.marker){
    const [x,y]=project(scene.marker);
    ctx.beginPath();ctx.arc(x,y,4.5,0,2*Math.PI);ctx.fillStyle='#103b69';ctx.fill();
  }
  // Static screen-space key shows the positive crystallographic axes.
  ctx.font='600 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  const base=[42,h-42];
  ctx.fillStyle='rgba(249,250,245,.84)';ctx.beginPath();ctx.arc(...base,38,0,2*Math.PI);ctx.fill();
  for(const [i,axis] of scene.axes.entries()){
    const v=unit(axis),dx=dot(v,horizon),dy=-dot(v,vertical);
    stroke(base,[base[0]+23*dx,base[1]+23*dy],'axis');
    ctx.fillStyle='#27453f';ctx.fillText('abc'[i],base[0]+31*dx,base[1]+31*dy);
  }
  if(scene.direction&&norm(cross(unit(scene.direction),forward))<.02){
    ctx.textAlign='right';ctx.fillStyle='#94351d';
    ctx.fillText(tr('axial'),w-12,h-18,w-100);
  }
  return sprites;
}

export function controls(canvas,state,draw,getSprites,select,reset){
  let pointer;
  const zoom=factor=>{state.zoom=clamp(state.zoom*factor,.55,3);draw()};
  const turn=(dx,dy)=>{
    state.yaw=(state.yaw-dx)%(2*Math.PI);
    state.pitch=clamp(state.pitch+dy,-Math.PI/2,Math.PI/2);
    draw();
  };
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    pointer={x:e.clientX,y:e.clientY,id:e.pointerId};
  };
  canvas.onpointermove=e=>{
    if(pointer?.id!==e.pointerId)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(!pointer.drag&&Math.hypot(dx,dy)<5)return;
    pointer.drag=true;pointer.x=e.clientX;pointer.y=e.clientY;
    turn(dx*.012,dy*.012);
  };
  canvas.onpointerup=e=>{
    if(pointer?.id!==e.pointerId)return;
    if(!pointer.drag){
      const box=canvas.getBoundingClientRect(),x=(e.clientX-box.left)*canvas.clientWidth/box.width,
        y=(e.clientY-box.top)*canvas.clientHeight/box.height;
      const list=getSprites().filter(p=>Math.hypot(x-p.x,y-p.y)<Math.max(12,p.r+3));
      if(list.length)select(list.at(-1));
    }
    pointer=null;
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{pointer=null};
  canvas.onwheel=e=>{if(e.ctrlKey)return;e.preventDefault();zoom(e.deltaY>0 ? .9:1/.9)};
  canvas.onkeydown=e=>{
    const key=e.key;
    if(['+','=','-'].includes(key))zoom(key==='-' ? .85:1/.85);
    else if(key==='Home')reset();
    else if(key.startsWith('Arrow'))turn(({ArrowRight:1,ArrowLeft:-1}[key]??0)*.12,
        ({ArrowDown:1,ArrowUp:-1}[key]??0)*.12);
    else return;
    e.preventDefault();e.stopPropagation();
  };
  return zoom;
}
