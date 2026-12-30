import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scaleOf,reusable,transform,measure,stats,summarize,record,derive,validateProject} from '../dist/metal-model.js';
import {analyse,gray8,histogram,otsu,threshold,components,morphology,watershed} from '../dist/metal-analysis.js';
import {identify,decodeTIFF,base64} from '../dist/metal-codec.js';

const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b);
const bar={points:[[40,20],[43,24]],length:10,unit:'µm'};
const makeField=(n=1)=>({id:String(n).repeat(36),sha256:String(n).repeat(64),width:640,height:512,
  type:'image/tiff',source:'user',cursor:0,history:[]});
const square={id:1,tool:'grain',points:[[10,10],[10,13],[13,13],[13,10]]};
const region=(w,h,condition)=>Uint8Array.from({length:w*h},(_,i)=>condition(i%w,Math.floor(i/w))?1:0);
const image=mask=>Uint8ClampedArray.from(Array.from(mask).flatMap(v=>[v*255,v*255,v*255,255]));
test('Metallography keeps source coordinates under 90° rotation, pan, zoom and pixel inspection',()=>{
  for(const field of [makeField(),{width:5104,height:1024}])for(const size of [[330,202],[1777,940]]){
    for(let turn=0;turn<4;turn++)for(const zoom of [.1,1,2,10,16]){
      const tr=transform(field,size,turn,zoom,[27,-310.45]);
      const [a,b,c,d,e,f]=tr.matrix;
      for(const [x,y] of [[.5,.5],[22.6,315.4],[field.width,field.height]]){
        const [u,v]=tr.forward([x,y]);close(a*x+c*y+e,u);close(b*x+d*y+f,v);
        const [rx,ry]=tr.inverse([u,v]);close(x,rx);close(y,ry);
      }
    }
  }
});
test('A scale requires a finite traced length and a known unit, never magnification',()=>{
  assert.equal(scaleOf(bar),2);
  assert.equal(scaleOf({...bar,unit:'nm',length:10000}),2);
  assert.equal(scaleOf({...bar,unit:'mm',length:.01}),2);
  for(const x of [{points:[[1,1],[1,1]]},{unit:'×500'},{length:0},{length:Infinity}])assert.throws(()=>scaleOf({...bar,...x}));
  const a=makeField(),b=makeField(2);
  assert.equal(reusable(a,b),true);
  assert.equal(reusable(a,{...b,width:320}),false);
  assert.equal(reusable(a,a),false);
});
test('Grain area and equivalent circle use squared scale exactly once',()=>{
  const a=measure(square),b=measure(square,2);
  assert.equal(a.unit,'px²');assert.equal(a.value,9);assert.equal(b.value,36);
  close(b.diameter,12/Math.sqrt(Math.PI));
  for(const tool of ['pore','inclusion','area'])assert.equal(measure({...square,tool},2).value,36);
  for(const points of [[[1,1],[3,3],[1,3],[3,1]],[[2,2],[2,2],[2,3]],[[1,1],[2,2],[3,3]]]){
    assert.throws(()=>measure({...square,points}));
  }
});
test('Pitch divides by intervals, intercept handles no crossings, and angles use the middle vertex',()=>{
  assert.equal(measure({tool:'line',points:bar.points}).value,5);
  assert.equal(measure({tool:'lamella',points:bar.points,count:5},.2).value,.2);
  assert.throws(()=>measure({tool:'lamella',points:bar.points,count:0}));
  assert.equal(measure({tool:'intercept',points:bar.points,count:0}).value,null);
  for(const tool of ['boundary','polyline'])assert.equal(measure({...square,tool}).value,9);
  const angle={tool:'angle',points:[[1,0],[0,0],[-1,1]]};
  close(measure(angle,2).value,135);close(measure(angle).value,135);
});
test('Undo, new branches and scale editing do not mutate source or preceding actions',()=>{
  const a=makeField(),b=record(a,square),c=record(b,{tool:'scale',bar});
  const d=record(c,{tool:'scale',bar:null}),e=record({...d,cursor:2},{tool:'delete',id:1});
  assert.equal(a.cursor,0);assert.equal(b.cursor,1);assert.equal(derive(c).scale,2);
  assert.equal(derive(d).scale,null);assert.equal(derive(e).scale,2);
  assert.equal(derive({...d,cursor:2}).scale,2);
  assert.equal(derive(d).marks.length,1);assert.equal(derive(e).marks.length,0);
  assert.equal(d.sha256,a.sha256);
});
test('Multi-field means separate scale classes, retain zero crossings and account for cut grains',()=>{
  const mark=count=>({tool:'intercept',id:2,points:bar.points,count});
  const a=record(record(makeField(),square),mark(0));
  const b=record(record(makeField(2),{...square,edge:true}),mark(5));
  const c=record(record(makeField(3),square),{tool:'scale',bar});
  a.analysis={fraction:.3};b.analysis={fraction:.2};c.analysis={fraction:.8};
  const result=summarize([a,b,c],true,{[c.id]:{label:'different'}});
  assert.equal(result.omitted,1);
  assert.deepEqual(result.intercepts,[{unit:'px',length:10,count:5,value:2}]);
  assert.deepEqual(result.fractions.map(r=>r.mean),[25,80]);
  close(result.fractions[0].se,5);assert.equal(result.fractions[1].sd,null);
  assert.equal(result.groups.find(g=>g.key==='grain µm²').mean,36);
  assert.equal(result.groups.find(g=>g.key==='grain px²').n,1);
  assert.equal(summarize([a,b],false).groups.find(g=>g.key==='grain px²').n,2);
  assert.equal(stats([]).sd,null);
});
test('Two-class gray segmentation has analytic area, histogram, contrast direction and threshold sensitivity',()=>{
  const a=region(20,12,(x,y)=>x<3&&y>2);
  const rgba=image(a),copy=rgba.slice(),pixels=gray8(rgba);
  const result=threshold(pixels,20,12);
  assert.deepEqual(result.mask,a);assert.equal(result.level,0);
  assert.equal(result.bins[255],27);
  assert.equal(components(result.mask,20,12).fraction,27/240);
  const dark=threshold(pixels,20,12,{mode:'manual',dark:true,level:125});
  assert.deepEqual(dark.sensitivity,[213/240,213/240,213/240]);
  assert.deepEqual(rgba,copy);
  assert.equal(otsu(histogram(new Uint8Array(10))),null);
  assert.throws(()=>threshold(new Uint8Array(10),5,2),/uniform/);
});
test('Local means clip the window at edges, denoise and boundary enhancement use the same source',()=>{
  const p=Uint8Array.of(1,2,3,4,5,6,7,8,9);
  const q=threshold(p,3,3,{mode:'local',radius:1});
  assert.deepEqual([...q.mask],[0,0,0,0,0,0,1,1,1]);
  assert.deepEqual([...threshold(p,3,3,{mode:'manual',denoise:true}).gray],[3,4,4,5,5,6,6,7,7]);
  assert.equal(threshold(p,3,3,{mode:'manual',edge:true}).gray[4],6);
});
test('Mask repair changes selected pixels without changing the photograph and replays deterministically',()=>{
  const raw=image(new Uint8Array(100)),copy=raw.slice();
  const steps=[{tool:'paint',points:[[1.5,1.5],[8.5,1.5]],radius:1}];
  const initial=analyse(raw,10,10,steps);
  assert.equal(initial.result.total,26);
  const changed=analyse(raw,10,10,[...steps,{tool:'erase',points:[[4.5,1.5]],radius:1}]);
  assert.equal(changed.result.total,21);assert.equal(changed.result.count,2);
  assert.deepEqual(initial,analyse(raw,10,10,steps));assert.deepEqual(raw,copy);
  assert.throws(()=>analyse(raw,10,10,[{tool:'paint',radius:999,points:[[0,0]]}]));
});
test('Four-neighbour components and morphology respect edges, isolated points and diagonal contacts',()=>{
  const mask=region(7,7,(x,y)=>x===y);
  const r=components(mask,7,7);
  assert.equal(r.edge,2);assert.deepEqual(r.distribution,[{px:1,count:7,edge:2}]);
  const seed=region(7,7,(x,y)=>x===3&&y===3),grown=morphology(seed,7,7,true);
  assert.equal(components(grown,7,7).total,5);
  assert.deepEqual(morphology(grown,7,7,false),seed);
});
test('Distance watershed splits a neck and preserves a single plateau',()=>{
  const mask=region(15,7,(x,y)=>x>0&&x<14&&y>0&&y<6&&((x<6||x>8)||y===3));
  const split=watershed(mask,15,7);
  assert.equal(components(mask,15,7).count,1);
  assert.equal(components(split,15,7).count,2);
  assert.ok(split.every((v,i)=>v<=mask[i]));assert.deepEqual(watershed(mask,15,7),split);
  const rect=region(21,19,(x,y)=>x>4&&x<16&&y>3&&y<14);
  assert.deepEqual(watershed(rect,21,19),rect);
});
test('Bounded TIFF reader accepts baseline gray and PackBits while rejecting malformed strips',()=>{
  function fixture(compression,strip){
    const bytes=new Uint8Array(110+strip.length),v=new DataView(bytes.buffer);
    bytes.set([73,73,42,0,8,0,0,0,8,0]);
    [[256,3],[257,2],[258,8],[259,compression],[262,1],[273,110],[278,2],[279,strip.length]].forEach(([tag,value],i)=>{
      const k=10+i*12;v.setUint16(k,tag,true);v.setUint16(k+2,4,true);v.setUint32(k+4,1,true);v.setUint32(k+8,value,true);
    });
    bytes.set(strip,110);return bytes;
  }
  const raw=fixture(1,[1,2,3,4,4,4]),packed=fixture(32773,[2,1,2,3,254,4]);
  assert.deepEqual(decodeTIFF(raw),decodeTIFF(packed));
  assert.equal(decodeTIFF(raw).rgba.at(-1),255);
  assert.throws(()=>decodeTIFF(fixture(32773,[128,250,255])));
  assert.throws(()=>identify(new TextEncoder().encode('<svg><script/></svg>')));
  assert.throws(()=>identify(new Uint8Array(30000000)));
  assert.equal(base64(raw),Buffer.from(raw).toString('base64'));
});
test('Invalid project geometry, huge brushes, incorrect mask summaries and duplicate fields are rejected',()=>{
  const a=record(makeField(),square),state={model:'metallography-1',fields:[a],excludeEdges:true};
  validateProject(state);
  for(const bad of [{cursor:-1},{width:65536},{history:[{tool:'execute'}]},
    {history:[{tool:'paint',points:[[2,3]],radius:900}]},{history:[{...square,points:[[1,1],[2,9000],[4,5]]}]},
    {analysis:{count:1,total:1,fraction:1,distribution:[]}}, {history:[{tool:'dilate'}]}]){
    assert.throws(()=>validateProject({...state,fields:[{...a,...bad}]}));
  }
  assert.throws(()=>validateProject({...state,fields:[a,{...a,id:makeField(2).id}]}));
});
test('An analysis rectangle bounds mask area and strokes independently from image coordinates',()=>{
  const f=record(makeField(),{tool:'window',region:{x:5,y:5,width:12,height:10}});
  const painted=record(f,{tool:'paint',points:[[8,9]],radius:1});
  painted.analysis={total:4,fraction:4/120,count:1,edge:0,distribution:[{px:4,count:1,edge:0}]};
  const state={model:'metallography-1',fields:[painted],excludeEdges:true};
  validateProject(state);
  assert.throws(()=>validateProject({...state,fields:[{...painted,analysis:{...painted.analysis,fraction:4/(640*512)}}]}));
  assert.throws(()=>validateProject({...state,fields:[record(painted,{tool:'erase',points:[[0,0]],radius:1})]}));
  assert.equal(derive(record(painted,{tool:'window',region:null})).pipeline.length,0);
});
