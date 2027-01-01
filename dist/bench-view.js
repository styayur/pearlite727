import { presets, constituents } from './materials.js';
import { stockMass, surfaceOffset } from './contact.js';
import { buildMesh, channels, clamp, sectionAtlas, surfaceItem } from './bench-mesh.js';
import { makeRaster } from './bench-raster.js';
import { identity, interpolatePose, mix, multiply, offsetPose, smooth, tilt, worldTransform, yaw } from './bench-pose.js';
import { bindStrike } from './strike-action.js';
import { deformPoint, shapeKnots } from './plasticity.js';
import { microFeatures, fieldSignature, clearMicroCache } from './metallogenesis.js';
import { containerSpec, cavityFloor, rotateVector } from './containers.js';
import { batchOf } from './material-flow.js';
import { density } from './materials.js';
import { isReference, referenceColor } from './kinetics.js';

const home=()=>({yaw:.48,pitch:.57,zoom:1,target:[0,.7,-.35],heldView:null});
const palette=new Map(presets.map(p=>[p.id,channels(p.color)]));
const referencePalette=channels(referenceColor);

// In the assembly frame the head runs along X. Handle local +X maps to
// assembly +Z and its near end meets the middle of the head's +Z face.
function mounting(root,index) {
  const items=root.parts.length ? root.parts.map(id=>index.get(id)) : [root];
  if(items.some(p=>!p?.size)) return [];
  return items.map((item,i)=>({
    item,id:root.id,part:root.parts.length?item.id:null,
    offset:i===1 ? [0,0,(items[0].size[2]+item.size[0])/2] : null
  }));
}

function hull(points) {
  points.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function half(sequence) {
    const edge=[];
    for(const p of sequence) {
      while(edge.length>1 && turn(edge.at(-2),edge.at(-1),p)<=0) edge.pop();
      edge.push(p);
    }
    edge.pop();
    return edge;
  }
  return half(points).concat(half(points.reverse()));
}

