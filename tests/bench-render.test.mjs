import test from 'node:test';
import assert from 'node:assert/strict';
import { freshScene } from '../dist/workshop.js';
import { createBench } from '../dist/bench-view.js';
import { grainSites, sectionAtlas, sectionHeight } from '../dist/bench-mesh.js';
import { identity, offsetPose, worldTransform, yaw } from '../dist/bench-pose.js';

const xyzClose=(a,b)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-6,`${a} vs ${b}`));
const motion=(position,rotation=identity)=>({position,rotation,linear:[0,0,0],angular:[0,0,0],sleeping:false});

function fixture(t,viewport={width:360,height:256}) {
  // Only Canvas compositing is stubbed. Triangles, depth, colours, barycentric
  // picks, projection, and transition sampling run through the production bench.
  const rect={left:7,top:11,...viewport}, layers=[];
  let now=1000, pixels;
  t.mock.method(performance,'now',()=>now);
  const context={
    setTransform(){},clearRect(){},drawImage(){},ellipse(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},fillRect(){},
    createRadialGradient:()=>({addColorStop(){}}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(image){pixels=image.data}
  };
  const doc={createElement(){
    const layer={getContext:()=>context};layers.push(layer);return layer;
  }};
  let bench;
  const cleanup=[];
  t.after(()=>{bench?.destroy();for(const restore of cleanup)restore()});
  for(const [key,value] of Object.entries({window:{addEventListener(){},removeEventListener(){}},
    requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},document:{hidden:false}})) {
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    cleanup.push(()=>before?Object.defineProperty(globalThis,key,before):delete globalThis[key]);
  }
  bench=createBench({getContext:()=>context,ownerDocument:doc,getBoundingClientRect:()=>rect});
  const scene=freshScene(), poses=new Map();
  bench.setPoseSource(id=>poses.get(id)??null);
  bench.setCamera({yaw:0,pitch:1.08,zoom:1,target:[0,1,0]});
  function draw(delta=0){now+=delta;bench.draw(scene)}
  function first(predicate) {
    for(let y=rect.top;y<rect.top+rect.height;y+=2)for(let x=rect.left;x<rect.left+rect.width;x+=2) {
      const h=bench.pick(x,y);
      if(h && predicate(h))return {x,y,hit:h,rgb:[...pixels.slice(4*((y-rect.top)*rect.width+x-rect.left),4*((y-rect.top)*rect.width+x-rect.left)+3)]};
    }
    assert.fail('requested visible face is missing');
  }
  return {scene,poses,bench,draw,first,layers,pixels:()=>pixels.slice()};
}

test('pick through a held tool resolves the displayed underlying triangle in world cm',t=>{
  const {scene,poses,bench,draw,first}=fixture(t);
  const [target,tool]=scene.items;
  scene.items=[tool,target];scene.held=tool.id;
  tool.size=[...target.size];
  const rotation=[Math.sin(.18),0,0,Math.cos(.18)];
  const shift=[0,8*Math.sin(1.08),8*Math.cos(1.08)];
  poses.set(target.id,motion([0,2,0],rotation));
  poses.set(tool.id,motion([0,2+shift[1],shift[2]],rotation));
  draw();
  const {x,y,hit}=first(h=>h.id===tool.id && h.surface==='top' && Math.abs(h.u-.5)<.1 && Math.abs(h.v-.5)<.1);
  const under=bench.pick(x,y,true);
  assert.equal(under.id,target.id);
  xyzClose(hit.worldPoint.map((n,i)=>n-shift[i]),under.worldPoint);
  const local=[(under.u-.5)*target.size[0],target.size[1]/2,(under.v-.5)*target.size[2]];
  xyzClose(under.worldPoint,worldTransform(poses.get(target.id))(...local));
  xyzClose(under.normal,[0,Math.cos(.36),Math.sin(.36)]);
  xyzClose(bench.ground(x+.5,y+.5,under.worldPoint[1]),[under.worldPoint[0],under.worldPoint[2]]);
  assert.equal(bench.pick(0,0,true),null);
  poses.get(target.id).position[0]=100;
  draw();
  assert.equal(bench.pick(x,y,true),null);
  assert.equal(bench.animating(),false);
});

