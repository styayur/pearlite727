import test from 'node:test';
import assert from 'node:assert/strict';
import {statistics,t975,express,regress,rosette,tension} from '../dist/personal-math.js';
import {histogram} from '../dist/personal-chart.js';
import {replay,numeric,guessUnit,guessHeader,convert,tableCSV,processingScript} from '../dist/personal-table.js';
import {analyze,templates,setupFor,demoRows} from '../dist/personal-model.js';
import {exportReport} from '../dist/personal-report.js';
import data from '../dist/nist-tension.json' with {type:'json'};

const near=(a,b,eps=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<eps,a+' vs '+b);
const calculate=(template,raw=demoRows(template),params={},settings={})=>{
  const initial={...setupFor(template,raw[0],params),...settings};
  return analyze(replay({raw,header:0,initial}));
};

test('Header, units, strict missing values and European decimal conventions',()=>{
  assert.equal(guessHeader([['metadata'],['σ [MPa]'],['100']]),1);
  assert.equal(guessHeader([['3,5'],['1,2']],','),-1);
  for(const [header,unit] of [['F (kN)','kN'],['ε [%]','%'],['ΔL（μm）','µm'],['σ / MPa','MPa'],['ε (µm/m)','µε']])
    assert.equal(guessUnit(header),unit);
  for(const cell of ['','—','N/A','3,4','0xff','1e400','1E308','1 2','=2','21mm'])assert.equal(numeric(cell),null);
  near(numeric('−3,25e-1',','),-.325);
  near(convert(1500,'µm','mm'),1.5);
  near(convert(20,'°C','K'),293.15);
  near(convert(.25,'%','1'),.0025);
  assert.throws(()=>convert(4,'K','N'));
});

test('Source immutability, original row identity, edit, trailing mean, filters, reset and redo',()=>{
  const raw=[['i','x'],['3','6'],['2','2'],['4',''],['1','1']].map(row=>Object.freeze(row));
  Object.freeze(raw);
  const steps=[
    {op:'edit',id:2,col:1,value:'3'},
    {op:'sort',col:0},
    {op:'derive',col:1,scale:10,offset:.5,name:'Y'},
    {op:'smooth',col:1,window:2,name:'avg'},
    {op:'filter',col:1,min:2,max:4},
    {op:'exclude',id:3,excluded:true},
    {op:'exclude',id:3,excluded:false},
    {op:'reset'}
  ];
  const redo=cursor=>replay({raw,header:0,steps,cursor}).rows;
  assert.equal(raw[1][1],'6');
  assert.deepEqual(redo(3).map(r=>r.id),[5,3,2,4]);
  assert.deepEqual(redo(4).map(r=>r.cells.slice(2)),[[10.5,null],[20.5,1.5],[30.5,2.5],[null,null]]);
  assert.deepEqual(redo(5).filter(r=>r.excluded).map(r=>r.id),[5,4]);
  assert.equal(redo(6)[1].excluded,true);
  assert.equal(redo(7)[1].excluded,false);
  assert.deepEqual(redo(8).map(r=>r.cells),raw.slice(1));
  assert.deepEqual(redo(0),redo(8));
  assert.throws(()=>replay({raw,header:0,steps:[{op:'eval',col:0}]}));
  assert.throws(()=>replay({raw,header:0,steps:[{op:'edit',id:8,col:0,value:'3'}]}));
  assert.throws(()=>replay({raw,header:0,steps:[{op:'smooth',window:1,col:1,name:'x'}]}));
  assert.throws(()=>replay({raw,header:0,steps:[{op:'filter',col:1,min:NaN,max:5}]}));
  assert.match(processingScript(),/JSON.parse/);
  assert.throws(()=>replay({raw:Array(5001).fill(['2']),header:0,steps:Array(500).fill({op:'sort',col:0})}),/replay limit/);
});

