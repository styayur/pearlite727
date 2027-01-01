import test from 'node:test';
import assert from 'node:assert/strict';
import {cylinder,gear,base,properties,sectionArea,validateGeometry,gearRadii,gearProfile,heights,diameter,segment}
  from '../dist/tech-geometry.js';
import {feature,recipe,templates,rebuild,revolve} from '../dist/tech-geometry-features.js';
import {geometryMesh,auditMesh,collisionProxy} from '../dist/tech-geometry-mesh.js';
import {binarySTL,dxfDrawing,svgDrawing,sections,endView,envelope} from '../dist/tech-geometry-drawing.js';
import {mirror,shaftSketch,solveSketch,validateSketch} from '../dist/tech-sketch.js';

const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-12),a+' vs '+b);
const circle=(x,y,r)=>({type:'circle',points:[[x,y]],r});
const line=(x,y,u,v)=>({type:'line',points:[[x,y],[u,v]]});
const operation=(kind,params)=>({kind,params});
const cylinderWithHole=cylinder(50,80,16);
const drilled=feature(cylinderWithHole,operation('array',{count:6,circle:34,bore:5}));
const keyed=feature(cylinderWithHole,operation('keyway',{x0:10,x1:50,width:8,depth:4}));

test('P0 mm, SI density, annulus area, centroid and central mass moments',()=>{
  const L=80,R=25,r=8,V=Math.PI*(R**2-r**2)*L,M=V*7850e-9;
  const p=properties(cylinderWithHole);
  close(p.volume,V);close(p.cx,L/2);close(p.mass,M);
  close(p.area,2*Math.PI*(R**2-r**2)+2*Math.PI*(R+r)*L);
  close(p.Ix,M*(R**2+r**2)/2e6);
  close(p.Iy,M*(3*(R**2+r**2)+L**2)/12e6);close(p.Iz,p.Iy);
  close(sectionArea(cylinderWithHole,35),V/L);
  close(properties(cylinderWithHole,2700).mass,2700e-9*V);
  assert.throws(()=>properties(cylinderWithHole,0));
});

test('P0 blind-hole floor, tapered frusta and right-continuous shoulder stations',()=>{
  const g={length:40,sections:[segment(0,10,40,20,10),segment(10,40,30)]};
  close(diameter(g,0),40);close(diameter(g,5),30);close(diameter(g,10),30);
  close(diameter(g,10,true),0);close(diameter(g,40),30);
  assert.throws(()=>diameter(g,40.1),/station/);
  close(properties(g).volume,Math.PI*((400+200+100)/3*10-25*10+225*30));
  close(properties(g).area,Math.PI*(375+30*Math.hypot(10,10)+100+125+25+900+225));
  close(properties(rebuild(recipe('blind'))).area,Math.PI*(32*48+2*16**2+20*35));
});

test('P0 exact grid volume/area, raised stock, open cell, and contact proxy',()=>{
  const g={...base(30,20,10),relief:{nx:3,ny:2,depths:[0,3,10,0,-3,10]}};
  const p=properties(g);
  close(p.volume,4000);close(p.cx,10);close(p.cy,.75);close(p.cz,.225);
  close(sectionArea(g,12),200);close(sectionArea(g,24),0);
  assert.deepEqual(heights(g,12,5),[-5,8]);assert.equal(heights(g,30,0),null);
  assert.deepEqual(collisionProxy(g).max,[30,10,8]);
  assert.equal(envelope(g).height,13);
  assert.equal(Math.max(...endView(g).flat().map(p=>p[1])),8);
  const mesh=auditMesh(geometryMesh(g));
  assert.ok(mesh.closed&&mesh.oriented);
  close(mesh.area,p.area);
  close(mesh.volume,p.volume);
  assert.throws(()=>validateGeometry({...g,relief:{nx:2,ny:2,depths:[10,10,10,10]}}),/empty/);
});

test('P0 geometry guards reject infinitesimal walls, gaps, overlaps, reversals and impossible bores',()=>{
  assert.throws(()=>cylinder(30,80,29.999999),/wall/);
  assert.throws(()=>cylinder(Infinity,5));
  assert.throws(()=>cylinder(12,-2));
  assert.throws(()=>revolve([[0,10],[2,3],[1,7]]),/profile/);
  assert.throws(()=>revolve([[0,2],[2,2],[1,2],[3,1]]),/intersection/);
  assert.throws(()=>validateGeometry({length:4,sections:[segment(0,2,10),segment(2.1,4,20)]}),/coverage/);
  assert.throws(()=>validateGeometry({length:4,sections:[segment(0,2,10),segment(2,4,20,20,11)]}),/disconnected/);
  assert.throws(()=>feature(cylinderWithHole,operation('array',{count:32,circle:34,bore:5})),/overlap/);
  assert.throws(()=>feature(cylinderWithHole,operation('keyway',{x0:1,x1:65,width:8,depth:24})),/keyway/);
  assert.throws(()=>gear(1,20,20,10,18),/gear/);
  assert.throws(()=>gear(2,1e8));
});

