import test from 'node:test';
import assert from 'node:assert/strict';
import {cylinder,gear,base as block} from '../dist/tech-geometry.js';
import {basicPair,fit,fitWidths,grade,chainDefault,stack,uncertainty,rough,traceStats,
  frameDefault,inspectFrame,validateFrame,binding,current} from '../dist/t-draft-engine.js';
import {profiles,rebuild,schedule,hatch,sectionAt,layout,sheet,project,repairCheck,
  inspectDrawing,reconstructions,dxf} from '../dist/t-draft-paper.js';
import {draftState,importToDrawing} from '../dist/t-draft-drawing.js';
import {meshFaces,picture} from '../dist/t-draft-solid.js';
import {modes,characteristics,frameText} from '../dist/t-draft-frame.js';
import {lessons,sources} from '../dist/t-draft-book.js';
import {grade as mark,assignments} from '../dist/t-course.js';

const close=(observed,expected,tol=1e-8)=>assert.ok(Math.abs(observed-expected)<=tol,observed+' != '+expected);
const range=fn=>assert.throws(fn,RangeError);
const part=(actual,alpha=12e-6,id='p')=>({id,name:id,revision:2,actual,material:{alpha}});
test('R3 · diameter step excludes 18 mm, includes 30, never claims extrapolated classes',()=>{
  for(const d of [17,18,30.0001,300]){
    range(()=>fitWidths(d));assert.equal(grade(d,13),null);
  }
  for(const d of [18.0001,25,30]){
    assert.deepEqual(fitWidths(d),[13,21,33]);
    for(const [w,g] of [[13,6],[21,7],[33,8],[16,null]])assert.equal(grade(d,w),g);
  }
  const r=fit(basicPair());
  assert.equal(r.type,'clearance');assert.equal(r.min,0);assert.equal(r.max,34);
  close(r.cold,17);
  for(const params of [{ES:0},{es:-14},{D:.5,EI:-700},{af:Infinity},{offset:100}])
    range(()=>fit({...basicPair(),...params}));
});

test('R3 · 625 pairs by independent subtraction of the four dimensional corners',()=>{
  for(let hi=-12;hi<=12;hi++)for(let sh=-12;sh<=12;sh++){
    const p={...basicPair(),EI:hi-6,ES:hi,ei:sh-7,es:sh,tf:35,tm:70,fs:.25};
    const r=fit(p);
    const cold=[],hot=[];
    for(const D of [25+p.EI/1000,25+p.ES/1000])for(const d of [25+p.ei/1000,25+p.es/1000]){
      cold.push(1000*(D-d));hot.push(1000*(D*1.00027-d*1.0006));
    }
    close(r.min,Math.min(...cold));close(r.max,Math.max(...cold));close(r.width,13);
    close(r.hotRange[0],Math.min(...hot));close(r.hotRange[1],Math.max(...hot));
    assert.equal(r.type,r.min>=0?'clearance':r.max<=0?'interference':'transition');
  }
});

test('R3 · actual pairing uses tightest station, temperature and full overlap',()=>{
  const a=part(rebuild([[5,24,24,0,0],[10,25,25,0,0],[5,26,26,0,0]]));
  const b=part(cylinder(46,12,25.012),18e-6,'b');
  const cold=fit(basicPair(),a,b);close(cold.cold,12);
  const hot=fit({...basicPair(),tm:100},a,b);close(hot.hot,-12);assert.equal(hot.pass,false);
  const shifted=fit({...basicPair(),es:22,ei:9},a,b);
  close(shifted.cold,12);assert.equal(shifted.shaftPass,false);
  range(()=>fit(basicPair(),a,part(cylinder(40,10))));
  range(()=>fit(basicPair(),a,part(gear(2,30,20,10,25.01),12e-6,'b')));
  assert.equal(a.actual.sections[1].d1,25);
});

test('R3 · signed asymmetric links by exhaustive endpoint enumeration, RSS opt-in only',()=>{
  const q=chainDefault(),r=stack(q);
  close(r.min,.09);close(r.max,.3);close(r.actual,.21);
  assert.equal(r.statistical,null);
  for(let count=2;count<=12;count++){
    const rows=Array.from({length:count},(_,i)=>({sign:i%3?1:-1,L:8+i,actual:8+i,minus:-.001*(i+1),plus:.001*i}));
    const all=Array.from({length:2**count},(_,mask)=>rows.reduce((s,m,i)=>s+m.sign*(m.L+(mask>>i&1?m.plus:m.minus)),0));
    const v=stack(rows,true);
    close(v.min,Math.min(...all));close(v.max,Math.max(...all));
    close(v.statistical.sigma,Math.sqrt(rows.reduce((s,row)=>s+((row.plus-row.minus)/6)**2,0)));
    assert.ok(v.statistical.min>=v.min&&v.statistical.max<=v.max);
  }
  range(()=>stack(q.slice(1,2)));range(()=>stack(Array(13).fill(q[0])));
  range(()=>stack([...q,{...q[0],sign:0}]));
});