test('Arithmetic mean, type 7 quantiles, unbiased variance and correlated uncertainty',()=>{
  const x=statistics([1,2,3,4,5],{uB:1,k:3,rho:-.25});
  assert.equal(x.mean,3);assert.equal(x.median,3);
  assert.equal(x.range,4);assert.equal(x.q1,2);assert.equal(x.q3,4);
  near(x.variance,2.5);near(x.se,Math.sqrt(.5));
  near(x.uc,Math.sqrt(1.5-.5*Math.sqrt(.5)));
  near(x.U,3*x.uc);
  near(x.upper,3+2.7764451051978*Math.sqrt(.5),1e-8);
  assert.equal(statistics([-1,1]).cv,null);
  assert.equal(statistics([2]).U,undefined);
  assert.equal(statistics([4,4]).U,0);
  assert.equal(express({mean:2.34,U:.045,k:2}),'(2.340 ± 0.045) (k = 2)');
  assert.equal(express({mean:12.345,U:.09997,k:2}),'(12.35 ± 0.10) (k = 2)');
  for(const options of [{rho:-1.1},{uB:-.5},{k:0}])assert.throws(()=>statistics([1,2],options));
  assert.throws(()=>statistics([1,NaN]));
  assert.throws(()=>statistics([]));
});

test('Student-t confidence limits agree across one, two and large degrees of freedom',()=>{
  near(t975(1),Math.tan(.475*Math.PI));
  near(t975(2),Math.sqrt(2*.95**2/(1-.95**2)));
  near(t975(30),2.042272456301238);
  near(t975(1000),1.962339080826407,1e-9);
  assert.throws(()=>t975(0));
});

test('Regression uses only the chosen interval, no singular fit or fabricated offset crossing',()=>{
  const p=[{x:0,y:4},{x:1,y:7},{x:2,y:10},{x:3,y:5}];
  assert.deepEqual(regress(p,0,2),{n:3,lo:0,hi:2,slope:3,intercept:4,rmse:0,r2:1});
  assert.equal(regress([p[0],p[0]]),null);
  assert.equal(regress(p,6),null);
  const result=tension(p,{fitMin:0,fitMax:1,L0:10,Lu:11,offset:.2,uniform:true});
  assert.equal(result.Rp,null);assert.equal(result.Rm,10);near(result.A,10);
  assert.equal(result.curve.length,3);
  near(result.curve[1].x,Math.log(2));near(result.curve[1].y,14);
});

test('Synthetic tensile units, gauge length and crosshead safeguard',()=>{
  const gauge=calculate('tension',undefined,{Lu:55,uniform:true});
  near(gauge.values['E / MPa'],200000);
  near(gauge.values['A / %'],10);
  near(gauge.values['Rₘ / MPa'],440);
  assert.ok(gauge.proof.y>320&&gauge.proof.y<328);
  assert.equal(gauge.extra.length,10);
  const crosshead=calculate('tension',undefined,{mode:'crosshead'});
  assert.equal(crosshead.fit,null);
  assert.equal(crosshead.values['E / MPa'],undefined);
  assert.equal(crosshead.values['A / %'],null);
  assert.equal(crosshead.values['Rₘ / MPa'],440);
  assert.throws(()=>calculate('tension',undefined,{Lu:48}));
  assert.throws(()=>calculate('tension',undefined,{A0:0}));
  const eng=calculate('tension',[['ε (%)','σ (MPa)'],['0','0'],['0.1','200'],['0.5','310']]);
  near(eng.values['E / MPa'],200000);near(eng.values['Rₘ / MPa'],310);
});

test('NIST AM Bench tensile curve uses all 0-X.01-1 readings, raw peak and no post-fracture gauge inference',()=>{
  const A0=data.width*data.thickness;
  const r=calculate('tension',data.rows,{mode:'gauge',A0,L0:data.gauge,fitMin:.0004,fitMax:.002});
  assert.equal(r.points.length,data.rows.length-1);
  near(r.values['Rₘ / MPa'],Math.max(...data.rows.slice(1).map(v=>Number(v[1])))/A0);
  assert.equal(r.values['A / %'],null);
  assert.equal(r.stats.U,undefined);
  assert.equal(r.extra.length,0);
  near(r.proof.y,r.fit.slope*(r.proof.x-.002)+r.fit.intercept,1e-6);
});