test('assembly and disassembly follow the part across root IDs and end at the live mount',t=>{
  const {scene,poses,bench,draw,first}=fixture(t);
  const [head,handle]=scene.items;
  scene.items=[head,handle];
  head.size=[3,2,2];handle.size=[4,.8,1];
  poses.set(head.id,motion([-3,1,0]));poses.set(handle.id,motion([4,1,-1]));
  draw();
  const before=first(h=>h.id===handle.id && h.surface==='top');
  const root={id:'hammer',parts:[head.id,handle.id],kind:'hammer',position:[0,0]};
  head.parent=handle.parent=root.id;scene.items.push(root);
  poses.set(root.id,motion([-3,1,0],yaw(.42)));
  draw();
  assert.equal(bench.animating(),true);
  xyzClose(bench.pick(before.x,before.y).worldPoint,before.hit.worldPoint);
  draw(190);
  const halfway=first(h=>h.part===handle.id && h.surface==='top').hit;
  draw(210);
  const mounted=first(h=>h.part===handle.id && h.surface==='top');
  const target=offsetPose(poses.get(root.id),[0,0,3],yaw(-Math.PI/2));
  const topPoint=h=>worldTransform(target)((h.u-.5)*4,.4,(h.v-.5));
  xyzClose(mounted.hit.worldPoint,topPoint(mounted.hit));
  assert.ok(Math.hypot(...halfway.worldPoint.map((n,i)=>n-topPoint(halfway)[i]))>.2);
  assert.equal(bench.animating(),false);
  head.parent=handle.parent=null;scene.items.pop();
  draw();
  xyzClose(bench.pick(mounted.x,mounted.y).worldPoint,mounted.hit.worldPoint);
  draw(400);
  xyzClose(bench.pick(before.x,before.y).worldPoint,before.hit.worldPoint);
});

test('cut starts at its parent domain, volume-preserving form and camera/section transitions settle',t=>{
  const {scene,poses,bench,draw,first}=fixture(t);
  const parent=scene.items[0];scene.items=[parent];
  parent.size=[6,2,3];parent.domain=[.2,.8];
  poses.set(parent.id,motion([0,1,0],yaw(.3)));draw();
  const before=first(h=>h.surface==='top' && h.u>.72 && h.u<.82);
  const child={...structuredClone(parent),id:'right',origin:parent.id,domain:[.5,.8],size:[3,2,3]};
  const left={...structuredClone(child),id:'left',domain:[.2,.5]};
  scene.items=[left,child];
  poses.set(left.id,motion([-4,1,0]));poses.set(child.id,motion([4,1,0]));draw();
  const seam=bench.pick(before.x,before.y);
  assert.equal(seam.id,child.id);xyzClose(seam.worldPoint,before.hit.worldPoint);
  draw(400);assert.equal(bench.animating(),false);
  child.size=[6,1,3];draw();draw(260);
  const formed=first(h=>h.id===child.id && h.surface==='top').hit;
  assert.ok(Math.abs(formed.worldPoint[1]-(1+Math.sqrt(2)/2))<1e-6);
  draw(260);assert.equal(bench.animating(),false);
  scene.section=child.id;draw();draw(140);
  const opened=first(h=>h.id===child.id && h.surface==='section').hit;
  assert.ok(opened.feature);
  scene.section=null;draw();draw(280);assert.equal(bench.animating(),false);
  scene.section=child.id;draw();draw(300);
  bench.setSectionAxis('-x');assert.equal(bench.getSectionAxis(),'-x');draw(440);
  const tilted=first(h=>h.id===child.id && h.surface==='section').hit;
  assert.ok(tilted.normal[0]<0);assert.ok(Math.abs(tilted.normal[2])<1e-8);
  const start=bench.getCamera();bench.focus(child.id);draw(310);
  assert.ok(bench.getCamera().zoom>start.zoom);
  bench.orbit(15,0);assert.equal(bench.animating(),false);
  bench.focus(null);draw(650);assert.equal(bench.animating(),false);
});