test('R3 · form, orientation, location and runout use distinct analytical checks',()=>{
  assert.equal(characteristics.length,14);
  assert.equal(modes.length,9);
  const err=(kind,v={})=>inspectFrame({...frameDefault(),kind,...v}).error;
  close(err('position',{dx:9,dy:12,tilt:0}),30);
  close(err('position'),2*Math.sqrt(16**2+7**2));
  close(err('round'),16);close(err('flat'),8);close(err('line'),8);close(err('cylinder'),20);
  for(const kind of ['perp','parallel'])close(err(kind,{tilt:-11}),11);
  close(err('runout',{lobe:0,dx:14,dy:0}),28);
  close(err('total',{lobe:0,dx:14,dy:0}),32);
  for(const kind of modes)assert.match(frameText({...frameDefault(),kind}),/0.04/);
});

test('R3 · opposite material boundaries on holes and shafts, no ASME modifier fallback',()=>{
  for(const [feature,modifier,boundary,bonus] of [['shaft','M',25.04,30],['shaft','L',24.92,10],
      ['bore','M',24.92,10],['bore','L',25.04,30]]){
    const r=inspectFrame({...frameDefault(),feature,modifier,size:24.97});
    close(r.boundary,boundary);close(r.bonus,bonus);close(r.allowed,40+bonus);
  }
  const v=inspectFrame({...frameDefault(),modifier:'M',size:25.01});
  assert.equal(v.pass,false);assert.equal(v.bonus,0);
  for(const q of [{system:'asme',modifier:'M'},{kind:'line',modifier:'L'},{datum:'D'},{kind:'symmetry'},{lo:25.01}])
    range(()=>validateFrame({...frameDefault(),...q}));
});

test('R3 · simulated texture and Abbe correction including guard-band decisions',()=>{
  const q=traceStats([-3,-1,1,3]);close(q.ra,2);close(q.rq,Math.sqrt(5));close(q.height,6);
  const v=rough({a:2,w:0,window:0,cycles:16,length:4});close(v.rq,Math.SQRT2);
  const s={step:.002,uCal:.003,offset:80,angle:15,lower:24.99,upper:25.01,k:2};
  for(const [m,decision] of [[25,'accept'],[25.01,'review'],[25.1,'reject']]){
    const a=uncertainty({...s,samples:[m-.001,m,m+.001]});
    close(a.uA,.001/Math.sqrt(3));close(a.error,.0012,1e-10);close(a.U,2*Math.sqrt(.001**2/3+.002**2/12+.003**2));
    assert.equal(a.decision,decision);
  }
  range(()=>uncertainty({...s,samples:[25]}));
});

test('R4 · dimension reconstruction, exterior ambiguity, conflicting length and repair',()=>{
  for(const rows of Object.values(profiles)){
    const g=rebuild(rows);
    assert.deepEqual(schedule(g),rows);
    assert.deepEqual(reconstructions(rows),[g]);
    const [a,b]=reconstructions(rows,'outline',5);
    assert.ok(inspectDrawing(schedule(a),a.length).volume>inspectDrawing(schedule(b),b.length).volume);
    assert.equal(inspectDrawing(rows,g.length+1).pass,false);
    const q=repairCheck(g,{line:'visible',dimension:g.length,radius:rows[0][1]/2,closure:'reference'});
    assert.ok(Object.values(q).every(Boolean));
  }
  for(const data of [[],[[1,5,6,4,6]],[[1,5,6,0,0],[1,10,10,7,7]],Array(21).fill([1,10,10,0,0])])
    range(()=>rebuild(data));
  for(const g of [gear(2,24),block(12,8,4)])range(()=>schedule(g));
});

test('R4 · all 20 templates × format × projection combinations and analytical station limits',()=>{
  for(const rows of Object.values(profiles)){
    const g=rebuild(rows);
    for(const [i,[l,d,D,b,B]] of rows.entries()){
      const x=g.sections[i].x0+.25*l;
      const v=sectionAt(g,x),od=(3*d+D)/4,id=(3*b+B)/4;
      close(v.d,od);close(v.b,id);close(v.area,Math.PI*(od**2-id**2)/4);
      assert.equal(sectionAt(g,g.sections[i].x0).i,i);
    }
    assert.equal(sectionAt(g,g.length).i,rows.length-1);
    for(const format of ['A4','A3'])for(const angle of [1,3]){
      const {items,box}=sheet(g,{angle,format});
      assert.ok(box.front[0]===box.plan[0]&&box.front[1]===box.left[1]);
      assert.equal(box.plan[1]>box.front[1],angle===1);
      assert.equal(box.left[0]>box.front[0],angle===1);
      const p=[3,4,5],a=project(p,'front',box),b=project(p,'plan',box),c=project(p,'left',box);
      close(a[0],b[0]);close(a[1],c[1]);close(c[0]-box.left[0],b[1]-box.plan[1]);
      const edge=items.find(n=>n.view==='front'&&n.face==='f0');
      close(edge.b[0]-edge.a[0],rows[0][0]*box.scale);
      for(const item of items)for(const [x,y] of [item.a,...(item.b?[item.b]:[])])
        assert.ok(x>=box.frame&&x<=box.W-box.frame&&y>=box.frame&&y<=box.H-box.frame);
    }
  }
  range(()=>layout(rebuild(profiles.stepped),'A4',5));
});