test('Rosette inversion at arbitrary angles, principal values, isotropy and singular gauges',()=>{
  const angles=[23,71,123],a=angles.map(v=>v*Math.PI/180);
  const strain=a.map(v=>100*Math.cos(v)**2-50*Math.sin(v)**2+200*Math.sin(v)*Math.cos(v));
  const m=rosette(strain,angles,200000,.25);
  near(m.ex,100);near(m.ey,-50);near(m.gxy,200);
  near(m.e1,150);near(m.e2,-100);
  near(m.angle,Math.atan2(4,3)*90/Math.PI);
  near(m.s1,.2*125/(1-.25**2));near(m.s2,-.2*62.5/(1-.25**2));
  assert.equal(rosette([3,3,3],[0,60,120],1,.25).angle,null);
  assert.throws(()=>rosette([1,2,3],[90,270,15],1,.25));
  assert.throws(()=>rosette([1,2,3],[0,45,90],1,.5));
});

test('Ten classroom templates have units, checks, computations and source rows',()=>{
  assert.equal(Object.keys(templates).length,10);
  for(const [key,spec] of Object.entries(templates)){
    const result=calculate(key);
    assert.ok(spec.formula&&spec.scope.length===2);
    assert.equal(result.points.length,spec.demo.length-1);
    assert.equal(result.points[0].id,2);
    assert.equal(result.invalid.length,0);
    assert.ok(result.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  }
  near(calculate('compression').values['E / MPa'],200000);
  near(calculate('bending').values['E / MPa'],200000);
  near(calculate('torsion').points[1].y,44/Math.PI);
  near(calculate('hardness').points[1].y,2*Math.sin(68*Math.PI/180)*100);
  near(calculate('expansion').values['α / µm·m⁻¹·K⁻¹'],12.01);
  near(calculate('resistance').points[0].y,200/.9998);
  near(calculate('metallography').points[0].y,32);
});

test('Single-column repeats, overlays, absolute error bars, count constraints and missing cells',()=>{
  const raw=[['D (mm)'],['3'],['x'],[''],['4']];
  const r=calculate('measure',raw,{low:3.1,high:3.9});
  assert.deepEqual(r.invalid,[3,4]);
  assert.equal(calculate('measure',raw,{repeats:false}).stats.U,undefined);
  assert.equal(r.values['n < LSL'],1);assert.equal(r.values['n > USL'],1);
  const paired=[['i','D (mm)','D₂ (mm)','± (mm)'],['1','3','4','.5'],['2','4','5','-.25']];
  const out=calculate('measure',paired,{}, {overlay:2,error:3});
  assert.equal(out.extra[0].y,4);assert.equal(out.points[0].error,.5);
  assert.deepEqual(out.uncertain,[3]);
  paired[0][3]='error (kN)';
  assert.throws(()=>calculate('measure',paired,{}, {error:3}));
  assert.throws(()=>calculate('metallography',[['N','M'],['10','2']])); // N alone is ambiguous with newtons.
  const areas=calculate('metallography',[['N (px)','M (px)'],['0','1'],['5','5.5'],['4','6'],['10','2']]);
  assert.deepEqual(areas.invalid,[2,3,4]);
  assert.equal(areas.stats.mean,20);
});

test('Histogram conserves all observations at the upper bound and on a constant sample',()=>{
  const bins=histogram([-2,-1,0,1,2,3,4,5,6]);
  assert.equal(bins.reduce((s,b)=>s+b.y,0),9);
  assert.equal(bins.at(-1).y,3);assert.equal(histogram([2,2,2])[0].y,3);
});

test('Untrusted cells and notes remain text in CSV, HTML, Markdown and JSON',()=>{
  const marker='<script>alert(1)</script>';
  const raw=[['X','D'],['1','2'],['2','3'],['3','=1+1'],['4','@cmd']];
  const experiment={raw,header:0,initial:setupFor('measure',raw[0]),source:marker,
    report:{title:marker,purpose:'~~~\n'+marker},origin:'manual',steps:[],cursor:0};
  const table=replay(experiment);
  const args={experiment,table,result:analyze(table),warnings:[],t:(_,en)=>en};
  const csv=tableCSV([['-2.5','   =3+4','@param','a"b']]);
  assert.ok(csv.includes('"\'   =3+4"')&&csv.includes('"\'@param"')&&csv.includes('"-2.5"')&&csv.includes('"a""b"'));
  assert.ok(!exportReport('html',args).includes(marker));
  assert.ok(exportReport('md',args).includes('\n    '+marker));
  assert.deepEqual(JSON.parse(exportReport('json',args)).experiment.raw,raw);
});