test('P0 closed oriented triangle surfaces, including machining marks and radial gear root transitions',()=>{
  const sketch=shaftSketch();
  for(const g of [...Object.keys(templates).map(k=>rebuild(recipe(k),sketch)),drilled,keyed,
    gear(2,8),gear(1.5,64,20,20,4),feature(cylinderWithHole,operation('fillet',{r:3}))]){
    const result=auditMesh(geometryMesh(g));
    assert.ok(result.closed&&result.oriented,JSON.stringify(result));
    close(result.volume,properties(g).volume,.002);
    close(result.area,properties(g).area,.003);
    assert.ok(sections(g).length);
  }
  const m=geometryMesh(cylinder(10,20));
  m.faces[0].reverse();
  assert.equal(auditMesh(m).oriented,false);
  m.faces.shift();
  assert.equal(auditMesh(m).closed,false);
});

test('P0 gear pitch, full-depth roots, nonconstant tooth radius and area-independent display sampling',()=>{
  const g=gear(2,24,20,12,6),coords=gearProfile(g);
  const {root,base,pitch,tip}=gearRadii(g);
  close(pitch,24);close(root,21.5);close(tip,26);close(base,pitch*Math.cos(Math.PI/9));
  close(Math.min(...coords.map(p=>Math.hypot(...p))),root);
  close(Math.max(...coords.map(p=>Math.hypot(...p))),tip);
  const p=properties(g);
  geometryMesh(g,32);geometryMesh(g,240);
  assert.deepEqual(properties(g),p);
  close(p.volume,sectionArea(g,0)*12);
});

test('P0 ordered feature edits rebuild from source without mutating a previous body',()=>{
  const r=recipe('shaft');
  const source=rebuild(r);
  r.features=[operation('cut',{x0:5,x1:25,d:16}),operation('groove',{x0:12,x1:16,depth:1}),
    operation('bore',{depth:40,bore:6}),operation('chamfer',{width:1})];
  const g=rebuild(r);
  close(diameter(g,13),14);close(diameter(g,15,true),6);close(diameter(g,80),18);
  close(diameter(source,13),20);
  [r.features[0],r.features[1]]=[r.features[1],r.features[0]];
  close(diameter(rebuild(r),13),16);
  assert.equal(collisionProxy(g).segments.length,g.sections.length);
  const e=recipe('extrude');
  close(properties(rebuild(e,{entities:[circle(2,0,4)]})).volume,Math.PI*16*20);
  close(properties(rebuild(e,{entities:[{type:'rectangle',points:[[1,1],[5,10]]}]})).volume,4*9*20);
});

test('S03 and S04: regenerate stepped sketch, report redundant vs contradictory, retain last valid state',()=>{
  const source=shaftSketch(),prior=structuredClone(source);
  const fixed=solveSketch(source);assert.equal(fixed.dof,0);
  source.constraints[3].value=40;
  const {sketch}=solveSketch(source);
  const g=rebuild(recipe('revolve'),sketch);
  close(g.length,90);close(diameter(g,39),20);close(diameter(g,41),26);
  validateSketch({...sketch,recipe:recipe('revolve')});
  assert.deepEqual(prior,fixed.sketch);
  const broken=structuredClone(sketch);
  broken.constraints.push({kind:'length',a:0,edge:0,value:24});
  assert.throws(()=>solveSketch(broken),/conflict/);
  broken.constraints.at(-1).value=40;
  assert.throws(()=>solveSketch(broken),/redundant/);
  close(rebuild(recipe('revolve'),sketch).length,90);
  assert.throws(()=>validateSketch({...sketch,constraints:[{kind:'horizontal',a:999}]}),/reference/);
});