test('R4 · every sampled point on 45° hatch chords lies in annular material',()=>{
  for(const r of [1,13,22,40,87])for(const b of [0,r/4,r-.01]){
    const lines=hatch([100,120],r,b);
    assert.ok(lines.length);
    for(const [[x,y],[X,Y]] of lines){
      close(Y-y,x-X);
      for(let i=0;i<=20;i++){
        const rho=Math.hypot(x-100+(X-x)*i/20,y-120+(Y-y)*i/20);
        assert.ok(rho>=b-1e-8&&rho<=r+1e-8);
      }
    }
  }
});

test('R4 · first-visible pixel identification and display highlighting are independent',()=>{
  const g=rebuild(profiles.sleeve),mesh=meshFaces(g);
  const a=picture(mesh,g,256,200,33,19,'f0');
  const b=picture(mesh,g,256,200,33,19,'f1');
  assert.deepEqual(a.pick,b.pick);assert.notDeepEqual(a.pixels,b.pixels);
  const seen=new Set(a.pick);
  for(const id of [-1,0,1,2])assert.ok(seen.has(id),id);
  const cut=picture(mesh,g,256,200,90,0,'f0');
  assert.equal(cut.pick[100*256+128],-1);
  const scene=sheet(g,{show:['visible']});
  assert.ok(!scene.items.some(n=>['hidden','center','cut','dimension'].includes(n.layer)));
  assert.match(dxf(sheet(g)),/\$INSUNITS\r\n70\r\n4/);
});

test('R3/R4 · project identity and bounds survive malformed archive state',()=>{
  const g=cylinder(25,80),p=part(g),ctx={labs:{},project:{id:'a'},parts:[p]};
  const ref=binding(ctx.project,p);
  assert.equal(current(ref,ctx),p);range(()=>current({...ref,revision:1},ctx));
  importToDrawing(ctx,g,p);
  assert.equal(ctx.labs.drawing.draft.overall,80);
  for(const q of [{template:'constructor'},{scale:-5},{frame:{kind:'X'}},{fraction:2},{angle:2},{source:{id:0}},{rows:[null]}])
    range(()=>draftState(q));
});

test('R3/R4 · textbook references and 23 numerical answer keys against alternate expressions',()=>{
  const ids=new Set(sources.map(q=>q.id));
  assert.equal(ids.size,sources.length);
  const results=[20*Math.pow(1000,1/10),30+.033,5,38,2*Math.hypot(9,12),40+20,40+10,
    Math.sqrt((9+1)/2),80*.015,59.9-2*29.94,(.30-.20)/4,2.5*34,
    240/5,30*Math.sqrt(3),Math.sqrt(100-36),.4*40+.6*20,256*Math.PI,102-101,18+60/10,2*38,2.4/2,2.3-3,180*.5];
  assert.equal(lessons.filter(l=>l.course==='fits').length,9);
  assert.equal(lessons.filter(l=>l.course==='drawing').length,10);
  const all=new Set(lessons.map(l=>l.id));
  for(const l of lessons){
    assert.ok(l.refs.length>0&&l.refs.every(id=>ids.has(id)));
    assert.ok(l.related.every(id=>all.has(id)));
    assert.ok(l.sections.length>=2&&l.example.steps.length>=2&&l.boundary&&l.mistake);
    for(const q of assignments(l)){
      assert.ok(q.prompt&&q.hint&&q.rubric&&q.solution);
      if(q.value!=null){
        const v=results.shift();close(q.value,v);
        const entry={answer:v.toPrecision(q.digits),unit:q.unit};
        assert.equal(mark(q,entry),'right');assert.equal(mark(q,{...entry,unit:'bad'}),'unit');
      }else if(q.options)assert.ok(q.options[q.correct]);
    }
  }
  assert.equal(results.length,0);
});

test('R4 · transverse cut excludes distal shoulders until the sectional view is requested',()=>{
  const g=rebuild([[20,20,20,10,10],[20,30,30,6,6],[30,26,26,7,7]]);
  const view=opts=>sheet(g,{x:10,...opts}).items.filter(n=>n.beyond).map(n=>n.face);
  assert.deepEqual(view({}),[]);assert.deepEqual(view({beyond:true}),['f1','i1']);
  assert.deepEqual(view({x:20,beyond:true}),[]);
  assert.deepEqual(view({show:['visible'],beyond:true}),[]);
  for(const kind of modes){
    const f=frameText({...frameDefault(),kind,modifier:kind==='position'?'M':'none'});
    const v=sheet(g,{frameText:f,convention:'ISO 1101:2017'});
    assert.ok(v.items.some(n=>n.kind==='text'&&n.text.includes('ISO 1101:2017')));
    assert.ok(v.items.some(n=>n.kind!=='text'&&n.detail==='frame'));
  }
});
