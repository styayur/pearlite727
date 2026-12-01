import { presets, constituents } from './materials.js';
import { stockMass, surfaceOffset } from './contact.js';
import { buildMesh, channels, clamp, sectionAtlas, surfaceItem } from './bench-mesh.js';
import { makeRaster } from './bench-raster.js';
import { bindStrike } from './strike-action.js';

const home=()=>({yaw:.48,pitch:.57,zoom:1,target:[0,.7,-.35],heldView:null});
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const palette=new Map(presets.map(p=>[p.id,channels(p.color)]));

// In the assembly frame the head runs along X. Handle local +X maps to
// assembly +Z and its near end meets the middle of the head's +Z face.
function mounting(root,index) {
  const items=root.parts.length ? root.parts.map(id=>index.get(id)) : [root];
  if(items.some(p=>!p?.size)) return [];
  return items.map((item,i)=>({
    item,id:root.id,part:root.parts.length?item.id:null,
    mount:i===1 ? (x,y,z)=>[-z,y,x+(items[0].size[2]+item.size[0])/2] : (x,y,z)=>[x,y,z]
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
  let width=1,height=1,ratio=1,rasterScale=1,scale=1,eye=[0,1,0],right=[1,0,0],up=[0,1,0];
  let bodies=[],frame=0,animation=null,dead=false;
  const cache=new Map();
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
  function ground(clientX,clientY) {
    const rect=canvas.getBoundingClientRect();
    return atPlane(clientX-rect.left,clientY-rect.top,0);
  }
  function geometry(item,section,axisLimit) {
    // State may be replaced on every command, or its marks may be edited in place.
    const key=JSON.stringify([item.size,item.marks,section,axisLimit]);
    let memo=cache.get(item.id);
    if(!memo || memo.key!==key) {
      memo={key,mesh:buildMesh(surfaceItem(item),section,axisLimit)};
      cache.set(item.id,memo);
    }
    if(section) {
      const features=constituents(item);
      const atlasKey=JSON.stringify([item.domain,item.seed,item.thermal?.grainSeed,item.thermal?.seed,item.thermal?.grainSize,
        Math.round((item.thermal?.solidFraction??1)*64),features.map(f=>[f.id,f.color,f.referenceMassFraction??f.fraction,f.temperBand])]);
      if(memo.atlasKey!==atlasKey) {
        memo.atlasKey=atlasKey;
        memo.atlas=sectionAtlas(item,features);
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
  function makeBodies() {
    const index=new Map(scene.items.map(i=>[i.id,i]));
    const result=[];
    for(const root of scene.items) {
      if(root.stored || root.parent!=null) continue;
      const parts=mounting(root,index);
      if(!parts.length) continue;
      const held=root.id===scene.held;
      const pose=held ? heldPose(parts) : {x:root.position[0],y:Math.max(...parts.map(p=>p.item.size[1]))/2,
        z:root.position[1],tilt:0,yaw:0,tip:0};
      const cy=Math.cos(pose.yaw),sy=Math.sin(pose.yaw),ct=Math.cos(pose.tilt),st=Math.sin(pose.tilt);
      for(const part of parts) {
        const {item}=part;
        const section=scene.section===root.id || scene.section===item.id;
        function world(x,y,z) {
          const [a,b,c]=part.mount(x,y,z);
          const dx=(a-pose.tip)*ct-b*st;
          return [pose.x+dx*cy+c*sy,pose.y+(a-pose.tip)*st+b*ct,pose.z-dx*sy+c*cy];
        }
        result.push({...part,world,held,section,
          color:palette.get(item.recipe.id)||channels(item.recipe.color),temperature:item.thermal?.temperature??20});
      }
    }
    return result;
  }
  function cornersOf(body,allowRims=false) {
    const [l,h,w]=body.item.size, corners=[];
    let top=h/2;
    if(allowRims) for(const m of body.item.marks) top+=m.depth*(m.rim??1);
    for(const x of [-l/2,l/2]) for(const y of [-h/2,top]) for(const z of [-w/2,w/2]) corners.push(body.world(x,y,z));
    return corners;
  }
  function projectedArea(body) {
    const p=cornersOf(body,true).map(xyz=>project(...xyz));
    const span=(axis,limit)=>Math.max(0,Math.min(limit,Math.max(...p.map(v=>v[axis])))-
      Math.max(0,Math.min(...p.map(v=>v[axis]))));
    return span(0,width)*span(1,height);
  }
  function shadow(body) {
    const corners=cornersOf(body);
    const gap=Math.max(0,Math.min(...corners.map(c=>c[1])));
    function stamp(points,blur,opacity) {
      const path=hull(points);
      if(!path.length) return;
      ctx.beginPath();ctx.moveTo(path[0][0],path[0][1]);
      for(const p of path.slice(1)) ctx.lineTo(p[0],p[1]);
      ctx.closePath();
      ctx.filter='blur('+Math.max(.7,blur*ratio)+'px)';
      ctx.fillStyle='rgba(43,49,42,'+opacity+')';ctx.fill();
    }
    stamp(corners.map(([x,y,z])=>project(x+.43*y,0,z+.24*y)),scale*(.32+gap*.23),.19/(1+gap*.16));
    const footprint=corners.filter(p=>p[1]<gap+.015);
    if(footprint.length>=3) stamp(footprint.map(([x,,z])=>project(x,0,z)),scale*(.07+gap*.23),.35/(1+gap));
    ctx.filter='none';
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
  function render() {
    if(dead) return;
    resizeProjection();
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
    bodies=makeBodies();
    const visible=bodies.filter(b=>(b.area=projectedArea(b))>0);
    const ids=new Set(visible.map(b=>b.item.id));
    for(const id of cache.keys()) if(!ids.has(id)) cache.delete(id);
    let markedArea=0, projectedPixels=0;
    for(const body of visible) {
      projectedPixels+=body.area;
      if(body.item.marks.length) markedArea+=body.area;
      shadow(body);
    }
    // A shared budget bounds grid cells and projected fill even with 64
    // overlapping marked items. Focusing a body gives it a larger share.
    const fraction=Math.min(1,Math.sqrt(3500000/Math.max(1,projectedPixels))/ratio);
    rasterScale=ratio*2**(Math.floor(2*Math.log2(fraction))/2);
    raster.begin(Math.max(1,Math.round(width*rasterScale)),Math.max(1,Math.round(height*rasterScale)));
    function projectPixel(x,y,z) {
      const p=project(x,y,z);return [p[0]*rasterScale,p[1]*rasterScale,p[2]];
    }
    for(const body of visible) {
      const limit=body.item.marks.length ? Math.sqrt(12000*body.area/markedArea) : 1;
      const axisLimit=[112,80,56,40,28,20,14,10,7,4].find(n=>n<=limit)??4;
      const geom=geometry(body.item,body.section,axisLimit);
      body.mesh=geom.mesh;body.atlas=geom.atlas;
      raster.paint(body,projectPixel,eye,hover);
    }
    raster.composite(ctx,width,height);
    if(animation) schedule();
  }
  function schedule() {
    if(!dead && !frame)frame=requestAnimationFrame(now=>{
      frame=0;advance(now);render();
    });
  }
  function draw(next) {
    if(next!==scene)animation=null;
    scene=next;
    if(camera.heldView && camera.heldView.id!==scene.held) camera.heldView=null;
    render();
  }
  function pick(clientX,clientY) {
    const rect=canvas.getBoundingClientRect();
    return raster.hit((clientX-rect.left)*rasterScale,(clientY-rect.top)*rasterScale);
  }
  function highlight(hit) {
    if(hover?.id===hit?.id && hover?.part===hit?.part && hover?.feature===hit?.feature) return;
    hover=hit ? {...hit} : null;schedule();
  }
  function cancelStrike() {
    if(animation) {animation=null;schedule()}
  }
  function strike(hit,onContact) {
    if(animation || document.hidden)return false;
    const binding=bindStrike(scene,hit);
    if(!binding)return false;
    const {tool}=binding,target=bodies.find(b=>b.id===hit.id && b.item===binding.target);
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
    if(id==null) {setCamera(home());return;}
    const selection=bodies.filter(b=>b.id===id || b.part===id);
    if(!selection.length) return;
    const held=selection[0].held ? {id:scene.held,...readyPose(bodies.filter(b=>b.held))} : null;
    const corners=selection.flatMap(b=>cornersOf(b,true));
    const target=[0,1,2].map(i=>(Math.min(...corners.map(p=>p[i]))+Math.max(...corners.map(p=>p[i])))/2);
    const points=corners.map(p=>project(...p));
    const span=i=>Math.max(1,Math.max(...points.map(p=>p[i]))-Math.min(...points.map(p=>p[i])));
    setCamera({target,heldView:held,zoom:camera.zoom*Math.min(width*.69/span(0),height*.62/span(1))});
  }
  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(schedule) : null;
  observer?.observe(canvas);window.addEventListener('resize',schedule);
  function destroy() {
    dead=true;cancelFrame();observer?.disconnect();window.removeEventListener('resize',schedule);
    raster.dispose();cache.clear();bodies=[];animation=hover=null;scene={items:[],section:null,held:null};
  }
  return {draw,pick,ground,orbit,zoom,highlight,strike,cancelStrike,get striking(){return !!animation},focus,getCamera,setCamera,destroy};
}
