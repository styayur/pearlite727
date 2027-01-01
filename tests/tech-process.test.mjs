import test from 'node:test';
import assert from 'node:assert/strict';
import {base,cylinder,diameter,gear,heights,properties,validateGeometry} from '../dist/tech-geometry.js';
import {apply,makePart,material,stepped,freshProject,validateProject} from '../dist/tech-project.js';
import {compareRoutes,processPart,sampleStructure,micrographRows,renderMicrograph,validateState} from '../dist/tech-process.js';
import {surfaceProfile} from '../dist/tech-measure.js';

const close=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<=eps*Math.max(1,Math.abs(b)),a+' != '+b);
const blank=(actual=cylinder(30,80),design=stepped(),id='medium')=>makePart({actual,design,material:material(id)});
const cut=(part,type,params={})=>{
  const result=processPart(part,{type,...params});
  assert.deepEqual(JSON.parse(JSON.stringify(result)),result);
  assert.ok(validateState(part));
  return result;
};
const stay=(p,type,op={})=>{
  const prior=structuredClone(p);
  assert.throws(()=>processPart(p,{type,...op}),RangeError);
  assert.deepEqual(p,prior);
};

test('rough and finish a shoulder, cut to tolerance, then deliberately overcut',()=>{
  const p=blank();
  const r=cut(p,'turn',{diameter:21,x1:30,rpm:900,feed:.2,radius:.8,kc:1800});
  const removed=30*Math.PI*(15**2-10.5**2);
  close(r.removedVolume,removed);close(r.chipMass,removed*7.8e-3);
  close(r.allowance,.5);close(r.ra,1.5625);close(r.cuttingSpeed,27*Math.PI);
  close(r.seconds,10);close(r.force,1620);close(r.power,1620*27*Math.PI/60);
  assert.ok(r.outOfTolerance);close(diameter(p.actual,30),30);
  const f=cut(p,'finish',{diameter:20,x1:30});
  close(f.ra,.25);assert.equal(f.outOfTolerance,false);assert.equal(f.force,null);
  const g=cut(p,'grind',{diameter:19.94,x1:30});
  assert.ok(g.outOfTolerance);close(g.allowance,-.03);assert.equal(g.ra,null);
  close(p.stockMass,p.mass+p.chips);
});
test('a previously inspected blank becomes stale and the untouched stock remains branchable',()=>{
  const p=freshProject();
  const part=p.parts[0];
  apply(p,'measure',{type:'outer',instrument:'micrometer',x:10,nominal:30,tolerance:.1});
  apply(p,'process',{type:'turn',x1:30,diameter:20.1});
  assert.ok(part.measurements[0].stale);
  const fresh=apply(p,'branch',{index:0});
  close(diameter(fresh.actual,10),30);close(diameter(part.actual,10),20.1);
  validateProject(JSON.parse(JSON.stringify(p)));
});
test('an intersected taper is split at the true contact station',()=>{
  const p=blank({length:40,sections:[{x0:0,x1:40,d0:14,d1:30,b0:3,b1:5}]});
  const r=cut(p,'turn',{diameter:20});
  close(r.travel,25);close(diameter(p.actual,10),18);close(diameter(p.actual,40),20);
  close(diameter(p.actual,27,true),4.35);close(p.actual.sections[0].x1,15);
});
test('a tool passing above a smaller journal neither peels the case nor assigns a cut there',()=>{
  const p=blank(stepped());
  cut(p,'harden',{temperature:900,depth:1});
  const r=cut(p,'turn',{diameter:24,x1:40,kc:2000});
  close(r.beforeDiameter,26);close(r.diameter,24);close(r.station,35);
  close(r.allowance,-1);assert.equal(r.outOfTolerance,true);close(r.travel,10);
  close(r.cuttingSpeed,Math.PI*26*.6);close(r.cutDistance,Math.PI*26*10/200);
  assert.equal(surfaceProfile(p,16).method,'unknown');
  assert.equal(surfaceProfile(p,30).method,'turn');
  assert.equal(surfaceProfile(p,40).method,'unknown');
  const probe=x=>sampleStructure(p,x/80,.03);
  close(probe(16).caseDepth,1);close(probe(16).cold,0);
  close(probe(30).caseDepth,0);assert.ok(probe(35).cold>0);
  close(probe(40).caseDepth,1);close(probe(40).cold,0);
  cut(p,'turn',{depth:1.5});
  close(probe(16).caseDepth,1);close(diameter(p.actual,16),20);close(diameter(p.actual,80),23);
});
test('adjacent cuts interpolate penetration on tapers without double counting the shoulder',()=>{
  const g={length:40,sections:[{x0:0,x1:40,d0:18,d1:22,b0:0,b1:0}]},p=blank(g,g);
  cut(p,'harden',{temperature:900,depth:1.5});
  cut(p,'turn',{diameter:20});
  const depth=x=>sampleStructure(p,x/40,0).caseDepth;
  close(depth(10),1.5);close(depth(20),1.5);close(depth(30),1);close(depth(40),.5);
  cut(p,'finish',{diameter:19.6,x0:20,x1:30});
  close(depth(25),1.05);close(depth(30),1);
  assert.equal(surfaceProfile(p,25).method,'finish');assert.equal(surfaceProfile(p,30).method,'turn');
  assert.ok(sampleStructure(p,.9,0).cold>0);
  const bad=structuredClone(p);bad.structure.caseCuts[0].bite1=-1;
  assert.throws(()=>validateState(bad),/process-state/);
});
test('a profile cut records an inner-only engagement and keeps the uncut external case',()=>{
  const p=blank(cylinder(30,80,8),cylinder(30,80,10));
  cut(p,'harden',{temperature:900,depth:1});
  const r=cut(p,'profile');
  assert.equal(r.inner,true);close(r.beforeDiameter,8);close(r.diameter,10);close(r.allowance,0);
  close(sampleStructure(p,.5,0).caseDepth,1);
  assert.equal(surfaceProfile(p,30).method,'unknown');
  assert.equal(surfaceProfile(p,30,{inner:true}).method,'profile');
});
test('a milled section follows incremental roof loss only where the cutter sweeps y=0',()=>{
  const p=blank(base(80,40,10));
  cut(p,'harden',{temperature:900,depth:2});
  const probe=()=>sampleStructure(p,.5,0);
  cut(p,'spot',{x0:40,y0:8,tool:6,depth:3});
  close(probe().caseDepth,2);close(probe().cold,0);
  cut(p,'spot',{x0:40,y0:0,tool:6,depth:.75});
  close(probe().caseDepth,1.25);assert.ok(probe().cold>0);
  cut(p,'plane',{tool:8,depth:1});
  close(probe().caseDepth,1);close(sampleStructure(p,.1,0).caseDepth,1);
});
test('chamfer, groove, end face and parting account for kerf separately from reusable stock',()=>{
  const p=blank();
  cut(p,'chamfer',{width:2,depth:2});close(diameter(p.actual,79),28);
  cut(p,'groove',{diameter:23,x0:10,x1:13});close(diameter(p.actual,11),23);
  cut(p,'face',{depth:3});close(p.actual.length,77);
  const r=cut(p,'part',{x:40,width:2});close(p.actual.length,40);
  close(r.offcutVolume,Math.PI*225*35);close(r.swarfVolume,Math.PI*225*2);
});
test('a blind pilot cannot silently become a through bore; expand, ream, bore and hone keep the outer envelope',()=>{
  const p=blank();stay(p,'ream',{diameter:12});cut(p,'drill',{depth:30,diameter:8});
  stay(p,'bore',{diameter:10});close(diameter(p.actual,40,true),0);
  for(const [type,d] of [['expand',9],['bore',9.9],['ream',9.99],['hone',10]])cut(p,type,{diameter:d,depth:30});
  close(diameter(p.actual,10,true),10);close(diameter(p.actual,10),30);
  stay(p,'drill',{diameter:30});
});
test('invalid input and an undersized profile leave even derived fields unchanged',()=>{
  const p=blank();
  for(const op of [{diameter:25,clamped:false},{diameter:25,rpm:0},{diameter:NaN},{diameter:25,feed:Infinity},
    {diameter:25,x1:200},{diameter:25,tolerance:-1},{diameter:99}])stay(p,'turn',op);
  stay(p,'gear',{module:2,z:30});stay(p,'unknown');
  cut(p,'profile',{allowance:.5});cut(p,'profile');assert.deepEqual(p.actual,p.design);
  cut(p,'turn',{diameter:12});stay(p,'profile');
});
test('tooth cutting removes material, keeps the through bore and uses the same teeth for volume',()=>{
  const target=gear(2,20,20,12,8),p=blank(cylinder(44,12,8),target);
  const r=cut(p,'gear',{module:2,z:20});
  assert.deepEqual(p.actual,target);assert.ok(r.chipMass>0);close(diameter(p.actual,0,true),8);
  stay(p,'turn',{diameter:40});
});
test('mill path overlap cannot double-count chips, cutter and step-down change actual geometry and time',()=>{
  const p=blank(base(64,32,12)),q=structuredClone(p);
  const slot={tool:8,x0:10,x1:45,y0:0,depth:5,stepDown:2};
  const a=cut(p,'slot',slot),b=cut(q,'slot',{...slot,tool:4,stepDown:5});
  assert.ok(a.removedVolume>b.removedVolume);assert.equal(a.levels,3);assert.ok(a.seconds>b.seconds);
  close(heights(p.actual,22,3)[1],1);close(heights(q.actual,22,3)[1],6);
  stay(p,'slot',slot);
  const before=p.mass;
  cut(p,'plane',{depth:2,tool:10});assert.ok(p.mass<before);
  close(heights(p.actual,22,3)[1],1);
  cut(p,'flatGrind',{depth:2.02,tool:24});
  cut(p,'pocket',{x0:12,x1:30,y0:-8,y1:8,depth:7,tool:5});
  close(heights(p.actual,16,0)[1],-1);
  cut(p,'ledge',{x0:30,x1:64,y0:-6,y1:9,depth:4,tool:4});
  cut(p,'spot',{tool:6,x0:50,y0:0,depth:12});
  assert.equal(heights(p.actual,50,0),null);
  assert.throws(()=>sampleStructure(p,50/64,.5),/process-void/);
});
test('casting compensation, fill, shrink, porosity and subsequent removal reconcile material input',()=>{
  const p=blank(cylinder(48,100),cylinder(40,100,16),'castIron');
  const a=cut(p,'cast',{allowance:2,fill:.8,shrink:.03,compensation:.03,porosity:.04});
  close(p.actual.length,80);close(diameter(p.actual,0),44);close(diameter(p.actual,0,true),12);
  close(a.mass,Math.PI*(22**2-6**2)*80*.0072*.96);
  close(a.mass,a.beforeMass+a.charge);assert.ok(p.defects.includes('misrun'));
  const r=cut(p,'bore',{diameter:16});close(r.chipMass,Math.PI*(8**2-6**2)*80*.0072*.96);
  stay(p,'forge');stay(p,'cast',{fill:1.1});
});
test('forging, reduction, extrusion, drawing and rolling preserve the original mass and volume',()=>{
  for(const type of ['forge','upset','die','elongate','extrude','draw','roll']){
    const p=blank(type==='roll'?base(50,20,12):cylinder(30,80));
    const m=p.mass,v=properties(p.actual).volume;
    const r=cut(p,type,{reduction:.2});
    close(properties(p.actual).volume,v);close(p.mass,m);assert.ok(r.strain>0);
    assert.ok(p.structure.coldWork>0);assert.ok(p.structure.hardness>1);
    if(type==='roll')close(p.actual.block.height,9.6);
  }
});
test('butt, lap and corner joints add partner and bead with locally resolvable HAZ',()=>{
  for(const joint of ['butt','lap','corner']){
    const p=blank(base(60,20,6)),r=cut(p,'weld',{joint,length:24,temperature:1250,bead:3});
    close(p.mass,r.beforeMass+r.addedVolume*.0078);assert.ok(r.addedVolume>60);
    assert.ok(sampleStructure(p,r.seam/p.actual.length).haz);
    assert.equal(sampleStructure(p,0).haz,false);assert.ok(r.freeExpansion>0);
    cut(p,'spot',{x0:8,y0:0,tool:5,depth:6});
    assert.equal(heights(p.actual,8,0),null);
  }
});
test('printed layer orientation and infill change actual deposition and printable raster',()=>{
  const p=blank(),q=blank();
  const a=cut(p,'additive',{infill:.5,angle:0,layer:.3}),b=cut(q,'additive',{infill:1,angle:90,layer:.3});
  close(p.mass*2,q.mass);close(a.seconds*2,b.seconds);assert.ok(a.layers>0&&a.paths.length);
  assert.ok(a.paths.every(([x,y,X,Y])=>y===Y&&X>x));assert.ok(b.paths.every(([x,y,X,Y])=>x===X&&Y>y));
  assert.equal(compareRoutes(p).length,4);assert.ok(compareRoutes(p).every(v=>v.utilization>0&&v.utilization<=1));
});
test('quench, temper, hardened layer and a local finish cut change only their intended observations',()=>{
  const p=blank();
  const r=cut(p,'heat',{temperature:850,cooling:'water'});
  assert.ok(Math.abs(r.balance)<1e-6);assert.ok(r.trace.at(-1)[1]<r.trace.at(-1)[3]);
  assert.ok(sampleStructure(p,.5,0).hardness>sampleStructure(p,.5,1).hardness);
  const a=cut(p,'heat',{temperature:500,cooling:'air'});
  assert.ok(a.hardness<r.hardness);assert.equal(a.phase,'tempered');
  cut(p,'harden',{depth:1.2,temperature:890});
  cut(p,'finish',{diameter:29,x1:20});
  close(sampleStructure(p,.2,.1).caseDepth,.7);close(sampleStructure(p,.9,.1).caseDepth,1.2);
  assert.equal(sampleStructure(p,.2,.9).phase,'ferritePearlite');
  stay(p,'harden',{depth:60});stay(p,'heat',{cooling:'not-a-medium'});
});
test('cancelling a tiled simulated image writes no pixels; synchronous and incremental results agree',()=>{
  const p=blank();
  const marks=[],pixels=[];
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>pixels.push(image.data),fillRect:()=>{},fillText:text=>marks.push(text)};
  const canvas={width:176,height:128,getContext:()=>ctx};
  const pending=micrographRows(canvas,p);pending.next();pending.return();assert.equal(pixels.length,0);
  renderMicrograph(canvas,p);for(const f of micrographRows(canvas,p))assert.ok(f>0&&f<=1);
  assert.deepEqual(pixels[0],pixels[1]);assert.match(marks[0],/SIMULATION/);
  cut(p,'heat',{temperature:850,cooling:'water'});renderMicrograph(canvas,p);assert.notDeepEqual(pixels[1],pixels[2]);
});
test('hostile nonphysical state cannot activate unbounded generation or break mass conservation',()=>{
  const p=blank();validateGeometry(p.actual);
  for(const patch of [{grainCount:1e8},{porosity:1.4},{hardness:-5},{local:{x0:5,x1:0}},{weld:{seam:0,haz:0}}])assert.throws(()=>validateState({...p,structure:patch}));
  assert.throws(()=>validateState({...p,stockMass:1}));assert.throws(()=>validateState({...p,thermal:[{}]}));
});
test('open-die contact compresses only the local window and preserves unaffected stock',()=>{
  const p=blank();
  const r=cut(p,'forge',{x0:20,x1:60,reduction:.2});
  close(p.actual.length,72);close(diameter(p.actual,10),30);
  close(diameter(p.actual,26),30/Math.sqrt(.8));close(diameter(p.actual,70),30);
  assert.deepEqual(r.zone,{x0:20,x1:52});
  assert.ok(sampleStructure(p,.5,.1).hardness>sampleStructure(p,.1,.1).hardness);
});
test('affine cold forming transports hardened layers, local losses and their material coordinates',()=>{
  const tapered=blank({length:20,sections:[{x0:0,x1:20,d0:23.1,d1:22.4,b0:0,b1:0}]});
  cut(tapered,'harden',{temperature:900,depth:1});cut(tapered,'turn',{diameter:23});
  cut(tapered,'draw',{temperature:20,reduction:.5});
  close(tapered.structure.caseCuts[0].bite1,0);
  close(sampleStructure(tapered,.5,0).caseDepth,1/Math.sqrt(2));
  const p=blank(cylinder(20,50));
  cut(p,'harden',{temperature:900,depth:1});cut(p,'finish',{diameter:19,x1:20});
  stay(p,'die',{temperature:20});
  cut(p,'draw',{temperature:20,reduction:.5});
  close(sampleStructure(p,.3,0).caseDepth,.5/Math.sqrt(2));
  close(sampleStructure(p,.7,0).caseDepth,1/Math.sqrt(2));
  cut(p,'forge',{temperature:20,x0:20,x1:60,reduction:.5});
  for(const [x,d] of [[10,.5/Math.sqrt(2)],[25,.5],[35,1],[50,1/Math.sqrt(2)]]){
    close(sampleStructure(p,x/80,0).caseDepth,d);
  }
});
test('HAZ probe records an attenuated cooling history and the parting kerf remains distinct',()=>{
  const p=blank(base(80,24,6));
  const w=cut(p,'weld',{length:20,joint:'butt',bead:3,temperature:1230});
  const s=sampleStructure(p,w.seam/p.actual.length,0),remote=sampleStructure(p,.01,0);
  close(s.localTrace[0][1],1230);assert.ok(s.localTrace.at(-1)[1]<1230);
  assert.ok(remote.localTrace.every(row=>row[1]===20));
  const r=cut(blank(),'part',{x:20,width:2});
  close(r.removedMass,r.chipMass+r.offcutMass);close(r.chipMass,Math.PI*225*2*.0078);
});