test('seeded oriented 3D grains agree with direct nearest-site queries across four planes and cut children',()=>{
  const item={thermal:{grainSeed:518,nuclei:37,solidFraction:1}};
  const features=[{id:'delta',color:'#91bdb6'}],sites=grainSites(518,37);
  assert.deepEqual(grainSites(518,50).slice(0,37),sites);
  for(const s of sites)assert.ok(Math.abs(Math.hypot(...s.direction)-1)<1e-12);
  for(const axis of ['z','-x','-z','x']) {
    const atlas=sectionAtlas(item,features,.84,axis);
    assert.deepEqual(sectionAtlas(structuredClone(item),features,.84,axis).pixels,atlas.pixels);
    for(let j=4;j<atlas.height;j+=9)for(let i=3;i<atlas.width;i+=7) {
      const x=(i+.5)/atlas.width,z=(j+.5)/atlas.height,y=.5+sectionHeight(x,z,.84,axis);
      const d=s=>(s.x-x)**2+(s.y-y)**2+(s.z-z)**2;
      const nearest=sites.reduce((a,b)=>d(a)<d(b)?a:b);
      assert.equal(atlas.grains[j*atlas.width+i],nearest.id);
    }
  }
  const parent=sectionAtlas(item,features),child=sectionAtlas({...item,domain:[.5,1]},features);
  for(let j=0;j<parent.height;j++)assert.deepEqual(child.grains.subarray(j*child.width,(j+1)*child.width),
    parent.grains.subarray(j*parent.width+child.width,(j+1)*parent.width));
});

test('section growth follows active nuclei and the model solid fraction; surface colour tracks heating and cooling',t=>{
  const item={thermal:{grainSeed:107,nuclei:5,solidFraction:.15}};
  const features=[{id:'delta',color:'#91bdb6'},{id:'liquid',color:'#ce876c'}];
  const early=sectionAtlas(item,features);
  item.thermal.solidFraction=.8;
  const late=sectionAtlas(item,features);
  assert.ok(late.labels.filter(v=>v===0).length>early.labels.filter(v=>v===0).length);
  early.grains.forEach((id,i)=>{if(id!==-1)assert.equal(late.grains[i],id)});
  item.thermal.nuclei=0;item.thermal.solidFraction=0;
  assert.ok(sectionAtlas(item,features).grains.every(id=>id===-1));

  const {scene,draw,first}=fixture(t);
  scene.items=scene.items.slice(0,1);
  const p=scene.items[0], cold=p.thermal.temperature;
  function surface(){draw();return first(h=>h.surface==='top').rgb}
  const room=surface();
  p.thermal.temperature=1450;const hot=surface();assert.ok(hot[0]>room[0] && hot[2]<room[2]);
  p.thermal.temperature=cold;assert.deepEqual(surface(),room);
});

test('storage retires hit geometry immediately, fades a bounded bitmap, and releases it; retrieval follows live pose',t=>{
  const {scene,poses,bench,draw,first,layers}=fixture(t);
  const root=scene.items[0];scene.items=[root];poses.set(root.id,motion([0,1,0]));
  draw();
  const sample=first(h=>h.id===root.id && h.surface==='top');
  const count=layers.length;
  root.stored=true;draw();
  assert.equal(bench.pick(sample.x,sample.y),null);
  assert.ok(bench.animating());assert.equal(layers.length,count+1);
  const ghost=layers.at(-1);
  assert.ok(ghost.width>1 && ghost.width<=256 && ghost.height<=256);
  draw(90);assert.equal(bench.pick(sample.x,sample.y),null);
  draw(90);assert.equal(bench.animating(),false);assert.equal(ghost.width,1);
  root.stored=false;poses.get(root.id).position[0]+=3;
  draw();draw(110);assert.ok(bench.animating());
  assert.equal(bench.pick(sample.x,sample.y),null);
  draw(110);assert.equal(bench.animating(),false);
  const hit=first(h=>h.id===root.id && h.surface==='top').hit;
  xyzClose(hit.worldPoint,[3+(hit.u-.5)*root.size[0],1+root.size[1]/2,(hit.v-.5)*root.size[2]]);
});

test('raster motion budget falls back to saved sleeping status for interpolated position/rotation-only poses',t=>{
  const {scene,poses,layers,draw}=fixture(t,{width:1600,height:1000});
  const p=scene.items[0];scene.items=[p];p.motion=motion([0,2,0]);
  poses.set(p.id,{position:[0,2,0],rotation:identity});
  draw();const movingWidth=layers[0].width;
  p.motion.sleeping=true;draw();
  assert.ok(movingWidth<layers[0].width);
  poses.get(p.id).sleeping=false;draw();assert.equal(layers[0].width,movingWidth);
});