export function createBench(canvas) {
  const ctx=canvas.getContext('2d');
  if(!ctx) throw Error('此浏览器无法创建二维画布');
  const raster=makeRaster(canvas);
  let scene={items:[],held:null,section:null}, camera=home(), hover=null;
  let width=1,height=1,ratio=1,rasterScaleX=1,rasterScaleY=1,scale=1,eye=[0,1,0],right=[1,0,0],up=[0,1,0];
  let bodies=[],frame=0,animation=null,dead=false;
  const cache=new Map(), departures=new Map();
  let stored=new Set();
  let poseSource=null,sectionAxis='z',cameraMove=null,transitioning=false;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const shadowLayer=canvas.ownerDocument.createElement('canvas'), shadeCtx=shadowLayer.getContext('2d');
  function elapsed(start,ms,now) {
    const t=reduced?.matches ? 1 : clamp((now-start)/ms,0,1);
    if(t<1)transitioning=true;
    return smooth(t);
  }
  function resizeProjection() {
    const rect=canvas.getBoundingClientRect();
    width=Math.max(1,rect.width);height=Math.max(1,rect.height);
    ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(2500000/(width*height)));
    const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
    if(canvas.width!==w) canvas.width=w;
    if(canvas.height!==h) canvas.height=h;
    scale=Math.min(width/(width<520?20.5:23),height/15)*camera.zoom;
    const cy=Math.cos(camera.yaw), sy=Math.sin(camera.yaw), cp=Math.cos(camera.pitch), sp=Math.sin(camera.pitch);
    eye=[sy*cp,sp,cy*cp];right=[cy,0,-sy];up=[-sy*sp,cp,-cy*sp];
  }
  function project(x,y,z) {
    x-=camera.target[0];y-=camera.target[1];z-=camera.target[2];
    return [width*.5+(right[0]*x+right[2]*z)*scale,
      height*.5-(up[0]*x+up[1]*y+up[2]*z)*scale,eye[0]*x+eye[1]*y+eye[2]*z];
  }
  function atPlane(px,py,y) {
    const r=(px-width*.5)/scale;
    const forward=((py-height*.5)/scale+(y-camera.target[1])*up[1])/eye[1];
    return [camera.target[0]+r*right[0]-right[2]*forward,
      camera.target[2]+r*right[2]+right[0]*forward];
  }
  function ground(clientX,clientY,height=0) {
    const rect=canvas.getBoundingClientRect();
    return atPlane(clientX-rect.left,clientY-rect.top,height);
  }
  function geometry(item,section,axis,axisLimit,now) {
    const key=JSON.stringify([item.size,item.marks,item.plastic,item.fixture,item.container?.kind,item.liquidView,item.fabrication?.geometry,item.transfer?.part.actual,section,axis,axisLimit]);
    let memo=cache.get(item.id);
    if(!memo) {memo={};cache.set(item.id,memo)}
    if(memo.key!==key) {
      memo.key=key;memo.mesh=buildMesh(surfaceItem(item),section,axisLimit,axis);
    }
    if(!section || item.container) {memo.atlas=memo.targetAtlas=memo.mixed=memo.blend=memo.atlasKey=null;return memo}
    const features=microFeatures(item), t=item.thermal;
    const signature=features.map(f=>f.id).join(',');
    const atlasKey=JSON.stringify([item.domain,fieldSignature(item),section,axis]);
    if(memo.atlasKey!==atlasKey) {
      const next=sectionAtlas(item,features,section,axis);
      if(memo.atlas && memo.signature!==signature && memo.atlas.pixels.length===next.pixels.length)
        memo.blend={from:memo.atlas.pixels.slice(),start:now};
      memo.signature=signature;memo.atlasKey=atlasKey;memo.targetAtlas=next;
    }
    memo.atlas=memo.targetAtlas;
    if(memo.blend) {
      const amount=elapsed(memo.blend.start,140,now);
      if(amount===1 || memo.blend.from.length!==memo.atlas.pixels.length)memo.blend=null;
      else {
        const to=memo.atlas.pixels,from=memo.blend.from;
        if(memo.mixed?.length!==to.length)memo.mixed=new Uint8ClampedArray(to.length);
        for(let i=0;i<to.length;i++)memo.mixed[i]=mix(from[i],to[i],amount);
        memo.atlas={...memo.atlas,pixels:memo.mixed};
      }
    }
    return memo;
  }
  function readyPose(parts) {
    if(camera.heldView?.id===parts[0].id) return camera.heldView;
    const head=parts[0].item, tool=scene.items.find(i=>i.id===parts[0].id);
    const upright=tool.kind==='punch' || tool.kind==='hammer';
    const tipY=upright ? .65 : 1.1;
    // Scale the reserved margin with the viewport. The tool remains world-sized.
    const [x,z]=atPlane(width*.82,height*.87,tipY);
    return {x,y:tipY,z,tilt:upright ? .76 : 0,yaw:camera.yaw+.95,
      tip:upright ? -head.size[0]/2 : 0};
  }
  function heldPose(parts) {
    const rest=readyPose(parts);
    if(!animation || animation.binding.tool.id!==parts[0].id) return rest;
    const {target,lift,progress:t}=animation;
    if(animation.press) {
      // Bring the bar upright over the mark, press, dwell, and lift straight off.
      const reach=t<.34 ? smooth(t/.34) : 1-smooth(clamp((t-.79)/.21,0,1));
      const plunge=smooth(clamp((t-.34)/.18,0,1))*(1-smooth(clamp((t-.65)/.14,0,1)));
      return {x:mix(rest.x,target[0],reach),z:mix(rest.z,target[2],reach),
        y:mix(rest.y,target[1]+lift*(1-plunge),reach),tilt:mix(rest.tilt,Math.PI/2,reach),
        yaw:rest.yaw,tip:rest.tip};
    }
    const reach=t<.56 ? smooth(t/.56) : 1-smooth(clamp((t-.60)/.40,0,1));
    const rise=t<.56 ? Math.sin(Math.PI*t/.56) : .48*Math.sin(Math.PI*clamp((t-.60)/.40,0,1));
    return {x:mix(rest.x,target[0],reach),y:mix(rest.y,target[1],reach)+rise*lift,
      z:mix(rest.z,target[2],reach),tilt:mix(rest.tilt,Math.PI/2,reach)-rise*.52,
      yaw:rest.yaw,tip:rest.tip};
  }
  function rootPose(root,parts,held) {
    const live=poseSource?.(root.id)??root.motion;
    if(live)return {position:[...live.position],rotation:[...live.rotation],sleeping:live.sleeping??root.motion?.sleeping};
    if(!held)return {position:[root.position[0],Math.max(...parts.map(p=>p.item.size[1]))/2,root.position[1]],rotation:identity};
    const p=heldPose(parts);
    return offsetPose({position:[p.x,p.y,p.z],rotation:multiply(yaw(p.yaw),tilt(p.tilt))},[-p.tip,0,0]);
  }
  function makeBodies(now) {
    const index=new Map(scene.items.map(i=>[i.id,i]));
    const previous=new Map(bodies.map(b=>[b.item.id,b])),result=[];
    const nextStored=new Set(scene.items.filter(i=>i.stored && !i.parent).map(i=>i.id));
    for(const id of departures.keys())if(!index.has(id))releaseDeparture(id);
    for(const id of nextStored) {
      if(stored.has(id) || reduced?.matches)continue;
      const last=bodies.find(b=>b.id===id);
      const sprite=last && raster.snapshot(id);
      if(sprite) {
        const anchor=last.pose.position,[x,y]=project(...anchor);
        departures.set(id,{...sprite,start:now,anchor,
          dx:sprite.left*width-x,dy:sprite.top*height-y,w:sprite.width*width,h:sprite.height*height,scale});
      }
    }
    for(const root of scene.items) {
      if(root.stored || root.parent!=null)continue;
      const parts=mounting(root,index);
      if(!parts.length)continue;
      const held=root.id===scene.held, base=rootPose(root,parts,held);
      const departing=departures.get(root.id);
      const resume=departing ? 1-smooth(clamp((now-departing.start)/180,0,1)) : 0;
      if(departing)releaseDeparture(root.id);
      const retrieved=stored.has(root.id) ? {start:now,from:resume} : null;
      for(const part of parts) {
        const source=part.item, old=previous.get(source.id);
        let arrival=retrieved??old?.arrival,opacity=1;
        if(arrival) {
          opacity=mix(arrival.from,1,elapsed(arrival.start,220,now));
          if(opacity===1)arrival=null;
        }
        let pose=part.offset ? offsetPose(base,part.offset,yaw(-Math.PI/2)) : base;
        let travel=old?.travel, form=old?.form;
        if(old && old.id!==root.id)travel={from:old.pose,start:now};
        if(!old && source.domain && !index.has(source.origin)) {
          const parent=previous.get(source.origin);
          if(parent) {
            const [lo,hi]=parent.domain, [a,b]=source.domain;
            const centre=((a+b)/2-lo)/(hi-lo)-.5;
            travel={from:offsetPose(parent.pose,[centre*parent.displaySize[0],0,0]),start:now};
          }
        }
        // Taking the tool interrupts any remaining cosmetic mounting travel.
        if(held && poseSource)travel=null;
        if(travel) {
          const t=elapsed(travel.start,380,now);
          pose=interpolatePose(travel.from,pose,t);
          if(t===1)travel=null;
        }

        if(source.fabrication||source.transfer)form=null;
        else if(old && !source.plastic && source.size.some((n,i)=>n!==old.targetSize[i]))form={from:old.displaySize,start:now};
        let item=source;
        if(form) {
          const t=elapsed(form.start,520,now);
          if(t===1)form=null;
          else {
            // Logarithmic interpolation preserves volume between equal-volume forms.
            const size=source.size.map((n,i)=>form.from[i]*(n/form.from[i])**t);
            const [sx,sy,sz]=size.map((n,i)=>n/source.size[i]);
            item={...source,size,marks:source.marks.map(m=>({...m,rx:(m.rx??m.radius)*sx,rz:(m.rz??m.radius)*sz,depth:m.depth*sy}))};
          }
        }
        const open=!item.container && (scene.section===root.id || scene.section===item.id);
        let clip=old?.clip, section=open?1:0, axis=sectionAxis;
        if(old && (open!==old.open || (open && old.targetAxis!==axis)))
          clip={from:old.section,axis:old.axis,start:now};
        if(clip) {
          const flip=clip.axis!==axis && open && clip.from>0;
          const t=elapsed(clip.start,flip?440:280,now);
          if(flip && t<.5) {axis=clip.axis;section=clip.from*(1-2*t)}
          else if(flip)section=2*t-1;
          else {section=mix(clip.from,open?1:0,t);if(!open)axis=clip.axis}
          if(t===1)clip=null;
        }
        result.push({...part,item,pose,world:worldTransform(pose),held,sleeping:base.sleeping,section,open,axis,targetAxis:sectionAxis,
          travel,form,clip,arrival,opacity,domain:[...(source.domain??[0,1])],targetSize:[...source.size],displaySize:[...item.size],
          color:item.container?[157,146,131]:(isReference(item)?referencePalette:(palette.get(item.recipe.id)||channels(item.recipe.color))),temperature:item.thermal?.temperature??20});
        const batch=item.container && batchOf(item);
        if(batch) {
          const spec=containerSpec(item.container.kind),floor=cavityFloor(item);
          const fill=batch.flow.mass/density(batch.recipe)/spec.capacity;
          const batchPose=offsetPose(pose,[0,floor+batch.size[1]/2,0]);
          const q=pose.rotation,normal=rotateVector([-q[0],-q[1],-q[2],q[3]],[0,1,0]);
          const liquidView=batch.thermal.solidFraction===0?{size:spec.cavity,normal,fraction:fill,
            offset:[0,(spec.cavity[1]-batch.size[1])/2,0]}:null;
          const contents={...batch,liquidView};
          result.push({id:root.id,part:null,item:contents,pose:batchPose,world:worldTransform(batchPose),
            held,sleeping:base.sleeping,section:scene.section===root.id?1:0,open:scene.section===root.id,
            axis:sectionAxis,targetAxis:sectionAxis,opacity,domain:[...(batch.domain??[0,1])],
            targetSize:batch.size,displaySize:batch.size,color:channels(batch.recipe.color),temperature:batch.thermal.temperature});
        }
      }
    }
    stored=nextStored;
    return result;
  }
  function releaseDeparture(id) {
    const {bitmap}=departures.get(id);
    bitmap.width=bitmap.height=1;departures.delete(id);
  }
  function fadeDepartures(now) {
    for(const [id,s] of departures) {
      const t=elapsed(s.start,180,now);
      if(t===1 || !stored.has(id)){releaseDeparture(id);continue}
      const [x,y]=project(...s.anchor),k=scale/s.scale;
      ctx.globalAlpha=1-t;
      ctx.drawImage(s.bitmap,x+k*s.dx,y+k*s.dy-3*t,k*s.w,k*s.h);
    }
    ctx.globalAlpha=1;
  }
  function cornersOf(body,allowRims=false) {
    const [l,h,w]=body.item.size, corners=[];
    let top=h/2;
    if(allowRims) for(const m of body.item.marks) top+=m.depth*(m.rim??1);
    for(const u of shapeKnots(body.item)) for(const y of [-h/2,top]) for(const z of [-w/2,w/2])
      corners.push(body.world(...deformPoint(body.item,[(u-.5)*l,y,z])));
    return corners;
  }
  function projectedArea(body) {
    body.corners=cornersOf(body,true);
    const p=body.corners.map(xyz=>project(...xyz));
    const span=(axis,limit)=>Math.max(0,Math.min(limit,Math.max(...p.map(v=>v[axis])))-
      Math.max(0,Math.min(...p.map(v=>v[axis]))));
    return span(0,width)*span(1,height);
  }
  function shadow(body,dense) {
    const corners=body.corners;
    const gap=Math.max(0,Math.min(...corners.map(c=>c[1])));
    function stamp(points,padding,opacity) {
      const path=hull(points);
      if(path.length<3)return;
      const cx=path.reduce((v,p)=>v+p[0],0)/path.length;
      const cy=path.reduce((v,p)=>v+p[1],0)/path.length;
      shadeCtx.fillStyle='rgba(43,49,42,'+opacity+')';
      for(const radius of [padding,0]) {
        shadeCtx.beginPath();
        for(const [i,[x,y]] of path.entries()) {
          const dx=x-cx,dy=y-cy, d=Math.hypot(dx,dy)||1;
          const px=x+radius*dx/d,py=y+radius*dy/d;
          if(i===0)shadeCtx.moveTo(px,py);else shadeCtx.lineTo(px,py);
        }
        shadeCtx.closePath();shadeCtx.fill();
      }
    }
    if(dense) {
      // One contact footprint per object in crowded moving scenes. The source
      // dimensions follow the projected cuboid even when it falls on its side.
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const [x,y,z] of corners) {
        const [sx,sy]=project(x+.32*y,0,z+.18*y);
        left=Math.min(left,sx);right=Math.max(right,sx);top=Math.min(top,sy);bottom=Math.max(bottom,sy);
      }
      shadeCtx.fillStyle='rgba(43,49,42,'+(.21/(1+gap*.31))+')';
      shadeCtx.beginPath();
      shadeCtx.ellipse((left+right)/2,(top+bottom)/2,Math.max(1,(right-left)*.52),Math.max(1,(bottom-top)*.52),0,0,2*Math.PI);
      shadeCtx.fill();
    } else {
      stamp(corners.map(([x,y,z])=>project(x+.43*y,0,z+.24*y)),scale*(.18+gap*.17),.09/(1+gap*.24));
      const footprint=corners.filter(p=>p[1]<gap+.015);
      if(footprint.length>=3)stamp(footprint.map(([x,,z])=>project(x,0,z)),scale*.09,.14/(1+gap));
    }
    const heat=clamp((body.temperature-680)/900,0,1);
    if(heat>0) {
      const [x,y]=project(...body.pose.position),radius=Math.max(3,Math.sqrt(body.area)*.78);
      const glow=shadeCtx.createRadialGradient(x,y,0,x,y,radius);
      glow.addColorStop(0,'rgba(255,124,45,'+heat*.29+')');
      glow.addColorStop(1,'rgba(255,124,45,0)');
      shadeCtx.fillStyle=glow;shadeCtx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
  }
  function cancelFrame() {if(frame) cancelAnimationFrame(frame);frame=0;}
  function advance(now) {
    const a=animation;
    if(!a)return;
    if(document.hidden || (a.onContact && !a.binding.valid(scene))) {animation=null;return}
    const t=clamp((now-a.start)/a.duration,0,1);
    if(a.onContact && t>=a.contact) {
      // Even after a slow frame, paint one frame at contact with the new mesh.
      const commit=a.onContact;
      a.onContact=null;a.progress=a.contact;a.start=now-a.contact*a.duration;
      const next=commit(a.binding);
      if(next)scene=next;else animation=null;
    } else if(t>=1)animation=null;
    else a.progress=t;
  }
  function render(now=performance.now()) {
    if(dead) return;
    transitioning=false;
    if(cameraMove) {
      const {from,to,start}=cameraMove,t=elapsed(start,620,now);
      camera={yaw:mix(from.yaw,to.yaw,t),pitch:mix(from.pitch,to.pitch,t),zoom:from.zoom*(to.zoom/from.zoom)**t,
        target:from.target.map((v,i)=>mix(v,to.target[i],t)),heldView:to.heldView};
      if(t===1)cameraMove=null;
    }
    resizeProjection();
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
    bodies=makeBodies(now);
    const visible=bodies.filter(b=>(b.area=projectedArea(b))>0);
    const ids=new Set(visible.map(b=>b.item.id));
    for(const id of cache.keys()) if(!ids.has(id)) cache.delete(id);
    const moving=transitioning || visible.some(b=>b.sleeping===false);
    // A held body may travel outside the viewport while the physics clock still redraws the full bench.
    const dense=visible.length>=32 && (moving || bodies.some(b=>b.sleeping===false || b.held));
    let markedArea=0, projectedPixels=0;
    // Rasterize all soft shadows into one small layer. A single upsample replaces
    // two full-DPR Canvas blur filters per body, especially costly in piles.
    const shadowScale=dense ? .14 : .24,sw=Math.ceil(width*shadowScale),sh=Math.ceil(height*shadowScale);
    if(shadowLayer.width!==sw)shadowLayer.width=sw;
    if(shadowLayer.height!==sh)shadowLayer.height=sh;
    shadeCtx.setTransform(sw/width,0,0,sh/height,0,0);shadeCtx.clearRect(0,0,width,height);
    for(const body of visible) {
      projectedPixels+=body.area;
      if(body.item.marks.length) markedArea+=body.area;
      shadeCtx.globalAlpha=body.opacity;
      shadow(body,dense);
    }
    ctx.drawImage(shadowLayer,0,0,width,height);
    fadeDepartures(now);
    // A shared budget bounds grid cells and projected fill even with 64
    // overlapping marked items. Focusing a body gives it a larger share.
    const budget=dense ? 240000 : moving ? 560000 : 1800000;
    const screenBudget=dense ? 340000 : moving ? 1250000 : 2500000;
    const fraction=Math.min(1,Math.sqrt(budget/Math.max(1,projectedPixels))/ratio,
      Math.sqrt(screenBudget/(width*height))/ratio);
    const rasterScale=ratio*2**(Math.floor(2*Math.log2(fraction))/2);
    const rw=Math.max(1,Math.round(width*rasterScale)),rh=Math.max(1,Math.round(height*rasterScale));
    rasterScaleX=rw/width;rasterScaleY=rh/height;
    function projectPixel(x,y,z) {
      const p=project(x,y,z);return [p[0]*rasterScaleX,p[1]*rasterScaleY,p[2]];
    }
    visible.sort((a,b)=>Number(a.held)-Number(b.held));
    for(const body of visible) {
      const limit=body.item.marks.length ? Math.sqrt(12000*body.area/markedArea) : 1;
      const axisLimit=[112,80,56,40,28,20,14,10,7,4].find(n=>n<=limit)??4;
      const geom=geometry(body.item,body.section,body.axis,axisLimit,now);
      body.mesh=geom.mesh;body.atlas=geom.atlas;
    }
    const kineticsBusy=b=>isReference(b.item)&&b.item.kinetics.phase==='holding';
    const cacheable=!transitioning && visible.every(b=>b.sleeping && !b.held && b.opacity===1) &&
      (visible.some(b=>b.item.thermal?.process)||visible.some(kineticsBusy));
    const thermalKey=cacheable?JSON.stringify([rw,rh,camera,hover,
      visible.map(b=>[b.item.id,b.item.seed,b.pose,b.color,b.displaySize])]):null;
    const settled=!transitioning && !cacheable && visible.every(b=>b.opacity===1) ?
      visible.filter(b=>b.sleeping && !b.held && !b.item.thermal?.process && !kineticsBusy(b)) : [];
    const staticKey=settled.length>=2?JSON.stringify([rw,rh,camera,hover,
      settled.map(b=>[b.id,b.item.id,b.item.seed,b.pose,b.color,b.displaySize,b.temperature,b.item.thermal?.solidFraction])]):null;
    if(staticKey) {
      if(!raster.reuseStatic(settled,staticKey)) {
        raster.begin(rw,rh,visible.some(b=>b.held));
        for(const body of settled)raster.paint(body,projectPixel,eye,hover);
        raster.rememberStatic(settled,staticKey);
      }
      const ids=new Set(settled.map(b=>b.item.id));
      for(const body of visible)if(!ids.has(body.item.id))raster.paint(body,projectPixel,eye,hover);
    } else if(!raster.reuse(visible,thermalKey)) {
      raster.begin(rw,rh,visible.some(b=>b.held),cacheable);
      for(const body of visible)raster.paint(body,projectPixel,eye,hover);
      raster.remember(visible,thermalKey);
    }
    raster.composite(ctx,width,height);
    if(scene.pourStream) {
      const {start,end}=scene.pourStream,a=project(...start),b=project(...end);
      ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
      ctx.lineWidth=Math.max(2,scale*.075);ctx.lineCap='round';ctx.strokeStyle='#edb37c';ctx.stroke();
    }
    if(animation || (transitioning && !poseSource))schedule();
  }
  function schedule() {
    if(!dead && !frame)frame=requestAnimationFrame(now=>{
      frame=0;advance(now);render(now);
    });
  }
  function draw(next) {
    if(next!==scene)animation=null;
    scene=next;
    if(camera.heldView && camera.heldView.id!==scene.held) camera.heldView=null;
    render();
  }
  function pick(clientX,clientY,skipHeld=false) {
    const rect=canvas.getBoundingClientRect();
    return raster.hit((clientX-rect.left)*rasterScaleX,(clientY-rect.top)*rasterScaleY,skipHeld);
  }
  function highlight(hit) {
    if(hover?.id===hit?.id && hover?.part===hit?.part && hover?.feature===hit?.feature) return;
    hover=hit ? {...hit} : null;schedule();
  }
  function cancelStrike() {
    if(animation) {animation=null;schedule()}
  }
  function strike(hit,onContact) {
    if(poseSource || scene.items.find(p=>p.id===scene.held)?.motion || animation || document.hidden)return false;
    const binding=bindStrike(scene,hit);
    if(!binding)return false;
    const {tool}=binding,target=bodies.find(b=>b.id===hit.id && b.item.id===binding.target.id);
    if(!target)return false;
    const parts=mounting(tool,new Map(scene.items.map(i=>[i.id,i])));
    const [l,h,w]=target.item.size, u=hit.u, v=hit.v;
    const tip=target.world((u-.5)*l,h/2+surfaceOffset(surfaceItem(target.item),u,v),(v-.5)*w);
    const head=parts[0].item,handle=parts[1]?.item;
    const lever=handle ? handle.size[0]*.8+head.size[2]/2 : head.size[0]*.72;
    const headMass=stockMass(surfaceItem(head)), handleMass=handle ? stockMass(surfaceItem(handle)) : 0;
    // A visual swing-time proxy using gram·cm². The contact model owns force and deformation.
    const inertia=headMass*(lever**2+head.size[0]**2/12)+handleMass*(handle?.size[0]??0)**2/3;
    const duration=clamp(270+57*Math.log1p(inertia/400),300,830);
    const press=tool.kind==='punch';
    animation={binding,onContact,press,contact:press ? .52 : .56,progress:0,target:tip,
      start:performance.now(),duration,lift:clamp(.5+.23*lever,.85,4)};
    schedule();return true;
  }
  function getCamera() {return {...camera,target:[...camera.target],heldView:camera.heldView ? {...camera.heldView} : null};}
  function setCamera(view) {
    if(!view) return;
    cameraMove=null;
    const finite=(n,fallback)=>Number.isFinite(n)?n:fallback;
    const held='heldView' in view ? view.heldView : camera.heldView;
    camera={yaw:finite(view.yaw,camera.yaw)%(Math.PI*2),pitch:clamp(finite(view.pitch,camera.pitch),.14,1.42),
      zoom:clamp(finite(view.zoom,camera.zoom),.18,12),
      heldView:held && held.id===scene.held && ['x','y','z','tilt','yaw','tip'].every(k=>Number.isFinite(held[k])) ? {...held} : null,
      target:Array.isArray(view.target) && view.target.length===3 && view.target.every(Number.isFinite) ? [...view.target] : [...camera.target]};
    render();
  }
  function orbit(dx,dy) {setCamera({yaw:camera.yaw-dx*.007,pitch:camera.pitch+dy*.006});}
  function zoom(factor) {if(Number.isFinite(factor) && factor>0) setCamera({zoom:camera.zoom*factor});}
  function focus(id) {
    if(id==null) {observe(home());return;}
    const selection=bodies.filter(b=>b.id===id || b.part===id);
    if(!selection.length) return;
    const held=selection[0].held && !poseSource && !selection[0].item.motion ? {id:scene.held,...readyPose(bodies.filter(b=>b.held))} : null;
    const corners=selection.flatMap(b=>cornersOf(b,true));
    const target=[0,1,2].map(i=>(Math.min(...corners.map(p=>p[i]))+Math.max(...corners.map(p=>p[i])))/2);
    const points=corners.map(p=>project(...p));
    const span=i=>Math.max(1,Math.max(...points.map(p=>p[i]))-Math.min(...points.map(p=>p[i])));
    observe({...camera,target,heldView:held,zoom:clamp(camera.zoom*Math.min(width*.69/span(0),height*.62/span(1)),.18,12)});
  }
  function observe(to) {
    const from=getCamera(),d=to.yaw-from.yaw;
    cameraMove={from,to:{...to,yaw:from.yaw+Math.atan2(Math.sin(d),Math.cos(d))},start:performance.now()};
    render();
  }
  function setPoseSource(fn) {
    if(fn!=null && typeof fn!=='function')throw TypeError('pose source must be a function');
    poseSource=fn??null;animation=null;render();
  }
  function setSectionAxis(axis) {
    if(!['x','-x','z','-z'].includes(axis))throw RangeError('unknown section axis');
    sectionAxis=axis;render();
  }
  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(schedule) : null;
  observer?.observe(canvas);window.addEventListener('resize',schedule);
  function destroy() {
    clearMicroCache();
    dead=true;cancelFrame();observer?.disconnect();window.removeEventListener('resize',schedule);
    for(const id of departures.keys())releaseDeparture(id);
    stored.clear();raster.dispose();shadowLayer.width=shadowLayer.height=1;cache.clear();bodies=[];animation=hover=null;scene={items:[],section:null,held:null};
  }
  return {draw,pick,ground,orbit,zoom,highlight,setPoseSource,setSectionAxis,getSectionAxis:()=>sectionAxis,animating:()=>!dead && (transitioning || !!animation),strike,cancelStrike,get striking(){return !!animation},focus,getCamera,setCamera,destroy};
}