test('P0 angle, parallel, orthogonal, tangency, concentricity, coincidence and mirror',()=>{
  const solve=(entities,kind,extra={})=>solveSketch({entities,constraints:[{kind,a:0,b:1,...extra}]}).sketch.entities;
  const [a,b]=solve([circle(2,1,4),circle(2,5,1)],'concentric');
  close(a.points[0][1],b.points[0][1]);
  const [l,c]=solve([line(-10,0,10,0),circle(0,4,3)],'tangent');
  close(c.points[0][1]-l.points[0][1],c.r);
  const [x]=solve([line(0,0,10,0)],'angle',{value:45});
  close(x.points[1][1]-x.points[0][1],x.points[1][0]-x.points[0][0]);
  for(const kind of ['parallel','perpendicular','coincident']){
    const pair=solve([line(0,0,10,0),line(5,3,8,7)],kind);
    const [[p,q],[u,v]]=pair.map(e=>e.points);
    const dx=q[0]-p[0],dy=q[1]-p[1],du=v[0]-u[0],dv=v[1]-u[1];
    if(kind==='coincident')assert.ok(Math.hypot(p[0]-u[0],p[1]-u[1])<1e-6);
    else assert.ok(Math.abs(kind==='parallel'?dx*dv-dy*du:dx*du+dy*dv)<1e-5);
  }
  const arc={type:'arc',points:[[1,2]],r:4,start:30,end:120};
  assert.deepEqual(mirror(arc),{type:'arc',points:[[1,-2]],r:4,start:-30,end:-120});
  assert.equal(solveSketch({entities:[{type:'point',points:[[0,3]]}],constraints:[]}).status,'under');
  assert.throws(()=>solveSketch({entities:[{type:'contour',points:[[0,0],[5,5],[0,5],[5,0]]}],constraints:[]}),/intersection/);
});

test('P0 STL count, DXF modelspace millimetres, SVG lengths and nonmanifold guard',()=>{
  for(const g of [drilled,keyed,gear(2,20,20,10,4)]){
    const stl=binarySTL(g);
    assert.equal(new DataView(stl).getUint32(80,true)*50+84,stl.byteLength);
    assert.match(dxfDrawing(g),/\$INSUNITS\r\n70\r\n4\r\n/);
    assert.match(svgDrawing(g),/^<svg .*width="[.0-9]+mm"/);
  }
  const pinch={...base(10,10,5),relief:{nx:2,ny:2,depths:[5,0,0,5]}};
  assert.throws(()=>binarySTL(pinch),/disconnected/);
  for(const depths of [[2,0,0,2],[0,2,2,0],[0,1,2,0]]){
    const saddle={...base(8,5,4),relief:{nx:2,ny:2,depths}};
    assert.throws(()=>validateGeometry(saddle),/saddle/);
    assert.throws(()=>binarySTL(saddle),/saddle/);
  }
  for(const depths of [[0,0,2,0],[0,0,2,2],[1,1,2,3]]){
    const plateau={...base(8,5,4),relief:{nx:2,ny:2,depths}};
    assert.ok(auditMesh(geometryMesh(plateau)).closed);
  }
});

test('P0 90° stationary starts, line-through-centre tangency and grid plateau compression',()=>{
  for(const [kind,B] of [['parallel',line(0,0,0,5)],['perpendicular',line(0,0,5,0)],['tangent',circle(0,0,2)]]){
    const solved=solveSketch({entities:[line(0,0,4,0),B],constraints:[{kind,a:0,b:1}]});
    assert.ok(solved.iteration>0&&solved.iteration<10);
    validateSketch(solved.sketch);
  }
  const g={...base(100,20,10),relief:{nx:128,ny:128,depths:Array.from({length:16384},(_,i)=>i%128<56?0:2)}};
  const mesh=auditMesh(geometryMesh(g));
  assert.ok(mesh.closed&&mesh.oriented&&mesh.faces<=32);
  close(mesh.volume,properties(g).volume);close(mesh.area,properties(g).area);
});


test('P0/P1 a through-slot cannot split one plate into multiple untracked solids',async()=>{
  const {processPart}=await import('../dist/tech-process.js');
  const {makePart}=await import('../dist/tech-project.js');
  const g=base(60,24,10);
  const split={...g,relief:{nx:3,ny:2,depths:[0,10,0,0,10,0]}};
  assert.throws(()=>properties(split),/disconnected/);
  assert.throws(()=>binarySTL(split),/disconnected/);
  const part=makePart({actual:g,design:g}),initial=structuredClone(part);
  const slot={type:'slot',tool:4,x0:0,x1:60,y0:0,depth:10};
  assert.throws(()=>processPart(part,slot),/disconnected/);
  assert.deepEqual(part,initial);
  const valid=processPart(part,{...slot,depth:9});
  assert.ok(valid.chipMass>0);
  close(part.stockMass,part.chips+part.mass);
  const second=makePart({actual:g,design:g});
  processPart(second,{...slot,x0:8,x1:52});
  assert.ok(auditMesh(geometryMesh(second.actual)).closed);
  assert.ok(binarySTL(second.actual).byteLength>84);
  assert.equal(heights(second.actual,30,0),null);
});