test('a held item leaving the camera keeps a dense moving bench on its bounded raster budget',t=>{
  const {scene,poses,layers,draw}=fixture(t,{width:1100,height:730});
  const stock=scene.items[0];
  scene.items=Array.from({length:33},(_,i)=>{
    const p={...structuredClone(stock),id:'stock'+i,size:[.6,.5,.6]};
    poses.set(p.id,{...motion([i===32?100:i%8-4,.25,Math.floor(i/8)-2]),sleeping:true});
    return p;
  });
  draw();assert.equal(layers[0].width,1100);
  scene.held='stock32';draw();assert.ok(layers[0].width<1100);
  scene.held=null;draw();assert.equal(layers[0].width,1100);
});

test('settled thermal recolouring matches a complete raster and keeps picking after reheating and section changes',t=>{
  const {scene,poses,bench,draw,first,pixels}=fixture(t);
  const item=scene.items[0];scene.items=[item];
  const pose={...motion([0,1,0]),sleeping:true};
  poses.set(item.id,pose);
  item.thermal.process={mode:'heat',target:1600};
  draw();
  const hit=first(h=>h.id===item.id && h.surface==='top');
  for(const [temperature,solidFraction,seed=item.seed] of
    [[850,1],[1538,.5],[1600,0],[650,1],[650,1,item.seed+1]]) {
    item.seed=seed;
    item.thermal.temperature=temperature;item.thermal.solidFraction=solidFraction;
    draw();
    const cached=pixels();
    xyzClose(bench.pick(hit.x,hit.y).worldPoint,hit.hit.worldPoint);
    pose.sleeping=false;draw();
    const full=pixels();
    assert.equal(cached.length,full.length);
    assert.ok(cached.every((v,i)=>Math.abs(v-full[i])<=1),'cached shader differs from full raster');
    pose.sleeping=true;draw();
  }
  scene.section=item.id;draw();draw(300);
  assert.ok(first(h=>h.surface==='section'));
  scene.section=null;draw();draw(300);
  assert.equal(bench.pick(hit.x,hit.y).surface,'top');
});

test('settled depth cache preserves moving occlusion, held pick-through and invalidates changed material',t=>{
  const {scene,poses,bench,draw,first,pixels}=fixture(t);
  const [target,tool,other]=scene.items;
  scene.held=tool.id;
  const shift=[0,4*Math.sin(1.08),4*Math.cos(1.08)];
  poses.set(target.id,{...motion([0,1,0]),sleeping:true});
  poses.set(other.id,{...motion([-5,1,0]),sleeping:true});
  poses.set(tool.id,motion([0,1+shift[1],shift[2]]));
  tool.size=[...target.size];
  function compare() {
    draw();draw();
    const cached=pixels(),picks=[];
    for(let y=20;y<250;y+=9)for(let x=12;x<360;x+=9)
      picks.push([x,y,bench.pick(x,y),bench.pick(x,y,true)]);
    poses.get(target.id).sleeping=poses.get(other.id).sleeping=false;
    draw();
    assert.ok(pixels().every((value,index)=>value===cached[index]),'cached raster differs from complete redraw');
    for(const [x,y,front,behind] of picks) {
      assert.deepEqual(bench.pick(x,y),front);
      assert.deepEqual(bench.pick(x,y,true),behind);
    }
    poses.get(target.id).sleeping=poses.get(other.id).sleeping=true;
    draw();
  }
  compare();
  const held=first(h=>h.id===tool.id && h.surface==='top' && Math.abs(h.u-.5)<.1);
  assert.equal(bench.pick(held.x,held.y,true)?.id,target.id);
  poses.get(tool.id).position[0]+=1;
  target.thermal.temperature=1200;
  compare();
  // Loading another scene can reuse the ID and geometry with a new surface seed.
  target.seed+=1;
  compare();
  scene.section=target.id;draw();draw(300);compare();
  scene.section=null;draw();draw(300);
  other.stored=true;draw();draw(200);compare();
});
